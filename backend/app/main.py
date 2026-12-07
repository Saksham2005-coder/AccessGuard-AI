"""FastAPI application factory, lifespan, middleware and route registration."""

import time
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import cast

from fastapi import FastAPI, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select, text

from app.api.router import api_v1_router
from app.api.v1.health import router as health_router
from app.config import Settings, get_settings
from app.core.errors import (
    AppException,
    ErrorBody,
    ErrorResponse,
    app_exception_handler,
    unhandled_exception_handler,
    validation_exception_handler,
)
from app.core.logging import get_logger, setup_logging
from app.core.rate_limit import SlidingWindowRateLimiter
from app.core.request_context import get_request_id, set_request_id
from app.core.security import get_password_hash
from app.db.base import Base
from app.db.models import *  # noqa: F403
from app.db.models.user import User
from app.db.session import close_db_engine, get_engine, get_session_maker
from app.scanner.browser import browser_manager

logger = get_logger("main")


async def _ensure_schema_and_seed_admin(settings: Settings) -> None:
    """Ensure SQLite dev schemas include latest tables/columns and provision admin account."""
    if settings.APP_ENV == "test":
        return

    engine = get_engine()
    try:
        async with engine.begin() as conn:
            if "sqlite" in settings.DATABASE_URL:
                cols_res = await conn.execute(text("PRAGMA table_info(users)"))
                cols = {row[1] for row in cols_res.fetchall()}
                if cols and "role" not in cols:
                    await conn.execute(
                        text("ALTER TABLE users ADD COLUMN role VARCHAR(32) NOT NULL DEFAULT 'user'")
                    )
                vr_cols_res = await conn.execute(text("PRAGMA table_info(validation_results)"))
                vr_cols = {row[1] for row in vr_cols_res.fetchall()}
                if vr_cols:
                    for col_name, col_ddl in (
                        ("outcome", "VARCHAR(32) NOT NULL DEFAULT 'FAILED'"),
                        ("inconclusive_reason", "VARCHAR(80)"),
                        ("reason_summary", "TEXT"),
                        ("targeted_rule_status", "VARCHAR(40)"),
                        ("before_html", "TEXT"),
                        ("after_html", "TEXT"),
                        ("environment_details", "JSON"),
                        ("patch_version", "VARCHAR(64)"),
                    ):
                        if col_name not in vr_cols:
                            await conn.execute(
                                text(f"ALTER TABLE validation_results ADD COLUMN {col_name} {col_ddl}")
                            )
            await conn.run_sync(Base.metadata.create_all)

        session_factory = get_session_maker()
        async with session_factory() as session:
            admin_email = settings.ADMIN_EMAIL.strip().lower()
            res = await session.execute(select(User).where(User.email == admin_email))
            admin_user = res.scalar_one_or_none()
            if admin_user is None:
                admin_user = User(
                    email=admin_email,
                    password_hash=get_password_hash(settings.ADMIN_PASSWORD),
                    display_name=settings.ADMIN_DISPLAY_NAME,
                    is_active=True,
                    role="admin",
                )
                session.add(admin_user)
                await session.commit()
                logger.info("Seeded platform administrator account", admin_email=admin_email)
            elif admin_user.role != "admin" or not admin_user.is_active:
                admin_user.role = "admin"
                admin_user.is_active = True
                await session.commit()
    except Exception as exc:
        logger.warning("Admin seed / schema sync skipped", error=str(exc))


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    """Application lifecycle management handling startup and shutdown hooks."""
    settings = get_settings()
    setup_logging(settings.APP_ENV)
    logger.info(
        "AccessGuard AI starting up",
        environment=settings.APP_ENV,
        version=settings.APP_VERSION,
        llm_provider=settings.LLM_PROVIDER,
    )

    # Validate security constraints in production
    settings.validate_runtime_security()
    await _ensure_schema_and_seed_admin(settings)

    yield

    logger.info("AccessGuard AI shutting down")
    await browser_manager.close()
    await close_db_engine()


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    app_settings = settings or get_settings()

    app = FastAPI(
        title=app_settings.APP_NAME,
        version=app_settings.APP_VERSION,
        description="Automated accessibility scanning, WCAG RAG, and human-approved remediation.",
        lifespan=lifespan,
        docs_url="/docs" if app_settings.APP_ENV != "production" else None,
        redoc_url="/redoc" if app_settings.APP_ENV != "production" else None,
    )

    rate_limiter = SlidingWindowRateLimiter(app_settings.REDIS_URL)

    # 1. Request ID, Rate Limiting, and Access Logging Middleware
    @app.middleware("http")
    async def request_id_and_logging_middleware(request: Request, call_next) -> Response:
        inbound_req_id = request.headers.get("X-Request-ID")
        req_id = set_request_id(inbound_req_id)
        start_time = time.perf_counter()

        forwarded_for = request.headers.get("X-Forwarded-For")
        client_ip = (
            forwarded_for.split(",")[0].strip()
            if forwarded_for
            else (request.client.host if request.client else "unknown")
        )

        if (
            app_settings.RATE_LIMIT_ENABLED
            and app_settings.APP_ENV != "test"
            and request.method != "OPTIONS"
            and not request.url.path.startswith("/health")
        ):
            path = request.url.path
            limit: int | None = None
            bucket_name = "general"
            if path == f"{app_settings.API_V1_PREFIX}/auth/refresh" and request.method == "POST":
                limit = max(app_settings.RATE_LIMIT_AUTH_PER_MINUTE * 4, 120)
                bucket_name = "auth_refresh"
            elif path.startswith(f"{app_settings.API_V1_PREFIX}/auth/") and request.method == "POST":
                limit = app_settings.RATE_LIMIT_AUTH_PER_MINUTE
                bucket_name = "auth"
            elif path.endswith("/scans") and request.method == "POST":
                limit = app_settings.RATE_LIMIT_SCAN_PER_MINUTE
                bucket_name = "scan"
            elif path.endswith("/github/webhook") and request.method == "POST":
                limit = app_settings.RATE_LIMIT_WEBHOOK_PER_MINUTE
                bucket_name = "webhook"

            if limit is not None:
                allowed, retry_after = await rate_limiter.is_allowed(
                    f"{bucket_name}:{client_ip}",
                    limit=limit,
                )
                if not allowed:
                    logger.warning(
                        "HTTP rate limit exceeded",
                        bucket=bucket_name,
                        client_ip=client_ip,
                        path=path,
                        request_id=req_id,
                    )
                    payload = ErrorResponse(
                        error=ErrorBody(
                            code="RATE_LIMIT_EXCEEDED",
                            message="Too many requests. Please wait before retrying.",
                            request_id=get_request_id(),
                            details={"retry_after_seconds": retry_after},
                        )
                    )
                    return JSONResponse(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        content=payload.model_dump(),
                        headers={"Retry-After": str(retry_after), "X-Request-ID": req_id},
                    )

        logger.info(
            "Request started",
            method=request.method,
            path=request.url.path,
            client_ip=client_ip,
            request_id=req_id,
        )

        response: Response = cast(Response, await call_next(request))

        duration_ms = round((time.perf_counter() - start_time) * 1000, 2)
        response.headers["X-Request-ID"] = req_id

        logger.info(
            "Request completed",
            method=request.method,
            path=request.url.path,
            status_code=response.status_code,
            duration_ms=duration_ms,
            request_id=req_id,
        )
        return response

    # 2. CORS Middleware with Explicit Origin Allowlist
    app.add_middleware(
        CORSMiddleware,
        allow_origins=app_settings.FRONTEND_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
        expose_headers=["X-Request-ID"],
    )

    # 3. Centralized Exception Handlers
    app.add_exception_handler(AppException, app_exception_handler)
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    app.add_exception_handler(Exception, unhandled_exception_handler)

    # 4. Root Health Probes (Direct access for container health checks)
    app.include_router(health_router)

    # 5. Versioned API Router
    app.include_router(api_v1_router, prefix=app_settings.API_V1_PREFIX)

    return app


app = create_app()
