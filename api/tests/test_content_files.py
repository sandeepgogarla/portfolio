import re
import shutil
from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest

from app.config import ROOT
from app.content_files import ContentProblems, compare, read, render, write
from app.models import (
    Content,
    Goal,
    Link,
    LogEntry,
    Metric,
    Post,
    Profile,
    Service,
    Testimonial,
    Work,
)

from .conftest import SAMPLE

YOURS = ROOT / "content"


@pytest.fixture
def folder(tmp_path: Path) -> Path:
    return Path(shutil.copytree(SAMPLE, tmp_path / "content"))


def problems(folder: Path) -> list[str]:
    with pytest.raises(ContentProblems) as caught:
        read(folder, folder.parent / "public")
    return [f"{p.file} | {p.where} | {p.message}" for p in caught.value.problems]


def change(file: Path, old: str, new: str) -> None:
    text = file.read_text()
    assert old in text
    file.write_text(text.replace(old, new, 1))


# ─── The template you start from ─────────────────────────────────────────────────


def test_the_guide_explains_every_setting() -> None:
    guide = (YOURS / "README.md").read_text()
    models = (Profile, Link, Service, Testimonial, Work, Post, Metric, Goal, LogEntry)
    settings = {name for model in models for name in model.model_fields}
    from_the_file_itself = {"slug", "body"}
    explained = set(re.findall(r"`(\w+)`", guide))
    assert settings - from_the_file_itself - explained <= {"position"}


@pytest.mark.parametrize(("section", "model"), [("work", Work), ("writing", Post)])
def test_the_templates_list_every_setting_and_work_once_filled_in(
    folder: Path, section: str, model: type[Work] | type[Post]
) -> None:
    text = (YOURS / section / "_template.md").read_text()
    listed = set(re.findall(r"^(\w+):", text, flags=re.M))
    assert listed == set(model.model_fields) - {"slug", "body"}

    text = text.replace("title:", "title: Shop", 1).replace("summary:", "summary: A shop", 1)
    (folder / section / "shop.md").write_text(text)
    content = read(folder)
    assert "shop" in {page.slug for page in [*content.work, *content.posts]}


# ─── What people really type ─────────────────────────────────────────────────────


def test_words_and_numbers_stay_what_you_typed(folder: Path) -> None:
    change(folder / "profile.yaml", "location: ", "location: no")
    change(folder / "profile.yaml", "handle: ada", "handle: 1.10")
    change(folder / "profile.yaml", "availability_note: Taking on work", "availability_note: 1:30")
    change(folder / "log.yaml", "title: Started building", "title: 2027-01-31")
    content = read(folder)
    assert content.profile.location == "no"
    assert content.profile.handle == "1.10"
    assert content.profile.availability_note == "1:30"
    assert content.log_entries[0].title == "2027-01-31"


def test_windows_line_endings_and_byte_order_marks_are_fine(folder: Path) -> None:
    expected = read(folder)
    for file in [*folder.glob("*.yaml"), *folder.glob("*/*.md")]:
        file.write_bytes(b"\xef\xbb\xbf" + file.read_bytes().replace(b"\n", b"\r\n"))
    assert read(folder) == expected


def test_all_problems_are_reported_at_once_and_say_what_to_do(folder: Path) -> None:
    change(folder / "profile.yaml", "name: Ada Lovelace", "name:")
    change(folder / "profile.yaml", "email: you@example.com", "email: me at example")
    change(folder / "profile.yaml", "availability: open", "availability: maybe")
    change(folder / "work" / "engine.md", "status: building", "status: live")
    change(folder / "work" / "engine.md", "kind: project", "knd: project")
    change(folder / "writing" / "notes.md", "published_on:", "published_on: 2027-13-45")
    change(folder / "goals.yaml", "metric: followers", "metric: folowers")
    change(folder / "goals.yaml", "target: 3", "target: many")
    assert sorted(problems(folder)) == sorted(
        [
            "content/profile.yaml | name | This is required.",
            "content/profile.yaml | email | Use an address like name@example.com",
            "content/profile.yaml | availability | Use one of these: 'open', 'limited' or 'closed'.",
            "content/work/engine.md | kind | This is required.",
            "content/work/engine.md | knd | There is no setting with this name. Check the spelling.",
            "content/writing/notes.md | published_on | Use a date like 2027-03-14.",
            "content/goals.yaml | item 1 › target | Use a plain number, without commas or symbols.",
            "content/goals.yaml | item 3 › metric | growth.yaml has nothing with the slug folowers.",
        ]
    )


def test_a_live_project_needs_its_date(folder: Path) -> None:
    change(folder / "work" / "engine.md", "status: building", "status: live")
    [problem] = problems(folder)
    assert problem.startswith("content/work/engine.md |  | A live piece of work needs shipped_on")


def test_missing_pictures_are_found(folder: Path) -> None:
    change(folder / "profile.yaml", "photo:  ", "photo: /me.jpg #")
    change(
        folder / "work" / "loom.md", "status: idea", "status: idea\ncover: /covers/a.png\ncover_alt: The app"
    )
    (folder.parent / "public").mkdir()
    assert problems(folder) == [
        "content/profile.yaml | photo | There is no file at web/public/me.jpg",
        "content/work/loom.md | cover | There is no file at web/public/covers/a.png",
    ]
    (folder.parent / "public" / "me.jpg").touch()
    (folder.parent / "public" / "covers").mkdir()
    (folder.parent / "public" / "covers" / "a.png").touch()
    assert read(folder, folder.parent / "public").profile.photo == "/me.jpg"


