"""Applies the SQL files in migrations/, in order, each exactly once."""

import hashlib
from pathlib import Path

from .db import Connection

FOLDER = Path(__file__).resolve().parents[1] / "migrations"


class MigrationChanged(Exception):
    pass


def run(conn: Connection) -> list[str]:
    """Apply what is missing, inside the caller's transaction, so it is all or nothing."""
    # Held until commit. Two people running this at once take turns instead of colliding.
    conn.execute("select pg_advisory_xact_lock(hashtext('portfolio-migrations'))")
    conn.execute(
        """
        create table if not exists schema_migrations (
          version    text primary key,
          checksum   text not null,
          applied_at timestamptz not null default now()
        );
        alter table schema_migrations enable row level security;
        """
    )
    applied = {
        row["version"]: row["checksum"]
        for row in conn.execute("select version, checksum from schema_migrations")
    }
    new: list[str] = []
    for file in sorted(FOLDER.glob("*.sql")):
        script = file.read_text(encoding="utf-8")
        checksum = hashlib.sha256(script.replace("\r\n", "\n").encode()).hexdigest()
        if file.stem in applied:
            if applied[file.stem] != checksum:
                raise MigrationChanged(
                    f"{file.name} was edited after it had been applied. Put it back, and write the change "
                    "as a new file with the next number."
                )
            continue
        conn.execute(script.encode())
        conn.execute(
            "insert into schema_migrations (version, checksum) values (%s, %s)", [file.stem, checksum]
        )
        new.append(file.stem)
    return new
