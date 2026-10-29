"""Apply database migrations and load the SEC roster (idempotent). Run once per deploy:

    uv run python scripts/migrate.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import roster  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.migrate import upgrade  # noqa: E402

if __name__ == "__main__":
    url = get_settings().DATABASE_URL
    upgrade(url)
    with SessionLocal() as db:
        n = roster.ensure_loaded(db)
    print(f"migrations applied; roster rows loaded this run: {n}")
