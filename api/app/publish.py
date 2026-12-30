"""Turns content into what visitors see.

These are plain functions of (content, today). The API calls them with rows from the database and
`npm run content` calls them with the files in content/, which is why both always agree.
"""

import json
from collections.abc import Iterable
from datetime import UTC, date, datetime
from decimal import Decimal
from functools import lru_cache
from hashlib import sha256
from zoneinfo import ZoneInfo

from .models import (
    Content,
    Event,
    Goal,
    Link,
    Metric,
    Point,
    Post,
    PostDetail,
    PostSummary,
    PublicGoal,
    PublicLink,
    PublicMetric,
    PublicProfile,
    PublicService,
    PublicTestimonial,
    Service,
    Site,
    Snapshot,
    Testimonial,
    Work,
    WorkDetail,
    WorkSummary,
    YearCounts,
    YearReport,
)


def today_in(timezone: str) -> date:
    return datetime.now(UTC).astimezone(ZoneInfo(timezone)).date()


def is_out(post: Post, today: date) -> bool:
    return post.published_on is not None and post.published_on <= today


def public_work(work: Iterable[Work]) -> list[Work]:
    """Your own order first, then whatever is still in progress, then the most recently shipped."""

    def order(item: Work) -> tuple[int, int, str]:
        shipped = -item.shipped_on.toordinal() if item.shipped_on else -date.max.toordinal()
        return (item.position, shipped, item.slug)

    return sorted((w for w in work if w.is_public), key=order)


def public_posts(posts: Iterable[Post], today: date) -> list[Post]:
    out = [p for p in posts if is_out(p, today)]
    return sorted(out, key=lambda p: (-(p.published_on or date.min).toordinal(), p.slug))


def public_years(content: Content) -> list[int]:
    years = {content.profile.focus_year}
    years.update(goal.year for goal in content.goals if goal.is_public)
    years.update(entry.day.year for entry in content.log_entries if entry.is_public)
    return sorted(years, reverse=True)


def _in_order[T: (Link, Service, Testimonial, Metric, Goal)](items: Iterable[T]) -> list[T]:
    return sorted(items, key=lambda item: item.position)


def site(content: Content, today: date) -> Site:
    return Site(
        profile=PublicProfile.model_validate(content.profile),
        links=[PublicLink.model_validate(x) for x in _in_order(content.links)],
        services=[PublicService.model_validate(x) for x in _in_order(content.services)],
        testimonials=[PublicTestimonial.model_validate(x) for x in _in_order(content.testimonials)],
        work=[WorkSummary.model_validate(x) for x in public_work(content.work)],
        posts=[
            PostSummary.model_validate(x).model_copy(update={"view_count": content.views.get(x.slug, 0)})
            for x in public_posts(content.posts, today)
        ],
        years=public_years(content),
    )


def year_report(content: Content, year: int, today: date) -> YearReport | None:
    if year not in public_years(content):
        return None

    def happened(day: date | None) -> bool:
        return day is not None and day.year == year and day <= today

    shipped = [w for w in content.work if happened(w.shipped_on)]
    wrote = [p for p in content.posts if happened(p.published_on)]
    counts = YearCounts(
        products=sum(w.kind == "product" for w in shipped),
        projects=sum(w.kind == "project" for w in shipped),
        clients=sum(w.kind == "client" for w in shipped),
        writing=len(wrote),
    )

    def progress(goal: Goal) -> Decimal | int:
        match goal.tracks:
            case "manual":
                return goal.progress
            case "shipped":
                return len(shipped)
            case "products":
                return counts.products
            case "projects":
                return counts.projects
            case "clients":
                return counts.clients
            case "writing":
                return counts.writing
            case "metric":
                until = min(today, date(year, 12, 31))
                known = [p for p in content.metric_points if p.metric == goal.metric and p.day <= until]
                return max(known, key=lambda p: p.day).value if known else 0

    events = [
        *(Event(day=w.shipped_on, kind="shipped", title=w.title, href=f"/work/{w.slug}")
          for w in shipped if w.is_public and w.shipped_on),
        *(Event(day=p.published_on, kind="wrote", title=p.title, href=f"/writing/{p.slug}")
          for p in wrote if p.published_on),
        *(Event(day=e.day, kind="log", title=e.title, href=e.url)
          for e in content.log_entries if e.is_public and happened(e.day)),
    ]  # fmt: skip

    return YearReport(
        year=year,
        counts=counts,
        goals=[
            PublicGoal(
                title=goal.title,
                target=float(goal.target),
                progress=float(progress(goal)),
                prefix=goal.prefix,
                suffix=goal.suffix,
            )
            for goal in _in_order(content.goals)
            if goal.is_public and goal.year == year
        ],
        metrics=[
            PublicMetric(
                slug=metric.slug,
                label=metric.label,
                prefix=metric.prefix,
                suffix=metric.suffix,
                points=[
                    Point(day=p.day, value=float(p.value))
                    for p in sorted(content.metric_points, key=lambda p: p.day)
                    if p.metric == metric.slug and happened(p.day)
                ],
            )
            for metric in _in_order(content.metrics)
            if metric.is_public
        ],
        events=sorted(events, key=lambda e: (-e.day.toordinal(), e.kind, e.title)),
    )


@lru_cache
def shape() -> str:
    """A short fingerprint of the models a snapshot is made of."""
    schema = Snapshot.model_json_schema()
    return sha256(json.dumps(schema, sort_keys=True).encode()).hexdigest()[:12]


def snapshot(content: Content, today: date) -> Snapshot:
    front = site(content, today)
    return Snapshot(
        shape=shape(),
        site=front,
        work=[WorkDetail.model_validate(x) for x in public_work(content.work)],
        posts=[
            PostDetail(body=post.body, **summary.model_dump())
            for post, summary in zip(public_posts(content.posts, today), front.posts, strict=True)
        ],
        years=[report for year in front.years if (report := year_report(content, year, today))],
    )
