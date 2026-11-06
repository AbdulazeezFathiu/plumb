"""Form CRS applies only to SEC-registered advisers (Rule 204-5; Form ADV General Instructions:
Part 3 applies to advisers "registered or applying for registration with the SEC"). State-registered
advisers do not file it, so finding RD-1 ("no Form CRS link") depends on registration.

apply_registration() adjusts a scan result (dict) for what we know:
Registration comes from the SEC roster (by website domain), then the visitor's own answer on the
check form, then the site's words ("registered with the State of ..."):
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


def roster_firm(db: Session, url: str | None) -> RosterFirm | None:
    """The bundled SEC roster's firm whose website is this site's domain, if any (every firm on the
    roster is SEC-registered or has applied)."""
    host = urlparse(url or "").hostname or ""
    dom = registrable_domain(host)
    if not dom or "." not in dom:
        return None
    w = func.lower(RosterFirm.website)
    return db.execute(
        select(RosterFirm).where(
            (w.like(f"%://{dom}%")) | (w.like(f"%://www.{dom}%")) | (w.like(f"%.{dom}/%")) | (w == dom)
            | (w == f"www.{dom}") | (w.like(f"{dom}/%")) | (w.like(f"www.{dom}/%"))
        ).limit(1)
    ).scalars().first()


def roster_says_sec(db: Session, url: str | None) -> bool:
    return roster_firm(db, url) is not None


_KEEP_UPPER = {"LLC", "LP", "LLP", "PLLC", "PC", "USA", "US", "II", "III", "IV", "RIA", "CPA", "PA", "NA"}


def nice_name(name: str) -> str:
    """'NODA WEALTH MANAGEMENT, LLC' -> 'Noda Wealth Management, LLC'."""
    words = []
    for w in (name or "").split():
        core = w.strip(",.")
        if core.upper() in _KEEP_UPPER:
            words.append(w.upper())
        elif core.upper() == "INC":
            words.append(w[0].upper() + w[1:].lower())
        else:
            words.append("-".join(p[:1].upper() + p[1:].lower() for p in w.split("-")))
    return " ".join(words)


def roster_by_crd(db: Session, crds: list | None) -> RosterFirm | None:
    for crd in crds or []:
        crd = str(crd).strip()
        if crd.isdigit():
            f = db.get(RosterFirm, crd)
            if f is not None:
                return f
    return None


def _iapd_crs_link(result: dict) -> bool:
    """A Form CRS hosted on the SEC's adviser site: only SEC-registered advisers file Part 3."""
    return "reports.adviserinfo.sec.gov/crs" in str(result.get("form_crs_link") or "").lower()


def known_registration(db: Session, result: dict, url: str | None, declared: str | None = None) -> tuple[str | None, str | None]:
    """(registration, source) for a public scan. The SEC roster wins (it is the record), matched by
    the site's domain or by a CRD number the site links to or prints; then a Form CRS filed on the
    SEC's adviser site; then what the person told us on the check form; then the site's own words.

    The bundled roster is the SEC's list of registered advisers only (status "Approved" or
    "120-Day Approval"): it has no state-registered firms, so it can confirm SEC registration but
    never state registration. A firm CRD the site links to that is NOT on the roster is reported
    as a hint (annotate_registration), not as a settled answer."""
    if roster_says_sec(db, url or result.get("url")):
        return "sec", "roster"
    if roster_by_crd(db, list(result.get("firm_crds") or []) + list(result.get("text_crds") or [])) is not None:
        return "sec", "roster_crd"
    if _iapd_crs_link(result):
        return "sec", "crs_filing"
    if declared in ("sec", "state"):
        return declared, "declared"
    hint = result.get("registration_hint")
    if hint in ("sec", "state"):
        return hint, "site"
    return None, None


def annotate_registration(db: Session, result: dict, url: str | None) -> dict:
    """What the report shows about registration beyond sec/state: the SEC roster's record for the
    firm (name and CRD, with a link to its public SEC page) or, when the site links to a firm
    record that is not on the SEC roster, that number as a likely-state hint."""
    if not isinstance(result, dict):
        return result
    out = dict(result)
    rf = roster_firm(db, url or result.get("url")) or roster_by_crd(
        db, list(result.get("firm_crds") or []) + list(result.get("text_crds") or []))
    if rf is not None:
        out["registration_crd"] = rf.crd
        out["registration_firm"] = nice_name(rf.name)
        out["crd_on_sec_roster"] = True
    else:
        crds = list(result.get("firm_crds") or [])
        out["registration_crd"] = crds[0] if crds else None
        out["registration_firm"] = None
        out["crd_on_sec_roster"] = False if crds else None
    return out


def annotate_firm_name(db: Session, result: dict, url: str | None) -> dict:
    """Prefer the roster's legal name when the page title gave us nothing usable."""
    if not isinstance(result, dict) or result.get("firm_name_guess"):
        return result
    f = roster_firm(db, url or result.get("url"))
    if f is not None and f.name:
        result = dict(result)
        result["firm_name_guess"] = nice_name(f.name)
    return result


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
