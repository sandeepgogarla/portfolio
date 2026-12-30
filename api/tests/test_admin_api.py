"""Who gets in, and what they can do once they are."""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import create_app
from app.security import hash_password, open_session, verify_password

from .conftest import PASSWORD, TODAY, YEAR, Api, stored


def every_route() -> list[tuple[str, str]]:
    paths = create_app().openapi()["paths"]
    found = [(method.upper(), path) for path, methods in paths.items() for method in methods]
    assert len(found) > 25  # an empty list would make the tests below pass for the wrong reason
    return found


ADMIN_ROUTES = [
    (method, path)
    for method, path in every_route()
    if path.startswith("/v1/admin") and (method, path) != ("POST", "/v1/admin/session")
]


def filled(path: str) -> str:
    for name, value in {
        "name": "links",
        "day": TODAY.isoformat(),
        "slug": "hello",
        "year": str(YEAR),
    }.items():
        path = path.replace(f"{{{name}}}", value)
    return path.replace("{item_id}", "1").replace("{lead_id}", "1").replace("{entry_id}", "1").replace(
        "{metric_id}", "1"
    )  # fmt: skip


# ─── Getting in ──────────────────────────────────────────────────────────────────


@pytest.mark.parametrize(("method", "path"), every_route())
def test_nothing_but_healthz_answers_strangers(client: TestClient, method: str, path: str) -> None:
    for headers in ({}, {"x-api-key": "wrong"}, {"x-api-key": ""}):
        response = client.request(method, filled(path), headers=headers, json={})
        if path == "/healthz":
            assert response.status_code == 200
        else:
            assert response.status_code == 401
            assert response.json()["error"]["code"] == "WRONG_API_KEY"


@pytest.mark.parametrize(("method", "path"), ADMIN_ROUTES)
def test_every_admin_route_needs_a_session(api: Api, method: str, path: str) -> None:
    for token in ("", "Bearer", "Bearer made-up", "Basic abc"):
        api.headers["authorization"] = token
        response = api(method, filled(path), json={})
        assert response.status_code == 401
        assert response.json()["error"]["code"] == "SIGNED_OUT"


def test_signing_in_and_out(api: Api) -> None:
    assert (
        api("POST", "/v1/admin/session", json={"password": PASSWORD}).json()["error"]["code"]
        == "NO_PASSWORD_YET"
    )
    with db.transaction() as conn:
        conn.execute("insert into admin_account (password_hash) values (%s)", [hash_password(PASSWORD)])

    wrong = api("POST", "/v1/admin/session", json={"password": "wrong"})
    assert wrong.status_code == 401
    assert wrong.json()["error"]["fields"] == {"password": "That password is not right."}

    token = api("POST", "/v1/admin/session", json={"password": PASSWORD}).json()["token"]
    assert token not in str(stored("select string_agg(admin_sessions::text, '') from admin_sessions"))
    signed_in = Api(api.client, token)
    assert signed_in("GET", "/v1/admin/session").status_code == 200
    assert signed_in("DELETE", "/v1/admin/session").status_code == 200
    assert signed_in("GET", "/v1/admin/session").status_code == 401


def test_guessing_passwords_gets_slow_even_from_many_places(admin: Api) -> None:
    def attempt(password: str, visitor: str) -> int:
        body = {"password": password}
        return int(admin("POST", "/v1/admin/session", json=body, visitor=visitor).status_code)

    assert [attempt("wrong", "6.6.6.6") for _ in range(7)] == [401] * 6 + [429]
    assert attempt(PASSWORD, "6.6.6.6") == 429  # knowing the password does not help a blocked guesser
    assert attempt(PASSWORD, "7.7.7.7") == 201

    with db.transaction() as conn:
        conn.execute("update rate_limits set hits = 100 where bucket = 'signin:everyone'")
    assert attempt(PASSWORD, "5.5.5.5") == 429


def test_signing_in_often_is_fine(admin: Api) -> None:
    body = {"password": PASSWORD}
    assert [admin("POST", "/v1/admin/session", json=body).status_code for _ in range(7)] == [201] * 7


@pytest.mark.parametrize("change", ["expires_at = now()", "last_seen_at = now() - interval '8 days'"])
def test_old_sessions_stop_working(admin: Api, change: str) -> None:
    assert admin("GET", "/v1/admin/session").status_code == 200
    with db.transaction() as conn:
        conn.execute(f"update admin_sessions set {change}")
    assert admin("GET", "/v1/admin/session").status_code == 401


