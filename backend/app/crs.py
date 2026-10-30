"""Form CRS applies only to SEC-registered advisers (Rule 204-5; Form ADV General Instructions:
Part 3 applies to advisers "registered or applying for registration with the SEC"). State-registered
advisers do not file it, so finding RD-1 ("no Form CRS link") depends on registration.

apply_registration() adjusts a scan result (dict) for what we know:
  "sec"   -> RD-1 stays as the engine wrote it
  "state" -> RD-1 is dropped
  None    -> RD-1 is kept but worded as conditional ("if you are SEC-registered")
"""
from __future__ import annotations

from urllib.parse import urlparse

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import RosterFirm
from .rules.site import registrable_domain

CONDITIONAL_TITLE = "No Form CRS link found (needed if you are SEC-registered)"
CONDITIONAL_PREFIX = ("Form CRS applies only to SEC-registered advisers with retail investors; state-registered "
                      "advisers do not file it, and we could not tell from the site or the SEC roster which you are. "
                      "If you are SEC-registered: ")


def roster_says_sec(db: Session, url: str | None) -> bool:
    """True when the site's domain is the website of a firm on the bundled SEC roster (every firm
    on it is SEC-registered)."""
    host = urlparse(url or "").hostname or ""
    dom = registrable_domain(host)
    if not dom or "." not in dom:
        return False
    w = func.lower(RosterFirm.website)
    hit = db.execute(
        select(RosterFirm.crd).where(
            (w.like(f"%://{dom}%")) | (w.like(f"%://www.{dom}%")) | (w.like(f"%.{dom}/%")) | (w == dom)
            | (w == f"www.{dom}") | (w.like(f"{dom}/%")) | (w.like(f"www.{dom}/%"))
        ).limit(1)
    ).first()
    return hit is not None


def known_registration(db: Session, result: dict, url: str | None) -> tuple[str | None, str | None]:
    """(registration, source) for a public scan: the roster first, then the site's own words."""
    if roster_says_sec(db, url or result.get("url")):
        return "sec", "roster"
    hint = result.get("registration_hint")
    if hint in ("sec", "state"):
        return hint, "site"
    return None, None


def apply_registration(result: dict, registration: str | None, source: str | None = None) -> dict:
    if not isinstance(result, dict):
        return result
    out = dict(result)
    findings = list(out.get("findings") or [])
    if registration == "state":
        findings = [f for f in findings if f.get("rule_id") != "RD-1"]
    elif registration is None:
        new = []
        for f in findings:
            if f.get("rule_id") == "RD-1" and not f.get("conditional"):
                f = dict(f)
                f["title"] = CONDITIONAL_TITLE
                f["detail"] = CONDITIONAL_PREFIX + (f.get("detail") or "")
                f["conditional"] = True
            new.append(f)
        findings = new
    out["findings"] = findings
    out["registration"] = registration
    out["registration_source"] = source
    return out
