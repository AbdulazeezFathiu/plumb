"""Vercel Python runtime entrypoint. Exposes the FastAPI `app`.

Nothing heavy runs at import: AUTO_MIGRATE is off on Vercel (run scripts/migrate.py at deploy
time), and the SEC roster loads lazily and idempotently on the first /api/firms/search call.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.main import app  # noqa: E402,F401
