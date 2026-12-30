"""What `npm run content`, `npm run content:pull`, `npm run password` and `npm run types` do."""

import argparse
import getpass
import json
import sys
from collections import Counter
from collections.abc import Iterable
from urllib.parse import urlsplit

import httpx2
import psycopg
from psycopg_pool import PoolTimeout

from . import content_files, db, migrate, publish, store, sync
from .config import ROOT, get_settings, is_local
from .content_files import ContentProblems
from .errors import ApiError
from .models import Content, Snapshot
from .security import MIN_PASSWORD, set_admin_password

CONTENT = ROOT / "content"
PUBLIC = ROOT / "web" / "public"
SNAPSHOT = ROOT / "web" / "src" / "content" / "snapshot.json"


class Stop(Exception):
    """Something the person running the command has to fix. The message says what."""


def _count(number: int, one: str, many: str) -> str:
    return f"{number} {one if number == 1 else many}"


def _agreed(question: str, *, yes: bool) -> bool:
    if yes:
        return True
    if not sys.stdin.isatty():
        raise Stop(f"{question}\nAdd --yes to go ahead without being asked.")
    return input(f"{question} [y/N] ").strip().lower() in {"y", "yes"}


# ─── Push ────────────────────────────────────────────────────────────────────────


def _snapshot_text(content: Content) -> str:
    today = publish.today_in(content.profile.timezone)
    data = publish.snapshot(content, today).model_dump(mode="json")
    return json.dumps(data, ensure_ascii=False, indent=2) + "\n"


def _summary(content: Content) -> str:
    drafts = sum(post.published_on is None for post in content.posts)
    parts = [
        _count(len(content.work), "piece of work", "pieces of work"),
        _count(len(content.posts), "post", "posts") + (f" ({drafts} draft)" if drafts else ""),
        _count(len(content.goals), "goal", "goals"),
        _count(len(content.metrics), "number to follow", "numbers to follow"),
        _count(len(content.log_entries), "log line", "log lines"),
    ]
    return ", ".join(parts)


def _refuse_to_undo(changes: Iterable[sync.Change]) -> None:
    lost = [change for change in changes if change.undoes_admin]
    if not lost:
        return
    lines = [f"  {change} ({', '.join(change.fields) or 'not in content/'})" for change in lost]
    raise Stop(
        "You changed these in the admin, and content/ does not know about it yet:\n"
        + "\n".join(lines)
        + "\n\nNothing was changed. Pick one:\n"
        "  npm run content:pull             copy the admin's version into content/\n"
        "  npm run content -- --overwrite   replace the admin's version with content/"
    )


def _refresh_site() -> None:
    """Tell the running site that there is something new, so visitors do not wait for the next refresh."""
    settings = get_settings()
    address = urlsplit(settings.site_url)
    if address.scheme != "https" and not is_local(settings.site_url):
        print("SITE_URL has to start with https://, so the site was not told about the change.")
        return
    try:
        response = httpx2.post(
            f"{settings.site_url}/api/revalidate",
            headers={"Authorization": f"Bearer {settings.api_secret}"},
            timeout=20,
        )
    except httpx2.HTTPError:
        if not is_local(settings.site_url):
            print(f"{settings.site_url} did not answer. The change shows up there by itself within an hour.")
        return
    if response.is_success:
        print(f"Refreshed {settings.site_url}")
    elif response.status_code == 401:
        print(f"{settings.site_url} was not refreshed: API_SECRET has to be the same there and in .env.")
    elif response.status_code == 503:
        print(
            f"{settings.site_url} was not refreshed: it is online, but it cannot reach its database. Check "
            "the environment variables there. Until then it keeps showing what it has."
        )
    else:
        print(f"{settings.site_url} was not refreshed: it answered {response.status_code}.")


def push(*, yes: bool, overwrite: bool) -> None:
    content = content_files.read(CONTENT, PUBLIC)
    print(f"Read content/: {_summary(content)}.")

    text = _snapshot_text(content)
    if not SNAPSHOT.exists() or SNAPSHOT.read_text(encoding="utf-8") != text:
        SNAPSHOT.parent.mkdir(parents=True, exist_ok=True)
        SNAPSHOT.write_text(text, encoding="utf-8", newline="\n")
        print("Updated the copy that ships with the site. Commit it together with content/.")

    if not get_settings().database_url:
        print(
            "No database yet, so the site shows content/ as it is. To turn on the admin, enquiries, the "
            "guestbook and view counts, add DATABASE_URL to .env and run this again."
        )
    else:
        _push_to_database(content, yes=yes, overwrite=overwrite)
        _refresh_site()
    _remind(content)


