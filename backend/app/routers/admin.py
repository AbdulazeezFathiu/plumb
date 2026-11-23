"""Read-only operator endpoints. GET /api/admin/funnel?days=N returns the same aggregates as
scripts/funnel.py, counts only, so the production funnel can be read without database access.

Protected by a bearer token from ADMIN_FUNNEL_TOKEN; with the variable unset the endpoint answers
404 (switched off). Internal test traffic is excluded where it can be identified: firms whose
users sign up as smoke+... or livecheck+..., and call requests whose name, firm or email says test.
"""
from __future__ import annotations

import hmac
import re
from collections import Counter, defaultdict
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session as DBSession

from ..config import get_settings
from ..db import get_db, utcnow
from ..models import CallBooking, CallRequest, Firm, FunnelEvent, Membership, ReportRequest, User

router = APIRouter(prefix="/api/admin", tags=["admin"])

STEPS = ["landing_view", "scan_created", "scan_finished", "report_viewed", "report_cta", "signup_started",
         "account_created", "checkout_started", "checkout_created", "paid"]
_INTERNAL_EMAIL = re.compile(r"^(smoke|livecheck|sample)\+", re.I)
_INTERNAL_ACCOUNT = re.compile(r"^(smoke|livecheck|sample)\+[a-z0-9._-]+@plumbcompliance\.com$", re.I)
_TEST_WORD = re.compile(r"\btest\b|^(smoke|livecheck|sample)\+", re.I)


def _authorize(request: Request) -> None:
    token = get_settings().ADMIN_FUNNEL_TOKEN
    if not token:
        raise HTTPException(404, "not found")
    got = request.headers.get("authorization", "")
    if not got.lower().startswith("bearer ") or not hmac.compare_digest(got[7:].strip(), token):
        raise HTTPException(401, "unauthorized")


def _internal_firms(db: DBSession) -> set[int]:
    rows = db.execute(select(Membership.firm_id, User.email).join(User, User.id == Membership.user_id)).all()
    return {fid for fid, email in rows if _INTERNAL_EMAIL.match(email or "")}


@router.get("/funnel")
def funnel_report(request: Request, days: int = Query(30, ge=1, le=365), db: DBSession = Depends(get_db)):
    _authorize(request)
    since = utcnow() - timedelta(days=days)
    internal = _internal_firms(db)
    every = db.execute(select(FunnelEvent).where(FunnelEvent.created_at >= since)).scalars().all()
    # A browser tab that signed up an internal firm (smoke+/livecheck+/sample+) is our own walk-through:
    # drop its client events too (landing, report, signup), not only the server events with a firm id.
    internal_ids = {str(i) for i in internal}
    internal_visits = {e.visit for e in every if e.visit and e.name == "signup_completed"
                       and str((e.props or {}).get("firm", "")) in internal_ids}
    rows = [e for e in every
            if (e.firm_id is None or e.firm_id not in internal) and not (e.visit and e.visit in internal_visits)]

    by_src: dict[str, Counter] = defaultdict(Counter)
    by_day: dict[str, Counter] = defaultdict(Counter)
    totals: Counter = Counter()
    visits: dict[str, set] = defaultdict(set)
    refs: Counter = Counter()
    ctas: Counter = Counter()
    for e in rows:
        day = e.created_at.date().isoformat()
        by_day[day][e.name] += 1
        totals[e.name] += 1
        if e.visit:
            visits[e.name].add(e.visit)
        if e.ref:
            refs[e.ref.lower().removeprefix("www.")] += 1
        if e.src:  # the campaign tag on the link (src=email from cold email): clicks that prove an email was read
            by_src[e.src.lower()[:40]][e.name] += 1
        if e.name == "report_cta":
            ctas[str((e.props or {}).get("cta", "?"))] += 1

    steps = []
    prev = None
    for name in STEPS:
        n = totals[name]
        steps.append({"step": name, "events": n, "unique_visits": len(visits[name]),
                      "from_previous": round(n / prev, 4) if prev else None})
        prev = n or None

    calls = [c for c in db.execute(select(CallRequest).where(CallRequest.created_at >= since)).scalars().all()
             if not any(_TEST_WORD.search(v or "") for v in (c.name, c.firm, c.email))]
    emailed = db.execute(select(ReportRequest).where(ReportRequest.created_at >= since)).scalars().all()
    finished = [e for e in rows if e.name == "scan_finished"]
    return {
        "days": days,
        "since": since.isoformat(),
        "events": len(rows),
        "excluded_internal_firms": len(internal),
        "excluded_internal_visits": len(internal_visits),
        "by_day": {d: dict(c) for d, c in sorted(by_day.items())},
        "totals": dict(totals),
        "steps": steps,
        "call_requested": len(calls),
        "call_booked": db.execute(select(func.count()).select_from(CallBooking).where(
            CallBooking.created_at >= since, CallBooking.is_test.is_(False))).scalar_one(),
        "text_checked": totals["text_checked"],
        "scans_with_findings": sum(1 for e in finished if ((e.props or {}).get("findings") or 0) > 0),
        "report_emails": {"requested": len(emailed), "sent": sum(1 for r in emailed if r.sent)},
        "report_cta": dict(ctas.most_common()),
        "top_referrers": [{"host": h, "events": n} for h, n in refs.most_common(15)],
        "by_src": {k: dict(c) for k, c in sorted(by_src.items())},
    }


