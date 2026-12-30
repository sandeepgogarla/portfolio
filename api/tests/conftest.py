"""Tests run against a real Postgres, because most of what can break here lives in SQL.

Set TEST_DATABASE_URL to use another database. Its name has to contain "test": everything in it is deleted.
"""

import os
from collections.abc import Iterator
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

import pytest
from fastapi.testclient import TestClient
from psycopg import sql

DATABASE = os.environ.get(
    "TEST_DATABASE_URL", "postgresql://portfolio:portfolio@127.0.0.1:5432/portfolio_test"
)
assert "test" in urlsplit(DATABASE).path, (
    "Refusing to run: the tests would delete everything in this database"
)

SAMPLE = Path(__file__).parent / "content"
SECRET = "s" * 40
PASSWORD = "correct horse battery"

os.environ.update(DATABASE_URL=DATABASE, API_SECRET=SECRET, SITE_URL="http://localhost:3999", APP_ENV="test")

from app import db, migrate, store, sync  # noqa: E402
from app.config import Settings, get_settings  # noqa: E402
from app.main import create_app  # noqa: E402
from app.models import (  # noqa: E402
    Content,
    Goal,
    Link,
    LogEntry,
    Metric,
    MetricPoint,
    Post,
    Profile,
    Service,
    Testimonial,
    Work,
)
from app.security import hash_password, open_session  # noqa: E402

Settings.model_config["env_file"] = None  # your own .env must not leak into the tests
get_settings.cache_clear()

TODAY = date.today()  # noqa: DTZ011 - the sample profile below uses UTC, and so does the test machine
YEAR = TODAY.year


def imitate_supabase(conn: db.Connection) -> None:
    """Supabase hands every new table to two roles that anybody on the internet can use."""
    for role in ("anon", "authenticated"):
        if conn.execute("select from pg_roles where rolname = %s", [role]).fetchone() is None:
            conn.execute(sql.SQL("create role {} nologin").format(sql.Identifier(role)))
    conn.execute("alter default privileges grant all on tables to anon, authenticated")


@pytest.fixture(scope="session", autouse=True)
def _schema() -> Iterator[None]:
    with db.transaction() as conn:
        imitate_supabase(conn)
        conn.execute("drop schema public cascade; create schema public;")
        migrate.run(conn)
    yield
    db.close()


@pytest.fixture
def conn(_schema: None) -> Iterator[db.Connection]:
    """A transaction that is rolled back, for tests that never leave the database."""
    with db.transaction() as connection:
        yield connection
        connection.rollback()


def _empty(connection: db.Connection) -> None:
    # Deleting a handful of rows is several times faster than truncating seventeen tables.
    connection.execute(
        """
        do $$ declare name text; begin
          foreach name in array array[
            'goals', 'metric_points', 'metrics', 'post_views', 'posts', 'work', 'log_entries', 'links',
            'services', 'testimonials', 'profile', 'leads', 'guestbook_entries', 'admin_account',
            'admin_sessions', 'rate_limits', 'content_sync'
          ] loop
            execute format('delete from %I', name);
          end loop;
          for name in select sequencename from pg_sequences where schemaname = 'public' loop
            execute format('alter sequence %I restart', name);
          end loop;
        end $$
        """
    )


