import os
"""Plumb API."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import db as dbmod
from . import roster
from .config import get_settings
from .models import ImmutableRecordError
from .routers import admin, auth, billing, calls, cron, program, public, records, security

log = logging.getLogger("plumb")
logging.basicConfig(level=logging.INFO)

MUTATING = {"POST", "PUT", "PATCH", "DELETE"}
# Endpoints that must accept requests without the CSRF header: Stripe calls the webhook directly,
# the free public check holds no session state, and the fingerprint unsubscribe is authorized by
# its signed per-firm token (mail clients POST it directly, RFC 8058).
CSRF_EXEMPT = {"/api/stripe/webhook", "/api/scan", "/api/fingerprint/unsubscribe"}
CSRF_HEADER = "x-requested-with"
CSRF_VALUE = "plumb"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    s = get_settings()
    if s.is_production:
        _ = s.session_secret  # fail fast if SESSION_SECRET is missing
    if s.auto_migrate:
        from .migrate import upgrade

        # DDL goes over the direct (unpooled) connection when the platform provides one.
        upgrade(os.environ.get("DATABASE_URL_UNPOOLED") or s.DATABASE_URL)
        with dbmod.SessionLocal() as db:
            roster.ensure_loaded(db)
    yield


def create_app() -> FastAPI:
    s = get_settings()
    docs = {} if not s.is_production else {"docs_url": None, "redoc_url": None, "openapi_url": None}
    app = FastAPI(title="Plumb API", version="0.1.0", lifespan=lifespan, **docs)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[s.APP_BASE_URL.rstrip("/")],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-Requested-With"],
    )

    @app.middleware("http")
    async def csrf_guard(request: Request, call_next):
        if (
            request.method in MUTATING
            and request.url.path.startswith("/api/")
            and request.url.path not in CSRF_EXEMPT
            and request.headers.get(CSRF_HEADER) != CSRF_VALUE
        ):
            return JSONResponse({"detail": "missing X-Requested-With: plumb header"}, status_code=403)
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "same-origin")
        if request.url.path.startswith("/api/") and "cache-control" not in response.headers:
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_req: Request, exc: StarletteHTTPException):
        detail = exc.detail if isinstance(exc.detail, str) else str(exc.detail)
        return JSONResponse({"detail": detail}, status_code=exc.status_code, headers=getattr(exc, "headers", None))

    @app.exception_handler(RequestValidationError)
    async def validation_error(_req: Request, exc: RequestValidationError):
        parts = []
        for err in exc.errors():
            loc = ".".join(str(p) for p in err.get("loc", []) if p not in ("body", "query", "path"))
            msg = str(err.get("msg", "invalid")).removeprefix("Value error, ")
            parts.append(f"{loc}: {msg}" if loc else msg)
        return JSONResponse({"detail": "; ".join(parts) or "invalid request"}, status_code=422)

    @app.exception_handler(ImmutableRecordError)
    async def immutable_error(_req: Request, exc: ImmutableRecordError):
        return JSONResponse({"detail": str(exc)}, status_code=409)

    @app.exception_handler(Exception)
    async def unhandled(_req: Request, exc: Exception):
        log.exception("unhandled error: %s", exc)
        return JSONResponse({"detail": "internal error"}, status_code=500)

    for r in (auth.router, public.router, calls.router, records.router, program.router, billing.router, admin.router,
              cron.router, security.router):
        app.include_router(r)
    return app


app = create_app()
