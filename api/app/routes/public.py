"""What the website reads, and what visitors send through it."""

from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Header

from .. import limits, logs, publish, store
from ..db import Connection, transaction
from ..errors import not_configured, not_found
from ..models import (
    Content,
    GuestbookEntry,
    GuestbookIn,
    LeadIn,
    PostDetail,
    Received,
    Site,
    Snapshot,
    Views,
    WorkDetail,
    YearReport,
)
from ..security import require_api_secret, visitor_hash

router = APIRouter(prefix="/v1", dependencies=[Depends(require_api_secret)], tags=["site"])

# The website's server passes these on. They are believed only because the API secret is checked first.
VisitorAddress = Annotated[str, Header(alias="x-visitor-address")]
VisitorAgent = Annotated[str, Header(alias="x-visitor-agent")]


def _content(conn: Connection, *, long: bool = False) -> Content:
    content = store.load(conn, long=long)
    if content is None:
        raise not_configured("The database is empty. Run `npm run content`.")
    return content


def _approved_messages(conn: Connection) -> list[GuestbookEntry]:
    rows = conn.execute(
        """
        select id, name, message, created_at::date as day from guestbook_entries
        where status = 'approved' order by created_at desc, id desc limit 200
        """
    ).fetchall()
    return [GuestbookEntry(**row) for row in rows]


@router.get("/site")
def read_site() -> Site:
    with transaction() as conn:
        content = _content(conn)
    return publish.site(content, publish.today_in(content.profile.timezone))


@router.get("/snapshot")
def read_snapshot() -> Snapshot:
    """The whole site in one answer. The next build starts from it."""
    with transaction() as conn:
        content = _content(conn, long=True)
        guestbook = _approved_messages(conn)
    whole = publish.snapshot(content, publish.today_in(content.profile.timezone))
    return whole.model_copy(update={"guestbook": guestbook})


@router.get("/years/{year}")
def read_year(year: int) -> YearReport:
    with transaction() as conn:
        content = _content(conn)
    report = publish.year_report(content, year, publish.today_in(content.profile.timezone))
    if report is None:
        raise not_found("This year")
    return report


@router.get("/work/{slug}")
def read_work(slug: str) -> WorkDetail:
    with transaction() as conn:
        row = conn.execute("select * from work where slug = %s and is_public", [slug]).fetchone()
    if row is None:
        raise not_found("This piece of work")
    return WorkDetail.model_validate(row)


@router.get("/posts/{slug}")
def read_post(slug: str) -> PostDetail:
    with transaction() as conn:
        row = conn.execute(
            """
            select posts.* from posts, profile
            where slug = %s and published_on <= (now() at time zone profile.timezone)::date
            """,
            [slug],
        ).fetchone()
    if row is None:
        raise not_found("This post")
    return PostDetail.model_validate(row)


@router.post("/posts/{slug}/views")
def count_view(slug: str, address: VisitorAddress = "", agent: VisitorAgent = "") -> Views:
    """Count one visitor once a day. Calling this again changes nothing."""
    visitor = visitor_hash(address, agent, purpose="view")
    limits.allow(
        f"views:{visitor_hash(address, purpose='limit').hex()}",
        limit=60,
        per=timedelta(minutes=1),
        message="That is a lot of pages. Slow down a little.",
    )
    with transaction() as conn:
        row = conn.execute(
            """
            with post as (
              select posts.id from posts, profile
              where slug = %(slug)s and published_on <= (now() at time zone profile.timezone)::date
            ), counted as (
              insert into post_views (post_id, day, visitor)
              select id, current_date, %(visitor)s from post
              on conflict do nothing
              returning post_id
            )
            update posts set view_count = view_count + (select count(*) from counted)
            where id = (select id from post)
            returning view_count
            """,
            {"slug": slug, "visitor": visitor},
        ).fetchone()
    if row is None:
        raise not_found("This post")
    return Views(view_count=row["view_count"])


@router.get("/guestbook")
def read_guestbook() -> list[GuestbookEntry]:
    with transaction() as conn:
        return _approved_messages(conn)


@router.post("/guestbook", status_code=201)
def sign_guestbook(entry: GuestbookIn, address: VisitorAddress = "") -> Received:
    """Store a message for approval. Sending the same form twice stores it once."""
    limits.allow(
        f"guestbook:{visitor_hash(address, purpose='limit').hex()}",
        limit=3,
        per=timedelta(hours=1),
        message="You have already signed a few times. Try again in an hour.",
    )
    with transaction() as conn:
        stored = conn.execute(
            "insert into guestbook_entries (request_id, name, message) "
            "values (%(request_id)s, %(name)s, %(message)s) on conflict (request_id) do nothing returning id",
            entry.model_dump(),
        ).fetchone()
    if stored:
        logs.info("guestbook.signed", entry_id=stored["id"])
    return Received()


@router.post("/leads", status_code=201)
def receive_lead(lead: LeadIn, address: VisitorAddress = "") -> Received:
    """Save an enquiry. Emailing you about it is a separate step that cannot lose it."""
    limits.allow(
        f"leads:{visitor_hash(address, purpose='limit').hex()}",
        limit=5,
        per=timedelta(hours=1),
        message="You have sent several messages already. Try again in an hour, or send an email.",
    )
    with transaction() as conn:
        stored = conn.execute(
            """
            insert into leads (request_id, name, email, need, budget, message, came_from)
            values (%(request_id)s, %(name)s, %(email)s, %(need)s, %(budget)s, %(message)s, %(came_from)s)
            on conflict (request_id) do nothing returning id
            """,
            lead.model_dump(),
        ).fetchone()
    if stored:
        logs.info("lead.received", lead_id=stored["id"], budget=lead.budget)
    return Received()
