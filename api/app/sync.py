"""Makes the database match content/, without quietly undoing what you changed in the admin."""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any, Literal

from . import store
from .content_files import in_order
from .db import Connection
from .models import Content, Editable
from .store import COLLECTIONS, POINTS, PROFILE, Collection


@dataclass(frozen=True)
class Part:
    """One table and the attribute of Content that fills it."""

    label: str
    collection: Collection
    attribute: str
    ranked: bool = False  # the order in the file is the order on the site


# Parents before children, so foreign keys hold while inserting. Deleting goes the other way.
PARTS = (
    Part("profile", PROFILE, "profile"),
    Part("links", COLLECTIONS["links"], "links", ranked=True),
    Part("services", COLLECTIONS["services"], "services", ranked=True),
    Part("testimonials", COLLECTIONS["testimonials"], "testimonials", ranked=True),
    Part("work", COLLECTIONS["work"], "work"),
    Part("writing", COLLECTIONS["posts"], "posts"),
    Part("growth", COLLECTIONS["metrics"], "metrics", ranked=True),
    Part("growth", POINTS, "metric_points"),
    Part("goals", COLLECTIONS["goals"], "goals", ranked=True),
    Part("log", COLLECTIONS["log"], "log_entries"),
)

Key = tuple[Any, ...]


@dataclass(frozen=True)
class Change:
    kind: Literal["add", "change", "remove"]
    part: Part
    key: Key
    item: Editable | None = None
    fields: tuple[str, ...] = ()
    # True when you touched the row in the admin after the last push, so this change would undo that.
    undoes_admin: bool = False

    def __str__(self) -> str:
        name = " ".join(str(part) for part in self.key)
        short = name if len(name) <= 70 else f"{name[:67]}..."
        return f"{self.part.label}: {short}" if short else self.part.label


def _key(part: Part, item: Editable) -> Key:
    return tuple(getattr(item, column) for column in part.collection.key)


def _by_key(part: Part, items: list[Any]) -> dict[Key, Editable]:
    # Positions are compared by rank: 0, 5, 9 in the database and 0, 1, 2 in a file mean the same order.
    return {_key(part, item): item for item in (in_order(items) if part.ranked else items)}


def plan(conn: Connection, content: Content) -> list[Change]:
    """What a push would do. Changes nothing."""
    last = conn.execute("select pushed_at from content_sync").fetchone()

    changes: list[Change] = []
    for part in PARTS:
        items = getattr(content, part.attribute)
        wanted = _by_key(part, items if isinstance(items, list) else [items])
        rows = store.rows_with_times(conn, part.collection)
        current = _by_key(part, [item for item, _ in rows])
        touched = {
            _key(part, item) for item, updated_at in rows if last is None or updated_at > last["pushed_at"]
        }

        for key, old in current.items():
            new = wanted.get(key)
            if new is None:
                changes.append(Change("remove", part, key, undoes_admin=key in touched))
                continue
            before, after = old.model_dump(), new.model_dump()
            fields = tuple(c for c in part.collection.columns if before[c] != after[c])
            if fields:
                changes.append(Change("change", part, key, new, fields, undoes_admin=key in touched))
        changes += [Change("add", part, key, item) for key, item in wanted.items() if key not in current]
    return changes


def apply(conn: Connection, changes: Sequence[Change]) -> None:
    """Carry out a plan. The caller's transaction makes it all or nothing."""
    conn.execute("set constraints all deferred")
    for change in reversed(changes):
        if change.item is None:
            key = dict(zip(change.part.collection.key, change.key, strict=True))
            store.delete_by_key(conn, change.part.collection, key)
    for change in changes:
        if change.item is not None:
            store.upsert(conn, change.part.collection, change.item)
    conn.execute(
        "insert into content_sync (pushed_at) values (now()) "
        "on conflict (id) do update set pushed_at = excluded.pushed_at"
    )
