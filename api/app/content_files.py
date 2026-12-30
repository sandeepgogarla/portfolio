"""Reads and writes the content/ folder.

    content/profile.yaml     who you are, links, services, testimonials
    content/work/*.md        one file per product, project or client job
    content/writing/*.md     one file per post
    content/growth.yaml      numbers you follow over time
    content/goals.yaml       what you want from the year
    content/log.yaml         one line per thing that happened

Reading reports every problem it finds at once, in words, with the file and setting it belongs to.
"""

from collections import Counter
from collections.abc import Callable, Hashable, Iterable, Sequence
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from itertools import takewhile
from pathlib import Path
from typing import Any

import yaml
from pydantic import ValidationError

from .errors import explain
from .models import (
    Content,
    Editable,
    Goal,
    Link,
    LogEntry,
    Metric,
    MetricPoint,
    Post,
    Profile,
    Service,
    Testimonial,
    Work,
)

HEADER = "# Every setting in this file is explained in content/README.md\n\n"


@dataclass(frozen=True)
class Problem:
    file: str
    where: str
    message: str


class ContentProblems(Exception):
    def __init__(self, problems: list[Problem]) -> None:
        super().__init__(f"{len(problems)} problems in content/")
        self.problems = problems


# ─── YAML without the surprises ──────────────────────────────────────────────────

_NULL = "tag:yaml.org,2002:null"


class _Loader(yaml.SafeLoader):
    """Reads plain values as text and leaves the types to the models.

    YAML's own guesses turn `no` into false, `1:30` into 90 and `1.10` into 1.1. The only guess kept is
    that an empty value means "not set". A setting written twice is an error instead of a silent win.
    """

    yaml_implicit_resolvers = {  # noqa: RUF012 - the parent class declares it this way
        first: [(tag, pattern) for tag, pattern in resolvers if tag == _NULL]
        for first, resolvers in yaml.SafeLoader.yaml_implicit_resolvers.items()
    }


def _mapping(loader: _Loader, node: yaml.MappingNode) -> dict[Hashable, Any]:
    result: dict[Hashable, Any] = {}
    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=True)
        if not isinstance(key, Hashable):
            raise yaml.constructor.ConstructorError(None, None, "not a name", key_node.start_mark)
        if key in result:
            raise yaml.constructor.ConstructorError(None, None, f"{key} appears twice", key_node.start_mark)
        result[key] = loader.construct_object(value_node, deep=True)
    # Left empty is the same as left out, so a template can list settings without filling them in.
    return {key: value for key, value in result.items() if value is not None}


_Loader.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _mapping)


# ─── Reading ─────────────────────────────────────────────────────────────────────


