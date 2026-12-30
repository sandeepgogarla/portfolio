"""YAML the way people write it: read without surprises, and changed without losing a comment."""

import math
import re
from collections.abc import Hashable
from dataclasses import dataclass
from decimal import Decimal
from difflib import SequenceMatcher
from textwrap import indent
from typing import Any, TypeGuard

import yaml

type Settings = dict[str, Any]
type Edit = tuple[int, int, str]  # from, to, what goes there instead


@dataclass(frozen=True)
class Default:
    """A value that goes without saying. It is only written down where the setting is listed already."""

    value: Any


class Lines(list[str]):
    """Sentences. Each one gets a line of its own, where a list of words fits on one: [this, that]."""


# ─── Reading ─────────────────────────────────────────────────────────────────────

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


def load(text: str) -> Any:
    return yaml.load(text, Loader=_Loader)  # noqa: S506 - _Loader is a SafeLoader


# ─── Writing ─────────────────────────────────────────────────────────────────────


class _Dumper(yaml.SafeDumper):
    def increase_indent(self, flow: bool = False, indentless: bool = False) -> None:
        super().increase_indent(flow, False)  # a list is indented below its name

    def ignore_aliases(self, data: object) -> bool:
        return True  # write a value again instead of pointing to where it appeared first


def _nothing(dumper: _Dumper) -> yaml.Node:
    return dumper.represent_scalar(_NULL, "")


def _string(dumper: _Dumper, value: str) -> yaml.Node:
    if not value:
        return _nothing(dumper)
    if "\n" in value:
        return dumper.represent_scalar("tag:yaml.org,2002:str", f"{value}\n", style="|")
    return dumper.represent_scalar("tag:yaml.org,2002:str", value)


def _number(dumper: _Dumper, value: Decimal) -> yaml.Node:
    if value == value.to_integral_value():
        return dumper.represent_int(int(value))
    return dumper.represent_scalar("tag:yaml.org,2002:float", f"{value:f}".rstrip("0"))


def _sequence(dumper: _Dumper, value: list[Any]) -> yaml.Node:
    if not value:
        return _nothing(dumper)
    on_one_line = not isinstance(value, Lines) and all(isinstance(item, str) for item in value)
    return dumper.represent_sequence("tag:yaml.org,2002:seq", value, flow_style=on_one_line)


def _settings(dumper: _Dumper, value: Settings) -> yaml.Node:
    if not value:
        return _nothing(dumper)
    said = {name: item for name, item in value.items() if not isinstance(item, Default)}
    return dumper.represent_mapping("tag:yaml.org,2002:map", said)


_Dumper.add_representer(str, _string)
_Dumper.add_representer(Decimal, _number)
_Dumper.add_representer(list, _sequence)
_Dumper.add_representer(Lines, _sequence)
_Dumper.add_representer(dict, _settings)
_Dumper.add_representer(Default, lambda dumper, default: dumper.represent_data(default.value))
_Dumper.add_representer(type(None), lambda dumper, _: _nothing(dumper))


def dump(data: Settings | list[Settings]) -> str:
    if isinstance(data, list):
        # A blank line between items, because that is how anyone would write it by hand.
        return "\n".join(_dump([item]) for item in data)
    return _dump(data)


def _dump(data: object) -> str:
    return yaml.dump(data, Dumper=_Dumper, allow_unicode=True, sort_keys=False, width=math.inf)


# ─── Changing ────────────────────────────────────────────────────────────────────


def update(text: str, old: Any, new: Settings | list[Settings]) -> str:
    """Change `text`, which says `old`, so that it says `new`.

    Only settings that differ are touched. Everything else stays as it is: comments, order and spelling.
    """
    text = f"{text.rstrip()}\n"
    node = _parse(text)
    if isinstance(node, yaml.MappingNode) and isinstance(new, dict):
        return _apply(text, _change_settings(text, node, old, new))
    if isinstance(new, dict):
        return dump(new)
    if node is None:  # nothing but comments so far
        return f"{text}\n{dump(new)}".lstrip()
    if _has_items(node):
        return _apply(text, [_change_items(text, node, old, new)])
    return _apply(text, [(node.start_mark.index, _next_line(text, _end(text, node)), dump(new))])


def _parse(text: str) -> Any:
    return yaml.compose(text, Loader=_Loader)


def _apply(text: str, edits: list[Edit]) -> str:
    done, at = [], 0
    for start, end, instead in sorted(edits, key=lambda edit: edit[:2]):
        done += [text[at:start], instead]
        at = end
    return "".join([*done, text[at:]])


