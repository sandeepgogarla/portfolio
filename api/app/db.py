"""The connection pool, and the one way to open a transaction."""

from collections.abc import Iterator
from contextlib import contextmanager
from threading import Lock
from typing import Any

import psycopg
from psycopg.rows import DictRow, dict_row
from psycopg_pool import ConnectionPool

from .config import database_url_problem, get_settings, is_local
from .errors import not_configured

Connection = psycopg.Connection[DictRow]

CONNECT_WAIT = 6.0  # seconds a request waits for a connection before it gives up

_pool: ConnectionPool[Connection] | None = None
_lock = Lock()


def connect_options(url: str) -> dict[str, Any]:
    options: dict[str, Any] = {
        "row_factory": dict_row,
        "connect_timeout": 5,
        # Supabase's transaction pooler hands every transaction a different server connection, so a
        # prepared statement made in one would be missing in the next.
        "prepare_threshold": None,
        "application_name": "portfolio-api",
    }
    if not is_local(url) and "sslmode=" not in url:
        options["sslmode"] = "require"
    return options


def _get_pool() -> ConnectionPool[Connection]:
    global _pool
    if _pool is None:
        with _lock:
            if _pool is None:
                url = get_settings().database_url
                if problem := database_url_problem(url):
                    raise not_configured(problem)
                # Opened on first use rather than at startup, so a serverless instance that never
                # touches the database never holds a connection. Four is plenty for one instance: the
                # pooler in front of Postgres is what absorbs bursts.
                _pool = ConnectionPool(
                    url,
                    connection_class=psycopg.Connection[DictRow],
                    kwargs=connect_options(url),
                    min_size=0,
                    max_size=4,
                    timeout=CONNECT_WAIT,
                    max_idle=60,
                    # An idle serverless instance is frozen, and its sockets can die meanwhile.
                    check=ConnectionPool.check_connection,
                    open=True,
                )
    return _pool


@contextmanager
def transaction() -> Iterator[Connection]:
    """Commit when the block ends, roll back if it raises. Keep network calls out of the block."""
    with _get_pool().connection() as conn:
        conn.execute("set local statement_timeout = '8s'")
        yield conn


def pool_stats() -> dict[str, int]:
    return {} if _pool is None else _pool.get_stats()


def close() -> None:
    global _pool
    with _lock:
        if _pool is not None:
            _pool.close()
            _pool = None
