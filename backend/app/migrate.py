"""Programmatic Alembic upgrade (used by scripts/migrate.py, dev startup and tests)."""
from __future__ import annotations

from pathlib import Path

from alembic import command
from alembic.config import Config

from .db import normalize_url

ROOT = Path(__file__).resolve().parent.parent


def alembic_config(url: str) -> Config:
    cfg = Config(str(ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(ROOT / "alembic"))
    cfg.set_main_option("sqlalchemy.url", normalize_url(url).replace("%", "%%"))
    # Keep the application's logging configuration (alembic.ini would reset root to WARN).
    cfg.attributes["skip_logging"] = True
    return cfg


def upgrade(url: str) -> None:
    command.upgrade(alembic_config(url), "head")