class InternalFirmIn(BaseModel):
    email: str = Field(min_length=3, max_length=320)


@router.post("/internal-firm/activate")
def activate_internal_firm(body: InternalFirmIn, request: Request, db: DBSession = Depends(get_db)):
    """Give an INTERNAL demo firm (every member is sample+/smoke+/livecheck+ @plumbcompliance.com) an
    active monthly plan without Stripe, for recordings and smoke tests. Refuses any other firm, so it
    cannot be used to grant a customer free access. Internal firms are excluded from the funnel."""
    _authorize(request)
    email = body.email.strip().lower()
    if not _INTERNAL_ACCOUNT.match(email):
        raise HTTPException(403, "only internal sample+/smoke+/livecheck+ accounts")
    user = db.execute(select(User).where(User.email == email)).scalars().first()
    if user is None:
        raise HTTPException(404, "no such user")
    firm_ids = db.execute(select(Membership.firm_id).where(Membership.user_id == user.id)).scalars().all()
    if len(firm_ids) != 1:
        raise HTTPException(409, "user is not in exactly one firm")
    firm = db.get(Firm, firm_ids[0])
    members = db.execute(select(User.email).join(Membership, Membership.user_id == User.id)
                         .where(Membership.firm_id == firm.id)).scalars().all()
    if not all(_INTERNAL_ACCOUNT.match(m or "") for m in members):
        raise HTTPException(403, "firm has non-internal members")
    if firm.stripe_subscription_id or firm.stripe_customer_id:
        raise HTTPException(409, "firm has a Stripe billing record; not an internal demo firm")
    firm.plan, firm.plan_status = "monthly", "active"
    db.commit()
    return {"firm_id": firm.id, "plan": firm.plan, "plan_status": firm.plan_status}


class TestCallsIn(BaseModel):
    email: str = Field(min_length=3, max_length=320)


@router.post("/call-bookings/delete-test")
def delete_test_calls(body: TestCallsIn, request: Request, db: DBSession = Depends(get_db)):
    """Remove an operator's TEST bookings and TEST call requests for one address after a live
    check. Only rows that are marked test (TEST in the name or email) are touched, so it cannot
    delete a real visitor's booking. Cancel through the emailed link first to send the CANCEL
    invite; a booking still standing is deleted too, which frees its slot."""
    _authorize(request)
    email = body.email.strip().lower()
    n_book = db.execute(delete(CallBooking).where(CallBooking.email == email, CallBooking.is_test.is_(True))).rowcount
    reqs = [c for c in db.execute(select(CallRequest).where(CallRequest.email == email)).scalars().all()
            if any(_TEST_WORD.search(v or "") for v in (c.name, c.firm, c.email)) or "TEST" in (c.name or "")]
    for c in reqs:
        db.delete(c)
    db.commit()
    return {"deleted_bookings": n_book or 0, "deleted_requests": len(reqs)}
