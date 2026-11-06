"""Public endpoints: health, pricing, roster search, free website check."""
import asyncio
import logging
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit, urlunsplit

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from typing import Literal

from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session as DBSession


from .. import crs, funnel, review_adapter, roster
from ..config import get_settings
from ..db import SessionLocal, as_utc, get_db, iso, utcnow
from ..deps import client_ip
from ..mail import send_mail
from ..models import CallRequest, Firm, FunnelEvent, ReportRequest, Scan
from ..netguard import UnsafeURLError, check_url, normalize_url
from ..ratelimit import hit
from ..rules import fixpost
from ..rules.report import group_findings, item_counts, read_coverage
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
        "founding_remaining": max(0, s.FOUNDING_SEATS_LIMIT - founding_taken(db)) if s.founding_open else 0,
        "founding_total": s.FOUNDING_SEATS_LIMIT,
        "guarantee_days": s.GUARANTEE_DAYS,
        "founding_closes": s.FOUNDING_CLOSES or None,
        "founding_open": s.founding_open,
    }


@router.get("/firms/search")
def firms_search(q: str = Query("", max_length=100), db: DBSession = Depends(get_db)):
    roster.ensure_loaded(db)
    return [roster.to_dict(r) for r in roster.search(db, q, limit=10)]


class ScanIn(BaseModel):
    url: str = Field(min_length=1, max_length=2048)
    # What the visitor told us on the form; the SEC roster still wins when it lists the site.
    registration: Literal["sec", "state", "unsure"] | None = None


def present(result: dict | None) -> dict | None:
    """Add the read-only views the report needs: findings grouped by item, and how much was read."""
    if not isinstance(result, dict):
        return result
    out = dict(result)
    out["items"] = group_findings(out.get("findings"))
    out["coverage"] = read_coverage(out)
    return out


async def run_scan(scan_id: str, declared: str | None = None) -> None:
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
            if isinstance(result, dict):
                reg, src = crs.known_registration(db, result, scan.url, declared)
                result = crs.apply_registration(result, reg, src)
                result["registration_declared"] = declared
                result = crs.annotate_registration(db, result, scan.url)
                result = crs.annotate_firm_name(db, result, scan.url)
            scan.result = result
            scan.status = "done"
            unread = result.get("error") if isinstance(result, dict) else None
            read_ok = [pg for pg in (result.get("pages") or []) if isinstance(pg, dict) and 200 <= (pg.get("status") or 0) < 300] \
                if isinstance(result, dict) else []
            if unread and not read_ok:
                # The site couldn't be read (bot protection, timeout, TLS). Reporting "done" with no findings
                # would show the firm a clean report for pages nobody read.
                scan.status, scan.error = "error", f"we could not read that site: {unread}"
            res = result if isinstance(result, dict) else {}
            items = group_findings(res.get("findings"))
            funnel.record(db, "scan_finished", props={
                "scan": scan_id, "findings": len(items), "crs": bool(res.get("form_crs_link")),
                "high": item_counts(items)["high"], "coverage": read_coverage(res)["level"],
            })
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


def www_fallback(raw: str, err: UnsafeURLError) -> str | None:
    """Some adviser sites only answer on www. (acm-wealth.com has no address record; the site is
    www.acm-wealth.com). When a bare domain does not resolve, try its www. host, through the same
    SSRF guard. Any other refusal stands."""
    if "does not resolve" not in str(err):
        return None
    try:
        norm = normalize_url(raw)
    except UnsafeURLError:
        return None
    p = urlsplit(norm)
    host = p.hostname or ""
    if not host or host.startswith("www.") or host.count(".") < 1 or ":" in host:
        return None
    netloc = "www." + p.netloc
    try:
        return check_url(urlunsplit((p.scheme, netloc, p.path, p.query, "")))
    except UnsafeURLError:
        return None


@router.post("/scan", status_code=202)
async def start_scan(body: ScanIn, request: Request, background: BackgroundTasks, db: DBSession = Depends(get_db)):
    s = get_settings()
    try:
        url = check_url(body.url)
    except UnsafeURLError as e:
        url = www_fallback(body.url, e)
        if url is None:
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
    funnel.record(db, "scan_created", props={"scan": scan.id})
    db.commit()
    declared = body.registration if body.registration in ("sec", "state") else None
    if s.scan_mode == "inline":
        await run_scan(scan.id, declared)
    else:
        background.add_task(run_scan, scan.id, declared)
    return {"id": scan.id}