@pytest.fixture
def content() -> Content:
    """One of everything, including the things visitors must never see."""
    return Content(
        profile=Profile(
            name="Ada",
            role="Developer",
            headline="I build *engines*.",
            intro="Hello.",
            story=["Grew up in London.", "[Built a shop](/work/shop)."],
            email="ada@example.com",
            focus_year=YEAR,
            accent="green",
        ),
        links=[Link(label="GitHub", url="https://github.com/ada", position=0)],
        services=[
            Service(title="Websites", description="Fast ones", price="From $900", position=0),
            Service(title="Web apps", position=1),
        ],
        testimonials=[Testimonial(quote="Great work", author="Grace", position=0)],
        work=[
            Work(
                slug="shop",
                kind="client",
                title="Shop",
                summary="A shop",
                status="live",
                shipped_on=TODAY,
                logo="/shop.png",
                stack=["Python", "Postgres"],
                body="The **story**",
            ),
            Work(slug="next", kind="product", title="Next", summary="Soon", status="building"),
            Work(
                slug="secret",
                kind="client",
                title="Secret client",
                summary="Under NDA",
                status="live",
                shipped_on=TODAY,
                is_public=False,
            ),
        ],
        posts=[
            Post(slug="hello", title="Hello", summary="First", published_on=TODAY, tags=["intro"], body="Hi"),
            Post(slug="draft", title="Draft", summary="Not yet", body="Unfinished"),
            Post(
                slug="later",
                title="Later",
                summary="Scheduled",
                published_on=TODAY + timedelta(days=30),
                body="Wait",
            ),
        ],
        metrics=[
            Metric(slug="followers", label="Followers", position=0),
            Metric(slug="revenue", label="Revenue", prefix="$", is_public=False, position=1),
        ],
        metric_points=[
            MetricPoint(metric="followers", day=TODAY - timedelta(days=1), value=Decimal("90")),
            MetricPoint(metric="followers", day=TODAY, value=Decimal("120")),
            MetricPoint(metric="revenue", day=TODAY, value=Decimal("4300.50")),
        ],
        goals=[
            Goal(year=YEAR, title="Finish client work", target=Decimal(6), tracks="clients", position=0),
            Goal(
                year=YEAR,
                title="Followers",
                target=Decimal(500),
                tracks="metric",
                metric="followers",
                position=1,
            ),
            Goal(year=YEAR, title="Private goal", target=Decimal(10), is_public=False, position=2),
        ],
        log_entries=[
            LogEntry(day=TODAY, title="Gave a talk", url="/writing/hello"),
            LogEntry(day=TODAY, title="Private note", is_public=False),
        ],
    )


@pytest.fixture
def empty_database(_schema: None) -> None:
    with db.transaction() as connection:
        _empty(connection)


@pytest.fixture
def database(empty_database: None, content: Content) -> Content:
    """A database holding exactly `content`."""
    with db.transaction() as connection:
        sync.apply(connection, sync.plan(connection, content))
    return content


class Api:
    """The API as the website's server calls it."""

    def __init__(self, client: TestClient, token: str = "") -> None:
        self.client = client
        self.headers = {"x-api-key": SECRET, "x-visitor-address": "203.0.113.7", "x-visitor-agent": "Test"}
        if token:
            self.headers["authorization"] = f"Bearer {token}"

    def __call__(self, method: str, path: str, *, visitor: str = "", **kwargs: Any) -> Any:
        headers = {**self.headers, **({"x-visitor-address": visitor} if visitor else {})}
        return self.client.request(method, path, headers=headers, **kwargs)


@pytest.fixture(scope="session")
def client(_schema: None) -> TestClient:
    return TestClient(create_app(), raise_server_exceptions=False)


@pytest.fixture(scope="session")
def password_hash() -> str:
    return hash_password(PASSWORD)  # slow on purpose, so once is enough


@pytest.fixture
def api(client: TestClient, database: Content) -> Api:
    return Api(client)


@pytest.fixture
def admin(client: TestClient, database: Content, password_hash: str) -> Api:
    with db.transaction() as connection:
        connection.execute("insert into admin_account (password_hash) values (%s)", [password_hash])
        token, _ = open_session(connection, "Test")
    return Api(client, token)


def stored(query: str, *values: object) -> Any:
    """The first column of the first row, straight from the database."""
    with db.transaction() as connection:
        row = connection.execute(query, values).fetchone()
    assert row is not None
    return next(iter(row.values()))


def everything() -> Content:
    with db.transaction() as connection:
        found = store.load(connection, long=True)
    assert found is not None
    return found
