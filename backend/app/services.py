"""Shared domain helpers: serialisers and calendar regeneration."""
from __future__ import annotations

import re
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from .calendar import CalendarProfile, generate_calendar
from .db import iso, utcnow
from .evidence import append_event
from .models import Deadline, Firm, Promoter, Review, User, Vendor

CALENDAR_FIELDS = (
    "registration", "fiscal_year_end_month", "fiscal_year_end_day", "has_retail_clients", "files_13f",
    "has_private_funds", "has_custody", "iar_ce_state", "annual_review_date", "custody_exam_date",
    "private_fund_aum_150m", "sole_access_person",
)


def firm_to_dict(f: Firm) -> dict:
    return {
        "id": f.id, "name": f.name, "crd": f.crd, "website": f.website,
        "registration": f.registration,
        "fiscal_year_end_month": f.fiscal_year_end_month, "fiscal_year_end_day": f.fiscal_year_end_day,
        "has_retail_clients": f.has_retail_clients, "files_13f": f.files_13f,
        "has_private_funds": f.has_private_funds, "has_custody": f.has_custody, "iar_ce_state": f.iar_ce_state,
        "private_fund_aum_150m": bool(f.private_fund_aum_150m), "sole_access_person": bool(f.sole_access_person),
        "ai_prereview": bool(f.ai_prereview),
        "require_mfa": bool(f.require_mfa),
        "fingerprint_email": f.fingerprint_email is not False,
        "fingerprint_last_sent_at": iso(f.fingerprint_last_sent_at),
        "profile_updated_at": iso(f.profile_updated_at),
        "annual_review_date": f.annual_review_date.isoformat() if f.annual_review_date else None,
        "custody_exam_date": f.custody_exam_date.isoformat() if f.custody_exam_date else None,
        "plan": f.plan or "none", "plan_status": f.plan_status,
        "current_period_end": iso(f.current_period_end),
        "created_at": iso(f.created_at),
    }


def profile_of(f: Firm) -> CalendarProfile:
    return CalendarProfile(
        registration=f.registration, fiscal_year_end_month=f.fiscal_year_end_month,
        fiscal_year_end_day=f.fiscal_year_end_day, has_retail_clients=f.has_retail_clients,
        files_13f=f.files_13f, has_private_funds=f.has_private_funds, has_custody=f.has_custody,
        iar_ce_state=f.iar_ce_state, annual_review_date=f.annual_review_date,
        private_fund_aum_150m=bool(f.private_fund_aum_150m), sole_access_person=bool(f.sole_access_person),
        custody_exam_date=f.custody_exam_date,
    )


def regenerate_calendar(db: Session, firm: Firm, actor: str, today: date | None = None) -> dict:
    """Bring generated deadlines in line with the firm profile.

    Never touches completed items, custom items, or past-due open items (an overdue deadline does
    not silently vanish). Adds missing generated items and removes open future items that no
    longer apply. Records one evidence event."""
    today = today or utcnow().date()
    wanted = {i.key: i for i in generate_calendar(profile_of(firm), today)}
    existing = db.execute(select(Deadline).where(Deadline.firm_id == firm.id)).scalars().all()
    by_key = {d.key: d for d in existing}

    removed = []
    for d in existing:
        if d.custom or d.completed_at is not None or d.key in wanted:
            continue
        if d.standing or (d.due_date is not None and d.due_date >= today):
            removed.append(d.key)
            db.delete(d)
    added = []
    for key, item in wanted.items():
        if key in by_key:
            continue
        db.add(Deadline(firm_id=firm.id, key=key, title=item.title, description=item.description,
                        due_date=item.due_date, source=item.source, approximate=item.approximate,
                        standing=item.standing, custom=False))
        added.append(key)
    db.flush()
    append_event(db, firm.id, "calendar.regenerated", {
        "actor": actor, "as_of": today.isoformat(), "added": sorted(added), "removed": sorted(removed),
    })
    return {"added": len(added), "removed": len(removed)}


def _email(db: Session, user_id: int | None) -> str | None:
    if user_id is None:
        return None
    u = db.get(User, user_id)
    return u.email if u else None


