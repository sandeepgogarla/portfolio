"""Everything behind the sign-in. Each route needs the API secret and a live session."""

from datetime import date, datetime, timedelta
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Header, Query
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, Field, ValidationError

from .. import limits, logs, store
from ..db import transaction
from ..errors import ApiError, not_found
from ..models import Amount, Budget, Editable, GuestbookStatus, LeadStatus, LineBreaks, Profile
from ..security import (
    close_session,
    open_session,
    require_admin,
    require_api_secret,
    set_admin_password,
    verify_password,
    visitor_hash,
)

sign_in_router = APIRouter(prefix="/v1/admin", dependencies=[Depends(require_api_secret)], tags=["admin"])
router = APIRouter(
    prefix="/v1/admin", dependencies=[Depends(require_api_secret), Depends(require_admin)], tags=["admin"]
)

CollectionName = Literal[
    "links", "services", "testimonials", "work", "posts", "metrics", "goals", "log"
]  # fmt: skip


class Saved(BaseModel):
    id: int


class Done(BaseModel):
    done: Literal[True] = True


# ─── Signing in ──────────────────────────────────────────────────────────────────


class PasswordIn(BaseModel):
    password: Annotated[str, Field(min_length=1, max_length=1000)]


class NewPasswordIn(PasswordIn):
    new_password: Annotated[str, Field(min_length=1, max_length=1000)]


class Session(BaseModel):
    token: str
    expires_at: datetime


def _check_password(password: str, address: str) -> None:
    who = visitor_hash(address, purpose="limit").hex()
    message = "Too many attempts. Try again in 15 minutes."
    quarter = timedelta(minutes=15)
    limits.allow(f"signin:{who}", limit=6, per=quarter, message=message)
    # A second, wider limit stops guessing spread over many addresses.
    limits.allow("signin:everyone", limit=100, per=quarter, message=message)

    with transaction() as conn:
        account = conn.execute("select password_hash from admin_account").fetchone()
    if account is None:
        raise ApiError(409, "NO_PASSWORD_YET", "Set an admin password first: run `npm run password`.")
    if not verify_password(password, account["password_hash"]):
        logs.warn("admin.sign_in_failed", visitor=who[:12])
        raise ApiError(
            401,
            "WRONG_PASSWORD",
            "That password is not right.",
            fields={"password": "That password is not right."},
        )
    # Only wrong guesses should add up.
    with transaction() as conn:
        conn.execute("delete from rate_limits where bucket = %s", [f"signin:{who}"])


@sign_in_router.post("/session", status_code=201)
def sign_in(
    body: PasswordIn,
    address: Annotated[str, Header(alias="x-visitor-address")] = "",
    agent: Annotated[str, Header(alias="x-visitor-agent")] = "",
) -> Session:
    _check_password(body.password, address)
    with transaction() as conn:
        token, expires_at = open_session(conn, agent)
    logs.info("admin.signed_in")
    return Session(token=token, expires_at=expires_at)


@router.get("/session")
def check_session() -> Done:
    return Done()


@router.delete("/session")
def sign_out(token: Annotated[str, Depends(require_admin)]) -> Done:
    with transaction() as conn:
        close_session(conn, token)
    logs.info("admin.signed_out")
    return Done()


@router.put("/password")
def change_password(
    body: NewPasswordIn, address: Annotated[str, Header(alias="x-visitor-address")] = ""
) -> Done:
    _check_password(body.password, address)
    with transaction() as conn:
        set_admin_password(conn, body.new_password)
    logs.info("admin.password_changed")
    return Done()


# ─── Overview ────────────────────────────────────────────────────────────────────


class MetricNow(BaseModel):
    id: int
    slug: str
    label: str
    prefix: str
    suffix: str
    day: date | None
    value: float | None


class Overview(BaseModel):
    new_leads: int
    pending_guestbook: int
    metrics: list[MetricNow]


