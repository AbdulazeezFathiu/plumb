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
from sqlalchemy import select
from sqlalchemy.orm import Session as DBSession

from ..config import get_settings
from ..db import get_db, utcnow
from ..models import CallRequest, FunnelEvent, Membership, ReportRequest, User

router = APIRouter(prefix="/api/admin", tags=["admin"])

STEPS = ["landing_view", "scan_created", "scan_finished", "report_viewed", "report_cta", "signup_started",
         "checkout_created", "paid"]
_INTERNAL_EMAIL = re.compile(r"^(smoke|livecheck)\+", re.I)
_TEST_WORD = re.compile(r"\btest\b|^(smoke|livecheck)\+", re.I)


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
    rows = [e for e in db.execute(select(FunnelEvent).where(FunnelEvent.created_at >= since)).scalars().all()
            if e.firm_id is None or e.firm_id not in internal]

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
        "by_day": {d: dict(c) for d, c in sorted(by_day.items())},
        "totals": dict(totals),
        "steps": steps,
        "call_requested": len(calls),
        "text_checked": totals["text_checked"],
        "scans_with_findings": sum(1 for e in finished if ((e.props or {}).get("findings") or 0) > 0),
        "report_emails": {"requested": len(emailed), "sent": sum(1 for r in emailed if r.sent)},
        "report_cta": dict(ctas.most_common()),
        "top_referrers": [{"host": h, "events": n} for h, n in refs.most_common(15)],
    }
