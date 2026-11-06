"""Compliance program endpoints: written policies and procedures, annual review, Form CRS
delivery log, team seats, and printable PDFs (exam binder, manual, annual review report)."""
from __future__ import annotations

import json
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session as DBSession

from .. import annual_review as ar
from .. import policies as pol
from ..binder import annual_pdf, manual_pdf
from ..calendar import add_months
from ..config import get_settings
from ..consultants import READ_ONLY_ROLE, is_consultant, log_export_if_consultant
from ..db import as_utc, get_db, iso, utcnow
from ..deps import Ctx, current_ctx, owner_ctx, revoking_owner_ctx, writable_ctx
from ..evidence import append_event, canonical_json
from ..export import _slug, build_binder
from ..mail import send_mail
from ..models import (
    AnnualReview,
    CrsDelivery,
    Deadline,
    EvidenceEvent,
    Invite,
    Membership,
    PolicyManual,
    Session,
    User,
    Vendor,
)
from ..security import new_token, sha256_text, token_hash
from ..services import (
    CRS_METHODS,
    CRS_OCCASIONS,
    annual_review_to_dict,
    crs_to_dict,
    policy_to_dict,
    regenerate_calendar,
)

router = APIRouter(prefix="/api", tags=["program"])

MAX_MANUAL_CHARS = 400_000


