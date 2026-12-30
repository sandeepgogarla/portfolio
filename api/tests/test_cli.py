"""`npm run content` and friends, as you would run them."""

import io
import json
import shutil
from collections.abc import Callable
from pathlib import Path
from typing import Any

import httpx2
import pytest

from app import cli, content_files, db
from app.config import get_settings
from app.security import verify_password

from .conftest import SAMPLE, SECRET, stored

Run = Callable[..., tuple[int, str]]


@pytest.fixture
def project(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, empty_database: None) -> Path:
    """A project folder of its own, with an empty database next to it."""
    shutil.copytree(SAMPLE, tmp_path / "content")
    (tmp_path / "public").mkdir()
    monkeypatch.setattr(cli, "CONTENT", tmp_path / "content")
    monkeypatch.setattr(cli, "PUBLIC", tmp_path / "public")
    monkeypatch.setattr(cli, "SNAPSHOT", tmp_path / "snapshot.json")
    return tmp_path


@pytest.fixture
def run(monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]) -> Run:
    def command(*args: str, typed: str = "") -> tuple[int, str]:
        monkeypatch.setattr("sys.argv", ["cli", *args])
        monkeypatch.setattr("sys.stdin", io.StringIO(typed))
        capsys.readouterr()
        code = cli.main()
        return code, "".join(capsys.readouterr())

    return command


def edit(file: Path, old: str, new: str) -> None:
    text = file.read_text()
    assert old in text
    file.write_text(text.replace(old, new, 1))


def test_one_command_replaces_everything_with_your_details(project: Path, run: Run) -> None:
    code, output = run("push")
    assert code == 0
    assert "added, 0 changed, 0 removed" in output
    assert "still the sample content" in output

    folder = project / "content"
    edit(folder / "profile.yaml", "is_sample: true", "is_sample: false")
    edit(folder / "profile.yaml", "name: Ada Lovelace", "name: Grace Hopper")
    edit(folder / "profile.yaml", "email: you@example.com", "email: grace@navy.mil")
    (folder / "work" / "loom.md").unlink()
    (folder / "work" / "mill.md").unlink()
    shutil.copy(folder / "work" / "engine.md", folder / "work" / "compiler.md")
    edit(folder / "work" / "compiler.md", "title: The engine", "title: A compiler")

    code, output = run("push")
    assert code == 1
    assert "will be deleted from the database:\n  work: loom\n  work: mill\nGo on?" in output
    assert stored("select name from profile") == "Ada Lovelace"

    code, output = run("push", "--yes")
    assert code == 0
    assert "Database: 1 added, 1 changed, 2 removed." in output
    assert "sample" not in output
    assert stored("select name from profile") == "Grace Hopper"
    assert stored("select string_agg(slug, ' ' order by slug) from work") == "compiler engine"
    snapshot = json.loads((project / "snapshot.json").read_text())
    assert snapshot["site"]["profile"]["name"] == "Grace Hopper"

    assert "already up to date" in run("push")[1]


def test_it_works_without_a_database(project: Path, run: Run, monkeypatch: pytest.MonkeyPatch) -> None:
    db.close()
    monkeypatch.setattr(get_settings(), "database_url", "")
    code, output = run("push")
    assert code == 0
    assert "No database yet" in output
    assert (project / "snapshot.json").exists()


def test_mistakes_change_nothing(project: Path, run: Run) -> None:
    run("push")
    before = (project / "snapshot.json").read_text()
    edit(project / "content" / "profile.yaml", "email: you@example.com", "email: nope")
    code, output = run("push")
    assert code == 1
    assert "content/profile.yaml\n  email: Use an address like name@example.com" in output
    assert (project / "snapshot.json").read_text() == before
    assert stored("select email from profile") == "you@example.com"


def test_work_done_in_the_admin_is_safe_until_you_decide(project: Path, run: Run) -> None:
    run("push")
    with db.transaction() as conn:
        conn.execute("update profile set role = 'Set in the admin'")
        conn.execute("insert into log_entries (day, title) values ('2027-01-05', 'From my phone')")

    code, output = run("push")
    assert code == 1
    assert "\n  profile (role)\n" in output
    assert "log: 2027-01-05 From my phone (not in content/)" in output
    assert stored("select role from profile") == "Set in the admin"

    code, output = run("pull")
    assert code == 1
    assert "write   content/log.yaml" in output
    assert "From my phone" not in (project / "content" / "log.yaml").read_text()

    assert run("pull", "--yes")[0] == 0
    content = content_files.read(project / "content")
    assert content.profile.role == "Set in the admin"
    assert "From my phone" in {entry.title for entry in content.log_entries}

    # From here on the files are up to date, so editing them is not undoing anything.
    edit(project / "content" / "profile.yaml", "role: Set in the admin", "role: Set in the file")
    assert run("push")[0] == 0
    assert stored("select role from profile") == "Set in the file"