def review_to_dict(db: Session, r: Review, include_content: bool = True) -> dict:
    findings = r.findings or []
    d = {
        "id": r.id, "title": r.title, "channel": r.channel, "url": r.url,
        "content_sha256": r.content_sha256, "attachment_name": r.attachment_name,
        "attachment_sha256": r.attachment_sha256,
        "findings": findings,
        "findings_count": len(findings),
        "high_count": sum(1 for f in findings if f.get("severity") == "high"),
        "llm_used": r.llm_used,
        "status": r.status, "decision": r.decision, "decision_notes": r.decision_notes,
        "decided_by": _email(db, r.decided_by), "decided_at": iso(r.decided_at),
        "supersedes_id": r.supersedes_id, "created_by": _email(db, r.created_by), "created_at": iso(r.created_at),
    }
    if include_content:
        d["content_text"] = r.content_text
    return d


PROMOTER_FIELDS = (
    "name", "kind", "is_client", "compensated", "compensation_description", "compensation_12m_usd",
    "written_agreement", "agreement_date", "disclosure_text", "conflicts", "rating_provider", "rating_date",
    "rating_period", "notes",
)
VENDOR_FIELDS = (
    "name", "service", "touches_customer_info", "due_diligence_date", "notice_72h_evidence", "breach_notice_72h",
    "contract_on_file", "next_review_date", "notes",
)
# Reg S-P 248.30(a)(5)(i)(B): how the firm knows a provider will give breach notice within 72 hours.
# The rule requires oversight, not a contract, so vendor terms or a written attestation also count.
NOTICE_72H_EVIDENCE = ("contract", "terms", "attestation", "none")
NOTICE_72H_LABEL = {
    "contract": "Contract or addendum",
    "terms": "Vendor's published terms",
    "attestation": "Written attestation",
    "none": "None yet",
}


def _plain(v):
    if isinstance(v, date):
        return v.isoformat()
    return v


_COMP_WORDS = re.compile(r"\b(fee|fees|paid|pay|pays|payment|compensat\w*|cost|license|licence|purchas\w*|sponsor\w*)\b", re.I)


def needs_written_agreement(p) -> bool:
    """Rule 206(4)-1(b)(2)(ii): a promoter (testimonial or endorsement) paid more than $1,000 in the
    preceding 12 months needs a written agreement. Third-party ratings are governed by 206(4)-1(c), which
    has no written-agreement condition, so a fee paid to a rating provider never triggers this."""
    return bool(
        p.kind != "third_party_rating" and p.compensated and (p.compensation_12m_usd or 0) > 1000
        and not p.written_agreement
    )


def promoter_gaps(p) -> list[tuple[str, str]]:
    """What the register says is missing for one entry, as (check id, plain text).

    Testimonials and endorsements: 206(4)-1(b) (disclosure; written agreement above $1,000).
    Third-party ratings: 206(4)-1(c)(2) (date of the rating and the period it covers, the identity of the
    third party, and any compensation provided for obtaining or using it, all disclosed)."""
    gaps: list[tuple[str, str]] = []
    disclosure = (p.disclosure_text or "").strip()
    if p.kind == "third_party_rating":
        if not p.rating_date or not (p.rating_period or "").strip():
            gaps.append(("TR-1/2", "rating date or period missing"))
        if not (p.rating_provider or "").strip():
            gaps.append(("TR-3", "rating provider missing"))
        if not disclosure:
            gaps.append(("TR", "no disclosure text recorded"))
        elif p.compensated and not _COMP_WORDS.search(disclosure):
            gaps.append(("TR-4", "compensation was provided but the disclosure does not mention it"))
        return gaps
    if needs_written_agreement(p):
        gaps.append(("TE-4", "paid over $1,000 in 12 months with no written agreement"))
    if not disclosure:
        gaps.append(("TE-1", "no disclosure text recorded"))
    return gaps


