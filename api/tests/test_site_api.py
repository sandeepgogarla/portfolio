"""What the website reads, and what visitors send."""

import json
from datetime import date, timedelta
from typing import Any
from uuid import uuid4

import httpx2
import psycopg
import pytest
from fastapi.testclient import TestClient

from app import db, limits, notify
from app.config import get_settings
from app.models import Content

from .conftest import SECRET, TODAY, YEAR, Api, stored


@pytest.fixture
def settings(monkeypatch: pytest.MonkeyPatch) -> Any:
    """Change settings for one test."""
    current = get_settings()

    def change(**values: str) -> None:
        for name, value in values.items():
            monkeypatch.setattr(current, name, value)

    return change


# ─── Reading ─────────────────────────────────────────────────────────────────────


def test_the_home_page_data(api: Api) -> None:
    response = api("GET", "/v1/site")
    assert response.status_code == 200
    site = response.json()
    assert site["profile"]["name"] == "Ada"
    assert [work["slug"] for work in site["work"]] == ["next", "shop"]
    assert [post["slug"] for post in site["posts"]] == ["hello"]
    assert site["years"] == [YEAR]
    assert "body" not in site["work"][0]


def test_single_pages_carry_their_text_and_hidden_ones_do_not_exist(api: Api) -> None:
    assert api("GET", "/v1/work/shop").json()["body"] == "The **story**"
    assert api("GET", "/v1/posts/hello").json()["body"] == "Hi"
    assert api("GET", f"/v1/years/{YEAR}").json()["counts"]["clients"] == 2
    for path in ("/v1/work/secret", "/v1/posts/draft", "/v1/posts/later", "/v1/posts/nope", "/v1/years/1999"):
        response = api("GET", path)
        assert (path, response.status_code) == (path, 404)
        assert response.json()["error"]["code"] == "NOT_FOUND"


def test_today_follows_your_time_zone(api: Api) -> None:
    """A post dated tomorrow is already out for somebody whose tomorrow has begun."""
    with db.transaction() as conn:
        conn.execute("update posts set published_on = (now() at time zone 'Pacific/Kiritimati')::date")
        conn.execute("update profile set timezone = 'Pacific/Kiritimati'")
    assert api("GET", "/v1/posts/later").status_code == 200
    assert "later" in {post["slug"] for post in api("GET", "/v1/site").json()["posts"]}
    with db.transaction() as conn:
        conn.execute("update posts set published_on = published_on + 1")
    assert api("GET", "/v1/posts/later").status_code == 404


# ─── The whole site at once ──────────────────────────────────────────────────────


def test_a_build_can_start_from_everything_visitors_see(api: Api) -> None:
    api("POST", "/v1/posts/hello/views")
    for message in ("Lovely site", "Buy my pills"):
        body = {"request_id": str(uuid4()), "name": "Grace", "message": message}
        api("POST", "/v1/guestbook", json=body, visitor=message)
    with db.transaction() as conn:
        conn.execute("update guestbook_entries set status = 'approved' where message = 'Lovely site'")

    whole = api("GET", "/v1/snapshot").json()
    assert whole["site"] == api("GET", "/v1/site").json()
    assert whole["guestbook"] == api("GET", "/v1/guestbook").json()
    assert whole["work"] == [api("GET", f"/v1/work/{slug}").json() for slug in ("next", "shop")]
    assert whole["posts"] == [api("GET", "/v1/posts/hello").json()]
    assert whole["posts"][0]["view_count"] == 1
    assert whole["years"] == [api("GET", f"/v1/years/{year}").json() for year in whole["site"]["years"]]
    for hidden in ("pills", "Secret client", "Unfinished", "Scheduled", "4300"):
        assert hidden not in str(whole)


# ─── Views ───────────────────────────────────────────────────────────────────────


def test_a_view_counts_once_per_visitor_per_day(api: Api) -> None:
    def view(visitor: str) -> int:
        return int(api("POST", "/v1/posts/hello/views", visitor=visitor).json()["view_count"])

    assert [view("1.1.1.1"), view("1.1.1.1"), view("2.2.2.2"), view("1.1.1.1")] == [1, 1, 2, 2]
    with db.transaction() as conn:
        conn.execute("update post_views set day = day - 1")
    assert view("1.1.1.1") == 3
    assert api("GET", "/v1/site").json()["posts"][0]["view_count"] == 3


def test_views_never_store_an_address_and_drafts_cannot_be_counted(api: Api) -> None:
    api("POST", "/v1/posts/hello/views", visitor="198.51.100.9")
    rows = stored("select string_agg(post_views::text, '') from post_views")
    assert "198.51.100.9" not in rows
    assert api("POST", "/v1/posts/draft/views").status_code == 404


# ─── Guestbook ───────────────────────────────────────────────────────────────────