def test_overwriting_the_admin_is_possible_but_explicit(project: Path, run: Run) -> None:
    run("push")
    with db.transaction() as conn:
        conn.execute("update profile set role = 'Set in the admin'")
    assert run("push", "--overwrite")[0] == 0
    assert stored("select role from profile") == "Developer"


def test_check_fails_when_the_shipped_copy_is_out_of_date(project: Path, run: Run) -> None:
    run("push")
    assert run("push", "--check")[0] == 0
    edit(project / "content" / "profile.yaml", "name: Ada Lovelace", "name: Grace Hopper")
    code, output = run("push", "--check")
    assert code == 1
    assert "Run `npm run content` and commit it." in output
    assert stored("select name from profile") == "Ada Lovelace"


def test_private_things_in_a_public_folder_are_pointed_out(project: Path, run: Run) -> None:
    edit(project / "content" / "growth.yaml", "label: Followers", "label: Followers\n  is_public: false")
    _, output = run("push")
    assert "content/ holds 1 draft, 1 hidden number." in output


@pytest.mark.parametrize(
    ("answer", "expected"),
    [
        (200, "Refreshed https://ada.dev"),
        (401, "API_SECRET has to be the same there and in .env"),
        (503, "it cannot reach its database"),
        (500, "it answered 500"),
        (0, "did not answer"),
    ],
)
def test_the_live_site_is_told(
    project: Path, run: Run, monkeypatch: pytest.MonkeyPatch, answer: int, expected: str
) -> None:
    asked: list[tuple[str, Any]] = []

    def post(url: str, *, headers: dict[str, str], **_: object) -> httpx2.Response:
        asked.append((url, headers["Authorization"]))
        if answer == 0:
            raise httpx2.ConnectError("no")
        return httpx2.Response(answer, request=httpx2.Request("POST", url))

    monkeypatch.setattr(cli.httpx2, "post", post)
    monkeypatch.setattr(get_settings(), "site_url", "https://ada.dev")
    assert expected in run("push")[1]
    assert asked == [("https://ada.dev/api/revalidate", f"Bearer {SECRET}")]

    monkeypatch.setattr(get_settings(), "site_url", "http://ada.dev")
    assert "has to start with https://" in run("push")[1]
    assert len(asked) == 1  # the secret never travels unencrypted


def test_a_mistyped_password_is_asked_for_again(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    right, wrong = "a long enough password", "a lomg enough password"
    typed = iter(["short", right, wrong, right, right])
    monkeypatch.setattr("getpass.getpass", lambda _: next(typed))
    assert cli._ask_for_password() == right
    output = capsys.readouterr().out
    assert "That one is too short." in output
    assert "Those two were different." in output


def test_setting_the_admin_password(project: Path, run: Run) -> None:
    assert run("password", typed="short\n") == (1, "Use at least 12 characters.\n")
    code, output = run("password", typed="a long enough password\r\n")
    assert code == 0
    assert "long enough" not in output
    assert verify_password("a long enough password", stored("select password_hash from admin_account"))
    assert run("password", "--if-missing", typed="another long password\n") == (0, "")
    assert verify_password("a long enough password", stored("select password_hash from admin_account"))


@pytest.mark.parametrize(
    ("message", "hint"),
    [
        (
            'FATAL:  password authentication failed for user "postgres"',
            "The password in DATABASE_URL is wrong.",
        ),
        ("FATAL:  Tenant or user not found", "The user name in DATABASE_URL is wrong."),
        ("connection timeout expired", "If your Supabase project is paused"),
    ],
)
def test_connection_problems_come_with_advice(message: str, hint: str) -> None:
    assert hint in cli._connection_help(RuntimeError(f"connection failed: {message}"))


def test_an_unreachable_database_is_explained(
    project: Path, run: Run, monkeypatch: pytest.MonkeyPatch
) -> None:
    db.close()
    monkeypatch.setattr(get_settings(), "database_url", "postgresql://a:topsecret@127.0.0.1:1/test")
    monkeypatch.setattr(db, "CONNECT_WAIT", 0.3)
    code, output = run("push")
    assert code == 1
    assert "Could not use the database" in output
    assert "topsecret" not in output


def test_the_description_for_the_site_covers_files_too(run: Run) -> None:
    schema = json.loads(run("openapi")[1])
    names = schema["components"]["schemas"].keys()
    assert {"Site", "WorkDetail", "YearReport", "Snapshot", "Profile", "Goal", "LogEntry"} <= names