def promoter_status(d: dict) -> str:
    """One-word status for the binder and CSVs, from promoter_to_dict output."""
    if d.get("archived"):
        return "archived"
    if d.get("needs_written_agreement"):
        return "AGREEMENT MISSING"
    if d.get("gaps"):
        return ("RATING DISCLOSURE GAP" if d.get("kind") == "third_party_rating" else "DISCLOSURE MISSING")
    return "active"


def promoter_to_dict(p: Promoter) -> dict:
    d = {f: _plain(getattr(p, f)) for f in PROMOTER_FIELDS}
    d["needs_written_agreement"] = needs_written_agreement(p)
    gaps = promoter_gaps(p)
    d["gaps"] = [f"{code}: {text}" for code, text in gaps]
    d.update(id=p.id, archived=p.archived_at is not None, archived_at=iso(p.archived_at),
             created_at=iso(p.created_at), updated_at=iso(p.updated_at))
    return d


def vendor_to_dict(v: Vendor) -> dict:
    d = {f: _plain(getattr(v, f)) for f in VENDOR_FIELDS}
    d["review_overdue"] = bool(v.next_review_date and v.next_review_date < utcnow().date())
    d.update(id=v.id, archived=v.archived_at is not None, archived_at=iso(v.archived_at),
             created_at=iso(v.created_at), updated_at=iso(v.updated_at))
    return d


def policy_to_dict(db: Session, m, include_content: bool = True) -> dict:
    d = {
        "id": m.id, "version": m.version, "title": m.title, "status": m.status, "generator": m.generator,
        "content_sha256": m.content_sha256, "answers": m.answers or {}, "supersedes_id": m.supersedes_id,
        "created_by": _email(db, m.created_by), "created_at": iso(m.created_at), "updated_at": iso(m.updated_at),
        "adopted_at": iso(m.adopted_at), "adopted_by": _email(db, m.adopted_by),
        "effective_date": m.effective_date.isoformat() if m.effective_date else None,
        "signed_name": m.signed_name, "signed_title": m.signed_title,
    }
    if include_content:
        d["content"] = m.content
    return d


def annual_review_to_dict(db: Session, r) -> dict:
    return {
        "id": r.id, "status": r.status,
        "period_start": r.period_start.isoformat(), "period_end": r.period_end.isoformat(),
        "answers": r.answers or {}, "summary": r.summary, "actions": r.actions, "facts": r.facts,
        "report_sha256": r.report_sha256, "signed_name": r.signed_name, "signed_title": r.signed_title,
        "created_by": _email(db, r.created_by), "created_at": iso(r.created_at), "updated_at": iso(r.updated_at),
        "completed_at": iso(r.completed_at), "completed_by": _email(db, r.completed_by),
    }


CRS_OCCASIONS = {
    "new_client": "New retail client, at or before the agreement",
    "new_account": "Existing client: new account, rollover or new service",
    "material_change": "Existing clients told of a material change",
    "on_request": "On request (within 30 days)",
    "other": "Other",
}
CRS_METHODS = {"email": "Email", "in_person": "In person", "mail": "Mail", "client_portal": "Client portal",
               "other": "Other"}


def crs_to_dict(db: Session, c) -> dict:
    return {
        "id": c.id, "delivered_on": c.delivered_on.isoformat(), "occasion": c.occasion, "method": c.method,
        "crs_version_date": c.crs_version_date.isoformat() if c.crs_version_date else None,
        "recipients": c.recipients, "reference": c.reference, "notes": c.notes,
        "created_by": _email(db, c.created_by), "created_at": iso(c.created_at),
    }


def deadline_to_dict(db: Session, d: Deadline) -> dict:
    today = utcnow().date()
    return {
        "id": d.id, "key": d.key, "title": d.title, "description": d.description,
        "due_date": d.due_date.isoformat() if d.due_date else None,
        "source": d.source, "approximate": d.approximate, "standing": d.standing, "custom": d.custom,
        "completed": d.completed_at is not None, "completed_at": iso(d.completed_at),
        "completed_by": _email(db, d.completed_by), "completion_note": d.completion_note,
        "overdue": bool(d.completed_at is None and d.due_date and d.due_date < today),
    }
