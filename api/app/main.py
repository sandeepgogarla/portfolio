"""The API. Private by design: the only client is the website's own server."""

import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import Depends, FastAPI
from pydantic import BaseModel
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from . import db, errors, logs
from .config import get_settings
from .errors import ApiError
from .routes import admin, jobs, public
from .security import require_api_secret


class RequestLog:
    """Gives every request an ID, logs one line when it ends, and turns a crash into a plain 500."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        incoming = dict(scope["headers"]).get(b"x-request-id", b"").decode("latin-1")
        rid = incoming if 0 < len(incoming) <= 100 and incoming.isprintable() else uuid4().hex
        token = logs.request_id.set(rid)
        started = time.perf_counter()
        status = 0

        async def send_with_id(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                message["headers"] = [*message.get("headers", []), (b"x-request-id", rid.encode("latin-1"))]
            await send(message)

        try:
            await self.app(scope, receive, send_with_id)
        except Exception as exc:
            logs.error("request.crashed", exc, method=scope["method"], path=scope["path"])
            if status == 0:
                crash = ApiError(500, "INTERNAL", "Something broke on our side.").response()
                await crash(scope, receive, send_with_id)
        finally:
            route = scope.get("route")
            logs.info(
                "request.finished",
                method=scope["method"],
                route=getattr(route, "path", "unmatched"),
                status=status,
                duration_ms=round((time.perf_counter() - started) * 1000, 1),
            )
            logs.request_id.reset(token)


@asynccontextmanager
async def _lifespan(_: FastAPI) -> AsyncIterator[None]:
    yield
    db.close()


class Health(BaseModel):
    status: str
    pool: dict[str, int] = {}


def create_app() -> FastAPI:
    settings = get_settings()
    logs.configure(settings.log_level, settings.environment)
    docs = settings.is_development
    app = FastAPI(
        title="Portfolio API",
        version="1.0.0",
        lifespan=_lifespan,
        docs_url="/docs" if docs else None,
        redoc_url=None,
        openapi_url="/openapi.json" if docs else None,
    )
    app.add_middleware(RequestLog)
    errors.install(app)

    app.include_router(public.router)
    app.include_router(jobs.router)
    app.include_router(admin.sign_in_router)
    app.include_router(admin.router)

    @app.get("/healthz", tags=["health"])
    def alive() -> Health:
        """The process answers. Says nothing about the database, so a database blip never restarts it."""
        return Health(status="ok")

    @app.get("/readyz", tags=["health"], dependencies=[Depends(require_api_secret)])
    def ready() -> Health:
        """The process can do its job for the site: they share a secret, and this runs a real query."""
        with db.transaction() as conn:
            conn.execute("select 1 from content_sync limit 1")
        return Health(status="ok", pool=db.pool_stats())

    return app


app = create_app()