def test_using_a_session_keeps_it_alive(admin: Api) -> None:
    with db.transaction() as conn:
        conn.execute("update admin_sessions set last_seen_at = now() - interval '6 days'")
    assert admin("GET", "/v1/admin/session").status_code == 200
    assert stored("select last_seen_at > now() - interval '1 minute' from admin_sessions")


def test_a_new_password_signs_out_every_device(admin: Api) -> None:
    with db.transaction() as conn:
        other = Api(admin.client, open_session(conn, "Phone")[0])
    new = "a different password"

    refused = admin("PUT", "/v1/admin/password", json={"password": "wrong", "new_password": new})
    assert refused.status_code == 401
    short = admin("PUT", "/v1/admin/password", json={"password": PASSWORD, "new_password": "short"})
    assert short.json()["error"]["fields"] == {"new_password": "Use at least 12 characters."}
    assert admin("GET", "/v1/admin/session").status_code == 200

    changed = admin("PUT", "/v1/admin/password", json={"password": PASSWORD, "new_password": new})
    assert changed.status_code == 200
    assert admin("GET", "/v1/admin/session").status_code == 401
    assert other("GET", "/v1/admin/session").status_code == 401
    assert admin("POST", "/v1/admin/session", json={"password": PASSWORD}).status_code == 401
    assert admin("POST", "/v1/admin/session", json={"password": new}).status_code == 201


def test_password_hashes_are_salted() -> None:
    first, second = hash_password("same"), hash_password("same")
    assert first != second
    assert verify_password("same", first)
    assert verify_password("same", second)
    assert not verify_password("Same", first)


# ─── Editing ─────────────────────────────────────────────────────────────────────

ITEMS: dict[str, tuple[dict[str, Any], dict[str, Any]]] = {
    "links": ({"label": "X", "url": "https://x.com/ada"}, {"url": "mailto:ada@example.com"}),
    "services": ({"title": "Audits"}, {"price": "$400"}),
    "testimonials": ({"quote": "Quick", "author": "Joan"}, {"role": "CTO"}),
    "work": (
        {"slug": "new-app", "kind": "product", "title": "New app", "summary": "It is new", "status": "idea"},
        {"status": "live", "shipped_on": TODAY.isoformat(), "stack": ["Go"], "body": "Story"},
    ),
    "posts": (
        {"slug": "second", "title": "Second", "summary": "Another"},
        {"published_on": TODAY.isoformat(), "body": "Text", "tags": ["a", "a", "b"]},
    ),
    "metrics": ({"slug": "stars", "label": "Stars"}, {"suffix": "stars"}),
    "goals": ({"year": YEAR, "title": "Read books", "target": 12}, {"progress": 3.5}),
    "log": ({"day": TODAY.isoformat(), "title": "Moved desks"}, {"url": "https://example.com"}),
}


@pytest.mark.parametrize("name", ITEMS)
def test_create_read_change_and_delete(admin: Api, name: str) -> None:
    new, edits = ITEMS[name]
    created = admin("POST", f"/v1/admin/{name}", json=new)
    assert created.status_code == 201, created.text
    path = f"/v1/admin/{name}/{created.json()['id']}"

    again = admin("POST", f"/v1/admin/{name}", json=new)
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "ALREADY_EXISTS"
    assert "form" not in again.json()["error"]["fields"]  # it names the field, so the form can point at it

    before = admin("GET", path).json()
    assert before.items() >= new.items()
    settings = {k: v for k, v in before.items() if k not in {"id", "updated_at"}}
    assert admin("PUT", path, json={**settings, **edits}).status_code == 200
    after = admin("GET", path).json()
    expected = {**before, **edits, "updated_at": after["updated_at"]}
    if name == "posts":
        expected["tags"] = ["a", "b"]
    assert after == expected
    assert after["updated_at"] > before["updated_at"]

    listed = admin("GET", f"/v1/admin/{name}").json()
    assert created.json()["id"] in {item["id"] for item in listed}
    assert not any("body" in item for item in listed)

    assert admin("DELETE", path).status_code == 200
    for method in ("GET", "PUT", "DELETE"):
        assert admin(method, path, json=settings).status_code == 404