def _push_to_database(content: Content, *, yes: bool, overwrite: bool) -> None:
    with db.transaction() as conn:
        if new := migrate.run(conn):
            print(f"Set up the database tables ({', '.join(new)}).")
    with db.transaction() as conn:
        changes = sync.plan(conn, content)
    if not overwrite:
        _refuse_to_undo(changes)
    if removed := [change for change in changes if change.kind == "remove"]:
        listed = "\n".join(f"  {change}" for change in removed)
        question = f"These are no longer in content/ and will be deleted from the database:\n{listed}\nGo on?"
        if not _agreed(question, yes=yes):
            raise Stop("Nothing was changed.")
    with db.transaction() as conn:
        # Planned again inside the transaction that applies it, in case something changed meanwhile.
        fresh = sync.plan(conn, content)
        if fresh != changes:
            raise Stop("The database changed while you were deciding. Nothing was changed. Run this again.")
        sync.apply(conn, fresh)
    done = Counter(change.kind for change in changes)
    if changes:
        print(f"Database: {done['add']} added, {done['change']} changed, {done['remove']} removed.")
    else:
        print("Database: already up to date.")


def _hidden(content: Content) -> list[str]:
    """What the site hides, but a public repository would show."""
    counts = {
        "draft": sum(post.published_on is None for post in content.posts),
        "hidden project": sum(not work.is_public for work in content.work),
        "hidden number": sum(not metric.is_public for metric in content.metrics),
        "hidden goal": sum(not goal.is_public for goal in content.goals),
        "hidden log line": sum(not entry.is_public for entry in content.log_entries),
    }
    return [_count(n, what, f"{what}s") for what, n in counts.items() if n]


def _remind(content: Content) -> None:
    if hidden := _hidden(content):
        print(
            f"\ncontent/ holds {', '.join(hidden)}. The site keeps these to itself, but anyone can read them "
            "in the files if your repository is public."
        )
    if content.profile.is_sample:
        print(
            "\nThis is still the sample content. When everything in content/ is yours, set is_sample: false "
            "in content/profile.yaml. Until then the site asks search engines to stay away."
        )
    if content.profile.email.endswith("@example.com"):
        print("The email address in content/profile.yaml is a placeholder, so nobody can write to you yet.")


def check() -> None:
    """For automated checks: change nothing, fail if something is wrong."""
    content = content_files.read(CONTENT, PUBLIC)
    if not SNAPSHOT.exists() or SNAPSHOT.read_text(encoding="utf-8") != _snapshot_text(content):
        raise Stop("The copy that ships with the site is out of date. Run `npm run content` and commit it.")
    print(f"content/ is fine: {_summary(content)}.")


# ─── Pull ────────────────────────────────────────────────────────────────────────


def pull(*, yes: bool) -> None:
    with db.transaction() as conn:
        migrate.run(conn)
        content = store.load(conn, long=True)
        now = conn.execute("select now() as at").fetchone()
    if content is None or now is None:
        raise Stop("The database is empty. Run `npm run content` to fill it from content/.")

    changes = content_files.compare(CONTENT, content)
    if changes:
        listed = "\n".join(
            [f"  write   content/{name}" for name in changes.write]
            + [f"  delete  content/{name}" for name in changes.remove]
        )
        question = f"To match the database, this will:\n{listed}\nGo on?"
        if not _agreed(question, yes=yes):
            raise Stop("Nothing was changed.")
        content_files.write(CONTENT, changes)
    SNAPSHOT.parent.mkdir(parents=True, exist_ok=True)
    SNAPSHOT.write_text(_snapshot_text(content), encoding="utf-8", newline="\n")
    with db.transaction() as conn:
        # Both sides are equal as of `now`, so earlier edits in the admin are no longer at risk.
        conn.execute(
            "insert into content_sync (pushed_at) values (%s) "
            "on conflict (id) do update set pushed_at = excluded.pushed_at",
            [now["at"]],
        )
    print("content/ now matches the database." if changes else "content/ already matches the database.")
    _remind(content)


