"""The ONE daily cron dispatcher (Vercel Hobby allows daily crons; vercel.json schedules this).

    GET /api/cron/daily   Authorization: Bearer $CRON_SECRET   (sent by Vercel Cron)

Runs every job in JOBS in order. Each job gets its own database session, is isolated with
try/except (one failing job never stops the others), is logged, and leaves one `cron_runs` row.
To add a job, append to JOBS or call register_job(name, fn); fn(db) returns a JSON-able dict.
CRON_SECRET unset = the endpoint answers 404.
"""
from __future__ import annotations

import hmac
import logging
import time
from typing import Callable

from fastapi import APIRouter, HTTPException, Request

from .. import db as dbmod
from ..config import get_settings
from ..db import utcnow
from ..models import CronRun

log = logging.getLogger("plumb.cron")
router = APIRouter(prefix="/api/cron", tags=["cron"])

Job = Callable[..., dict | None]


def _backup(db):
    from ..backup import run_backup

    return run_backup(db)


def _fingerprints(db):
    from ..fingerprint import send_daily_fingerprints

    return send_daily_fingerprints(db)


def _call_digest(db):
    from ..booking import run_call_digest

    return run_call_digest(db)


# Order matters a little: back up first, so the snapshot predates the day's emails.
JOBS: list[tuple[str, Job]] = [
    ("backup", _backup),
    ("fingerprint_email", _fingerprints),
    ("call_digest", _call_digest),
]


def register_job(name: str, fn: Job) -> None:
    """Add a job to the daily run (idempotent by name)."""
    if not any(n == name for n, _ in JOBS):
        JOBS.append((name, fn))


def run_jobs(jobs: list[tuple[str, Job]] | None = None) -> list[dict]:
    results = []
    for name, fn in (jobs or JOBS):
        started, t0 = utcnow(), time.monotonic()
        ok, detail = False, None
        with dbmod.SessionLocal() as db:
            try:
                detail = fn(db) or {}
                ok = True
                log.info("cron job %s ok in %.1fs: %s", name, time.monotonic() - t0, detail)
            except Exception as e:  # noqa: BLE001 - isolate every job
                db.rollback()
                detail = {"error": f"{type(e).__name__}: {e}"[:500]}
                log.exception("cron job %s FAILED", name)
        with dbmod.SessionLocal() as db:
            try:
                db.add(CronRun(job=name, started_at=started, finished_at=utcnow(), ok=ok, detail=detail))
                db.commit()
            except Exception:  # noqa: BLE001 - the log line above still records the run
                log.exception("cron: could not record run of %s", name)
        results.append({"job": name, "ok": ok, "seconds": round(time.monotonic() - t0, 2), "detail": detail})
    return results


def _authorized(request: Request) -> None:
    secret = get_settings().CRON_SECRET
    if not secret:
        raise HTTPException(404, "not found")
    got = request.headers.get("authorization", "")
    if not hmac.compare_digest(got.encode(), f"Bearer {secret}".encode()):
        raise HTTPException(401, "unauthorized")


@router.get("/daily")
def daily(request: Request):
    _authorized(request)
    results = run_jobs()
    return {"ok": all(r["ok"] for r in results), "jobs": results}
