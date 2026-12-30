"""What the database itself refuses, whatever the code above it does."""

from pathlib import Path

import psycopg
import pytest

from app import migrate, publish, sync
from app.db import Connection, transaction
from app.models import Content, Goal, Link, Metric

from .conftest import TODAY, everything, stored


def test_supabases_public_api_can_read_nothing(conn: Connection) -> None:
    conn.execute("create table unguarded (id int)")
    exposed = conn.execute("select has_table_privilege('anon', 'unguarded', 'select') as readable").fetchone()
    assert exposed == {"readable": True}, "The test database no longer behaves like Supabase"
    conn.execute("drop table unguarded")

    unprotected = conn.execute(
        "select relname from pg_class where relnamespace = 'public'::regnamespace "
        "and relkind = 'r' and not relrowsecurity"
    ).fetchall()
    assert unprotected == []
    assert conn.execute("select count(*) as n from pg_policies").fetchone() == {"n": 0}

    grants = conn.execute(
        "select table_name from information_schema.role_table_grants "
        "where grantee in ('anon', 'authenticated') and table_name <> 'schema_migrations'"
    ).fetchall()
    assert grants == []


@pytest.mark.parametrize(
    "statement",
    [
        "insert into work (slug, kind, title, summary, status) values ('a', 'project', 'A', 'A', 'live')",
        "insert into work (slug, kind, title, summary, status) values ('A b', 'project', 'A', 'A', 'idea')",
        "insert into work (slug, kind, title, summary, status, url) "
        "values ('a', 'project', 'A', 'A', 'idea', 'javascript:alert(1)')",
        "insert into posts (slug, title, summary, published_on) values ('a', 'A', 'A', '2027-01-01')",
        "insert into goals (year, title, target) values (2027, 'A', 0)",
        "insert into goals (year, title, target, tracks) values (2027, 'A', 1, 'metric')",
        "insert into work (slug, kind, title, summary, status, logo) "
        "values ('a', 'project', 'A', 'A', 'idea', 'http://example.com/a.png')",
        "insert into links (label, url) values ('X', 'javascript:alert(1)')",
        "insert into profile (id, name, role, intro, email, focus_year) "
        "values (2, 'A', 'A', 'A', 'a@b.c', 2027)",
        "insert into profile (name, role, intro, email, focus_year, accent) "
        "values ('A', 'A', 'A', 'a@b.c', 2027, 'beige')",
    ],
)
def test_impossible_rows_are_refused(conn: Connection, statement: str) -> None:
    with pytest.raises(psycopg.errors.CheckViolation):
        conn.execute(statement)


def test_migrations_run_once_and_cannot_be_rewritten(
    conn: Connection, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    assert migrate.run(conn) == []

    original = (migrate.FOLDER / "0001_init.sql").read_text()
    (tmp_path / "0001_init.sql").write_bytes(original.replace("\n", "\r\n").encode())
    (tmp_path / "0002_more.sql").write_text(
        "create table more (id int primary key); insert into more values (1);"
    )
    monkeypatch.setattr(migrate, "FOLDER", tmp_path)
    assert migrate.run(conn) == [
        "0002_more"
    ]  # the same file with Windows line endings is still the same file
    assert migrate.run(conn) == []

    (tmp_path / "0001_init.sql").write_text(original + "-- sneaky")
    with pytest.raises(migrate.MigrationChanged, match=r"0001_init\.sql"):
        migrate.run(conn)


# ─── Pushing content/ ────────────────────────────────────────────────────────────


def test_the_database_and_the_files_show_visitors_the_same_site(database: Content) -> None:
    assert publish.snapshot(everything(), TODAY) == publish.snapshot(database, TODAY)


def test_pushing_twice_changes_nothing(database: Content) -> None:
    with transaction() as conn:
        assert sync.plan(conn, database) == []


def test_only_what_changed_is_touched_and_views_and_enquiries_stay(database: Content) -> None:
    with transaction() as conn:
        conn.execute("update posts set view_count = 41 where slug = 'hello'")
        conn.execute(
            "insert into leads (request_id, name, email, message) "
            "values (gen_random_uuid(), 'A', 'a@b.c', 'Hi')"
        )
        conn.execute(
            "insert into guestbook_entries (request_id, name, message) values (gen_random_uuid(), 'A', 'B')"
        )
    ids = stored("select array_agg(id order by id) from work")

    database.posts[0].title = "Hello again"
    database.work.pop()
    with transaction() as conn:
        changes = sync.plan(conn, database)
        assert [(c.kind, str(c), c.fields, c.undoes_admin) for c in changes] == [
            ("remove", "work: secret", (), False),
            ("change", "writing: hello", ("title",), False),
        ]
        sync.apply(conn, changes)

    assert stored("select view_count from posts where title = 'Hello again'") == 41
    assert stored("select array_agg(id order by id) from work") == ids[:2]
    assert stored("select count(*) from leads") == 1
    assert stored("select count(*) from guestbook_entries") == 1


def test_changes_made_in_the_admin_are_noticed(database: Content) -> None:
    with transaction() as conn:
        conn.execute("update goals set target = 12 where title = 'Followers'")
        conn.execute("insert into log_entries (day, title) values (current_date, 'From my phone')")
        conn.execute("update metric_points set value = 130 where metric = 'followers' and day = current_date")
        conn.execute("update posts set view_count = view_count + 1")  # a visit is not an edit
    with transaction() as conn:
        changes = sync.plan(conn, database)
    assert [(c.kind, str(c), c.undoes_admin) for c in changes] == [
        ("change", f"growth: followers {TODAY}", True),
        ("change", f"goals: {TODAY.year} Followers", True),
        ("remove", f"log: {TODAY} From my phone", True),
    ]


def test_a_goal_can_move_to_another_number_while_the_old_one_disappears(database: Content) -> None:
    database.metrics = [Metric(slug="stars", label="Stars")]
    database.metric_points = []
    database.goals = [
        Goal.model_validate({**goal.model_dump(), "metric": "stars" if goal.metric else None})
        for goal in database.goals
    ]
    with transaction() as conn:
        sync.apply(conn, sync.plan(conn, database))
    assert stored("select string_agg(slug, ',') from metrics") == "stars"
    assert stored("select metric from goals where title = 'Followers'") == "stars"


def test_order_is_what_counts_not_the_numbers_behind_it(database: Content) -> None:
    with transaction() as conn:
        conn.execute("update services set position = position * 10 + 3")
        assert sync.plan(conn, database) == []
    database.services.reverse()
    for position, service in enumerate(database.services):
        service.position = position
    with transaction() as conn:
        changes = sync.plan(conn, database)
        assert {change.part.label for change in changes} == {"services"}
        sync.apply(conn, changes)
    assert [service.title for service in everything().services] == ["Web apps", "Websites"]


def test_a_push_that_fails_halfway_leaves_everything_as_it_was(database: Content) -> None:
    before = everything()
    database.profile.name = "Somebody else"
    # Skips the models on purpose, the way a bug would. Only the database can catch it now.
    database.links = [Link.model_construct(label="Bad", url="javascript:alert(1)", position=0)]
    with pytest.raises(psycopg.errors.CheckViolation), transaction() as conn:
        sync.apply(conn, sync.plan(conn, database))
    assert everything() == before
