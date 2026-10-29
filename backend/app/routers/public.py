"""Public endpoints: health, pricing, roster search, free website check."""
import asyncio
import logging
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session as DBSession

from .. import review_adapter, roster
from ..config import get_settings
from ..db import SessionLocal, as_utc, get_db, iso, utcnow
from ..deps import client_ip
from ..models import Firm, Scan
from ..netguard import UnsafeURLError, check_url
from ..security import ip_hash

log = logging.getLogger("plumb.public")
router = APIRouter(prefix="/api", tags=["public"])

SCAN_TIMEOUT_S = 120
STALE_PENDING = timedelta(minutes=10)


@router.get("/health")
def health(db: DBSession = Depends(get_db)):
    db.execute(select(1))
    return {"ok": True, "time": iso(utcnow())}


def founding_taken(db: DBSession) -> int:
    return db.execute(select(func.count()).select_from(Firm).where(Firm.plan == "founding")).scalar_one()


@router.get("/pricing")
def pricing(db: DBSession = Depends(get_db)):
    s = get_settings()
    return {
        "monthly_usd": s.MONTHLY_USD,
        "founding_usd_per_year": s.FOUNDING_USD_PER_YEAR,
        "founding_remaining": max(0, s.FOUNDING_SEATS_LIMIT - founding_taken(db)),
        "founding_total": s.FOUNDING_SEATS_LIMIT,
        "guarantee_days": s.GUARANTEE_DAYS,
    }


@router.get("/firms/search")
def firms_search(q: str = Query("", max_length=100), db: DBSession = Depends(get_db)):
    roster.ensure_loaded(db)
    return [roster.to_dict(r) for r in roster.search(db, q, limit=10)]


class ScanIn(BaseModel):
    url: str = Field(min_length=1, max_length=2048)


async def run_scan(scan_id: str) -> None:
    """Execute a public scan and store its result. Never raises."""
    s = get_settings()
    db = SessionLocal()
    try:
        scan = db.get(Scan, scan_id)
        if scan is None or scan.status != "pending":
            return
        try:
            result = await asyncio.wait_for(
                review_adapter.scan_site(scan.url, max_pages=8, use_llm=s.ENABLE_LLM_PUBLIC_SCAN),
                timeout=SCAN_TIMEOUT_S,
            )
            scan.result = result
            scan.status = "done"
        except asyncio.TimeoutError:
            scan.status, scan.error = "error", "the site took too long to respond"
        except review_adapter.ReviewEngineUnavailable:
            scan.status, scan.error = "error", "the checker is unavailable, try again shortly"
        except Exception:  # noqa: BLE001 - never leak internals to a public page
            log.exception("scan %s failed", scan_id)
            scan.status, scan.error = "error", "we could not scan that site"
        scan.finished_at = utcnow()
        db.commit()
    finally:
        db.close()


@router.post("/scan", status_code=202)
async def start_scan(body: ScanIn, request: Request, background: BackgroundTasks, db: DBSession = Depends(get_db)):
    s = get_settings()
    try:
        url = check_url(body.url)
    except UnsafeURLError as e:
        raise HTTPException(422, f"cannot scan that URL: {e}")

    now = utcnow()
    day_start = datetime(now.year, now.month, now.day, tzinfo=timezone.utc)
    today_total = db.execute(select(func.count()).select_from(Scan).where(Scan.created_at >= day_start)).scalar_one()
    if today_total >= s.PUBLIC_SCAN_DAILY_CAP:
        raise HTTPException(429, "the free check is busy today, please try again tomorrow")
    who = ip_hash(client_ip(request))
    recent = db.execute(
        select(func.count()).select_from(Scan).where(Scan.ip_hash == who, Scan.created_at > now - timedelta(hours=1))
    ).scalar_one()
    if recent >= s.SCAN_RATE_PER_HOUR:
        raise HTTPException(429, f"limit of {s.SCAN_RATE_PER_HOUR} checks per hour reached, try again later")

    scan = Scan(id=secrets.token_urlsafe(12), url=url, status="pending", ip_hash=who, created_at=now)
    db.add(scan)
    db.commit()
    if s.scan_mode == "inline":
        await run_scan(scan.id)
    else:
        background.add_task(run_scan, scan.id)
    return {"id": scan.id}


@router.get("/scan/{scan_id}")
def get_scan(scan_id: str, db: DBSession = Depends(get_db)):
    scan = db.get(Scan, scan_id[:32])
    if scan is None:
        raise HTTPException(404, "scan not found")
    if scan.status == "pending" and as_utc(scan.created_at) < utcnow() - STALE_PENDING:
        scan.status, scan.error, scan.finished_at = "error", "the scan did not finish, please run it again", utcnow()
        db.commit()
    return {
        "id": scan.id, "url": scan.url, "status": scan.status, "created_at": iso(scan.created_at),
        "finished_at": iso(scan.finished_at), "result": scan.result, "error": scan.error,
    }