def test_what_you_save_is_what_visitors_see(admin: Api) -> None:
    profile = admin("GET", "/v1/admin/profile").json()
    assert admin("PUT", "/v1/admin/profile", json={**profile, "role": "Engineer"}).status_code == 200
    assert admin("GET", "/v1/site").json()["profile"]["role"] == "Engineer"

    [hello] = [post for post in admin("GET", "/v1/admin/posts").json() if post["slug"] == "hello"]
    full = admin("GET", f"/v1/admin/posts/{hello['id']}").json()
    settings = {k: v for k, v in full.items() if k not in {"id", "updated_at"}}
    admin("PUT", f"/v1/admin/posts/{hello['id']}", json={**settings, "published_on": None})
    assert admin("GET", "/v1/posts/hello").status_code == 404


def test_forms_cannot_touch_what_is_not_theirs(admin: Api) -> None:
    body = {"slug": "x", "title": "X", "summary": "X", "view_count": 9999, "id": 1}
    fields = admin("POST", "/v1/admin/posts", json=body).json()["error"]["fields"]
    assert fields.keys() == {"view_count", "id"}
    unknown = admin("GET", "/v1/admin/leads_backup")
    assert unknown.status_code == 422


def test_a_number_a_goal_depends_on_cannot_disappear(admin: Api) -> None:
    [followers] = [m for m in admin("GET", "/v1/admin/metrics").json() if m["slug"] == "followers"]
    response = admin("DELETE", f"/v1/admin/metrics/{followers['id']}")
    assert response.status_code == 409
    assert response.json()["error"]["message"].startswith("A goal follows this number.")

    gone = admin("POST", "/v1/admin/goals", json={"year": YEAR, "title": "T", "target": 1, "tracks": "metric",
                                                  "metric": "nothing"})  # fmt: skip
    assert gone.status_code == 422
    assert gone.json()["error"]["fields"] == {"metric": "There is no number with this short name."}


def test_updating_a_number(admin: Api) -> None:
    [followers] = [
        m for m in admin("GET", "/v1/admin/overview").json()["metrics"] if m["slug"] == "followers"
    ]
    assert followers["value"] == 120
    path = f"/v1/admin/metrics/{followers['id']}/points"
    for value in (125, 130.5):
        assert admin("PUT", f"{path}/{TODAY}", json={"value": value}).status_code == 200
    assert admin("GET", path).json()[0] == {"day": TODAY.isoformat(), "value": 130.5}
    assert len(admin("GET", path).json()) == 2
    assert admin("DELETE", f"{path}/{TODAY}").status_code == 200
    assert admin("DELETE", f"{path}/{TODAY}").status_code == 404
    assert admin("PUT", f"{path}/not-a-day", json={"value": 1}).status_code == 422
    assert admin("PUT", f"/v1/admin/metrics/999/points/{TODAY}", json={"value": 1}).status_code == 404


def test_enquiries_can_be_worked_through(admin: Api) -> None:
    with db.transaction() as conn:
        for name in ("A", "B", "C"):
            conn.execute(
                "insert into leads (request_id, name, email, message) "
                "values (gen_random_uuid(), %s, 'a@b.c', 'Hi')",
                [name],
            )
    assert admin("GET", "/v1/admin/overview").json()["new_leads"] == 3
    assert [item["name"] for item in admin("GET", "/v1/admin/leads?limit=2").json()] == ["C", "B"]
    assert [item["name"] for item in admin("GET", "/v1/admin/leads?before=2").json()] == ["A"]

    assert (
        admin("PATCH", "/v1/admin/leads/2", json={"status": "won", "notes": "Starts in May"}).status_code
        == 200
    )
    [won] = admin("GET", "/v1/admin/leads?status=won").json()
    assert (won["name"], won["notes"]) == ("B", "Starts in May")
    assert admin("PATCH", "/v1/admin/leads/2", json={"status": "maybe"}).status_code == 422
    assert admin("DELETE", "/v1/admin/leads/2").status_code == 200
    assert admin("DELETE", "/v1/admin/leads/2").status_code == 404


def test_guestbook_messages_can_be_approved_and_hidden(admin: Api) -> None:
    with db.transaction() as conn:
        conn.execute(
            "insert into guestbook_entries (request_id, name, message) values (gen_random_uuid(), 'A', 'B')"
        )
    assert admin("GET", "/v1/admin/overview").json()["pending_guestbook"] == 1
    for status, visible in (("approved", 1), ("hidden", 0)):
        assert admin("PATCH", "/v1/admin/guestbook/1", json={"status": status}).status_code == 200
        assert len(admin("GET", "/v1/guestbook").json()) == visible
        assert len(admin("GET", f"/v1/admin/guestbook?status={status}").json()) == 1
    assert admin("DELETE", "/v1/admin/guestbook/1").status_code == 200
    assert admin("DELETE", "/v1/admin/guestbook/1").status_code == 404
