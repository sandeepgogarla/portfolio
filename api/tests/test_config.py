import pytest

from app.config import Settings, database_url_problem


@pytest.mark.parametrize(
    ("site_url", "vercel_url", "expected"),
    [
        ("https://ada.dev/", "ada.vercel.app", "https://ada.dev"),
        ("", "ada.vercel.app", "https://ada.vercel.app"),
        ("", "", "http://localhost:3000"),
    ],
)
def test_the_site_knows_its_own_address(site_url: str, vercel_url: str, expected: str) -> None:
    settings = Settings(site_url=site_url, vercel_project_production_url=vercel_url)
    assert settings.site_url == expected


@pytest.mark.parametrize(
    ("url", "problem"),
    [
        ("", "is empty"),
        (
            "postgresql://postgres.abc:[YOUR-PASSWORD]@aws-0.pooler.supabase.com:6543/postgres",
            "[YOUR-PASSWORD]",
        ),
        ("postgresql://postgres.abc:pa#ss@aws-0.pooler.supabase.com:6543/postgres", "replace them with"),
        ("aws-0.pooler.supabase.com:6543/postgres", "not a valid Postgres address"),
        ("postgresql://postgres:x@db.abcdefgh.supabase.co:5432/postgres", "Transaction pooler"),
    ],
)
def test_common_mistakes_in_the_address_are_recognised(url: str, problem: str) -> None:
    assert problem in str(database_url_problem(url))


def test_a_good_address_is_accepted() -> None:
    good = "postgresql://postgres.abc:pa%23ss@aws-0-ap-south-1.pooler.supabase.com:6543/postgres"
    assert database_url_problem(good) is None
