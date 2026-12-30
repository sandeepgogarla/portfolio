"""Work that nobody is waiting for."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from .. import logs, notify
from ..db import transaction
from ..security import require_api_secret

router = APIRouter(prefix="/v1/jobs", dependencies=[Depends(require_api_secret)], tags=["jobs"])


class Sent(BaseModel):
    emails: int


class Tidied(BaseModel):
    emails: int
    sessions: int
    rate_limits: int
    views: int


@router.post("/emails")
def send_emails() -> Sent:
    return Sent(emails=notify.send_pending())


@router.post("/daily")
def daily() -> Tidied:
    """Retry unsent emails and delete what has expired.

    Running this once a day has a second purpose: Supabase pauses free projects that go a week without a
    query, and this is the query.
    """
    emails = notify.send_pending(limit=50)
    with transaction() as conn:
        result = Tidied(
            emails=emails,
            sessions=conn.execute(
                "delete from admin_sessions "
                "where expires_at < now() or last_seen_at < now() - interval '7 days'"
            ).rowcount,
            rate_limits=conn.execute(
                "delete from rate_limits where window_start < now() - interval '1 day'"
            ).rowcount,
            views=conn.execute("delete from post_views where day < current_date - 2").rowcount,
        )
    logs.info("daily.finished", **result.model_dump())
    return result