class _Reader:
    def __init__(self, folder: Path) -> None:
        self.folder = folder
        self.problems: list[Problem] = []

    def problem(self, file: Path, where: str, message: str) -> None:
        name = file.relative_to(self.folder.parent).as_posix()
        self.problems.append(Problem(name, where, message))

    def text(self, file: Path) -> str | None:
        try:
            return file.read_text(encoding="utf-8-sig")
        except FileNotFoundError:
            self.problem(file, "", "This file is missing.")
        except UnicodeDecodeError:
            self.problem(file, "", "Save this file as UTF-8.")
        return None

    def yaml(self, file: Path, text: str, first_line: int = 1) -> Any:
        """The parsed text, or None if it could not be read, in which case the problem is recorded."""
        try:
            data = yaml.load(text, Loader=_Loader)  # noqa: S506 - _Loader is a SafeLoader
        except yaml.YAMLError as exc:
            mark = getattr(exc, "problem_mark", None)
            problem = str(getattr(exc, "problem", ""))
            message = "This is not valid YAML. If the text contains a colon or a #, put quotes around it."
            if problem.endswith("appears twice"):
                message = f"{problem}."
            self.problem(file, f"line {mark.line + first_line}" if mark else "", message)
            return None
        return {} if data is None else data

    def document(self, name: str) -> tuple[Path, Any]:
        file = self.folder / name
        text = self.text(file)
        return file, None if text is None else self.yaml(file, text)

    def item[T: Editable](self, file: Path, where: str, model: type[T], data: Any) -> T | None:
        if not isinstance(data, dict):
            self.problem(file, where, "This should be settings, one per line, like name: value")
            return None
        try:
            return model.model_validate(data)
        except ValidationError as exc:
            for error in exc.errors():
                path = [where, *(str(part) for part in error["loc"])]
                self.problem(file, " › ".join(filter(None, path)), explain(error))
            return None

    def items[T: Editable](
        self, file: Path, name: str, model: type[T], data: Any, title: Callable[[T], object]
    ) -> list[T]:
        """A YAML list. The order in the file is the order on the site."""
        if not data:
            return []
        if not isinstance(data, list):
            self.problem(file, name, "This should be a list, with a dash before each item.")
            return []
        found: list[T] = []
        for index, raw in enumerate(data):
            if isinstance(raw, dict) and "position" in model.model_fields:
                raw = {**raw, "position": index}
            if item := self.item(file, _nth(name, index), model, raw):
                found.append(item)
        for repeated, count in Counter(title(item) for item in found).items():
            if count > 1:
                self.problem(file, name, f"“{repeated}” appears {count} times.")
        return found

    def pages[T: Editable](self, name: str, model: type[T]) -> list[T]:
        """A folder of Markdown files. The file name is the address on the site."""
        found: list[T] = []
        for file in sorted((self.folder / name).glob("*.md")):
            if file.name.startswith("_"):  # _template.md is there to be copied
                continue
            text = self.text(file)
            if text is None:
                continue
            opening, _, rest = text.partition("\n")
            head, closing, body = rest.partition("\n---")
            if opening.strip() != "---" or not closing:
                self.problem(file, "", "Start the file with settings between two lines of ---")
                continue
            data = self.yaml(file, head, first_line=2)
            if data is None:
                continue
            if isinstance(data, dict):
                for reserved in {"slug", "body"} & data.keys():
                    self.problem(file, reserved, "Leave this out. It comes from the file itself.")
                data = {**data, "slug": file.stem, "body": body.partition("\n")[2]}
            if item := self.item(file, "", model, data):
                found.append(item)
        return found

    def growth(self) -> tuple[list[Metric], list[MetricPoint]]:
        file, data = self.document("growth.yaml")
        rows = data if isinstance(data, list) else []
        history: list[Any] = [raw.pop("points", {}) if isinstance(raw, dict) else {} for raw in rows]
        metrics = self.items(file, "", Metric, data, lambda x: x.slug)
        points: list[MetricPoint] = []
        for metric in metrics:
            where = f"{_nth('', metric.position)} › points"
            values = history[metric.position]
            if not isinstance(values, dict):
                self.problem(file, where, "Write one line per day, like 2027-01-31: 250")
                continue
            for day, value in values.items():
                raw = {"metric": metric.slug, "day": day, "value": value}
                if point := self.item(file, f"{where} › {day}", MetricPoint, raw):
                    points.append(point)
        return metrics, points


def _nth(name: str, index: int) -> str:
    return f"{name} › {index + 1}" if name else f"item {index + 1}"


def read(folder: Path, public: Path | None = None) -> Content:
    """Everything in content/. Raises ContentProblems with all problems at once.

    With `public`, also checks that the pictures and files it mentions are really there.
    """
    reader = _Reader(folder)

    file, data = reader.document("profile.yaml")
    lists: dict[str, Any] = {}
    if isinstance(data, dict):
        lists = {name: data.pop(name, None) for name in ("links", "services", "testimonials")}
    profile = None if data is None else reader.item(file, "", Profile, data)
    links = reader.items(file, "links", Link, lists.get("links"), lambda x: x.label)
    services = reader.items(file, "services", Service, lists.get("services"), lambda x: x.title)
    quotes = reader.items(file, "testimonials", Testimonial, lists.get("testimonials"), lambda x: x.quote)

    work = reader.pages("work", Work)
    posts = reader.pages("writing", Post)
    log_file, data = reader.document("log.yaml")
    log_entries = reader.items(log_file, "", LogEntry, data, lambda x: f"{x.day}: {x.title}")

    problems_before = len(reader.problems)
    metrics, points = reader.growth()
    growth_is_fine = len(reader.problems) == problems_before

    goals_file, data = reader.document("goals.yaml")
    goals = reader.items(goals_file, "", Goal, data, lambda x: f"{x.title} ({x.year})")
    known = {metric.slug for metric in metrics}
    for goal in goals:
        if growth_is_fine and goal.metric and goal.metric not in known:
            where = f"{_nth('', goal.position)} › metric"
            reader.problem(goals_file, where, f"growth.yaml has nothing with the slug {goal.metric}.")

    if public is not None:

        def check(source: Path, where: str, address: str) -> None:
            if address.startswith("/") and not (public / address[1:]).is_file():
                reader.problem(source, where, f"There is no file at web/public{address}")

        for name in ("photo", "resume", "pronunciation_audio"):
            check(file, name, getattr(profile, name, ""))
        for section, pages in (("work", work), ("writing", posts)):
            for page in pages:
                check(folder / section / f"{page.slug}.md", "cover", page.cover)

    if reader.problems or profile is None:
        raise ContentProblems(reader.problems)
    return Content(
        profile=profile,
        links=links,
        services=services,
        testimonials=quotes,
        work=work,
        posts=posts,
        metrics=metrics,
        metric_points=points,
        goals=goals,
        log_entries=log_entries,
    )