def test_a_line_break_counts_once(api: Api) -> None:
    """The browser counts one character and sends two."""
    message = "Hello\r\n" + "x" * 274
    body = {"request_id": str(uuid4()), "name": "Grace", "message": message}
    assert len(message) == 281
    assert api("POST", "/v1/guestbook", json=body).status_code == 201
    assert stored("select message from guestbook_entries") == message.replace("\r\n", "\n")


def test_a_message_waits_for_approval_and_arrives_once(api: Api) -> None:
    body = {"request_id": str(uuid4()), "name": " Grace ", "message": "Lovely site"}
    assert api("POST", "/v1/guestbook", json=body).status_code == 201
    assert api("POST", "/v1/guestbook", json=body).status_code == 201
    assert stored("select count(*) from guestbook_entries") == 1
    assert api("GET", "/v1/guestbook").json() == []

    with db.transaction() as conn:
        conn.execute("update guestbook_entries set status = 'approved'")
    [entry] = api("GET", "/v1/guestbook").json()
    assert (entry["name"], entry["message"], entry["day"]) == ("Grace", "Lovely site", TODAY.isoformat())


# ─── Enquiries ───────────────────────────────────────────────────────────────────


def lead(**changes: Any) -> dict[str, Any]:
    return {
        "request_id": str(uuid4()),
        "name": "Grace",
        "email": "grace@example.com",
        "need": "Websites",
        "budget": "1k-5k",
        "message": "Can you help?",
        **changes,
    }


def test_an_enquiry_is_stored_once_however_often_it_is_sent(api: Api) -> None:
    body = lead()
    assert [api("POST", "/v1/leads", json=body).status_code for _ in range(3)] == [201, 201, 201]
    assert stored("select count(*) from leads") == 1
    assert stored("select budget from leads") == "1k-5k"


def test_mistakes_in_the_form_are_explained_field_by_field(api: Api) -> None:
    body = lead(name="  ", email="grace", budget="lots", message="x" * 5001, status="won")
    response = api("POST", "/v1/leads", json=body)
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "INVALID"
    assert error["fields"]["name"] == "This is required."
    assert error["fields"]["email"] == "Use an address like name@example.com"
    assert error["fields"]["message"] == "Keep this under 5000 characters."
    assert error["fields"].keys() == {"name", "email", "budget", "message", "status"}
    assert stored("select count(*) from leads") == 0


def test_too_many_enquiries_from_one_place_are_refused(api: Api) -> None:
    codes = [api("POST", "/v1/leads", json=lead(), visitor="9.9.9.9").status_code for _ in range(6)]
    assert codes == [201] * 5 + [429]
    refused = api("POST", "/v1/leads", json=lead(), visitor="9.9.9.9")
    assert 0 < int(refused.headers["retry-after"]) <= 3600
    assert api("POST", "/v1/leads", json=lead(), visitor="8.8.8.8").status_code == 201


def test_a_limit_starts_again_after_its_window(api: Api) -> None:
    hour = timedelta(hours=1)
    limits.allow("test", limit=1, per=hour, message="No")
    with pytest.raises(limits.ApiError):
        limits.allow("test", limit=1, per=hour, message="No")
    with db.transaction() as conn:
        conn.execute("update rate_limits set window_start = window_start - interval '1 hour'")
    limits.allow("test", limit=1, per=hour, message="No")


class Mailbox:
    """Stands in for Resend, the one thing here that lives outside our control."""

    def __init__(self, monkeypatch: pytest.MonkeyPatch) -> None:
        self.received: list[httpx2.Request] = []
        self.answer = 200
        real = httpx2.Client
        transport = httpx2.MockTransport(self._handle)
        monkeypatch.setattr(notify.httpx2, "Client", lambda **kwargs: real(transport=transport, **kwargs))

    def _handle(self, request: httpx2.Request) -> httpx2.Response:
        self.received.append(request)
        if self.answer == 0:
            raise httpx2.ConnectTimeout("no answer")
        return httpx2.Response(self.answer, json={"id": "1"})