# ─── The rest ────────────────────────────────────────────────────────────────────


def password(*, only_if_missing: bool) -> None:
    with db.transaction() as conn:
        migrate.run(conn)
        if only_if_missing and conn.execute("select 1 from admin_account").fetchone():
            return
    new = _ask_for_password() if sys.stdin.isatty() else sys.stdin.readline().rstrip("\r\n")
    with db.transaction() as conn:
        set_admin_password(conn, new)
    print("Saved. Sign in at /admin. Any device that was signed in has been signed out.")


def _ask_for_password() -> str:
    print(f"Choose the password for /admin. At least {MIN_PASSWORD} characters; nothing shows as you type.")
    while True:
        new = getpass.getpass("New password: ")
        if len(new) < MIN_PASSWORD:
            print(f"That one is too short. Use at least {MIN_PASSWORD} characters.")
        elif getpass.getpass("Type it again: ") != new:
            print("Those two were different. Try again.")
        else:
            return new


def openapi() -> None:
    """The API's description, plus the shapes that only exist in files, for the site's types."""
    from .main import create_app

    schema = create_app().openapi()
    for model in (Snapshot, Content):
        described = model.model_json_schema(ref_template="#/components/schemas/{model}")
        schema["components"]["schemas"].update(described.pop("$defs", {}))
        schema["components"]["schemas"][model.__name__] = described
    print(json.dumps(schema, indent=2))


def _show(problems: Iterable[content_files.Problem]) -> str:
    by_file: dict[str, list[str]] = {}
    for problem in problems:
        line = f"  {problem.where}: {problem.message}" if problem.where else f"  {problem.message}"
        by_file.setdefault(problem.file, []).append(line)
    return "\n\n".join("\n".join([file, *lines]) for file, lines in by_file.items())


def _connection_help(error: Exception) -> str:
    detail = str(error).strip().splitlines()[-1:] or ["no answer"]
    text = str(error).lower()
    if "password authentication failed" in text:
        hint = "The password in DATABASE_URL is wrong. You can reset it in Supabase under Database, Settings."
    elif "tenant or user not found" in text or "tenant/user" in text:
        hint = (
            "The user name in DATABASE_URL is wrong. Copy the Transaction pooler address from Supabase again."
        )
    else:
        hint = (
            "Check DATABASE_URL in .env. If your Supabase project is paused, open its dashboard to resume it."
        )
    return f"Could not use the database: {detail[0]}\n{hint}"


def main() -> int:
    parser = argparse.ArgumentParser(prog="npm run", description="Content and admin tools for the portfolio.")
    commands = parser.add_subparsers(dest="command", required=True)
    push_args = commands.add_parser("push", help="content/ to the site and the database")
    push_args.add_argument("--yes", "-y", action="store_true", help="delete removed items without asking")
    push_args.add_argument("--overwrite", action="store_true", help="replace changes made in the admin")
    push_args.add_argument("--check", action="store_true", help="only check, change nothing")
    pull_args = commands.add_parser("pull", help="the database to content/")
    pull_args.add_argument("--yes", "-y", action="store_true", help="replace files without asking")
    password_args = commands.add_parser("password", help="set the admin password")
    password_args.add_argument("--if-missing", action="store_true", help="keep the password if there is one")
    commands.add_parser("openapi", help="print the API description")
    args = parser.parse_args()

    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")  # Windows terminals default to something narrower

    try:
        match args.command:
            case "push" if args.check:
                check()
            case "push":
                push(yes=args.yes, overwrite=args.overwrite)
            case "pull":
                pull(yes=args.yes)
            case "password":
                password(only_if_missing=args.if_missing)
            case "openapi":
                openapi()
    except ContentProblems as exc:
        print(
            f"{_show(exc.problems)}\n\nFix the above and run this again. Nothing was changed.",
            file=sys.stderr,
        )
        return 1
    except (Stop, migrate.MigrationChanged) as exc:
        print(exc, file=sys.stderr)
        return 1
    except ApiError as exc:
        print(next(iter(exc.fields.values()), exc.message), file=sys.stderr)
        return 1
    except (psycopg.OperationalError, PoolTimeout) as exc:
        print(_connection_help(exc), file=sys.stderr)
        return 1
    except (KeyboardInterrupt, EOFError):
        print("\nStopped. Nothing was changed.", file=sys.stderr)
        return 130
    finally:
        db.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