@router.get("/scan/{scan_id}")
def get_scan(scan_id: str, db: DBSession = Depends(get_db)):
    scan = db.get(Scan, scan_id[:32])
    if scan is None:
        raise HTTPException(404, "scan not found")
    if scan.status == "pending" and as_utc(scan.created_at) < utcnow() - STALE_PENDING:
        scan.status, scan.error, scan.finished_at = "error", "the scan did not finish, please run it again", utcnow()
        db.commit()
    result = scan.result
    if isinstance(result, dict) and "registration" not in result:  # reports stored before RD-1 was conditional
        reg, src = crs.known_registration(db, result, scan.url)
        result = crs.apply_registration(result, reg, src)
    return {
        "id": scan.id, "url": scan.url, "status": scan.status, "created_at": iso(scan.created_at),
        "finished_at": iso(scan.finished_at), "result": present(result), "error": scan.error,
    }


# ------------------------------------------------------------ paste-text check

TEXT_CHECK_MAX = 20_000
TEXT_CHECK_PER_HOUR = 30


class TextCheckIn(BaseModel):
    text: str = Field(min_length=1, max_length=TEXT_CHECK_MAX)
    # "social" turns on the client shout-out checks; anything else reads it like website copy
    channel: Literal["social", "website", "newsletter", "email", "other"] = "social"


@router.post("/scan/text")
def check_text(body: TextCheckIn, request: Request, db: DBSession = Depends(get_db)):
    """The free check on pasted copy (a LinkedIn or Instagram caption, a page the crawler could not
    read). Same deterministic rules as the website check, never the language model, nothing stored
    except a rate-limit tick and a funnel count."""
    text = body.text.strip()
    if len(text) < 20:
        raise HTTPException(422, "paste at least a sentence or two of the post or page")
    who = ip_hash(client_ip(request))
    if not hit(db, "scan-text", who, TEXT_CHECK_PER_HOUR, timedelta(hours=1)):
        raise HTTPException(429, f"limit of {TEXT_CHECK_PER_HOUR} text checks an hour reached, try again later")
    channel = "paste" if body.channel == "social" else body.channel
    try:
        findings = review_adapter.review_text(text, channel, {"location": "pasted text"}, use_llm=False)
    except review_adapter.ReviewEngineUnavailable:
        raise HTTPException(503, "the checker is unavailable, try again shortly")
    # site-level findings (Form CRS link, ADV link) cannot apply to a single pasted post
    findings = [f for f in findings if f.get("rule_id") not in ("RD-1", "RD-2")]
    items = group_findings(findings)
    funnel.record(db, "text_checked", props={"channel": body.channel, "findings": len(items), "chars": len(text)})
    db.commit()
    return {
        "channel": body.channel, "chars": len(text), "checked_at": iso(utcnow()),
        "findings": findings, "items": items, "counts": item_counts(items),
        # "Fix my post": built from the findings, no AI; a starting point the CCO decides on
        "suggested": fixpost.suggest(text, findings),
    }


# ------------------------------------------------------------ report by email

class ReportEmailIn(BaseModel):
    email: EmailStr


@router.post("/scan/{scan_id}/email")
def email_report(scan_id: str, body: ReportEmailIn, request: Request, db: DBSession = Depends(get_db)):
    """Send the report's link to the address given. One message, no list, no tracking."""
    scan = db.get(Scan, scan_id[:32])
    if scan is None or scan.status != "done":
        raise HTTPException(404, "report not found")
    who = ip_hash(client_ip(request))
    if not hit(db, "report-email", who, 5, timedelta(hours=1)):
        raise HTTPException(429, "limit of 5 report emails an hour reached, try again later")
    email = str(body.email).strip().lower()
    if not hit(db, "report-email-to", ip_hash("to:" + email), 3, timedelta(days=1)):
        raise HTTPException(429, "that address has had enough report emails for today")
    s = get_settings()
    link = f"{s.APP_BASE_URL.rstrip('/')}/r/{scan.id}"
    host = scan.url.split("://", 1)[-1].rstrip("/")
    result = scan.result or {}
    n = sum(1 for it in group_findings(result.get("findings")) if it["severity"] in ("high", "medium"))
    limited = read_coverage(result)["level"] != "ok"
    summary = (f"{n} item{'s' if n != 1 else ''} worth a look" if n
               else "we could not read enough of the site to judge it" if limited
               else "no issues found by these checks")
    text = "\n".join([
        f"Here is the link to the Plumb website check for {host} ({summary}):",
        "",
        link,
        "",
        "The report stays at that link, so you can print it or forward it to whoever looks after your website.",
        "",
        "It is an automated check, not legal advice. It reads up to eight pages and can miss things or flag",
        "things that are fine. No issues found does not mean compliant.",
        "",
        f"If you have a question about a finding, write to {s.CONTACT_EMAIL}. Anything about an account or a refund is handled by a person.",
        "",
        "The Plumb team",
        "Plumb, a product of The Meridian Intelligence: marketing review and exam records for small investment advisers",
        "",
        "You are getting this one message because someone asked for this report to be sent to this address",
        "on plumbcompliance.com. You are not on a mailing list.",
    ])
    sent = send_mail(email, f"Your website check for {host}", text)
    db.add(ReportRequest(scan_id=scan.id, email=email, sent=sent, created_at=utcnow()))
    funnel.record(db, "report_emailed", props={"scan": scan.id, "findings": n, "ok": sent})
    db.commit()
    return {"ok": True, "sent": sent}