def _pdf(data: bytes, filename: str) -> Response:
    return Response(content=data, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"', "Cache-Control": "no-store"})


@router.get("/export/pdf")
def export_pdf(ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    data, filename = build_binder(db, ctx.firm)
    log_export_if_consultant(db, ctx, "binder_pdf")
    return _pdf(data, filename)


@router.get("/readiness")
def readiness(ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    """The binder's document request index, live: what an examiner's typical first request would
    find in Plumb today, and what is missing."""
    from ..binder import document_requests, readiness_ctx
    from ..evidence import verify_chain
    from ..export import _gather

    reqs = document_requests(ctx.firm, readiness_ctx(_gather(db, ctx.firm), verify_chain(db, ctx.firm.id)))
    return {
        "items": [{"n": q.n, "title": q.title, "asks": q.asks, "status": q.status, "status_label": q.label,
                   "where": q.where} for q in reqs],
        "held": sum(1 for q in reqs if q.status == "held"),
        "gaps": sum(1 for q in reqs if q.status == "gap"),
        "total": len(reqs),
    }


# --- Written policies and procedures ------------------------------------------------------


class Answers(BaseModel):
    cco_name: str = Field(default="", max_length=200)
    cco_title: str = Field(default="Chief Compliance Officer", max_length=200)
    staff_count: int = Field(default=1, ge=1, le=500)
    registration: Literal["sec", "state"] = "sec"
    state_name: str = Field(default="", max_length=100)
    services: list[Literal["portfolio_management", "financial_planning", "pension_consulting", "adviser_selection",
                           "wrap_fee"]] = Field(default_factory=list, max_length=5)
    discretionary: bool = True
    custody: Literal["none", "fee_deduction", "full"] = "fee_deduction"
    proxy_voting: bool = False
    private_funds: bool = False
    retail_clients: bool = True
    testimonials: bool = False
    ratings: bool = False
    performance: bool = False
    channels: list[Literal["website", "social", "newsletter", "email", "seminars", "video", "print"]] = Field(
        default_factory=list, max_length=7)
    vendors: list[str] = Field(default_factory=list, max_length=40)
    archiving_vendor: str = Field(default="", max_length=200)
    personal_trading: bool = True
    sole_access_person: bool = False
    government_clients: bool = False
    outside_activities: bool = False
    files_13f: bool = False


class GenerateIn(BaseModel):
    answers: Answers


class PolicyPatch(BaseModel):
    content: str = Field(min_length=1, max_length=MAX_MANUAL_CHARS)


class AdoptIn(BaseModel):
    signed_name: str = Field(min_length=2, max_length=255)
    signed_title: str = Field(default="Chief Compliance Officer", max_length=255)
    effective_date: date
    confirm: bool

    def check(self):
        if not self.confirm:
            raise HTTPException(422, "confirm that you have read this version and adopt it as the firm's policies")


def _manuals(db: DBSession, firm_id: int) -> list[PolicyManual]:
    return db.execute(select(PolicyManual).where(PolicyManual.firm_id == firm_id)
                      .order_by(PolicyManual.version)).scalars().all()


def _get_manual(db: DBSession, ctx: Ctx, mid: int) -> PolicyManual:
    m = db.get(PolicyManual, mid)
    if m is None or m.firm_id != ctx.firm.id:
        raise HTTPException(404, "policy manual not found")
    return m


def _policy_detail(db: DBSession, m: PolicyManual) -> dict:
    d = policy_to_dict(db, m)
    d["sections"] = pol.sections(m.content)
    return d


@router.get("/policies")
def list_policies(ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    ms = _manuals(db, ctx.firm.id)
    adopted = [m for m in ms if m.status == "adopted"]
    draft = next((m for m in ms if m.status == "draft"), None)
    vendors = db.execute(select(Vendor.name).where(Vendor.firm_id == ctx.firm.id, Vendor.archived_at.is_(None))
                         .order_by(Vendor.name)).scalars().all()
    defaults = pol.defaults_from_firm(ctx.firm, vendors)
    # Prefill from the latest version's answers where there is one, keeping the firm profile's facts.
    latest = ms[-1] if ms else None
    if latest and latest.answers:
        defaults = {**defaults, **{k: v for k, v in latest.answers.items() if k in pol.DEFAULTS}}
    return {
        "versions": [policy_to_dict(db, m, include_content=False) for m in reversed(ms)],
        "current_id": adopted[-1].id if adopted else None,
        "draft_id": draft.id if draft else None,
        "defaults": defaults,
    }


@router.get("/policies/{mid}")
def get_policy(mid: int, ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    return _policy_detail(db, _get_manual(db, ctx, mid))


@router.post("/policies/generate", status_code=201)
def generate_policy(body: GenerateIn, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):
    """Write a draft from the questionnaire. Replaces the text of an open draft (the CCO's edits
    to it are overwritten), otherwise opens a new draft version."""
    answers = pol.normalise(body.answers.model_dump())
    now = utcnow()
    content = pol.generate_manual(ctx.firm.name, answers, now.date())
    ms = _manuals(db, ctx.firm.id)
    draft = next((m for m in ms if m.status == "draft"), None)
    adopted = [m for m in ms if m.status == "adopted"]
    if draft is not None:
        draft.answers, draft.content, draft.content_sha256 = answers, content, sha256_text(content)
        draft.generator, draft.updated_at = "template", now
        m, kind = draft, "policy.regenerated"
    else:
        m = PolicyManual(firm_id=ctx.firm.id, version=(ms[-1].version + 1) if ms else 1,
                         title="Compliance Policies and Procedures", answers=answers, content=content,
                         content_sha256=sha256_text(content), generator="template", status="draft",
                         supersedes_id=adopted[-1].id if adopted else None, created_by=ctx.user.id,
                         created_at=now, updated_at=now)
        db.add(m)
        kind = "policy.drafted"
    db.flush()
    append_event(db, ctx.firm.id, kind, {
        "actor": ctx.user.email, "policy_id": m.id, "version": m.version, "content_sha256": m.content_sha256,
        "answers_sha256": sha256_text(canonical_json(answers)), "generator": "template",
    })
    db.commit()
    return _policy_detail(db, m)


@router.patch("/policies/{mid}")
def edit_policy(mid: int, body: PolicyPatch, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):
    m = _get_manual(db, ctx, mid)
    if m.status != "draft":
        raise HTTPException(409, "an adopted version cannot be changed; start a revision")
    content = body.content.replace("\r\n", "\n")
    if content == m.content:
        return _policy_detail(db, m)
    m.content, m.content_sha256, m.updated_at = content, sha256_text(content), utcnow()
    if m.generator == "template":
        m.generator = "template+edited"
    append_event(db, ctx.firm.id, "policy.edited", {
        "actor": ctx.user.email, "policy_id": m.id, "version": m.version, "content_sha256": m.content_sha256,
    })
    db.commit()
    return _policy_detail(db, m)


@router.post("/policies/{mid}/revise", status_code=201)
def revise_policy(mid: int, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):
    """Start a new draft version from an adopted one."""
    src = _get_manual(db, ctx, mid)
    if src.status != "adopted":
        raise HTTPException(409, "only an adopted version can be revised; edit the draft instead")
    ms = _manuals(db, ctx.firm.id)
    if any(m.status == "draft" for m in ms):
        raise HTTPException(409, "a draft revision is already open; finish or adopt it first")
    now = utcnow()
    m = PolicyManual(firm_id=ctx.firm.id, version=ms[-1].version + 1, title=src.title, answers=src.answers,
                     content=src.content, content_sha256=src.content_sha256, generator="revision",
                     status="draft", supersedes_id=src.id, created_by=ctx.user.id, created_at=now, updated_at=now)
    db.add(m)
    db.flush()
    append_event(db, ctx.firm.id, "policy.drafted", {
        "actor": ctx.user.email, "policy_id": m.id, "version": m.version, "content_sha256": m.content_sha256,
        "revises_version": src.version, "generator": "revision",
    })
    db.commit()
    return _policy_detail(db, m)


@router.post("/policies/{mid}/adopt")
def adopt_policy(mid: int, body: AdoptIn, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):
    body.check()
    m = _get_manual(db, ctx, mid)
    if m.status != "draft":
        raise HTTPException(409, "this version is already adopted")
    if "[name of the Chief Compliance Officer]" in m.content:
        raise HTTPException(422, "the draft still has a placeholder for the CCO's name; fill it in first")
    now = utcnow()
    res = db.execute(
        update(PolicyManual).where(PolicyManual.id == m.id, PolicyManual.status == "draft").values(
            status="adopted", adopted_at=now, adopted_by=ctx.user.id, effective_date=body.effective_date,
            signed_name=body.signed_name.strip(), signed_title=body.signed_title.strip() or None, updated_at=now,
        ).execution_options(synchronize_session=False)
    )
    if res.rowcount != 1:
        db.rollback()
        raise HTTPException(409, "this version is already adopted")
    append_event(db, ctx.firm.id, "policy.adopted", {
        "actor": ctx.user.email, "policy_id": m.id, "version": m.version, "content_sha256": m.content_sha256,
        "effective_date": body.effective_date.isoformat(), "signed_name": body.signed_name.strip(),
        "signed_title": body.signed_title.strip() or None, "adopted_at": iso(now),
    })
    db.commit()
    db.refresh(m)
    return _policy_detail(db, m)


@router.get("/policies/{mid}/pdf")
def policy_pdf(mid: int, ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    m = _get_manual(db, ctx, mid)
    data = manual_pdf(ctx.firm, policy_to_dict(db, m), iso(utcnow()) or "")
    log_export_if_consultant(db, ctx, "policies_pdf", {"policy_id": m.id, "version": m.version})
    return _pdf(data, f"policies-{_slug(ctx.firm.name)}-v{m.version}-{m.status}.pdf")


# --- Annual review -------------------------------------------------------------------------


class AnnualStart(BaseModel):
    period_start: date
    period_end: date


class AnswerIn(BaseModel):
    answer: Literal["ok", "issue", "na"] | None = None
    note: str = Field(default="", max_length=5000)


class AnnualPatch(BaseModel):
    answers: dict[str, AnswerIn] | None = None
    summary: str | None = Field(default=None, max_length=20_000)
    actions: str | None = Field(default=None, max_length=20_000)
    period_start: date | None = None
    period_end: date | None = None


class AnnualComplete(BaseModel):
    signed_name: str = Field(min_length=2, max_length=255)
    signed_title: str = Field(default="Chief Compliance Officer", max_length=255)
    confirm: bool


def _items(firm) -> list[dict]:
    return [{"key": i.key, "area": i.area, "prompt": i.prompt, "citation": i.citation} for i in ar.applicable_items(firm)]


def _get_annual(db: DBSession, ctx: Ctx, rid: int) -> AnnualReview:
    r = db.get(AnnualReview, rid)
    if r is None or r.firm_id != ctx.firm.id:
        raise HTTPException(404, "annual review not found")
    return r


def _annual_detail(db: DBSession, ctx: Ctx, r: AnnualReview) -> dict:
    d = annual_review_to_dict(db, r)
    d["items"] = _items(ctx.firm)
    if r.status != "completed":
        d["facts"] = ar.collect_facts(db, ctx.firm, r.period_start, r.period_end, utcnow().date())
    d["exceptions"] = ar.exceptions_in(d["facts"])
    d["issue_counts"] = ar.issue_counts(ctx.firm, r.answers or {}, d["facts"])
    return d


def _suggested_period(db: DBSession, firm) -> tuple[date, date]:
    today = utcnow().date()
    last = db.execute(select(func.max(AnnualReview.period_end)).where(
        AnnualReview.firm_id == firm.id, AnnualReview.status == "completed")).scalar_one()
    start = (last + timedelta(days=1)) if last else max(as_utc(firm.created_at).date() if firm.created_at else today,
                                                         today - timedelta(days=365))
    if start > today:
        start = today
    if not last:
        start = min(start, today - timedelta(days=364))
    return start, today


@router.get("/annual-reviews")
def list_annual(ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    rows = db.execute(select(AnnualReview).where(AnnualReview.firm_id == ctx.firm.id)
                      .order_by(AnnualReview.period_end.desc(), AnnualReview.id.desc())).scalars().all()
    s, e = _suggested_period(db, ctx.firm)
    return {"reviews": [annual_review_to_dict(db, r) for r in rows], "items": _items(ctx.firm),
            "suggested_period": {"start": s.isoformat(), "end": e.isoformat()}}


@router.post("/annual-reviews", status_code=201)
def start_annual(body: AnnualStart, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):
    if body.period_end < body.period_start:
        raise HTTPException(422, "the review period must end after it starts")
    if body.period_end > utcnow().date() + timedelta(days=1):
        raise HTTPException(422, "the review period cannot end in the future")
    open_ = db.execute(select(AnnualReview).where(AnnualReview.firm_id == ctx.firm.id,
                                                  AnnualReview.status == "draft")).scalars().first()
    if open_ is not None:
        raise HTTPException(409, "an annual review is already in progress; finish it first")
    now = utcnow()
    r = AnnualReview(firm_id=ctx.firm.id, period_start=body.period_start, period_end=body.period_end, status="draft",
                     answers={}, created_by=ctx.user.id, created_at=now, updated_at=now)
    db.add(r)
    db.flush()
    append_event(db, ctx.firm.id, "annual_review.started", {
        "actor": ctx.user.email, "annual_review_id": r.id, "period_start": r.period_start, "period_end": r.period_end,
    })
    db.commit()
    return _annual_detail(db, ctx, r)


@router.get("/annual-reviews/{rid}")
def get_annual(rid: int, ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    return _annual_detail(db, ctx, _get_annual(db, ctx, rid))


@router.patch("/annual-reviews/{rid}")
def save_annual(rid: int, body: AnnualPatch, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):
    """Saves a work-in-progress review. Drafts are not records yet, so saves are not chained;
    starting and completing the review are."""
    r = _get_annual(db, ctx, rid)
    if r.status != "draft":
        raise HTTPException(409, "a completed annual review cannot be changed")
    if body.answers is not None:
        merged = dict(r.answers or {})
        for k, v in body.answers.items():
            if k not in ar.ITEM_BY_KEY:
                raise HTTPException(422, f"unknown checklist item: {k}")
            merged[k] = {"answer": v.answer, "note": v.note.strip()}
        r.answers = merged
    if body.summary is not None:
        r.summary = body.summary.strip() or None
    if body.actions is not None:
        r.actions = body.actions.strip() or None
    if body.period_start is not None:
        r.period_start = body.period_start
    if body.period_end is not None:
        r.period_end = body.period_end
    if r.period_end < r.period_start:
        raise HTTPException(422, "the review period must end after it starts")
    r.updated_at = utcnow()
    db.commit()
    return _annual_detail(db, ctx, r)


@router.post("/annual-reviews/{rid}/complete")
def complete_annual(rid: int, body: AnnualComplete, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):
    if not body.confirm:
        raise HTTPException(422, "confirm that this review is complete and accurate before signing")
    r = _get_annual(db, ctx, rid)
    if r.status != "draft":
        raise HTTPException(409, "this annual review is already completed")
    now = utcnow()
    facts = ar.collect_facts(db, ctx.firm, r.period_start, r.period_end, now.date())
    problems = ar.validate_for_completion(ctx.firm, r.answers or {}, facts, r.summary or "")
    if problems:
        more = f" and {len(problems) - 3} more" if len(problems) > 3 else ""
        raise HTTPException(422, "before signing, " + "; ".join(problems[:3]) + more)
    if not (r.summary or "").strip():
        raise HTTPException(422, "write a short summary of the review before signing")
    name, title = body.signed_name.strip(), (body.signed_title.strip() or None)
    sha = ar.report_sha256(ctx.firm.id, r, facts, name, title, iso(now) or "")
    res = db.execute(
        update(AnnualReview).where(AnnualReview.id == r.id, AnnualReview.status == "draft").values(
            status="completed", facts=facts, report_sha256=sha, signed_name=name, signed_title=title,
            completed_at=now, completed_by=ctx.user.id, updated_at=now,
        ).execution_options(synchronize_session=False)
    )
    if res.rowcount != 1:
        db.rollback()
        raise HTTPException(409, "this annual review is already completed")
    issues = sorted(k for k, v in (r.answers or {}).items() if v.get("answer") == "issue")
    flagged = sorted(ar.issue_counts(ctx.firm, r.answers or {}, facts)["flagged"])
    # Rule 206(4)-7(b) asks for a review at least annually: the next one is due 12 months after this one.
    next_due = add_months(now.date(), 12)
    append_event(db, ctx.firm.id, "annual_review.completed", {
        "actor": ctx.user.email, "annual_review_id": r.id, "period_start": r.period_start, "period_end": r.period_end,
        "report_sha256": sha, "signed_name": name, "issues": issues, "flagged": flagged, "completed_at": iso(now),
        "next_review_due": next_due,
    })
    # Tick off the calendar's annual review item, so the deadline and the report agree.
    dl = db.execute(select(Deadline).where(Deadline.firm_id == ctx.firm.id, Deadline.key.like("annual-review:%"),
                                           Deadline.completed_at.is_(None)).order_by(Deadline.due_date)).scalars().first()
    if dl is not None and dl.due_date and dl.due_date <= now.date() + timedelta(days=120):
        note = f"Annual review report recorded in Plumb for {r.period_start} to {r.period_end} (SHA-256 {sha[:16]})."
        dl.completed_at, dl.completed_by, dl.completion_note = now, ctx.user.id, note
        append_event(db, ctx.firm.id, "deadline.completed", {
            "actor": ctx.user.email, "deadline_id": dl.id, "key": dl.key, "title": dl.title, "due_date": dl.due_date,
            "completed_at": iso(now), "note": note,
        })
    if ctx.firm.annual_review_date != next_due:
        ctx.firm.annual_review_date = next_due
        db.flush()
        regenerate_calendar(db, ctx.firm, actor=ctx.user.email, today=now.date())
    db.commit()
    db.refresh(r)
    return _annual_detail(db, ctx, r)


@router.get("/annual-reviews/{rid}/pdf")
def annual_review_pdf(rid: int, ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    r = _get_annual(db, ctx, rid)
    d = _annual_detail(db, ctx, r)
    data = annual_pdf(ctx.firm, d, iso(utcnow()) or "")
    log_export_if_consultant(db, ctx, "annual_review_pdf", {"annual_review_id": r.id})
    return _pdf(data,
                f"annual-review-{_slug(ctx.firm.name)}-{r.period_end.isoformat()}-{r.status}.pdf")


# --- Form CRS delivery log -----------------------------------------------------------------


class CrsIn(BaseModel):
    delivered_on: date
    occasion: Literal["new_client", "new_account", "material_change", "on_request", "other"]
    method: Literal["email", "in_person", "mail", "client_portal", "other"]
    crs_version_date: date | None = None
    recipients: int = Field(default=1, ge=1, le=100_000)
    reference: str | None = Field(default=None, max_length=255)
    notes: str | None = Field(default=None, max_length=5000)


@router.get("/crs-deliveries")
def list_crs(ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    rows = db.execute(select(CrsDelivery).where(CrsDelivery.firm_id == ctx.firm.id)
                      .order_by(CrsDelivery.delivered_on.desc(), CrsDelivery.id.desc())).scalars().all()
    return {"items": [crs_to_dict(db, c) for c in rows], "occasions": CRS_OCCASIONS, "methods": CRS_METHODS}


@router.post("/crs-deliveries", status_code=201)
def add_crs(body: CrsIn, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):
    if body.delivered_on > utcnow().date() + timedelta(days=1):
        raise HTTPException(422, "the delivery date cannot be in the future")
    c = CrsDelivery(firm_id=ctx.firm.id, created_by=ctx.user.id, created_at=utcnow(),
                    **{**body.model_dump(), "reference": (body.reference or "").strip() or None,
                       "notes": (body.notes or "").strip() or None})
    db.add(c)
    db.flush()
    append_event(db, ctx.firm.id, "crs.delivered", {"actor": ctx.user.email, "crs_delivery_id": c.id,
                                                    "record": crs_to_dict(db, c)})
    db.commit()
    return crs_to_dict(db, c)


# --- Team ----------------------------------------------------------------------------------


class InviteIn(BaseModel):
    email: EmailStr
    role: Literal["member", "viewer"] = "member"


class AcceptIn(BaseModel):
    password: str = Field(min_length=10, max_length=256)


ROLE_LABEL = {"owner": "Owner", "member": "Can record", "viewer": "Read only"}


def _seat_counts(db: DBSession, firm_id: int) -> tuple[int, int]:
    """(recording seats used, read-only seats used), members plus pending invites. Read-only
    (consultant) seats are counted apart: they do not use the firm's SEATS_PER_FIRM."""
    members = db.execute(select(Membership.role, func.count()).where(Membership.firm_id == firm_id)
                         .group_by(Membership.role)).all()
    pending = db.execute(select(Invite.role, func.count()).where(
        Invite.firm_id == firm_id, Invite.accepted_at.is_(None), Invite.revoked_at.is_(None),
        Invite.expires_at > utcnow()).group_by(Invite.role)).all()
    recording = read_only = 0
    for role, n in [*members, *pending]:
        if is_consultant(role):
            read_only += n
        else:
            recording += n
    return recording, read_only


def _seats_used(db: DBSession, firm_id: int) -> int:
    """Seats that count toward SEATS_PER_FIRM (owner and "can record" members and invites)."""
    return _seat_counts(db, firm_id)[0]


def _consultant_activity(db: DBSession, firm_id: int, limit: int = 20) -> list[dict]:
    """The latest consultant access events from the evidence chain, for the owner's seat page."""
    rows = db.execute(select(EvidenceEvent).where(
        EvidenceEvent.firm_id == firm_id,
        (EvidenceEvent.kind.like("consultant.%")) | (EvidenceEvent.kind.in_(("team.joined", "team.removed"))))
        .order_by(EvidenceEvent.seq.desc()).limit(limit * 2)).scalars().all()
    out = []
    for e in rows:
        p = json.loads(e.payload or "{}")
        if e.kind.startswith("team.") and not is_consultant(p.get("role")):
            continue
        out.append({"seq": e.seq, "kind": e.kind, "at": e.created_at, "actor": p.get("actor"),
                    "what": p.get("what"), "user_email": p.get("user_email")})
    return out[:limit]


def _invite_dict(i: Invite) -> dict:
    now = utcnow()
    state = ("accepted" if i.accepted_at else "revoked" if i.revoked_at else
             "expired" if as_utc(i.expires_at) <= now else "pending")
    return {"id": i.id, "email": i.email, "role": i.role, "state": state, "created_at": iso(i.created_at),
            "expires_at": iso(i.expires_at), "accepted_at": iso(i.accepted_at)}


@router.get("/team")
def team(ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    rows = db.execute(select(Membership, User).join(User, User.id == Membership.user_id)
                      .where(Membership.firm_id == ctx.firm.id).order_by(Membership.id)).all()
    invites = db.execute(select(Invite).where(Invite.firm_id == ctx.firm.id).order_by(Invite.id.desc())).scalars().all()
    recording, read_only = _seat_counts(db, ctx.firm.id)
    s = get_settings()
    return {
        "members": [{"user_id": u.id, "email": u.email, "role": m.role, "joined_at": iso(m.created_at),
                     "you": u.id == ctx.user.id} for m, u in rows],
        "invites": [_invite_dict(i) for i in invites if not i.accepted_at and not i.revoked_at],
        # Recording seats (owner included). Read-only consultant seats are free and counted apart.
        "seats": s.SEATS_PER_FIRM, "seats_used": recording,
        "read_only_seats": s.READ_ONLY_SEATS_PER_FIRM, "read_only_seats_used": read_only,
        "you_are_owner": ctx.role == "owner",
        # What consultants did with the record (also in the evidence chain); the owner's view only.
        "consultant_activity": _consultant_activity(db, ctx.firm.id) if ctx.role == "owner" else [],
    }


@router.post("/team/invites", status_code=201)
def invite(body: InviteIn, ctx: Ctx = Depends(owner_ctx), db: DBSession = Depends(get_db)):
    email = body.email.strip().lower()
    if db.execute(select(User).where(User.email == email)).scalar_one_or_none() is not None:
        raise HTTPException(409, "that email already has a Plumb account; each account belongs to one firm, so ask them "
                                 "to use a different address")
    recording, read_only = _seat_counts(db, ctx.firm.id)
    s = get_settings()
    if body.role == READ_ONLY_ROLE:
        if read_only >= s.READ_ONLY_SEATS_PER_FIRM:
            raise HTTPException(409, f"all {s.READ_ONLY_SEATS_PER_FIRM} read-only seats are in use; revoke an invite or "
                                     "remove someone first")
    elif recording >= s.SEATS_PER_FIRM:
        raise HTTPException(409, f"all {s.SEATS_PER_FIRM} seats are in use; revoke an invite or remove "
                                 "someone first (read-only consultant seats are separate and free)")
    # A new invite to the same address replaces any pending one.
    db.execute(update(Invite).where(Invite.firm_id == ctx.firm.id, Invite.email == email, Invite.accepted_at.is_(None),
                                    Invite.revoked_at.is_(None)).values(revoked_at=utcnow())
               .execution_options(synchronize_session=False))
    token = new_token()
    i = Invite(firm_id=ctx.firm.id, email=email, role=body.role, token_hash=token_hash(token), created_by=ctx.user.id,
               created_at=utcnow(), expires_at=utcnow() + timedelta(days=14))
    db.add(i)
    db.flush()
    append_event(db, ctx.firm.id, "team.invited", {"actor": ctx.user.email, "invite_id": i.id, "email": email,
                                                   "role": body.role})
    db.commit()
    link = f"{get_settings().APP_BASE_URL.rstrip('/')}/invite?token={token}"
    access = ("view and export the firm's compliance record (read only)" if body.role == "viewer"
              else "record reviews, registers and calendar items")
    sent = send_mail(email, f"{ctx.firm.name} invited you to its compliance record on Plumb",
                     f"{ctx.user.email} invited you to {ctx.firm.name}'s compliance record on Plumb, "
                     f"where you can {access}.\n\nAccept within 14 days:\n{link}\n\n"
                     "If you were not expecting this, ignore this email.\n\nThe Plumb team",
                     reply_to=get_settings().SUPPORT_EMAIL)
    d = _invite_dict(i)
    d["link"] = link  # shown once to the owner, so the invite works even if email is not configured
    d["emailed"] = bool(sent)
    return d


@router.delete("/team/invites/{iid}")
def revoke_invite(iid: int, ctx: Ctx = Depends(revoking_owner_ctx), db: DBSession = Depends(get_db)):
    i = db.get(Invite, iid)
    if i is None or i.firm_id != ctx.firm.id:
        raise HTTPException(404, "invite not found")
    if i.accepted_at is None and i.revoked_at is None:
        i.revoked_at = utcnow()
        append_event(db, ctx.firm.id, "team.invite_revoked", {"actor": ctx.user.email, "invite_id": i.id,
                                                              "email": i.email})
        db.commit()
    return _invite_dict(i)


@router.delete("/team/members/{user_id}")
def remove_member(user_id: int, ctx: Ctx = Depends(revoking_owner_ctx), db: DBSession = Depends(get_db)):
    m = db.execute(select(Membership).where(Membership.firm_id == ctx.firm.id, Membership.user_id == user_id)).scalar_one_or_none()
    if m is None:
        raise HTTPException(404, "not a member of this firm")
    if m.role == "owner":
        raise HTTPException(409, "the owner cannot be removed")
    u = db.get(User, user_id)
    db.delete(m)
    db.execute(delete(Session).where(Session.user_id == user_id))
    # A consultant's removal is its own event, so the owner's access log shows when access ended.
    kind = "consultant.access_revoked" if is_consultant(m.role) else "team.removed"
    append_event(db, ctx.firm.id, kind, {"actor": ctx.user.email, "user_email": u.email if u else None,
                                         "role": m.role})
    db.commit()
    return {"ok": True}


def _open_invite(db: DBSession, token: str) -> Invite:
    i = db.execute(select(Invite).where(Invite.token_hash == token_hash(token))).scalar_one_or_none()
    if i is None or i.accepted_at or i.revoked_at or as_utc(i.expires_at) <= utcnow():
        raise HTTPException(404, "this invitation is invalid, used or expired; ask the firm's owner for a new one")
    return i


@router.get("/invites/{token}")
def invite_info(token: str, db: DBSession = Depends(get_db)):
    from ..models import Firm

    i = _open_invite(db, token)
    firm = db.get(Firm, i.firm_id)
    return {"email": i.email, "role": i.role, "firm_name": firm.name if firm else "", "expires_at": iso(i.expires_at)}


@router.post("/invites/{token}/accept", status_code=201)
def accept_invite(token: str, body: AcceptIn, response: Response, db: DBSession = Depends(get_db)):
    from ..models import Firm
    from ..security import hash_password
    from .auth import _start_session, me_payload

    i = _open_invite(db, token)
    if db.execute(select(User).where(User.email == i.email)).scalar_one_or_none() is not None:
        raise HTTPException(409, "an account with this email already exists")
    user = User(email=i.email, password_hash=hash_password(body.password))
    db.add(user)
    db.flush()
    db.add(Membership(user_id=user.id, firm_id=i.firm_id, role=i.role))
    i.accepted_at = utcnow()
    append_event(db, i.firm_id, "team.joined", {"actor": user.email, "invite_id": i.id, "role": i.role})
    _start_session(db, response, user.id)
    db.commit()
    return me_payload(user, db.get(Firm, i.firm_id), i.role)
