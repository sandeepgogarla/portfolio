"""Reads and writes the content/ folder.

    content/profile.yaml     who you are, links, services, testimonials
    content/work/*.md        one file per product, project or client job
    content/writing/*.md     one file per post
    content/growth.yaml      numbers you follow over time
    content/goals.yaml       what you want from the year
    content/log.yaml         one line per thing that happened

Reading reports every problem it finds at once, in words, with the file and setting it belongs to.
"""

import shutil
from collections import Counter
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any

import yaml
from pydantic import ValidationError

from . import yaml_text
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
from .yaml_text import Default, Lines, Settings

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
            data = yaml_text.load(text)
        except yaml.YAMLError as exc:
            mark = getattr(exc, "problem_mark", None)
            problem = str(getattr(exc, "problem", ""))
            message = (
                "This is not valid YAML. If the text contains a colon or a #, or starts with a symbol "
                "such as * or [, put quotes around it."
            )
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
                loc = (part + 1 if isinstance(part, int) else part for part in error["loc"])
                path = [where, *map(str, loc)]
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
            parts = _split(text)
            if parts is None:
                self.problem(file, "", "Start the file with settings between two lines of ---")
                continue
            head, body = parts
            data = self.yaml(file, head, first_line=2)
            if data is None:
                continue
            if isinstance(data, dict):
                for reserved in {"slug", "body"} & data.keys():
                    self.problem(file, reserved, "Leave this out. It comes from the file itself.")
                data = {**data, "slug": file.stem, "body": body}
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


def _split(text: str) -> tuple[str, str] | None:
    """The settings of a page, and its text."""
    opening, _, rest = text.partition("\n")
    head, closing, body = rest.partition("\n---")
    return (head, body.partition("\n")[2]) if opening.strip() == "---" and closing else None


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
        for item in work:
            check(folder / "work" / f"{item.slug}.md", "logo", item.logo)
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


@dataclass(frozen=True)
class _Page:
    settings: Settings
    text: str


def in_order[T: (Link, Service, Testimonial, Metric, Goal)](items: Iterable[T]) -> list[T]:
    """Number items by where they stand, the way a list in a file does. Newest year first for goals."""

    def rank(item: T) -> tuple[int, int]:
        return (-item.year if isinstance(item, Goal) else 0, item.position)

    return [item.model_copy(update={"position": index}) for index, item in enumerate(sorted(items, key=rank))]


def _tidy(content: Content) -> Content:
    """The same content, with every list in the order its file should have."""
    return content.model_copy(
        update={
            "links": in_order(content.links),
            "services": in_order(content.services),
            "testimonials": in_order(content.testimonials),
            "metrics": in_order(content.metrics),
            "goals": in_order(content.goals),
            "log_entries": sorted(content.log_entries, key=lambda e: (-e.day.toordinal(), e.title)),
        }
    )


def _settings(item: Editable, *, skip: Sequence[str] = ("position",)) -> Settings:
    settings: Settings = {}
    for name, field in type(item).model_fields.items():
        value = getattr(item, name)
        if name in skip:
            continue
        if not field.is_required() and value == field.get_default():
            settings[name] = Default(value)
        else:
            settings[name] = Lines(value) if name == "story" else value
    return settings


def _files(content: Content) -> dict[str, Settings | list[Settings] | _Page]:
    """What every file has to say."""
    points: dict[str, dict[date, Decimal]] = {metric.slug: {} for metric in content.metrics}
    for point in sorted(content.metric_points, key=lambda point: point.day):
        points[point.metric][point.day] = point.value

    files: dict[str, Settings | list[Settings] | _Page] = {
        "profile.yaml": {
            **_settings(content.profile),
            "links": [_settings(link) for link in content.links],
            "services": [_settings(service) for service in content.services],
            "testimonials": [_settings(testimonial) for testimonial in content.testimonials],
        },
        "growth.yaml": [{**_settings(metric), "points": points[metric.slug]} for metric in content.metrics],
        "goals.yaml": [_settings(goal) for goal in content.goals],
        "log.yaml": [_settings(entry) for entry in content.log_entries],
    }
    for folder, pages in (("work", content.work), ("writing", content.posts)):
        for page in pages:
            files[f"{folder}/{page.slug}.md"] = _Page(_settings(page, skip=("slug", "body")), page.body)
    return files


def _new_text(says: Settings | list[Settings] | _Page) -> str:
    if isinstance(says, _Page):
        return f"---\n{yaml_text.dump(says.settings)}---\n\n{says.text}\n"
    return HEADER + yaml_text.dump(says)


def _changed_text(file: Path, old: Any, new: Settings | list[Settings] | _Page) -> str:
    """Your file with the new values in it."""
    text = file.read_text(encoding="utf-8-sig")
    try:
        if not isinstance(new, _Page):
            return yaml_text.update(text, old, new)
        head, body = _split(text) or ("", "")
        head = yaml_text.update(head, old.settings, new.settings)
        return f"---\n{head}---\n{body if old.text == new.text else f'\n{new.text}\n'}"
    except yaml.YAMLError:  # an item that makes no sense without the rest of the file
        return _new_text(new)


@dataclass(frozen=True)
class FileChanges:
    write: dict[str, str]
    remove: list[str]

    def __bool__(self) -> bool:
        return bool(self.write or self.remove)


def compare(folder: Path, content: Content) -> FileChanges:
    """What has to change for the folder to hold this content.

    Compares meaning, not text. A file that already says the same thing is left alone, and in the others
    only the settings that differ change, so your comments stay.
    """
    wanted = _files(_tidy(content))
    pages = [
        page.relative_to(folder).as_posix()
        for section in ("work", "writing")
        for page in sorted((folder / section).glob("*.md"))
        if not page.name.startswith("_")
    ]
    remove = [name for name in pages if name not in wanted]
    try:
        found = read(folder)
    except ContentProblems:
        return FileChanges({name: _new_text(says) for name, says in wanted.items()}, remove)

    current, tidy = _files(found), _files(_tidy(found))
    different = [name for name, says in wanted.items() if tidy.get(name) != says]
    changed = {
        name: _changed_text(folder / name, current[name], wanted[name])
        for name in different
        if name in current
    }
    # Read the result back before anything is saved. A file that would say something else is written anew.
    result = _read_back(folder, FileChanges(changed, remove))
    correct = {name for name in changed if result.get(name) == wanted[name]}
    return FileChanges(
        {name: changed[name] if name in correct else _new_text(wanted[name]) for name in different}, remove
    )


def _read_back(folder: Path, changes: FileChanges) -> dict[str, Any]:
    """What the files would say after these changes."""
    with TemporaryDirectory() as name:
        copy = Path(shutil.copytree(folder, Path(name) / folder.name))
        write(copy, changes)
        try:
            return _files(_tidy(read(copy)))
        except ContentProblems:
            return {}


def write(folder: Path, changes: FileChanges) -> None:
    for name, text in changes.write.items():
        file = folder / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text, encoding="utf-8", newline="\n")
    for name in changes.remove:
        (folder / name).unlink()
