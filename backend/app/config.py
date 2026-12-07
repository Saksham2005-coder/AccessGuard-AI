"""Application configuration using Pydantic Settings."""

from functools import lru_cache
from typing import Annotated, Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """AccessGuard AI application settings parsed from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application Information
    APP_ENV: Literal["development", "test", "production"] = "development"
    APP_NAME: str = "AccessGuard AI"
    APP_VERSION: str = "0.1.0"
    API_V1_PREFIX: str = "/api/v1"
    LOG_LEVEL: str = "INFO"

    # CORS Configuration
    FRONTEND_ORIGINS: Annotated[list[str], NoDecode] = Field(
        default=["http://localhost:5173", "http://127.0.0.1:5173"]
    )

    # Database & Infrastructure
    DATABASE_URL: str = Field(
        default="postgresql+psycopg://accessguard:change-me@localhost:5432/accessguard"
    )
    DB_POOL_SIZE: int = Field(default=5, ge=1, le=100)
    DB_MAX_OVERFLOW: int = Field(default=10, ge=0, le=100)
    REDIS_URL: str = Field(default="redis://localhost:6379/0")
    QDRANT_URL: str = Field(default="http://localhost:6333")
    QDRANT_COLLECTION: str = "wcag_knowledge"

    # Security & Tokens
    JWT_SECRET_KEY: str = Field(default="local-dev-secret-key-change-in-production-min-32-chars")
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_MINUTES: int = 30
    JWT_REFRESH_TOKEN_DAYS: int = 7
    COOKIE_SECURE: bool = False
    COOKIE_DOMAIN: str | None = None
    COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"

    # Rate Limiting & Worker Concurrency
    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_AUTH_PER_MINUTE: int = Field(default=30, ge=1, le=1000)
    RATE_LIMIT_SCAN_PER_MINUTE: int = Field(default=20, ge=1, le=1000)
    RATE_LIMIT_WEBHOOK_PER_MINUTE: int = Field(default=120, ge=1, le=5000)
    CELERY_WORKER_CONCURRENCY: int = Field(default=2, ge=1, le=16)

    # LLM Providers (No external keys needed for mock provider in Phases 1-9)
    LLM_PROVIDER: Literal["mock", "gemini", "groq"] = "mock"
    GEMINI_API_KEY: str | None = None
    GROQ_API_KEY: str | None = None
    GEMINI_MODEL: str | None = None
    GROQ_MODEL: str | None = None

    # Knowledge Retrieval & Embeddings (Local, no external API keys)
    EMBEDDING_MODEL: str = "sentence-transformers/all-MiniLM-L6-v2"
    RERANKER_ENABLED: bool = False
    RERANKER_MODEL: str = "cross-encoder/ms-marco-MiniLM-L-6-v2"

    # Scanner Limits & Timeouts (Server Hard Bounds)
    MAX_SCAN_PAGES: int = Field(default=20, ge=1, le=100)
    MAX_CRAWL_DEPTH: int = Field(default=2, ge=0, le=5)
    PAGE_TIMEOUT_SECONDS: int = Field(default=25, ge=5, le=120)
    SCAN_TOTAL_TIMEOUT_SECONDS: int = Field(default=300, ge=30, le=1800)
    MAX_RESPONSE_BYTES: int = Field(default=5_000_000, ge=100_000, le=50_000_000)
    MAX_HTML_EVIDENCE_CHARS: int = Field(default=12_000, ge=500, le=50_000)
    ARTIFACT_STORAGE_DIR: str = "/app/storage"

    # Security & SSRF
    TEST_ALLOW_LOOPBACK: bool = False

    # Built-in Admin Account Configuration
    ADMIN_EMAIL: str = "admin@accessguard.ai"
    ADMIN_PASSWORD: str = "AccessGuardAdmin!2026"
    ADMIN_DISPLAY_NAME: str = "Platform Administrator"

    @field_validator(
        "GEMINI_API_KEY",
        "GROQ_API_KEY",
        "GEMINI_MODEL",
        "GROQ_MODEL",
        "COOKIE_DOMAIN",
        mode="before",
    )
    @classmethod
    def empty_str_to_none(cls, value: object) -> object:
        """Convert empty strings from environment variables to None."""
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("FRONTEND_ORIGINS", mode="before")
    @classmethod
    def parse_frontend_origins(cls, value: object) -> list[str]:
        """Parse JSON array or comma-separated string into origin list."""
        if isinstance(value, str):
            stripped = value.strip()
            if stripped.startswith("["):
                import json

                try:
                    parsed = json.loads(stripped)
                    if isinstance(parsed, list):
                        return [str(origin).strip() for origin in parsed if str(origin).strip()]
                except json.JSONDecodeError:
                    pass
            return [origin.strip() for origin in stripped.split(",") if origin.strip()]
        if isinstance(value, list):
            return [str(origin).strip() for origin in value if str(origin).strip()]
        return ["http://localhost:5173"]

    @field_validator("JWT_SECRET_KEY")
    @classmethod
    def validate_jwt_secret(cls, value: str, _info: object) -> str:
        """Ensure JWT secret meets minimum security criteria in production."""
        # In production, require at least 32 characters and reject default placeholder
        if len(value) < 16:
            raise ValueError("JWT_SECRET_KEY must be at least 16 characters long.")
        return value

    def validate_runtime_security(self) -> None:
        """Validate critical configuration constraints at startup."""
        if self.APP_ENV == "production":
            if self.TEST_ALLOW_LOOPBACK:
                raise ValueError("TEST_ALLOW_LOOPBACK must never be True in production.")
            if "change-me" in self.DATABASE_URL:
                raise ValueError("Default DATABASE_URL credentials detected in production.")
            if "local-dev-secret" in self.JWT_SECRET_KEY:
                raise ValueError("Default JWT_SECRET_KEY detected in production.")
            if len(self.JWT_SECRET_KEY) < 32:
                raise ValueError("JWT_SECRET_KEY must be at least 32 characters long in production.")
            if not self.COOKIE_SECURE:
                raise ValueError("COOKIE_SECURE must be True in production.")


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings singleton."""
    return Settings()
