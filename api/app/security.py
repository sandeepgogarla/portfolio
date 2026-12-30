"""Who is calling, and what they may do.

Three kinds of caller, checked separately:
  * the website's server, by a shared secret, on every request;
  * you, by a session that lives in the database and can be revoked;
  * visitors, who are never identified, only counted through a keyed hash of their address.
"""

import base64
import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import Depends, Header, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from . import logs
from .config import get_settings
from .db import Connection, transaction
from .errors import ApiError, not_configured

MIN_PASSWORD = 12
SESSION_MAX = timedelta(days=30)  # signed out after this, however active
SESSION_IDLE = timedelta(days=7)  # signed out after this long without a visit

# OWASP's 32 MB scrypt setting: slow enough to make guessing expensive, light enough for free hosting.
_N, _R, _P = 2**15, 8, 3


# ─── Passwords ───────────────────────────────────────────────────────────────────


def _scrypt(password: str, salt: bytes, n: int, r: int, p: int) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=n, r=r, p=p, maxmem=256 * n * r, dklen=32)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = _scrypt(password, salt, _N, _R, _P)
    encoded = ":".join(base64.b64encode(part).decode() for part in (salt, digest))
    return f"scrypt:{_N}:{_R}:{_P}:{encoded}"


def verify_password(password: str, stored: str) -> bool:
    _, n, r, p, salt, digest = stored.split(":")
    actual = _scrypt(password, base64.b64decode(salt), int(n), int(r), int(p))
    return hmac.compare_digest(actual, base64.b64decode(digest))


def set_admin_password(conn: Connection, password: str) -> None:
    """Changing the password signs out every device."""
    if len(password) < MIN_PASSWORD:
        raise ApiError(
            422,
            "INVALID",
            "Pick a longer password.",
            fields={"new_password": f"Use at least {MIN_PASSWORD} characters."},
        )
    conn.execute(
        "insert into admin_account (password_hash) values (%s) "
        "on conflict (id) do update set password_hash = excluded.password_hash",
        [hash_password(password)],
    )
    conn.execute("delete from admin_sessions")


# ─── Sessions ────────────────────────────────────────────────────────────────────


def _token_hash(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


def open_session(conn: Connection, user_agent: str) -> tuple[str, datetime]:
    token = secrets.token_urlsafe(32)
    expires_at = datetime.now(UTC) + SESSION_MAX
    conn.execute(
        "insert into admin_sessions (token_hash, user_agent, expires_at) values (%s, %s, %s)",
        [_token_hash(token), user_agent[:300], expires_at],
    )
    return token, expires_at


def close_session(conn: Connection, token: str) -> None:
    conn.execute("delete from admin_sessions where token_hash = %s", [_token_hash(token)])


def _session_is_valid(conn: Connection, token: str) -> bool:
    row = conn.execute(
        "select last_seen_at < now() - interval '1 hour' as stale from admin_sessions "
        "where token_hash = %s and expires_at > now() and last_seen_at > now() - %s",
        [_token_hash(token), SESSION_IDLE],
    ).fetchone()
    if row is None:
        return False
    if row["stale"]:  # once an hour is precise enough, and spares a write on every click
        conn.execute(
            "update admin_sessions set last_seen_at = now() where token_hash = %s", [_token_hash(token)]
        )
    return True


# ─── Gates ───────────────────────────────────────────────────────────────────────


def require_api_secret(x_api_key: Annotated[str, Header()] = "") -> None:
    secret = get_settings().api_secret
    if len(secret) < 32:
        raise not_configured("API_SECRET is missing or shorter than 32 characters. Run `npm run setup`.")
    if not hmac.compare_digest(x_api_key.encode(), secret.encode()):
        raise ApiError(401, "WRONG_API_KEY", "This API only answers the website.")


_bearer = HTTPBearer(auto_error=False)


def require_admin(
    request: Request, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)] = None
) -> str:
    """Let a signed-in admin through. Returns the session token."""
    if credentials is not None:
        with transaction() as conn:
            if _session_is_valid(conn, credentials.credentials):
                return credentials.credentials
        logs.warn("admin.session_refused", path=request.url.path)
    raise ApiError(401, "SIGNED_OUT", "Sign in to continue.")


def visitor_hash(address: str, user_agent: str = "", *, purpose: str) -> bytes:
    """A stand-in for a visitor. Keyed, so it cannot be reversed by hashing every IP address."""
    message = "\x1f".join((purpose, address, user_agent)).encode()
    return hmac.digest(get_settings().api_secret.encode(), message, "sha256")
