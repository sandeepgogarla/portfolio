"""Settings, read from the environment (or from .env in the project root when running locally)."""

from functools import lru_cache
from pathlib import Path
from typing import Self
from urllib.parse import urlsplit

from pydantic import AliasChoices, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore", env_ignore_empty=True)

    database_url: str = ""
    # Shared with the website's server. Every request must carry it, so the API stays private even
    # if it is ever reachable from the internet.
    api_secret: str = ""

    site_url: str = ""
    vercel_project_production_url: str = ""  # set by Vercel, so SITE_URL is optional there

    # Optional: emails you when somebody sends an enquiry.
    resend_api_key: str = ""
    lead_email_to: str = ""
    lead_email_from: str = "Portfolio <onboarding@resend.dev>"

    environment: str = Field(default="development", validation_alias=AliasChoices("APP_ENV", "VERCEL_ENV"))
    log_level: str = "INFO"

    @model_validator(mode="after")
    def _know_your_own_address(self) -> Self:
        fallback = self.vercel_project_production_url
        address = self.site_url or (f"https://{fallback}" if fallback else "http://localhost:3000")
        self.site_url = address.rstrip("/")
        return self

    @property
    def is_development(self) -> bool:
        return self.environment == "development"

    @property
    def can_email(self) -> bool:
        return bool(self.resend_api_key and self.lead_email_to)


@lru_cache
def get_settings() -> Settings:
    return Settings()


def is_local(database_url: str) -> bool:
    return urlsplit(database_url).hostname in {None, "localhost", "127.0.0.1", "::1"}


def database_url_problem(url: str) -> str | None:
    """Explain the usual copy-and-paste mistakes before they turn into a vague connection error."""
    if not url:
        return "DATABASE_URL is empty."
    if "[" in url and "PASSWORD" in url.upper():
        return "DATABASE_URL still says [YOUR-PASSWORD]. Put your database password there."
    try:
        parts = urlsplit(url)
        host = parts.hostname
        _ = parts.port
    except ValueError:
        host = None
        parts = None
    if parts is None or parts.scheme not in {"postgres", "postgresql"} or not host:
        return (
            "DATABASE_URL is not a valid Postgres address. If your password contains characters such as "
            "@ # / : ? replace them with %40 %23 %2F %3A %3F, or reset it to letters and digits only."
        )
    if host.startswith("db.") and host.endswith(".supabase.co"):
        return (
            "DATABASE_URL is Supabase's direct connection, which free hosting usually cannot reach (it is "
            "IPv6 only). In Supabase choose Connect, then Transaction pooler, and copy that one instead."
        )
    return None