# ─── Writing ─────────────────────────────────────────────────────────────────────


class _Dumper(yaml.SafeDumper):
    pass


def _string(dumper: _Dumper, value: str) -> yaml.Node:
    return dumper.represent_scalar("tag:yaml.org,2002:str", value, style="|" if "\n" in value else None)


def _number(dumper: _Dumper, value: Decimal) -> yaml.Node:
    if value == value.to_integral_value():
        return dumper.represent_int(int(value))
    return dumper.represent_scalar("tag:yaml.org,2002:float", f"{value:f}".rstrip("0"))


def _sequence(dumper: _Dumper, value: list[Any]) -> yaml.Node:
    on_one_line = all(isinstance(item, str) for item in value)
    return dumper.represent_sequence("tag:yaml.org,2002:seq", value, flow_style=on_one_line)


_Dumper.add_representer(str, _string)
_Dumper.add_representer(Decimal, _number)
_Dumper.add_representer(list, _sequence)


def _yaml(data: object) -> str:
    return yaml.dump(data, Dumper=_Dumper, allow_unicode=True, sort_keys=False, width=100)


def in_order[T: (Link, Service, Testimonial, Metric, Goal)](items: Iterable[T]) -> list[T]:
    """Number items by where they stand, the way a list in a file does. Newest year first for goals."""

    def rank(item: T) -> tuple[int, int]:
        return (-item.year if isinstance(item, Goal) else 0, item.position)

    return [item.model_copy(update={"position": index}) for index, item in enumerate(sorted(items, key=rank))]


def _settings(item: Editable, *, skip: Sequence[str] = ("position",)) -> dict[str, Any]:
    return item.model_dump(exclude_defaults=True, exclude=set(skip))


def _list(items: Sequence[dict[str, Any]]) -> str:
    # A blank line between items, because that is how anyone would write it by hand.
    return "\n".join(_yaml([item]) for item in items) if items else "[]\n"


def render(content: Content) -> dict[str, str]:
    """The folder as file names and text. Reading it back gives the same content."""
    files = {"profile.yaml": _yaml(content.profile.model_dump())}
    for name, items in (
        ("links", in_order(content.links)),
        ("services", in_order(content.services)),
        ("testimonials", in_order(content.testimonials)),
    ):
        files["profile.yaml"] += "\n" + _yaml({name: [_settings(item) for item in items]})

    points: dict[str, dict[date, Decimal]] = {}
    for point in sorted(content.metric_points, key=lambda p: p.day):
        points.setdefault(point.metric, {})[point.day] = point.value
    files["growth.yaml"] = _list(
        [{**_settings(m), "points": points.get(m.slug, {})} for m in in_order(content.metrics)]
    )
    files["goals.yaml"] = _list([_settings(goal) for goal in in_order(content.goals)])
    newest_first = sorted(content.log_entries, key=lambda e: (-e.day.toordinal(), e.title))
    files["log.yaml"] = _list([_settings(entry) for entry in newest_first])

    for folder, pages in (("work", content.work), ("writing", content.posts)):
        for page in pages:
            head = _yaml(_settings(page, skip=("slug", "body")))
            files[f"{folder}/{page.slug}.md"] = f"---\n{head}---\n\n{page.body}\n"
    return files


@dataclass(frozen=True)
class FileChanges:
    write: dict[str, str]
    remove: list[str]

    def __bool__(self) -> bool:
        return bool(self.write or self.remove)


def compare(folder: Path, content: Content) -> FileChanges:
    """What has to change for the folder to hold this content.

    Compares meaning, not text, so a file that already says the same thing keeps your comments.
    """
    after = render(content)
    try:
        before = render(read(folder))
    except ContentProblems:
        before = {}
    pages = [
        page.relative_to(folder).as_posix()
        for section in ("work", "writing")
        for page in sorted((folder / section).glob("*.md"))
        if not page.name.startswith("_")
    ]
    return FileChanges(
        write={name: text for name, text in after.items() if before.get(name) != text},
        remove=[name for name in pages if name not in after],
    )


def _opening_comments(file: Path) -> str:
    """The explanation at the top of a file, so rewriting the file does not lose it."""
    if not file.exists():
        return HEADER
    lines = file.read_text(encoding="utf-8-sig").splitlines()
    comments = "\n".join(takewhile(lambda line: not line or line.startswith("#"), lines)).strip()
    return f"{comments}\n\n" if comments else HEADER


def write(folder: Path, changes: FileChanges) -> None:
    for name, text in changes.write.items():
        file = folder / name
        file.parent.mkdir(parents=True, exist_ok=True)
        opening = _opening_comments(file) if file.suffix == ".yaml" else ""
        file.write_text(opening + text, encoding="utf-8", newline="\n")
    for name in changes.remove:
        (folder / name).unlink()