@router.get("/overview")
def overview() -> Overview:
    with transaction() as conn:
        waiting = conn.execute(
            """
            select (select count(*) from leads where status = 'new') as new_leads,
                   (select count(*) from guestbook_entries where status = 'pending') as pending_guestbook
            """
        ).fetchone()
        metrics = conn.execute(
            """
            select m.id, m.slug, m.label, m.prefix, m.suffix, p.day, p.value
            from metrics m
            left join lateral (
              select day, value from metric_points where metric = m.slug order by day desc limit 1
            ) p on true
            order by m.position, m.id
            """
        ).fetchall()
    return Overview(**(waiting or {}), metrics=[MetricNow(**row) for row in metrics])


# ─── Enquiries and guestbook ─────────────────────────────────────────────────────


class Lead(BaseModel):
    id: int
    name: str
    email: str
    need: str
    budget: Budget
    message: str
    came_from: str
    status: LeadStatus
    notes: str
    notified_at: datetime | None
    created_at: datetime


class LeadPatch(BaseModel):
    status: LeadStatus
    notes: Annotated[str, Field(max_length=5_000), LineBreaks] = ""


class Signature(BaseModel):
    id: int
    name: str
    message: str
    status: GuestbookStatus
    created_at: datetime


class SignaturePatch(BaseModel):
    status: GuestbookStatus


