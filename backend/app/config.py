"""Runtime settings, read from the environment (and a local .env in development)."""
from __future__ import annotations

import os
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_SESSION_SECRET = "dev-only-insecure-session-secret"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    DATABASE_URL: str = "sqlite:///./plumb.db"
    ENV: str = "development"
    APP_BASE_URL: str = "http://localhost:5173"

    SESSION_SECRET: str = ""
    SESSION_DAYS: int = 30

    STRIPE_SECRET_KEY: str = ""
    STRIPE_WEBHOOK_SECRET: str = ""
    STRIPE_PRICE_MONTHLY: str = ""
    STRIPE_PRICE_FOUNDING: str = ""
    FOUNDING_SEATS: int = 50

    RESEND_API_KEY: str = ""
    MAIL_FROM: str = "Plumb <noreply@plumb.local>"

    ANTHROPIC_API_KEY: str = ""
    OCR_MODEL: str = "claude-sonnet-5-5"

    TRIAL_DAYS: int = 14
    SCAN_RATE_PER_HOUR: int = 5
    # "background" runs public scans after the response; "inline" runs them inside the request
    # (use inline on serverless hosts where work after the response is not guaranteed).
    SCAN_MODE: str = ""
    # Trust X-Forwarded-For for the client IP (only behind a proxy you control, e.g. Vercel).
    TRUST_PROXY: bool | None = None
    # Run Alembic migrations + roster load at process start. Defaults to on outside production.
    AUTO_MIGRATE: bool | None = None
    MAX_UPLOAD_BYTES: int = 10 * 1024 * 1024

    @property
    def is_production(self) -> bool:
        return self.ENV.lower() in ("production", "prod")

    @property
    def on_vercel(self) -> bool:
        return bool(os.environ.get("VERCEL"))

    @property
    def session_secret(self) -> str:
        if self.SESSION_SECRET:
            return self.SESSION_SECRET
        if self.is_production:
            raise RuntimeError("SESSION_SECRET must be set when ENV=production")
        return DEV_SESSION_SECRET

    @property
    def scan_mode(self) -> str:
        if self.SCAN_MODE:
            return self.SCAN_MODE
        return "inline" if self.on_vercel else "background"

    @property
    def trust_proxy(self) -> bool:
        return self.TRUST_PROXY if self.TRUST_PROXY is not None else self.on_vercel

    @property
    def auto_migrate(self) -> bool:
        if self.AUTO_MIGRATE is not None:
            return self.AUTO_MIGRATE
        return not self.is_production and not self.on_vercel

    @property
    def stripe_configured(self) -> bool:
        return bool(self.STRIPE_SECRET_KEY and self.STRIPE_PRICE_MONTHLY and self.STRIPE_PRICE_FOUNDING)


@lru_cache
def get_settings() -> Settings:
    return Settings()
