"""First-party, privacy-respecting conversion events (see docs/FUNNEL.md).

Stored: event name, a random per-tab visit id chosen by the browser, the page path (no query
string), the referrer's host, a short campaign tag (`src`) and a few allowlisted props. Not
stored: IP address, user agent, cookies, emails or anything typed into a form.
"""
from __future__ import annotations

import logging
import re
from typing import Any

from sqlalchemy.orm import Session

from .db import utcnow
from .models import FunnelEvent

log = logging.getLogger("plumb.funnel")

# Events the browser may send. Server-side events are recorded with record() directly.
CLIENT_EVENTS = {
    "landing_view", "pricing_view", "check_view", "check_started", "report_viewed", "report_cta",
    "report_emailed", "demo_view", "security_view", "vq_download", "signup_started",
    "signup_completed", "plan_click", "plan_view", "checkout_started", "checkout_returned", "contact_click",
    "call_view", "call_cta", "about_view", "legal_view", "vendor_review_view", "paste_check", "product_view",
    "consultants_view", "guide_view",
}
SERVER_EVENTS = {"scan_created", "scan_finished", "account_created", "checkout_created", "paid", "refunded", "canceled", "call_requested", "text_checked", "call_booked", "call_cancelled"}

# Props kept per event; values are clipped strings, ints or bools. Anything else is dropped.
ALLOWED_PROPS = {
    "plan", "scan", "findings", "high", "medium", "low", "crs", "cta", "variant", "from", "touch",
    "firm", "where", "status", "ok", "pages", "coverage", "channel", "chars", "registration",
}
_SAFE = re.compile(r"[^\w .:/@+#-]")


def clean_props(props: dict[str, Any] | None) -> dict[str, Any] | None:
    if not props:
        return None
    out: dict[str, Any] = {}
    for k, v in list(props.items())[:12]:
        if k not in ALLOWED_PROPS:
            continue
        if isinstance(v, bool) or (isinstance(v, int) and -10**9 < v < 10**9):
            out[k] = v
        elif isinstance(v, str):
            out[k] = _SAFE.sub("", v)[:64]
    return out or None


def clip(v: str | None, n: int) -> str | None:
    if not v:
        return None
    v = _SAFE.sub("", v)[:n]
    return v or None


def record(db: Session, name: str, *, firm_id: int | None = None, props: dict | None = None,
           commit: bool = False) -> None:
    """Record a server-side event. Never raises: analytics must not break the request."""
    try:
        db.add(FunnelEvent(name=name[:40], source="server", firm_id=firm_id, props=clean_props(props),
                           created_at=utcnow()))
        if commit:
            db.commit()
    except Exception:  # noqa: BLE001
        log.exception("funnel event %s not recorded", name)