@router.get("/leads")
def list_leads(
    status: LeadStatus | None = None,
    before: Annotated[int | None, Query(description="Only enquiries older than this ID")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[Lead]:
    with transaction() as conn:
        rows = conn.execute(
            """
            select id, name, email, need, budget, message, came_from, status, notes, notified_at, created_at
            from leads
            where (%(status)s::text is null or status = %(status)s)
              and (%(before)s::bigint is null or id < %(before)s)
            order by id desc limit %(limit)s
            """,
            {"status": status, "before": before, "limit": limit},
        ).fetchall()
    return [Lead(**row) for row in rows]


@router.patch("/leads/{lead_id}")
def update_lead(lead_id: int, patch: LeadPatch) -> Done:
    with transaction() as conn:
        found = conn.execute(
            "update leads set status = %s, notes = %s where id = %s", [patch.status, patch.notes, lead_id]
        ).rowcount
    if not found:
        raise not_found("This enquiry")
    logs.info("lead.updated", lead_id=lead_id, status=patch.status)
    return Done()


@router.delete("/leads/{lead_id}")
def delete_lead(lead_id: int) -> Done:
    with transaction() as conn:
        found = conn.execute("delete from leads where id = %s", [lead_id]).rowcount
    if not found:
        raise not_found("This enquiry")
    logs.info("lead.deleted", lead_id=lead_id)
    return Done()


@router.get("/guestbook")
def list_signatures(status: GuestbookStatus | None = None) -> list[Signature]:
    with transaction() as conn:
        rows = conn.execute(
            """
            select id, name, message, status, created_at from guestbook_entries
            where %(status)s::text is null or status = %(status)s
            order by created_at desc, id desc limit 200
            """,
            {"status": status},
        ).fetchall()
    return [Signature(**row) for row in rows]


@router.patch("/guestbook/{entry_id}")
def moderate_signature(entry_id: int, patch: SignaturePatch) -> Done:
    with transaction() as conn:
        found = conn.execute(
            "update guestbook_entries set status = %s where id = %s", [patch.status, entry_id]
        ).rowcount
    if not found:
        raise not_found("This message")
    logs.info("guestbook.moderated", entry_id=entry_id, status=patch.status)
    return Done()


@router.delete("/guestbook/{entry_id}")
def delete_signature(entry_id: int) -> Done:
    with transaction() as conn:
        found = conn.execute("delete from guestbook_entries where id = %s", [entry_id]).rowcount
    if not found:
        raise not_found("This message")
    logs.info("guestbook.deleted", entry_id=entry_id)
    return Done()


# ─── Your profile ────────────────────────────────────────────────────────────────


@router.get("/profile")
def read_profile() -> Profile:
    with transaction() as conn:
        row = store.get_row(conn, store.PROFILE, 1)
    if row is None:
        raise not_found("Your profile")
    return Profile.model_construct(**{name: row[name] for name in Profile.model_fields})


@router.put("/profile")
def write_profile(profile: Profile) -> Done:
    with transaction() as conn:
        store.upsert(conn, store.PROFILE, profile)
    logs.info("admin.saved", collection="profile")
    return Done()


# ─── Numbers over time ───────────────────────────────────────────────────────────


class PointIn(BaseModel):
    value: Amount


class PointOut(BaseModel):
    day: date
    value: float


def _metric_slug(metric_id: int) -> str:
    with transaction() as conn:
        row = conn.execute("select slug from metrics where id = %s", [metric_id]).fetchone()
    if row is None:
        raise not_found("This number")
    return str(row["slug"])


@router.get("/metrics/{metric_id}/points")
def list_points(metric_id: int) -> list[PointOut]:
    slug = _metric_slug(metric_id)
    with transaction() as conn:
        rows = conn.execute(
            "select day, value from metric_points where metric = %s order by day desc limit 1000", [slug]
        ).fetchall()
    return [PointOut(**row) for row in rows]


@router.put("/metrics/{metric_id}/points/{day}")
def write_point(metric_id: int, day: date, point: PointIn) -> Done:
    """Set the number for a day. Setting it again replaces it."""
    slug = _metric_slug(metric_id)
    with transaction() as conn:
        conn.execute(
            "insert into metric_points (metric, day, value) values (%s, %s, %s) "
            "on conflict (metric, day) do update set value = excluded.value",
            [slug, day, point.value],
        )
    logs.info("admin.saved", collection="metric_points", metric=slug, day=day)
    return Done()


@router.delete("/metrics/{metric_id}/points/{day}")
def delete_point(metric_id: int, day: date) -> Done:
    slug = _metric_slug(metric_id)
    with transaction() as conn:
        found = conn.execute("delete from metric_points where metric = %s and day = %s", [slug, day]).rowcount
    if not found:
        raise not_found("This number")
    logs.info("admin.deleted", collection="metric_points", metric=slug, day=day)
    return Done()


# ─── Every other collection ──────────────────────────────────────────────────────


def _parse(collection: store.Collection, body: dict[str, Any]) -> Editable:
    try:
        return collection.model.model_validate(body)
    except ValidationError as exc:
        raise RequestValidationError(exc.errors()) from exc


@router.get("/{name}")
def list_items(name: CollectionName) -> list[dict[str, Any]]:
    with transaction() as conn:
        rows = store.list_rows(conn, store.COLLECTIONS[name])
    return list(jsonable_encoder(rows))


@router.get("/{name}/{item_id}")
def read_item(name: CollectionName, item_id: int) -> dict[str, Any]:
    with transaction() as conn:
        row = store.get_row(conn, store.COLLECTIONS[name], item_id)
    if row is None:
        raise not_found("This item")
    return dict(jsonable_encoder(row))


@router.post("/{name}", status_code=201)
def create_item(name: CollectionName, body: dict[str, Any]) -> Saved:
    collection = store.COLLECTIONS[name]
    item = _parse(collection, body)
    with transaction() as conn:
        item_id = store.insert(conn, collection, item)
    logs.info("admin.created", collection=name, item_id=item_id)
    return Saved(id=item_id)


@router.put("/{name}/{item_id}")
def replace_item(name: CollectionName, item_id: int, body: dict[str, Any]) -> Saved:
    collection = store.COLLECTIONS[name]
    item = _parse(collection, body)
    with transaction() as conn:
        found = store.update(conn, collection, item_id, item)
    if not found:
        raise not_found("This item")
    logs.info("admin.saved", collection=name, item_id=item_id)
    return Saved(id=item_id)


@router.delete("/{name}/{item_id}")
def delete_item(name: CollectionName, item_id: int) -> Done:
    with transaction() as conn:
        found = store.delete(conn, store.COLLECTIONS[name], item_id)
    if not found:
        raise not_found("This item")
    logs.info("admin.deleted", collection=name, item_id=item_id)
    return Done()
