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
    FOUNDING_SEATS_LIMIT: int = 20
    # Last day (inclusive, US Eastern) new firms can choose the founding price. Empty = no deadline.
    FOUNDING_CLOSES: str = "2027-01-31"
    MONTHLY_USD: int = 249
    FOUNDING_USD_PER_YEAR: int = 1990
    GUARANTEE_DAYS: int = 30

    RESEND_API_KEY: str = ""
    MAIL_FROM: str = "Plumb <noreply@plumb.local>"
    # Shown in emails as the human contact; must be a monitored mailbox.
    CONTACT_EMAIL: str = "hello@plumbcompliance.com"  # general: home, footer, /call, free check
    SUPPORT_EMAIL: str = "support@plumbcompliance.com"  # customers: in-app, billing, incidents, DPA
    PARTNERS_EMAIL: str = "partners@plumbcompliance.com"  # consultants and partners
    # Who is alerted when someone asks for a call (comma separated). Each request is also stored.
    # Bearer token for GET /api/admin/funnel (read-only counts). Unset = endpoint off (404).
    ADMIN_FUNNEL_TOKEN: str = ""
    CALL_ALERT_EMAILS: str = "hello@plumbcompliance.com,solagoke21@gmail.com"
    # Weekly times offered on /call, e.g. "Mon-Thu 15:00-19:00 Africa/Lagos"; several windows are
    # separated by ";" (a window without a time zone uses the previous one). 15-minute slots.
    CALL_AVAILABILITY: str = "Mon-Thu 15:00-19:00 Africa/Lagos"
    # How far ahead slots are offered, and the minimum notice in business days (Mon-Fri).
    CALL_HORIZON_DAYS: int = 21
    CALL_LEAD_BUSINESS_DAYS: int = 1

    ANTHROPIC_API_KEY: str = ""
    OCR_MODEL: str = "claude-sonnet-5-5"

    SCAN_RATE_PER_HOUR: int = 5
    # Global cap on public scans per UTC day (cost guard), on top of the per-IP limit.
    PUBLIC_SCAN_DAILY_CAP: int = 300
    # The public scan never uses the LLM unless this is explicitly turned on.
    ENABLE_LLM_PUBLIC_SCAN: bool = False
    # In-app reviews may use the LLM (only when ANTHROPIC_API_KEY is set) up to this many per
    # firm per calendar month; beyond it reviews are deterministic-only.
    LLM_REVIEWS_PER_FIRM_MONTH: int = 200
    # "background" runs public scans after the response; "inline" runs them inside the request
    # (use inline on serverless hosts where work after the response is not guaranteed).
    SCAN_MODE: str = ""
    # Trust X-Forwarded-For for the client IP (only behind a proxy you control, e.g. Vercel).
    TRUST_PROXY: bool | None = None
    # Run Alembic migrations + roster load at process start. Defaults to on outside production.
    AUTO_MIGRATE: bool | None = None
    MAX_UPLOAD_BYTES: int = 10 * 1024 * 1024
    # People who can record in one firm's record, owner included (pending invites count).
    # Read-only (consultant) seats do NOT count toward this cap.
    SEATS_PER_FIRM: int = 5
    # Read-only consultant seats per firm, free and separate from SEATS_PER_FIRM (a sanity cap only).
    READ_ONLY_SEATS_PER_FIRM: int = 5
    # TEST ONLY: comma list of `host` or `host:port` the SSRF guard lets through (e.g.
    # "127.0.0.1:8765" for the e2e fixture site). Ignored when ENV=production.
    NETGUARD_ALLOW_HOSTS: str = ""

    # Daily dispatcher (GET /api/cron/daily). Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.
    # Unset = the endpoint is off (404).
    CRON_SECRET: str = ""
    # Nightly encrypted backup: base64 of 32 random bytes (AES-256-GCM). The operator keeps a copy
    # offline; without it a backup cannot be read. Unset = the backup job reports "not configured".
    BACKUP_ENCRYPTION_KEY: str = ""
    # Private Vercel Blob store read-write token (injected when the store is connected to the project).
    BLOB_READ_WRITE_TOKEN: str = ""
    BACKUP_KEEP_DAYS: int = 30
    # Two-step sign-in: name shown in authenticator apps.
    MFA_ISSUER: str = "Plumb"

    @property
    def founding_closes_at(self):
        """The moment founding pricing closes to new firms (end of FOUNDING_CLOSES, US Eastern), or None."""
        if not self.FOUNDING_CLOSES:
            return None
        from datetime import date, datetime, time, timedelta, timezone

        return datetime.combine(date.fromisoformat(self.FOUNDING_CLOSES) + timedelta(days=1), time(5), tzinfo=timezone.utc)

    @property
    def founding_open(self) -> bool:
        """True until the end of FOUNDING_CLOSES in US Eastern time (05:00 UTC the next day)."""
        if not self.FOUNDING_CLOSES:
            return True
        from datetime import date, datetime, time, timedelta, timezone

        end = datetime.combine(date.fromisoformat(self.FOUNDING_CLOSES) + timedelta(days=1), time(5), tzinfo=timezone.utc)
        return datetime.now(timezone.utc) < end

    @property
    def call_alert_emails(self) -> list[str]:
        return [e.strip() for e in self.CALL_ALERT_EMAILS.split(",") if e.strip()]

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