def _change_settings(text: str, node: yaml.MappingNode, old: Settings, new: Settings) -> list[Edit]:
    listed = {name.value: (name, value) for name, value in node.value}
    margin = " " * node.start_mark.column
    edits: list[Edit] = []
    # A setting that is not listed yet goes below the one before it.
    below = _next_line(text, _end(text, node.value[0][1]))
    for name, value in new.items():
        if name not in listed:
            if not isinstance(value, Default) and value not in ("", None, [], {}):
                edits.append((below, below, indent(_dump({name: value}), margin)))
            continue
        name_node, value_node = listed[name]
        below = _next_line(text, _end(text, value_node))
        if value == old[name]:
            continue
        if isinstance(value, list) and _has_items(value_node):
            edits.append(_change_items(text, value_node, old[name], value))
        else:
            anew = _like(text, value_node, indent(_dump({name: _said(value)}), margin))
            edits.append((name_node.start_mark.index, below, anew.removeprefix(margin)))
    return edits


def _change_items(text: str, node: yaml.SequenceNode, old: list[Any], new: list[Any]) -> Edit:
    """Each item takes its text along, and the comments above it, wherever it ends up in the list."""
    starts = [_line(text, text.rindex("-", 0, item.start_mark.index)) for item in node.value]
    ends = [_next_line(text, _end(text, item)) for item in node.value]
    between = [text[end:start] for end, start in zip(ends, starts[1:], strict=False)]
    margin = text[starts[0] :].partition("-")[0]
    apart = between[0].startswith("\n") if between else not margin and isinstance(old[0], dict)

    items: list[str] = []
    for item, origin in zip(new, _origins(old, new), strict=True):
        anew = indent(_dump(Lines([item])), margin)
        if origin is None:
            items.append(anew)
            continue
        its_text = text[starts[origin] : ends[origin]]
        if item != old[origin]:
            its_node = _parse(its_text).value[0]
            if isinstance(its_node, yaml.MappingNode) and not its_node.flow_style:
                its_text = _apply(its_text, _change_settings(its_text, its_node, old[origin], item))
            else:  # one sentence, or {all: on, one: line}
                its_text = _like(its_text, its_node, anew)
        # What stands above the first item belongs to the whole list, and stays where it is.
        above = re.sub(r"\A\s*\n", "", between[origin - 1]) if origin else ""
        items.append(above + its_text)
    return starts[0], ends[-1], ("\n" if apart else "").join(items)


def _origins(old: list[Any], new: list[Any]) -> list[int | None]:
    """Which old item each new one was: first the ones that are the same, then the most similar ones."""
    left = list(range(len(old)))
    origins: list[int | None] = []
    for item in new:
        same = next((index for index in left if old[index] == item), None)
        if same is not None:
            left.remove(same)
        origins.append(same)
    for position, item in enumerate(new):
        if origins[position] is None and left:
            closest = max(left, key=lambda index: _likeness(old[index], item))
            if _likeness(old[closest], item) >= 0.5:
                left.remove(closest)
                origins[position] = closest
    return origins


def _likeness(one: Any, other: Any) -> float:
    if isinstance(one, str):
        return SequenceMatcher(None, one, other).ratio()
    said = [n for n in one if not (isinstance(one[n], Default) and isinstance(other[n], Default))]
    return sum(one[name] == other[name] for name in said) / len(said)


def _said(value: Any) -> Any:
    return value.value if isinstance(value, Default) else value


def _has_items(node: yaml.Node | None) -> TypeGuard[yaml.SequenceNode]:
    """Whether this is a list with a dash before each item."""
    return isinstance(node, yaml.SequenceNode) and not node.flow_style and len(node.value) > 0


def _end(text: str, node: yaml.Node) -> int:
    """Where a value stops. PyYAML's own answer includes the blank lines and comments that follow."""
    if isinstance(node, yaml.CollectionNode) and node.value and not node.flow_style:
        last = node.value[-1]
        return _end(text, last[1] if isinstance(last, tuple) else last)
    start, end = node.start_mark.index, node.end_mark.index
    return start + len(text[start:end].rstrip())


def _like(text: str, node: yaml.Node, anew: str) -> str:
    """`anew`, with the comment that is behind the old value. It stays in its column if there is room."""
    end = _end(text, node)
    comment = text[end : _next_line(text, end) - 1].strip()
    if not comment or (isinstance(node, yaml.CollectionNode) and not node.flow_style):
        return anew
    column = text.index("#", end) - _line(text, end)
    line, _, more = anew.partition("\n")
    return f"{line}{' ' * max(column - len(line), 2)}{comment}\n{more}"


def _line(text: str, position: int) -> int:
    return text.rfind("\n", 0, position) + 1


def _next_line(text: str, position: int) -> int:
    return text.index("\n", position) + 1
