"""Structured logs: one JSON object per line, each carrying the request it belongs to."""

import json
import logging
import sys
import traceback
from contextvars import ContextVar
from datetime import UTC, datetime
from typing import Any

request_id: ContextVar[str] = ContextVar("request_id", default="")

logger = logging.getLogger("portfolio")


class JsonFormatter(logging.Formatter):
    def __init__(self, environment: str) -> None:
        super().__init__()
        self.environment = environment

    def format(self, record: logging.LogRecord) -> str:
        line: dict[str, Any] = {
            "timestamp": datetime.fromtimestamp(record.created, UTC).isoformat(timespec="milliseconds"),
            "level": record.levelname.lower(),
            "service": "portfolio-api",
            "environment": self.environment,
            "event": record.getMessage(),
        }
        if rid := request_id.get():
            line["request_id"] = rid
        line.update(getattr(record, "context", {}))
        if record.exc_info and record.exc_info[1]:
            line["error"] = type(record.exc_info[1]).__name__
            line["stack"] = "".join(traceback.format_exception(record.exc_info[1]))
        return json.dumps(line, default=str)


def configure(level: str, environment: str) -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter(environment))
    root = logging.getLogger()
    root.handlers[:] = [handler]
    root.setLevel(logging.WARNING)
    logger.setLevel(level.upper())
    # The request log below replaces uvicorn's, which has no structure and no request ID.
    logging.getLogger("uvicorn.access").disabled = True


def info(event: str, **context: Any) -> None:
    logger.info(event, extra={"context": context})


def warn(event: str, **context: Any) -> None:
    logger.warning(event, extra={"context": context})


def error(event: str, exc: BaseException | None = None, **context: Any) -> None:
    logger.error(event, exc_info=exc, extra={"context": context})