# ------------------------------------------------------------------ book a call

class CallRequestIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    firm: str = Field(default="", max_length=200)
    email: EmailStr
    phone: str = Field(default="", max_length=40)
    times: str = Field(default="", max_length=500)
    timezone: str = Field(default="", max_length=64)
    topic: str = Field(default="", max_length=2000)
    source: str = Field(default="", max_length=80)
    # Honeypot: a hidden field people never fill. Bots do; their request is dropped quietly.
    website: str = Field(default="", max_length=200)


def _one_line(v: str) -> str:
    return " ".join(v.split())


@router.post("/call-request")
def call_request(body: CallRequestIn, request: Request, db: DBSession = Depends(get_db)):
    """A visitor asks for a 15-minute call. Stored, then the founder is alerted by email.
    Plumb replies by hand within one business day; there is no calendar integration."""
    if body.website.strip():
        return {"ok": True}
    who = ip_hash(client_ip(request))
    if not hit(db, "call-request", who, 5, timedelta(hours=1)):
        raise HTTPException(429, "limit of 5 requests an hour reached, or write to hello@plumbcompliance.com")
    s = get_settings()
    email = str(body.email).strip().lower()
    row = CallRequest(
        name=_one_line(body.name), firm=_one_line(body.firm) or None, email=email,
        phone=_one_line(body.phone) or None, times=body.times.strip() or None,
        timezone=_one_line(body.timezone) or None, topic=body.topic.strip() or None,
        source=funnel.clip(body.source, 80), created_at=utcnow(),
    )
    db.add(row)
    db.flush()
    text = "\n".join([
        "Someone asked for a 15-minute call on plumbcompliance.com. Reply within one business day.",
        "",
        f"Name:      {row.name}",
        f"Firm:      {row.firm or '-'}",
        f"Email:     {row.email}",
        f"Phone:     {row.phone or '-'}",
        f"Timezone:  {row.timezone or '-'}",
        f"Times:     {row.times or '-'}",
        f"From page: {row.source or '-'}",
        "",
        "What they want help with:",
        row.topic or "-",
        "",
        f"Request #{row.id}, stored in call_requests. Replying to this email goes to {row.email}.",
    ])
    subject = f"Call request: {row.name}" + (f", {row.firm}" if row.firm else "")
    sent = [send_mail(to, subject, text, reply_to=email) for to in s.call_alert_emails]
    row.alerted = any(sent)
    funnel.record(db, "call_requested", props={"where": row.source, "ok": row.alerted})
    db.commit()
    return {"ok": True}


# ------------------------------------------------------------------ analytics

class EventIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    visit: str | None = Field(default=None, max_length=40)
    path: str | None = Field(default=None, max_length=400)
    ref: str | None = Field(default=None, max_length=400)
    src: str | None = Field(default=None, max_length=200)
    props: dict | None = None


@router.post("/events", status_code=204)
def track_event(body: EventIn, request: Request, db: DBSession = Depends(get_db)):
    """First-party funnel event from the browser. Unknown names are ignored, not stored."""
    if body.name not in funnel.CLIENT_EVENTS:
        return None
    if not hit(db, "events", ip_hash(client_ip(request)), 300, timedelta(hours=1)):
        return None
    path = (body.path or "").split("?", 1)[0].split("#", 1)[0]
    ref = (body.ref or "").split("://", 1)[-1].split("/", 1)[0] if body.ref else None
    db.add(FunnelEvent(
        name=body.name, source="client", visit=funnel.clip(body.visit, 40), path=funnel.clip(path, 200),
        ref=funnel.clip(ref, 120), src=funnel.clip(body.src, 80), props=funnel.clean_props(body.props),
        created_at=utcnow(),
    ))
    db.commit()
    return None