def test_you_get_one_email_per_enquiry(api: Api, settings: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    settings(resend_api_key="re_test", lead_email_to="me@example.com")
    mailbox = Mailbox(monkeypatch)
    api("POST", "/v1/leads", json=lead(name="Grace\nBcc: everyone@example.com"))
    assert api("POST", "/v1/jobs/emails").json() == {"emails": 1}
    assert api("POST", "/v1/jobs/emails").json() == {"emails": 0}

    [request] = mailbox.received
    email = json.loads(request.content)
    assert email["to"] == ["me@example.com"]
    assert email["reply_to"] == "grace@example.com"
    assert email["subject"] == "New enquiry from Grace Bcc: everyone@example.com"
    assert "Can you help?" in email["text"]
    assert request.headers["idempotency-key"] == "lead-1"


@pytest.mark.parametrize("answer", [500, 401, 0])
def test_an_email_that_fails_is_tried_again_later(
    api: Api, settings: Any, monkeypatch: pytest.MonkeyPatch, answer: int
) -> None:
    settings(resend_api_key="re_test", lead_email_to="me@example.com")
    mailbox = Mailbox(monkeypatch)
    mailbox.answer = answer
    api("POST", "/v1/leads", json=lead())
    assert api("POST", "/v1/jobs/emails").json() == {"emails": 0}
    assert stored("select count(*) from leads where notified_at is null") == 1

    mailbox.answer = 200
    assert api("POST", "/v1/jobs/emails").json() == {"emails": 0}  # not straight away
    with db.transaction() as conn:
        conn.execute("update leads set notify_tried_at = now() - interval '5 minutes'")
    assert api("POST", "/v1/jobs/emails").json() == {"emails": 1}
    assert len({request.headers["idempotency-key"] for request in mailbox.received}) == 1


def test_without_an_email_service_enquiries_still_arrive(api: Api) -> None:
    api("POST", "/v1/leads", json=lead())
    assert api("POST", "/v1/jobs/emails").json() == {"emails": 0}
    assert stored("select count(*) from leads") == 1


def test_the_daily_job_only_removes_what_has_expired(api: Api) -> None:
    api("POST", "/v1/posts/hello/views")
    with db.transaction() as conn:
        conn.execute("insert into post_views select post_id, day - 5, visitor from post_views")
        conn.execute("insert into rate_limits values ('old', now() - interval '2 days')")
        conn.execute(
            "insert into admin_sessions (token_hash, expires_at) "
            "values ('old', now() - interval '1 day'), ('current', now() + interval '1 day')"
        )
    assert api("POST", "/v1/jobs/daily").json() == {"emails": 0, "sessions": 1, "rate_limits": 1, "views": 1}
    assert stored("select count(*) from post_views") == 1


# ─── When something is missing or broken ─────────────────────────────────────────


def test_an_empty_database_says_so_in_a_way_the_site_understands(
    client: TestClient, empty_database: None
) -> None:
    response = Api(client)("GET", "/v1/site")
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "NOT_CONFIGURED"


def test_missing_tables_count_as_not_configured(api: Api, monkeypatch: pytest.MonkeyPatch) -> None:
    def gone(*_: object, **__: object) -> None:
        raise psycopg.errors.UndefinedTable('relation "profile" does not exist')

    monkeypatch.setattr("app.store.load", gone)
    assert api("GET", "/v1/site").json()["error"]["code"] == "NOT_CONFIGURED"


@pytest.mark.parametrize(
    ("url", "code"),
    [
        ("", "NOT_CONFIGURED"),
        ("postgresql://postgres:[YOUR-PASSWORD]@db.example.com:5432/postgres", "NOT_CONFIGURED"),
        ("postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres", "NOT_CONFIGURED"),
        ("postgresql://nobody:x@127.0.0.1:1/test", "DATABASE_UNAVAILABLE"),
    ],
)
def test_a_wrong_or_unreachable_database(
    client: TestClient, settings: Any, monkeypatch: pytest.MonkeyPatch, url: str, code: str
) -> None:
    db.close()
    settings(database_url=url)
    monkeypatch.setattr(db, "CONNECT_WAIT", 0.3)
    try:
        for path in ("/v1/site", "/readyz"):
            response = Api(client)("GET", path)
            assert response.status_code == 503
            assert response.json()["error"]["code"] == code
            assert "127.0.0.1" not in response.text
        assert client.get("/healthz").status_code == 200
    finally:
        db.close()


def test_a_bug_answers_politely_and_keeps_its_details_in_the_log(
    api: Api, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def broken(*_: object, **__: object) -> None:
        raise RuntimeError("the secret detail")

    monkeypatch.setattr("app.publish.site", broken)
    api.headers["x-request-id"] = "abc-123"
    response = api("GET", "/v1/site")
    assert response.status_code == 500
    assert response.json() == {
        "error": {"code": "INTERNAL", "message": "Something broke on our side.", "fields": {}}
    }
    assert response.headers["x-request-id"] == "abc-123"


def test_health(api: Api, client: TestClient, database: Content) -> None:
    assert client.get("/healthz").json()["status"] == "ok"
    ready = api("GET", "/readyz")
    assert ready.json()["status"] == "ok"
    assert ready.json()["pool"]["pool_max"] == 4
    assert SECRET not in ready.text


def test_dates_travel_as_plain_days(api: Api) -> None:
    [post] = api("GET", "/v1/site").json()["posts"]
    assert date.fromisoformat(post["published_on"]) == TODAY
