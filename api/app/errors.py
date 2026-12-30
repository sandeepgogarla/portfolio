"""One error shape for the whole API: a stable code to branch on, and a sentence a person can act on."""

from collections.abc import Iterable, Mapping, Sequence
from typing import Any

import psycopg
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from psycopg_pool import PoolTimeout
from starlette.exceptions import HTTPException

from . import logs


class ApiError(Exception):
    def __init__(
        self,
        status: int,
        code: str,
        message: str,
        *,
        fields: Mapping[str, str] | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.fields = dict(fields or {})
        self.headers = dict(headers or {})

    def response(self) -> JSONResponse:
        body = {"error": {"code": self.code, "message": self.message, "fields": self.fields}}
        return JSONResponse(body, status_code=self.status, headers=self.headers)


def not_configured(message: str) -> ApiError:
    """The site treats this code as "no database yet" and serves its bundled content instead."""
    return ApiError(503, "NOT_CONFIGURED", message)


def not_found(what: str) -> ApiError:
    return ApiError(404, "NOT_FOUND", f"{what} does not exist.")


# Pydantic's wording is written for programmers. These sentences appear next to form fields and in the
# output of `npm run content`, so they say what to do.
def explain(error: Mapping[str, Any]) -> str:
    kind = str(error["type"])
    ctx: Mapping[str, Any] = error.get("ctx") or {}
    match kind:
        case "missing":
            return "This is required."
        case "string_too_short":
            shortest = ctx["min_length"]
            return "This is required." if shortest == 1 else f"Use at least {shortest} characters."
        case "string_too_long":
            return f"Keep this under {ctx['max_length']} characters."
        case "string_type":
            return "This should be text. If it contains a colon, put quotes around it."
        case "list_type":
            return "This should be a list, like [first, second]."
        case "literal_error" | "enum":
            return f"Use one of these: {ctx['expected']}."
        case "extra_forbidden":
            return "There is no setting with this name. Check the spelling."
        case "greater_than":
            return f"Use a number above {ctx['gt']}."
        case "greater_than_equal":
            return f"Use {ctx['ge']} or more."
        case "less_than_equal":
            return f"Use {ctx['le']} or less."
        case "value_error":
            return str(ctx["error"])
        case _ if kind.startswith(("date", "datetime")):
            return "Use a date like 2027-03-14."
        case _ if kind.startswith(("float", "int", "decimal")):
            return "Use a plain number, without commas or symbols."
        case _ if kind.startswith("bool"):
            return "Use true or false."
        case _:
            return f"{error['msg']}."


def explain_fields(errors: Iterable[Mapping[str, Any]], *, skip: Sequence[str] = ()) -> dict[str, str]:
    """Map each invalid field to one sentence. The first problem per field is enough to act on."""
    fields: dict[str, str] = {}
    for error in errors:
        path = [str(part) for part in error["loc"] if part not in skip]
        fields.setdefault(".".join(path) or "form", explain(error))
    return fields


# Constraints the database enforces that a form can trip over even after validation.
_CONFLICTS = {
    "work_slug_key": ("slug", "Another piece of work already uses this address."),
    "posts_slug_key": ("slug", "Another post already uses this address."),
    "metrics_slug_key": ("slug", "Another number already uses this short name."),
    "links_label_key": ("label", "You already have a link with this label."),
    "services_title_key": ("title", "You already have a service with this title."),
    "testimonials_quote_key": ("quote", "This quote is already there."),
    "goals_year_title_key": ("title", "You already have this goal for that year."),
    "log_entries_day_title_key": ("title", "This is already in the log for that day."),
}


def _from_database(exc: psycopg.Error, *, deleting: bool) -> ApiError | None:
    if isinstance(exc, psycopg.errors.UniqueViolation):
        field, message = _CONFLICTS.get(exc.diag.constraint_name or "", ("form", "This already exists."))
        return ApiError(409, "ALREADY_EXISTS", message, fields={field: message})
    if isinstance(exc, psycopg.errors.ForeignKeyViolation):
        # The only reference you can edit is from a goal to the number it follows.
        if deleting:
            message = "A goal follows this number. Point the goal at something else first."
            return ApiError(409, "IN_USE", message, fields={"form": message})
        message = "There is no number with this short name."
        return ApiError(422, "INVALID", message, fields={"metric": message})
    if isinstance(exc, psycopg.errors.IntegrityError):
        return ApiError(422, "INVALID", "Some of these values do not fit together.")
    if isinstance(exc, psycopg.errors.UndefinedTable | psycopg.errors.UndefinedColumn):
        return not_configured("The database tables are missing or out of date. Run `npm run content`.")
    if isinstance(exc, PoolTimeout | psycopg.OperationalError):
        return ApiError(503, "DATABASE_UNAVAILABLE", "The database is not answering. Try again in a minute.")
    return None


def install(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    def on_api_error(_: Request, exc: ApiError) -> JSONResponse:
        return exc.response()

    @app.exception_handler(RequestValidationError)
    def on_invalid_input(_: Request, exc: RequestValidationError) -> JSONResponse:
        fields = explain_fields(exc.errors(), skip=("body", "query", "path"))
        return ApiError(422, "INVALID", "Some fields need another look.", fields=fields).response()

    @app.exception_handler(HTTPException)
    def on_http_error(_: Request, exc: HTTPException) -> JSONResponse:
        code = {404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}.get(exc.status_code, "HTTP_ERROR")
        return ApiError(exc.status_code, code, str(exc.detail), headers=exc.headers).response()

    @app.exception_handler(psycopg.Error)
    def on_database_error(request: Request, exc: psycopg.Error) -> JSONResponse:
        known = _from_database(exc, deleting=request.method == "DELETE")
        if known is None:
            logs.error("database.failed", exc)
            return ApiError(500, "INTERNAL", "Something broke on our side.").response()
        if known.status >= 500:
            # The caller did nothing wrong and somebody has to look, so this one is an error.
            logs.error("database.unusable", exc, code=known.code)
        return known.response()
