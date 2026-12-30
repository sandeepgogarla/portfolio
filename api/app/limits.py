"""Rate limits, kept in Postgres because serverless instances do not share memory."""

from datetime import timedelta

from .db import transaction
from .errors import ApiError


def allow(bucket: str, *, limit: int, per: timedelta, message: str) -> None:
    """Count one attempt and refuse it if there have been too many.

    Runs in its own transaction so the attempt still counts when the request it guards fails.
    """
    seconds = int(per.total_seconds())
    with transaction() as conn:
        row = conn.execute(
            """
            insert into rate_limits (bucket, window_start)
            values (%(bucket)s, to_timestamp(floor(extract(epoch from now()) / %(seconds)s) * %(seconds)s))
            on conflict (bucket, window_start) do update set hits = rate_limits.hits + 1
            returning hits,
                      extract(epoch from window_start + make_interval(secs => %(seconds)s) - now()) as wait
            """,
            {"bucket": bucket, "seconds": seconds},
        ).fetchone()
    if row and row["hits"] > limit:
        raise ApiError(429, "TOO_MANY_REQUESTS", message, headers={"Retry-After": str(int(row["wait"]) + 1)})
