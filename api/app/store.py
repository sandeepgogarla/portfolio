"""SQL for everything you can edit.

Table and column names come from the models and the registry below, never from a request, and are quoted
by psycopg. Values always travel as parameters.
"""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from psycopg import sql

from .db import Connection
from .models import (
    Content,
    Editable,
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

Row = dict[str, Any]


@dataclass(frozen=True)
class Collection:
    table: str
    model: type[Editable]
    key: tuple[str, ...]  # what identifies an item in content/, where there are no IDs
    order: str
    long: tuple[str, ...] = ()  # columns too big to send in a list

    @property
    def columns(self) -> tuple[str, ...]:
        return tuple(self.model.model_fields)


PROFILE = Collection("profile", Profile, (), "id")
POINTS = Collection("metric_points", MetricPoint, ("metric", "day"), "metric, day desc")

# The collections the admin can list, create, change and delete. The names are the URL segments.
COLLECTIONS: dict[str, Collection] = {
    "links": Collection("links", Link, ("label",), "position, id"),
    "services": Collection("services", Service, ("title",), "position, id"),
    "testimonials": Collection("testimonials", Testimonial, ("quote",), "position, id"),
    "work": Collection("work", Work, ("slug",), "position, shipped_on desc nulls first, id desc", ("body",)),
    "posts": Collection("posts", Post, ("slug",), "published_on desc nulls first, id desc", ("body",)),
    "metrics": Collection("metrics", Metric, ("slug",), "position, id"),
    "goals": Collection("goals", Goal, ("year", "title"), "year desc, position, id"),
    "log": Collection("log_entries", LogEntry, ("day", "title"), "day desc, id desc"),
}

MAX_LISTED = 1000


def _names(columns: Sequence[str]) -> sql.Composed:
    return sql.SQL(", ").join(sql.Identifier(c) for c in columns)


def _placeholders(columns: Sequence[str]) -> sql.Composed:
    return sql.SQL(", ").join(sql.Placeholder(c) for c in columns)


def list_rows(conn: Connection, collection: Collection) -> list[Row]:
    columns = ["id", *(c for c in collection.columns if c not in collection.long), "updated_at"]
    query = sql.SQL("select {columns} from {table} order by {order} limit {limit}").format(
        columns=_names(columns),
        table=sql.Identifier(collection.table),
        order=sql.SQL(collection.order),
        limit=sql.Literal(MAX_LISTED),
    )
    return conn.execute(query).fetchall()


def get_row(conn: Connection, collection: Collection, row_id: int) -> Row | None:
    query = sql.SQL("select {columns} from {table} where id = %s").format(
        columns=_names(["id", *collection.columns, "updated_at"]), table=sql.Identifier(collection.table)
    )
    return conn.execute(query, [row_id]).fetchone()


def insert(conn: Connection, collection: Collection, item: Editable) -> int:
    query = sql.SQL("insert into {table} ({columns}) values ({values}) returning id").format(
        table=sql.Identifier(collection.table),
        columns=_names(collection.columns),
        values=_placeholders(collection.columns),
    )
    row = conn.execute(query, item.model_dump()).fetchone()
    assert row is not None  # noqa: S101 - "returning" always yields the inserted row
    return int(row["id"])


def update(conn: Connection, collection: Collection, row_id: int, item: Editable) -> bool:
    query = sql.SQL("update {table} set ({columns}) = row({values}) where id = %(id)s").format(
        table=sql.Identifier(collection.table),
        columns=_names(collection.columns),
        values=_placeholders(collection.columns),
    )
    return conn.execute(query, {**item.model_dump(), "id": row_id}).rowcount == 1


def delete(conn: Connection, collection: Collection, row_id: int) -> bool:
    query = sql.SQL("delete from {table} where id = %s").format(table=sql.Identifier(collection.table))
    return conn.execute(query, [row_id]).rowcount == 1


def upsert(conn: Connection, collection: Collection, item: Editable) -> None:
    """Insert, or replace the row with the same key. IDs and view counts survive."""
    key = collection.key or ("id",)
    changes = [c for c in collection.columns if c not in key]
    query = sql.SQL(
        "insert into {table} ({columns}) values ({values}) on conflict ({key}) do update set {changes}"
    ).format(
        table=sql.Identifier(collection.table),
        columns=_names(collection.columns),
        values=_placeholders(collection.columns),
        key=_names(key),
        changes=sql.SQL(", ").join(
            sql.SQL("{c} = excluded.{c}").format(c=sql.Identifier(c)) for c in changes
        ),
    )
    conn.execute(query, item.model_dump())


def delete_by_key(conn: Connection, collection: Collection, key: Mapping[str, Any]) -> None:
    where = sql.SQL(" and ").join(
        sql.SQL("{} = {}").format(sql.Identifier(c), sql.Placeholder(c)) for c in collection.key
    )
    query = sql.SQL("delete from {table} where {where}").format(
        table=sql.Identifier(collection.table), where=where
    )
    conn.execute(query, key)


def rows_with_times(conn: Connection, collection: Collection) -> list[tuple[Any, datetime]]:
    """Every item, with the moment it was last edited."""
    query = sql.SQL("select {columns}, updated_at from {table} order by {order}").format(
        columns=_names(collection.columns),
        table=sql.Identifier(collection.table),
        order=sql.SQL(collection.order),
    )
    found: list[tuple[Any, datetime]] = []
    for row in conn.execute(query):
        updated_at = row.pop("updated_at")
        found.append((collection.model.model_construct(**row), updated_at))
    return found


def _load(conn: Connection, collection: Collection, *, long: bool) -> list[Any]:
    columns = [c for c in collection.columns if long or c not in collection.long]
    query = sql.SQL("select {columns} from {table} order by {order}").format(
        columns=_names(columns), table=sql.Identifier(collection.table), order=sql.SQL(collection.order)
    )
    # The database already guarantees these rows, so they are not validated a second time.
    return [collection.model.model_construct(**row) for row in conn.execute(query)]


def load(conn: Connection, *, long: bool = False) -> Content | None:
    """Everything you have written, or None if nothing has been pushed yet."""
    profile = _load(conn, PROFILE, long=True)
    if not profile:
        return None
    views = conn.execute("select slug, view_count from posts where view_count > 0")
    return Content.model_construct(
        profile=profile[0],
        links=_load(conn, COLLECTIONS["links"], long=long),
        services=_load(conn, COLLECTIONS["services"], long=long),
        testimonials=_load(conn, COLLECTIONS["testimonials"], long=long),
        work=_load(conn, COLLECTIONS["work"], long=long),
        posts=_load(conn, COLLECTIONS["posts"], long=long),
        metrics=_load(conn, COLLECTIONS["metrics"], long=long),
        metric_points=_load(conn, POINTS, long=long),
        goals=_load(conn, COLLECTIONS["goals"], long=long),
        log_entries=_load(conn, COLLECTIONS["log"], long=long),
        views={row["slug"]: row["view_count"] for row in views},
    )