def test_a_setting_or_item_written_twice_is_refused(folder: Path) -> None:
    change(folder / "profile.yaml", "handle: ada", "handle: a\nhandle: b")
    change(folder / "goals.yaml", "title: Finish client projects", "title: Ship products")
    line = (folder / "profile.yaml").read_text().splitlines().index("handle: b") + 1
    assert problems(folder) == [
        f"content/profile.yaml | line {line} | handle appears twice.",
        "content/goals.yaml |  | “Ship products (2027)” appears 2 times.",
    ]


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("title: Shop: the sequel", "line 2 | This is not valid YAML."),
        ("title: {{name}}", "line 2 | This is not valid YAML."),
        ("- title", " | This should be settings, one per line"),
    ],
)
def test_broken_settings_name_the_line(folder: Path, text: str, expected: str) -> None:
    (folder / "work" / "broken.md").write_text(f"---\n{text}\n---\nBody")
    assert problems(folder)[0].startswith(f"content/work/broken.md | {expected}")


def test_a_page_without_settings_and_a_missing_file_are_explained(folder: Path) -> None:
    (folder / "work" / "plain.md").write_text("Just text")
    (folder / "log.yaml").unlink()
    (folder / "goals.yaml").write_bytes(b"\xff\xfe\x00")
    assert problems(folder) == [
        "content/work/plain.md |  | Start the file with settings between two lines of ---",
        "content/log.yaml |  | This file is missing.",
        "content/goals.yaml |  | Save this file as UTF-8.",
    ]


# ─── Going back and forth ────────────────────────────────────────────────────────

AWKWARD = [
    "Plain",
    "With: a colon",
    "# not a comment",
    "- not a list",
    "'single' and \"double\" quotes",
    "नमस्ते, दुनिया 👋 — “quotes”",
    "yes",
    "2027",
    "1.10",
    "null",
    "~",
    "2027-01-31",
    "[brackets] {braces}",
    "Two\nlines",
    "Two paragraphs\n\nwith  double  spaces ",
    "tab\there",
    "---",
    "a very long line " * 11,
]


@pytest.mark.parametrize("text", AWKWARD)
def test_whatever_you_write_in_the_admin_survives_the_trip_through_files(tmp_path: Path, text: str) -> None:
    text = text.strip()
    line = " ".join(text.split())
    content = Content(
        profile=Profile(name=line, role=line, intro=text, email="a@example.com", focus_year=2027),
        links=[Link(label=line, url="https://example.com/#a:b")],
        services=[Service(title=line, description=text)],
        testimonials=[Testimonial(quote=text, author=line)],
        work=[
            Work(slug="a", kind="project", title=line, summary=line, status="idea", stack=[line[:40].strip()])
        ],
        posts=[Post(slug="b", title=line, summary=line, published_on=date(2027, 1, 31), body=text)],
        metrics=[Metric(slug="m", label=line, prefix=line[:12])],
        goals=[Goal(year=2027, title=line, target=Decimal("1000.5"), progress=Decimal("0.25"))],
        log_entries=[LogEntry(day=date(2027, 2, 1), title=line)],
    )
    folder = tmp_path / "content"
    write(folder, compare(folder, content))
    assert read(folder) == content


def test_goals_keep_their_order_inside_each_year(tmp_path: Path) -> None:
    goals = [Goal(year=y, title=t, target=Decimal(1), position=p) for y, t, p in
             [(2026, "Old A", 4), (2027, "B", 7), (2027, "A", 9), (2026, "Old B", 5)]]  # fmt: skip
    profile = Profile(name="A", role="B", intro="C", email="a@example.com", focus_year=2027)
    content = Content(profile=profile, goals=goals)
    folder = tmp_path / "content"
    write(folder, compare(folder, content))
    assert [goal.title for goal in read(folder).goals] == ["B", "A", "Old A", "Old B"]


def test_rewriting_keeps_untouched_files_and_opening_comments(folder: Path) -> None:
    content = read(folder)
    before = {file: file.read_text() for file in folder.glob("**/*") if file.is_file()}
    assert not compare(folder, content)

    content.goals[0].target = Decimal(9)
    content.work = [work for work in content.work if work.slug != "mill"]
    changes = compare(folder, content)
    assert list(changes.write) == ["goals.yaml"]
    assert changes.remove == ["work/mill.md"]

    write(folder, changes)
    assert read(folder) == content
    after = (folder / "goals.yaml").read_text()
    assert after.startswith("# What I want from the year.")
    assert "target: 9\n" in after
    unchanged = {f: t for f, t in before.items() if f.name not in {"goals.yaml", "mill.md"}}
    assert {file: file.read_text() for file in unchanged} == unchanged


def test_rendering_the_template_needs_no_quotes_or_tags(folder: Path) -> None:
    assert not [text for text in render(read(folder)).values() if "!!" in text]
