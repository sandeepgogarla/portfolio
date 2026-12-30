"""Emails you about new enquiries.

The leads table doubles as the outbox: a lead is saved first, and `notified_at` stays empty until the email
has really gone out. Whatever fails is picked up by the next call, or by the daily job.
"""

import httpx2

from . import logs
from .config import get_settings
from .db import transaction
from .store import Row

MAX_ATTEMPTS = 8
BUDGETS = {
    "": "Not given",
    "under-1k": "Under $1k",
    "1k-5k": "$1k to $5k",
    "5k-15k": "$5k to $15k",
    "over-15k": "Over $15k",
}


def _claim(limit: int) -> list[Row]:
    """Reserve unsent leads for two minutes, so two runs at once never email the same one."""
    with transaction() as conn:
        return conn.execute(
            """
            update leads set notify_tried_at = now(), notify_attempts = notify_attempts + 1
            where id in (
              select id from leads
              where notified_at is null and notify_attempts < %s and status <> 'spam'
                and (notify_tried_at is null or notify_tried_at < now() - interval '2 minutes')
              order by id limit %s
              for update skip locked
            )
            returning id, name, email, need, budget, message, came_from
            """,
            [MAX_ATTEMPTS, limit],
        ).fetchall()


def _send(client: httpx2.Client, lead: Row) -> None:
    settings = get_settings()
    lines = [
        lead["message"],
        "",
        "—",
        f"From: {lead['name']} <{lead['email']}>",
        f"Needs: {lead['need'] or 'Not given'}",
        f"Budget: {BUDGETS[lead['budget']]}",
    ]
    if lead["came_from"]:
        lines.append(f"Came from: {lead['came_from']}")
    lines += ["", f"Reply to this email to answer {lead['name']}, or open {settings.site_url}/admin/leads"]
    response = client.post(
        "https://api.resend.com/emails",
        headers={
            "Authorization": f"Bearer {settings.resend_api_key}",
            # Resend drops a repeat with the same key, so a retry after a lost response is safe.
            "Idempotency-Key": f"lead-{lead['id']}",
        },
        json={
            "from": settings.lead_email_from,
            "to": [settings.lead_email_to],
            "reply_to": lead["email"],
            "subject": f"New enquiry from {' '.join(lead['name'].split())}",
            "text": "\n".join(lines),
        },
    )
    response.raise_for_status()


def send_pending(limit: int = 10) -> int:
    """Email every unsent enquiry. Safe to call at any time, any number of times."""
    if not get_settings().can_email:
        return 0
    sent = 0
    leads = _claim(limit)
    with httpx2.Client(timeout=5) as client:
        for lead in leads:
            try:
                _send(client, lead)
            except httpx2.HTTPError as exc:
                status = exc.response.status_code if isinstance(exc, httpx2.HTTPStatusError) else None
                logs.error("lead.email_failed", exc, lead_id=lead["id"], remote_status=status)
                continue
            with transaction() as conn:
                conn.execute("update leads set notified_at = now() where id = %s", [lead["id"]])
            logs.info("lead.emailed", lead_id=lead["id"])
            sent += 1
    return sent
