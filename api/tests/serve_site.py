"""The API for the browser tests in web/e2e: known content in a fresh database, and no emails.

Playwright starts this (see web/playwright.config.ts).
"""

import os
from pathlib import Path
from urllib.parse import urlsplit

import uvicorn

from app import content_files, db, migrate, sync
from app.config import Settings
from app.main import create_app
from app.security import set_admin_password

WEB = Path(__file__).parents[2] / "web"


def seed() -> None:
    assert "test" in urlsplit(os.environ["DATABASE_URL"]).path, (
        "Refusing to run: this would delete everything in the database"
    )
    content = content_files.read(WEB / "e2e" / "content", WEB / "public")
    with db.transaction() as conn:
        conn.execute("drop schema public cascade; create schema public;")
        migrate.run(conn)
        sync.apply(conn, sync.plan(conn, content))
        set_admin_password(conn, os.environ["ADMIN_PASSWORD"])


if __name__ == "__main__":
    Settings.model_config["env_file"] = None  # your own .env, with its email key, must not leak in here
    seed()
    uvicorn.run(create_app(), host="127.0.0.1", port=int(os.environ["PORT"]))
