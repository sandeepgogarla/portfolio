"""Every shape of data in the project.

The first half is what you write: the same models check the files in content/, the admin forms and the
rows in the database. The second half is what visitors see. The website's TypeScript types and its bundled
snapshot are both generated from here, so there is no second definition to keep in step.
"""

import re
from datetime import date
from decimal import Decimal
from typing import Annotated, Literal, Self
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

# ─── Building blocks ─────────────────────────────────────────────────────────────


def _web_address(value: str) -> str:
    if value and not re.match(r"^https?://[^\s/]+\S*$", value):
        raise ValueError("Use a full address starting with https://")
    return value


def _link_address(value: str) -> str:
    if not re.match(r"^(https?://[^\s/]+\S*|mailto:[^\s@]+@[^\s@]+)$", value):
        raise ValueError("Use a full address starting with https:// or mailto:")
    return value


def _page_address(value: str) -> str:
    if value and not re.match(r"^(/(?!/)\S*|https?://[^\s/]+\S*)$", value):
        raise ValueError("Use a full address starting with https://, or a page here such as /writing/my-post")
    return value


def _file_address(value: str) -> str:
    if value and not re.match(r"^(/(?!/)\S+|https://[^\s/]+\S*)$", value):
        raise ValueError("Use a path in web/public such as /me.jpg, or a full address starting with https://")
    return value


def _email(value: str) -> str:
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s.]+$", value):
        raise ValueError("Use an address like name@example.com")
    return value


def _timezone(value: str) -> str:
    try:
        ZoneInfo(value)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise ValueError("Use a time zone name like Asia/Kolkata or Europe/London") from exc
    return value


def _single_line_breaks(value: object) -> object:
    return value.replace("\r\n", "\n") if isinstance(value, str) else value


def _tags(values: list[str]) -> list[str]:
    return list(dict.fromkeys(values))


Line = Annotated[str, StringConstraints(min_length=1, max_length=200)]
OptionalLine = Annotated[str, StringConstraints(max_length=200)]
# Browsers send a line break as two characters. Files and people count it as one.
LineBreaks = BeforeValidator(_single_line_breaks)
Text = Annotated[str, StringConstraints(min_length=1, max_length=2_000), LineBreaks]
OptionalText = Annotated[str, StringConstraints(max_length=2_000), LineBreaks]
Markdown = Annotated[str, StringConstraints(max_length=200_000), LineBreaks]
Affix = Annotated[str, Field(max_length=12)]  # "$" before a number, "%" after it
Email = Annotated[str, StringConstraints(max_length=254), AfterValidator(_email)]
WebAddress = Annotated[str, StringConstraints(max_length=2_000), AfterValidator(_web_address)]
PageAddress = Annotated[str, StringConstraints(max_length=2_000), AfterValidator(_page_address)]
FileAddress = Annotated[str, StringConstraints(max_length=2_000), AfterValidator(_file_address)]
Tag = Annotated[str, StringConstraints(min_length=1, max_length=40)]
Tags = Annotated[list[Tag], Field(max_length=20), AfterValidator(_tags)]
Sentence = Annotated[str, StringConstraints(min_length=1, max_length=300)]
Year = Annotated[int, Field(ge=2000, le=2100)]
Amount = Annotated[Decimal, Field(max_digits=16, decimal_places=2)]
Position = Annotated[int, Field(ge=-1_000_000, le=1_000_000)]


def _slug(value: str) -> str:
    if not re.match(r"^[a-z0-9]+(-[a-z0-9]+)*$", value):
        raise ValueError("Use lowercase letters, digits and single hyphens, like my-first-post")
    return value


Slug = Annotated[str, StringConstraints(min_length=1, max_length=80), AfterValidator(_slug)]

Availability = Literal["open", "limited", "closed"]
Accent = Literal["blue", "violet", "pink", "red", "orange", "green", "teal"]
WorkKind = Literal["product", "project", "client"]
WorkStatus = Literal["idea", "building", "live", "paused", "retired"]
Tracks = Literal["manual", "shipped", "products", "projects", "clients", "writing", "metric"]
Budget = Literal["", "under-1k", "1k-5k", "5k-15k", "over-15k"]
LeadStatus = Literal["new", "replied", "won", "lost", "spam"]
GuestbookStatus = Literal["pending", "approved", "hidden"]


