from datetime import date, timedelta
from decimal import Decimal

import pytest

from app import publish
from app.models import Content, Goal, MetricPoint, Profile, Work

from .conftest import TODAY, YEAR


def test_visitors_only_see_what_is_out(content: Content) -> None:
    site = publish.site(content, TODAY)
    assert [work.slug for work in site.work] == ["next", "shop"]
    assert [post.slug for post in site.posts] == ["hello"]
    text = publish.snapshot(content, TODAY).model_dump_json()
    for hidden in ("Secret client", "Unfinished", "Scheduled", "Private", "Revenue", "4300"):
        assert hidden not in text


def test_a_scheduled_post_comes_out_on_its_day(content: Content) -> None:
    day = TODAY + timedelta(days=30)
    assert "later" not in {post.slug for post in publish.site(content, day - timedelta(days=1)).posts}
    assert [post.slug for post in publish.site(content, day).posts] == ["later", "hello"]


def test_the_year_adds_everything_up(content: Content) -> None:
    report = publish.year_report(content, YEAR, TODAY)
    assert report is not None
    assert report.counts.model_dump() == {"products": 0, "projects": 0, "clients": 2, "writing": 1}
    # Hidden work counts towards the goal, but never shows up as an event.
    assert [(goal.title, goal.progress) for goal in report.goals] == [
        ("Finish client work", 2),
        ("Followers", 120),
    ]
    assert [(event.kind, event.title, event.href) for event in report.events] == [
        ("log", "Gave a talk", "/writing/hello"),
        ("shipped", "Shop", "/work/shop"),
        ("wrote", "Hello", "/writing/hello"),
    ]
    assert [metric.slug for metric in report.metrics] == ["followers"]


def test_a_year_nobody_mentioned_does_not_exist(content: Content) -> None:
    assert publish.year_report(content, 1999, TODAY) is None


@pytest.mark.parametrize(
    ("tracks", "expected"),
    [("shipped", 4), ("products", 2), ("projects", 1), ("clients", 1), ("writing", 0), ("manual", 7)],
)
def test_goals_count_only_their_own_year(tracks: str, expected: int) -> None:
    def work(slug: str, kind: str, day: date) -> Work:
        return Work.model_validate(
            {"slug": slug, "kind": kind, "title": slug, "summary": slug, "status": "live", "shipped_on": day}
        )

    content = Content(
        profile=Profile(name="A", role="B", intro="C", email="a@example.com", focus_year=2027),
        work=[
            work("a", "product", date(2027, 1, 1)),
            work("b", "product", date(2027, 12, 31)),
            work("c", "project", date(2027, 6, 1)),
            work("d", "client", date(2027, 6, 1)),
            work("e", "client", date(2026, 12, 31)),
            work("f", "client", date(2028, 1, 1)),
        ],
        goals=[
            Goal.model_validate({"year": 2027, "title": "T", "target": 9, "tracks": tracks, "progress": 7})
        ],
    )
    report = publish.year_report(content, 2027, date(2028, 5, 1))
    assert report is not None
    assert report.goals[0].progress == expected


@pytest.mark.parametrize(
    ("today", "expected"),
    [
        (date(2027, 1, 5), 100),  # last year's final number is where this year starts
        (date(2027, 3, 1), 250),
        (date(2028, 6, 1), 300),  # looking back, the year keeps its own last number
    ],
)
def test_a_tracked_number_is_the_latest_one_known_by_then(today: date, expected: int) -> None:
    days = {date(2026, 12, 30): 100, date(2027, 2, 1): 250, date(2027, 12, 1): 300, date(2028, 2, 1): 900}
    content = Content(
        profile=Profile(name="A", role="B", intro="C", email="a@example.com", focus_year=2027),
        metric_points=[MetricPoint(metric="fans", day=d, value=Decimal(v)) for d, v in days.items()],
        goals=[Goal(year=2027, title="Fans", target=Decimal(1000), tracks="metric", metric="fans")],
    )
    report = publish.year_report(content, 2027, today)
    assert report is not None
    assert report.goals[0].progress == expected


def test_work_is_sorted_by_your_order_then_by_date(content: Content) -> None:
    def work(slug: str, position: int, day: date | None) -> Work:
        status = "live" if day else "building"
        return Work.model_validate(
            {"slug": slug, "kind": "project", "title": slug, "summary": slug, "status": status,
             "shipped_on": day, "position": position}
        )  # fmt: skip

    content.work = [
        work("old", 0, date(2020, 1, 1)),
        work("last", 5, None),
        work("new", 0, date(2026, 1, 1)),
        work("building", 0, None),
        work("first", -1, date(2019, 1, 1)),
    ]
    assert [w.slug for w in publish.public_work(content.work)] == ["first", "building", "new", "old", "last"]