class Editable(BaseModel):
    """Something you write. Unknown fields are refused, so a typo never disappears silently."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


# ─── What you write ──────────────────────────────────────────────────────────────


class Profile(Editable):
    is_sample: bool = False
    name: Line
    handle: OptionalLine = ""
    pronunciation: OptionalLine = ""
    pronunciation_audio: FileAddress = ""
    role: Line
    location: OptionalLine = ""
    timezone: Annotated[str, AfterValidator(_timezone)] = "UTC"
    headline: Annotated[str, StringConstraints(max_length=120)] = ""
    intro: Text
    story: Annotated[list[Sentence], Field(max_length=20)] = []
    email: Email
    photo: FileAddress = ""
    resume: FileAddress = ""
    availability: Availability = "open"
    availability_note: OptionalLine = ""
    focus_year: Year
    accent: Accent = "blue"


class Link(Editable):
    label: Line
    url: Annotated[str, StringConstraints(max_length=2_000), AfterValidator(_link_address)]
    position: Position = 0


class Service(Editable):
    title: Line
    description: OptionalText = ""
    price: OptionalLine = ""
    position: Position = 0


class Testimonial(Editable):
    quote: Text
    author: Line
    role: OptionalLine = ""
    url: WebAddress = ""
    position: Position = 0


class Work(Editable):
    slug: Slug
    kind: WorkKind
    title: Line
    summary: Sentence
    status: WorkStatus
    role: OptionalLine = ""
    client: OptionalLine = ""
    outcome: Annotated[str, StringConstraints(max_length=300)] = ""
    stack: Tags = []
    url: WebAddress = ""
    repo: WebAddress = ""
    logo: FileAddress = ""
    cover: FileAddress = ""
    cover_alt: OptionalLine = ""
    started_on: date | None = None
    shipped_on: date | None = None
    featured: bool = False
    is_public: bool = True
    position: Position = 0
    body: Markdown = ""

    @model_validator(mode="after")
    def _facts_agree(self) -> Self:
        if self.status == "live" and self.shipped_on is None:
            raise ValueError("A live piece of work needs shipped_on, so it can count towards its year")
        if self.started_on and self.shipped_on and self.shipped_on < self.started_on:
            raise ValueError("shipped_on is before started_on")
        if self.cover and not self.cover_alt:
            raise ValueError("Describe the cover image in cover_alt, for people who cannot see it")
        return self


class Post(Editable):
    slug: Slug
    title: Line
    summary: Sentence
    published_on: date | None = None
    tags: Tags = []
    cover: FileAddress = ""
    cover_alt: OptionalLine = ""
    body: Markdown = ""

    @model_validator(mode="after")
    def _ready_to_publish(self) -> Self:
        if self.published_on and not self.body:
            raise ValueError("A published post needs some text. Remove published_on to keep it as a draft")
        if self.cover and not self.cover_alt:
            raise ValueError("Describe the cover image in cover_alt, for people who cannot see it")
        return self


class Metric(Editable):
    """A number you follow over time, such as followers or revenue."""

    slug: Slug
    label: Line
    prefix: Affix = ""
    suffix: Affix = ""
    is_public: bool = True
    position: Position = 0


class MetricPoint(Editable):
    metric: Slug
    day: date
    value: Amount


class Goal(Editable):
    year: Year
    title: Line
    target: Annotated[Amount, Field(gt=0)]
    tracks: Tracks = "manual"
    metric: Slug | None = None
    progress: Annotated[Amount, Field(ge=0)] = Decimal(0)
    prefix: Affix = ""
    suffix: Affix = ""
    is_public: bool = True
    position: Position = 0

    @model_validator(mode="after")
    def _knows_what_it_counts(self) -> Self:
        if self.tracks == "metric" and not self.metric:
            raise ValueError("Say which number to follow, for example metric: followers")
        if self.tracks != "metric" and self.metric:
            raise ValueError("Set tracks to metric, or remove metric")
        return self


class LogEntry(Editable):
    day: date
    title: Sentence
    url: PageAddress = ""
    is_public: bool = True


class Content(BaseModel):
    """Everything in content/, or everything in the database. The two are interchangeable."""

    profile: Profile
    links: list[Link] = []
    services: list[Service] = []
    testimonials: list[Testimonial] = []
    work: list[Work] = []
    posts: list[Post] = []
    metrics: list[Metric] = []
    metric_points: list[MetricPoint] = []
    goals: list[Goal] = []
    log_entries: list[LogEntry] = []
    views: dict[str, int] = {}  # by post slug; only the database knows these


# ─── What visitors see ───────────────────────────────────────────────────────────


class Public(BaseModel):
    """Fields are listed one by one on purpose, so nothing becomes public by accident."""

    model_config = ConfigDict(from_attributes=True)


class PublicProfile(Public):
    is_sample: bool
    name: str
    handle: str
    pronunciation: str
    pronunciation_audio: str
    role: str
    location: str
    timezone: str
    headline: str
    intro: str
    story: list[str]
    email: str
    photo: str
    resume: str
    availability: Availability
    availability_note: str
    focus_year: int
    accent: Accent


class PublicLink(Public):
    label: str
    url: str


class PublicService(Public):
    title: str
    description: str
    price: str


class PublicTestimonial(Public):
    quote: str
    author: str
    role: str
    url: str


class WorkSummary(Public):
    slug: str
    kind: WorkKind
    title: str
    summary: str
    status: WorkStatus
    role: str
    client: str
    outcome: str
    stack: list[str]
    url: str
    repo: str
    logo: str
    cover: str
    cover_alt: str
    started_on: date | None
    shipped_on: date | None
    featured: bool


class WorkDetail(WorkSummary):
    body: str


class PostSummary(Public):
    slug: str
    title: str
    summary: str
    published_on: date
    tags: list[str]
    cover: str
    cover_alt: str
    view_count: int = 0


class PostDetail(PostSummary):
    body: str


class Site(BaseModel):
    """Everything except the long text, in one request."""

    profile: PublicProfile
    links: list[PublicLink]
    services: list[PublicService]
    testimonials: list[PublicTestimonial]
    work: list[WorkSummary]
    posts: list[PostSummary]
    years: list[int]


class PublicGoal(BaseModel):
    title: str
    target: float
    progress: float
    prefix: str
    suffix: str


class Point(BaseModel):
    day: date
    value: float


class PublicMetric(BaseModel):
    slug: str
    label: str
    prefix: str
    suffix: str
    points: list[Point]


class Event(BaseModel):
    """Something that happened on a day: work shipped, a post published, or a line in the log."""

    day: date
    kind: Literal["shipped", "wrote", "log"]
    title: str
    href: str


class YearCounts(BaseModel):
    products: int
    projects: int
    clients: int
    writing: int


class YearReport(BaseModel):
    year: int
    counts: YearCounts
    goals: list[PublicGoal]
    metrics: list[PublicMetric]
    events: list[Event]


class GuestbookEntry(BaseModel):
    id: int
    name: str
    message: str
    day: date


class Snapshot(BaseModel):
    """The site as one file, for builds and for running without a database."""

    shape: str  # differs whenever these models differ, so a build never uses a file it cannot read
    site: Site
    work: list[WorkDetail]
    posts: list[PostDetail]
    years: list[YearReport]
    guestbook: list[GuestbookEntry] | None = None  # only the database knows these


# ─── What visitors send ──────────────────────────────────────────────────────────


class Visitor(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class LeadIn(Visitor):
    request_id: UUID
    name: Annotated[str, StringConstraints(min_length=1, max_length=120)]
    email: Email
    need: Annotated[str, StringConstraints(max_length=120)] = ""
    budget: Budget = ""
    message: Annotated[str, StringConstraints(min_length=1, max_length=5_000), LineBreaks]
    came_from: Annotated[str, StringConstraints(max_length=300)] = ""


class GuestbookIn(Visitor):
    request_id: UUID
    name: Annotated[str, StringConstraints(min_length=1, max_length=60)]
    message: Annotated[str, StringConstraints(min_length=1, max_length=280), LineBreaks]


class Views(BaseModel):
    view_count: int


class Received(BaseModel):
    received: Literal[True] = True
