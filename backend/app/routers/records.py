"""Firm-scoped record endpoints: profile, reviews, promoters, vendors, calendar, evidence, export."""
import calendar as _cal
import hashlib
import json
import secrets
from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session as DBSession

from .. import crs, review_adapter
from ..config import get_settings
from ..consultants import log_export_if_consultant
from ..db import get_db, iso, utcnow
from ..deps import Ctx, current_ctx, writable_ctx
from ..evidence import append_event, canonical_json, event_to_dict, verify_chain
from ..export import build_export
from ..extract import ExtractionError, extract, html_to_text
from ..models import Deadline, EvidenceEvent, Firm, Promoter, Review, Vendor
from ..netguard import UnsafeURLError, check_url
from ..security import sha256_text
from ..services import (
    CALENDAR_FIELDS,
    PROMOTER_FIELDS,
    VENDOR_FIELDS,
    deadline_to_dict,
    firm_to_dict,
    promoter_to_dict,
    regenerate_calendar,
    review_to_dict,
    vendor_to_dict,
)

router = APIRouter(prefix="/api", tags=["records"])

MAX_CONTENT_CHARS = 500_000
Channel = Literal["website", "social", "newsletter", "pitch_deck", "email", "video", "print", "other"]
Decision = Literal["approved", "approved_with_changes", "rejected"]


# --- Firm profile ---------------------------------------------------------------------------


class FirmPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    crd: str | None = Field(default=None, max_length=32)
    website: str | None = Field(default=None, max_length=512)
    registration: Literal["sec", "state"] | None = None
    fiscal_year_end_month: int | None = Field(default=None, ge=1, le=12)
    fiscal_year_end_day: int | None = Field(default=None, ge=1, le=31)
    has_retail_clients: bool | None = None
    files_13f: bool | None = None
    has_private_funds: bool | None = None
    has_custody: bool | None = None
    iar_ce_state: bool | None = None
    private_fund_aum_150m: bool | None = None
    sole_access_person: bool | None = None
    ai_prereview: bool | None = None
    annual_review_date: date | None = None
    custody_exam_date: date | None = None

    @field_validator("crd")
    @classmethod
    def _crd_digits(cls, v):
        if v not in (None, "") and not v.strip().isdigit():
            raise ValueError("CRD must be digits")
        return v.strip() if v else v


@router.get("/firm")
def get_firm(ctx: Ctx = Depends(current_ctx)):
    return firm_to_dict(ctx.firm)


@router.patch("/firm")
def patch_firm(body: FirmPatch, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):
    firm = ctx.firm
    changes = body.model_dump(exclude_unset=True)
    # Sending firm content to an AI provider is the owner's decision.
    if changes.get("ai_prereview") is not None and bool(changes["ai_prereview"]) != bool(firm.ai_prereview) \
            and ctx.role != "owner":
        raise HTTPException(403, "only the firm's owner can turn AI processing on or off")
    # Fields that may be cleared with null; the rest ignore null.
    nullable = {"crd", "website", "custody_exam_date", "annual_review_date"}
    month = changes.get("fiscal_year_end_month") or firm.fiscal_year_end_month
    day = changes.get("fiscal_year_end_day") or firm.fiscal_year_end_day
    if day > _cal.monthrange(2024, month)[1]:  # 2024 is a leap year: allows 2/29
        raise HTTPException(422, "fiscal year end day is not valid for that month")
    changed: dict[str, list] = {}
    for k, v in changes.items():
        if v is None and k not in nullable:
            continue
        if k in ("crd", "website") and v == "":
            v = None
        old = getattr(firm, k)
        if old != v:
            changed[k] = [old, v]
            setattr(firm, k, v)
    # Saving the profile, even unchanged, counts as reviewing it (first-run checklist).
    firm.profile_updated_at = utcnow()
    if not changed:
        db.commit()
        return firm_to_dict(firm)
    append_event(db, firm.id, "firm.updated", {"actor": ctx.user.email, "changes": changed})
    if any(k in CALENDAR_FIELDS for k in changed):
        regenerate_calendar(db, firm, actor=ctx.user.email)
    db.commit()
    return firm_to_dict(firm)


# --- Marketing reviews ---------------------------------------------------------------------


class ReviewIn(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    channel: Channel = "website"
    content_text: str | None = Field(default=None, max_length=MAX_CONTENT_CHARS)
    url: str | None = Field(default=None, max_length=2048)
    supersedes_id: int | None = None


class DecisionIn(BaseModel):
    decision: Decision
    notes: str = Field(default="", max_length=20_000)

    @model_validator(mode="after")
    def _notes_required(self):
        if self.decision != "approved" and not self.notes.strip():
            raise ValueError("notes are required when approving with changes or rejecting")
        return self


def _llm_allowed(db: DBSession, firm_id: int) -> bool:
    s = get_settings()
    if not s.ANTHROPIC_API_KEY:
        return False
    if db.get(Firm, firm_id).ai_prereview is False:
        return False
    now = utcnow()
    month_start = datetime(now.year, now.month, 1, tzinfo=now.tzinfo)
    used = db.execute(
        select(func.count()).select_from(Review).where(
            Review.firm_id == firm_id, Review.llm_used.is_(True), Review.created_at >= month_start
        )
    ).scalar_one()
    return used < s.LLM_REVIEWS_PER_FIRM_MONTH


async def _run_review(text: str, channel: str, url: str | None, use_llm: bool) -> list[dict]:
    try:
        return await run_in_threadpool(review_adapter.review_text, text, channel, {"url": url}, use_llm)
    except review_adapter.ReviewEngineUnavailable:
        raise HTTPException(503, "the review engine is unavailable, try again shortly")


def _get_review(db: DBSession, ctx: Ctx, review_id: int) -> Review:
    r = db.get(Review, review_id)
    if r is None or r.firm_id != ctx.firm.id:
        raise HTTPException(404, "review not found")
    return r


def _decision_event_hash(db: DBSession, firm_id: int, review_id: int) -> str | None:
    """Hash of the evidence event that recorded this review's decision (shown on the locked review)."""
    rows = db.execute(
        select(EvidenceEvent.payload, EvidenceEvent.hash).where(
            EvidenceEvent.firm_id == firm_id, EvidenceEvent.kind == "review.decided"
        ).order_by(EvidenceEvent.seq.desc())
    ).all()
    for payload, h in rows:
        try:
            if json.loads(payload).get("review_id") == review_id:
                return h
        except (ValueError, AttributeError):
            continue
    return None


def _review_detail(db: DBSession, ctx: Ctx, r: Review) -> dict:
    d = review_to_dict(db, r)
    d["superseded_by"] = db.execute(
        select(Review.id).where(Review.supersedes_id == r.id, Review.firm_id == ctx.firm.id).order_by(Review.id)
    ).scalars().all()
    d["event_hash"] = _decision_event_hash(db, ctx.firm.id, r.id) if r.decision else None
    return d


def _findings_sha(findings: list) -> str:
    return sha256_text(canonical_json(findings))


@router.get("/reviews")
def list_reviews(status: Literal["open", "decided"] | None = None, ctx: Ctx = Depends(current_ctx),
                 db: DBSession = Depends(get_db)):
    q = select(Review).where(Review.firm_id == ctx.firm.id).order_by(Review.id.desc())
    if status:
        q = q.where(Review.status == status)
    return [review_to_dict(db, r, include_content=False) for r in db.execute(q).scalars().all()]


@router.post("/reviews", status_code=201)
async def create_review(body: ReviewIn, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):
    firm = ctx.firm
    if body.supersedes_id is not None:
        _get_review(db, ctx, body.supersedes_id)
    use_llm = _llm_allowed(db, firm.id)
    text = (body.content_text or "").replace("\r\n", "\n")
    url = body.url.strip() if body.url else None
    findings: list[dict] = []
    llm_used = False

    if text.strip():
        findings = await _run_review(text, body.channel, url, use_llm)
        llm_used = use_llm
    elif url:
        try:
            url = check_url(url)
        except UnsafeURLError as e:
            raise HTTPException(422, f"cannot fetch that URL: {e}")
        # One fetch serves both purposes: the engine's findings and the exact text we store as
        # the content reviewed (captured from the same response the engine analysed).
        pages: list = []
        try:
            result = await review_adapter.scan_site(url, max_pages=1, use_llm=use_llm, capture=pages)
        except review_adapter.ReviewEngineUnavailable:
            raise HTTPException(503, "the review engine is unavailable, try again shortly")
        except Exception:  # noqa: BLE001 - network errors of many kinds
            raise HTTPException(422, "could not fetch that URL")
        if not pages:
            raise HTTPException(422, result.get("error") or "could not fetch that URL")
        final_url, status, html = pages[0]
        if status >= 400:
            raise HTTPException(422, f"the page returned HTTP {status}")
        _, text = html_to_text(html)
        if not text:
            raise HTTPException(422, "no readable text found on that page")
        text = text[:MAX_CONTENT_CHARS]
        # Form CRS (RD-1) only applies to SEC-registered firms: the profile says which this is.
        findings = crs.apply_registration(result, firm.registration or "sec").get("findings", []) or []
        llm_used = use_llm

    return _record_review(db, ctx, body.title, body.channel, url, text, findings, llm_used, body.supersedes_id)


def _record_review(db: DBSession, ctx: Ctx, title: str, channel: str, url: str | None, text: str, findings: list,
                   llm_used: bool, supersedes_id: int | None, attachment: dict | None = None) -> dict:
    firm = ctx.firm
    r = Review(firm_id=firm.id, title=title.strip(), channel=channel, url=url, content_text=text,
               content_sha256=sha256_text(text), findings=findings, llm_used=llm_used, status="open",
               supersedes_id=supersedes_id, created_by=ctx.user.id, created_at=utcnow())
    if attachment:
        r.attachment_name, r.attachment_sha256 = attachment["file_name"], attachment["file_sha256"]
    db.add(r)
    db.flush()
    event = {
        "actor": ctx.user.email, "review_id": r.id, "title": r.title, "channel": r.channel, "url": r.url,
        "content_sha256": r.content_sha256, "content_chars": len(text), "findings_sha256": _findings_sha(findings),
        "findings_count": len(findings), "rule_ids": sorted({f.get("rule_id") for f in findings if f.get("rule_id")}),
        "supersedes_id": r.supersedes_id, "llm_used": llm_used,
    }
    if attachment:
        event.update(attachment)
    append_event(db, firm.id, "review.created", event)
    db.commit()
    return review_to_dict(db, r)


async def _read_upload(file: UploadFile, firm: Firm) -> tuple[bytes, str, str]:
    """(bytes, kind, extracted text) or a plain-English HTTP error. Nothing is stored. Screenshots
    go to the AI provider for their text only when the firm has AI processing on."""
    limit = get_settings().MAX_UPLOAD_BYTES
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, f"that file is larger than {limit // (1024 * 1024)} MB")
    try:
        kind, text = await run_in_threadpool(extract, data, file.filename or "", bool(firm.ai_prereview))
    except ExtractionError as e:
        raise HTTPException(422, str(e))
    return data, kind, text[:MAX_CONTENT_CHARS]


@router.post("/reviews/file", status_code=201)
async def create_review_from_file(
    title: str = Form(..., min_length=1, max_length=255),
    channel: Channel = Form("website"),
    supersedes_id: int | None = Form(None),
    file: UploadFile = File(...),
    ctx: Ctx = Depends(writable_ctx),
    db: DBSession = Depends(get_db),
):
    """Open a review from a file in one step: the text is extracted first, so a file that cannot
    be read never leaves an empty review in the record."""
    if supersedes_id is not None:
        _get_review(db, ctx, supersedes_id)
    data, kind, text = await _read_upload(file, ctx.firm)
    use_llm = _llm_allowed(db, ctx.firm.id)
    findings = await _run_review(text, channel, None, use_llm)
    name = (file.filename or f"upload.{kind}")[:255]
    attachment = {"file_name": name, "file_kind": kind, "file_sha256": hashlib.sha256(data).hexdigest()}
    return _record_review(db, ctx, title, channel, None, text, findings, use_llm, supersedes_id, attachment)


@router.get("/reviews/{review_id}")
def get_review(review_id: int, ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    return _review_detail(db, ctx, _get_review(db, ctx, review_id))


@router.post("/reviews/{review_id}/decision")
def decide_review(review_id: int, body: DecisionIn, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):
    r = _get_review(db, ctx, review_id)
    if r.decision is not None:
        raise HTTPException(409, "this review is already decided and cannot be changed; create a new version")
    if not (r.content_text or "").strip():
        raise HTTPException(422, "add the content under review before recording a decision")
    now = utcnow()
    notes = body.notes.strip() or None
    # Conditional update: only one decision can ever win, even under concurrent requests.
    res = db.execute(
        update(Review).where(Review.id == r.id, Review.decision.is_(None)).values(
            decision=body.decision, decision_notes=notes, decided_by=ctx.user.id, decided_at=now, status="decided",
        ).execution_options(synchronize_session=False)
    )
    if res.rowcount != 1:
        db.rollback()
        raise HTTPException(409, "this review is already decided and cannot be changed; create a new version")
    append_event(db, ctx.firm.id, "review.decided", {
        "actor": ctx.user.email, "review_id": r.id, "decision": body.decision, "notes": notes,
        "decided_by": ctx.user.email, "decided_at": iso(now), "content_sha256": r.content_sha256,
    })
    db.commit()
    db.refresh(r)
    return _review_detail(db, ctx, r)


@router.post("/reviews/{review_id}/upload")
async def upload_review_content(review_id: int, file: UploadFile = File(...), ctx: Ctx = Depends(writable_ctx),
                                db: DBSession = Depends(get_db)):
    r = _get_review(db, ctx, review_id)
    if r.decision is not None:
        raise HTTPException(409, "this review is already decided and cannot be changed; create a new version")
    data, kind, text = await _read_upload(file, ctx.firm)
    use_llm = _llm_allowed(db, ctx.firm.id)
    findings = await _run_review(text, r.channel, r.url, use_llm)
    file_sha = hashlib.sha256(data).hexdigest()
    name = (file.filename or f"upload.{kind}")[:255]
    res = db.execute(
        update(Review).where(Review.id == r.id, Review.decision.is_(None)).values(
            content_text=text, content_sha256=sha256_text(text), findings=findings, attachment_name=name,
            attachment_sha256=file_sha, llm_used=bool(r.llm_used or use_llm),
        ).execution_options(synchronize_session=False)
    )
    if res.rowcount != 1:
        db.rollback()
        raise HTTPException(409, "this review is already decided and cannot be changed; create a new version")
    append_event(db, ctx.firm.id, "review.content_uploaded", {
        "actor": ctx.user.email, "review_id": r.id, "file_name": name, "file_kind": kind, "file_sha256": file_sha,
        "content_sha256": sha256_text(text), "content_chars": len(text), "findings_sha256": _findings_sha(findings),
        "findings_count": len(findings), "llm_used": use_llm,
    })
    db.commit()
    db.refresh(r)
    return review_to_dict(db, r)


# --- Promoters and vendors -----------------------------------------------------------------


class PromoterIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    kind: Literal["testimonial", "endorsement", "third_party_rating"]
    is_client: bool | None = None
    compensated: bool = False
    compensation_description: str | None = Field(default=None, max_length=5000)
    compensation_12m_usd: int | None = Field(default=None, ge=0, le=100_000_000)
    written_agreement: bool = False
    agreement_date: date | None = None
    disclosure_text: str | None = Field(default=None, max_length=20_000)
    conflicts: str | None = Field(default=None, max_length=5000)
    rating_provider: str | None = Field(default=None, max_length=255)
    rating_date: date | None = None
    rating_period: str | None = Field(default=None, max_length=255)
    notes: str | None = Field(default=None, max_length=20_000)


class PromoterPatch(PromoterIn):
    name: str | None = Field(default=None, min_length=1, max_length=255)  # type: ignore[assignment]
    kind: Literal["testimonial", "endorsement", "third_party_rating"] | None = None  # type: ignore[assignment]
    compensated: bool | None = None  # type: ignore[assignment]
    written_agreement: bool | None = None  # type: ignore[assignment]


Notice72h = Literal["contract", "terms", "attestation", "none"]


def _sync_notice(data: dict, partial: bool) -> dict:
    """notice_72h_evidence is the field; breach_notice_72h (old yes/no) is derived from it.
    Older clients that send only breach_notice_72h still work: yes -> contract, no -> none."""
    ev = data.get("notice_72h_evidence")
    legacy = data.pop("breach_notice_72h", None)
    if ev is None and legacy is not None:
        ev = "contract" if legacy else "none"
    if ev is None and not partial:
        ev = "none"
    if ev is not None:
        data["notice_72h_evidence"] = ev
        data["breach_notice_72h"] = ev != "none"
    else:
        data.pop("notice_72h_evidence", None)
    return data


class VendorIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    service: str | None = Field(default=None, max_length=255)
    touches_customer_info: bool = True
    due_diligence_date: date | None = None
    notice_72h_evidence: Notice72h | None = None
    breach_notice_72h: bool | None = None  # legacy input, see _sync_notice
    contract_on_file: bool = False
    next_review_date: date | None = None
    notes: str | None = Field(default=None, max_length=20_000)

    def record(self) -> dict:
        return _sync_notice(self.model_dump(), partial=False)


class VendorPatch(VendorIn):
    name: str | None = Field(default=None, min_length=1, max_length=255)  # type: ignore[assignment]
    touches_customer_info: bool | None = None  # type: ignore[assignment]
    contract_on_file: bool | None = None  # type: ignore[assignment]

    def changes(self) -> dict:
        return _sync_notice(self.model_dump(exclude_unset=True), partial=True)


NON_NULL = {"name", "kind", "compensated", "written_agreement", "touches_customer_info", "breach_notice_72h",
            "contract_on_file", "notice_72h_evidence"}


def _register_routes(prefix: str, model, fields, to_dict, in_schema, patch_schema, label: str):
    def _get(db: DBSession, ctx: Ctx, item_id: int):
        obj = db.get(model, item_id)
        if obj is None or obj.firm_id != ctx.firm.id:
            raise HTTPException(404, f"{label} not found")
        return obj

    @router.get(f"/{prefix}", name=f"list_{prefix}")
    def list_items(include_archived: bool = False, ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
        q = select(model).where(model.firm_id == ctx.firm.id).order_by(model.name, model.id)
        if not include_archived:
            q = q.where(model.archived_at.is_(None))
        return [to_dict(o) for o in db.execute(q).scalars().all()]

    @router.post(f"/{prefix}", status_code=201, name=f"create_{prefix}")
    def create_item(body: in_schema, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):  # type: ignore[valid-type]
        now = utcnow()
        data = body.record() if hasattr(body, "record") else body.model_dump()
        obj = model(firm_id=ctx.firm.id, created_at=now, updated_at=now, **data)
        db.add(obj)
        db.flush()
        append_event(db, ctx.firm.id, f"{label}.created",
                     {"actor": ctx.user.email, f"{label}_id": obj.id, "record": {f: getattr(obj, f) for f in fields}})
        db.commit()
        return to_dict(obj)

    @router.get(f"/{prefix}/{{item_id}}", name=f"get_{prefix}")
    def get_item(item_id: int, ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
        return to_dict(_get(db, ctx, item_id))

    @router.patch(f"/{prefix}/{{item_id}}", name=f"update_{prefix}")
    def update_item(item_id: int, body: patch_schema, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):  # type: ignore[valid-type]
        obj = _get(db, ctx, item_id)
        if obj.archived_at is not None:
            raise HTTPException(409, f"this {label} is archived")
        changed = {}
        data = body.changes() if hasattr(body, "changes") else body.model_dump(exclude_unset=True)
        for k, v in data.items():
            if v is None and k in NON_NULL:
                continue
            old = getattr(obj, k)
            if old != v:
                changed[k] = [old, v]
                setattr(obj, k, v)
        if changed:
            obj.updated_at = utcnow()
            append_event(db, ctx.firm.id, f"{label}.updated", {
                "actor": ctx.user.email, f"{label}_id": obj.id, "changes": changed,
                "record": {f: getattr(obj, f) for f in fields},
            })
            db.commit()
        return to_dict(obj)

    @router.delete(f"/{prefix}/{{item_id}}", name=f"archive_{prefix}")
    def archive_item(item_id: int, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):
        """Records are never destroyed (Rule 204-2 retention): delete archives."""
        obj = _get(db, ctx, item_id)
        if obj.archived_at is None:
            obj.archived_at = utcnow()
            obj.updated_at = obj.archived_at
            append_event(db, ctx.firm.id, f"{label}.archived", {"actor": ctx.user.email, f"{label}_id": obj.id})
            db.commit()
        return to_dict(obj)


_register_routes("promoters", Promoter, PROMOTER_FIELDS, promoter_to_dict, PromoterIn, PromoterPatch, "promoter")
_register_routes("vendors", Vendor, VENDOR_FIELDS, vendor_to_dict, VendorIn, VendorPatch, "vendor")


# --- Calendar ------------------------------------------------------------------------------


class CustomDeadlineIn(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    due_date: date
    description: str | None = Field(default=None, max_length=5000)
    source: str | None = Field(default=None, max_length=255)


class CompleteIn(BaseModel):
    note: str = Field(default="", max_length=20_000)


@router.get("/calendar")
def get_calendar(include_completed: bool = True, ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    q = select(Deadline).where(Deadline.firm_id == ctx.firm.id)
    if not include_completed:
        q = q.where(Deadline.completed_at.is_(None))
    items = db.execute(q).scalars().all()
    items.sort(key=lambda d: (d.due_date is None, d.due_date or date.max, d.title))
    return [deadline_to_dict(db, d) for d in items]


@router.post("/calendar", status_code=201)
def add_custom_deadline(body: CustomDeadlineIn, ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):
    d = Deadline(firm_id=ctx.firm.id, key=f"custom:{secrets.token_hex(8)}", title=body.title.strip(),
                 description=body.description, due_date=body.due_date, source=body.source or "Custom",
                 approximate=False, standing=False, custom=True)
    db.add(d)
    db.flush()
    append_event(db, ctx.firm.id, "deadline.created", {
        "actor": ctx.user.email, "deadline_id": d.id, "key": d.key, "title": d.title,
        "due_date": d.due_date, "description": d.description, "source": d.source,
    })
    db.commit()
    return deadline_to_dict(db, d)


@router.post("/calendar/regenerate")
def regenerate(ctx: Ctx = Depends(writable_ctx), db: DBSession = Depends(get_db)):
    result = regenerate_calendar(db, ctx.firm, actor=ctx.user.email)
    db.commit()
    return result


@router.post("/calendar/{deadline_id}/complete")
def complete_deadline(deadline_id: int, body: CompleteIn, ctx: Ctx = Depends(writable_ctx),
                      db: DBSession = Depends(get_db)):
    d = db.get(Deadline, deadline_id)
    if d is None or d.firm_id != ctx.firm.id:
        raise HTTPException(404, "deadline not found")
    if d.completed_at is not None:
        raise HTTPException(409, "this deadline is already completed")
    now = utcnow()
    res = db.execute(
        update(Deadline).where(Deadline.id == d.id, Deadline.completed_at.is_(None)).values(
            completed_at=now, completed_by=ctx.user.id, completion_note=body.note.strip() or None,
        ).execution_options(synchronize_session=False)
    )
    if res.rowcount != 1:
        db.rollback()
        raise HTTPException(409, "this deadline is already completed")
    append_event(db, ctx.firm.id, "deadline.completed", {
        "actor": ctx.user.email, "deadline_id": d.id, "key": d.key, "title": d.title, "due_date": d.due_date,
        "completed_at": iso(now), "note": body.note.strip() or None,
    })
    db.commit()
    db.refresh(d)
    return deadline_to_dict(db, d)


# --- Evidence ------------------------------------------------------------------------------


@router.get("/evidence")
def list_evidence(limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0),
                  order: Literal["asc", "desc"] = "desc", ctx: Ctx = Depends(current_ctx),
                  db: DBSession = Depends(get_db)):
    total = db.execute(
        select(func.count()).select_from(EvidenceEvent).where(EvidenceEvent.firm_id == ctx.firm.id)
    ).scalar_one()
    seq_order = EvidenceEvent.seq.desc() if order == "desc" else EvidenceEvent.seq.asc()
    rows = db.execute(
        select(EvidenceEvent).where(EvidenceEvent.firm_id == ctx.firm.id).order_by(seq_order).offset(offset).limit(limit)
    ).scalars().all()
    return {"items": [event_to_dict(e) for e in rows], "total": total, "limit": limit, "offset": offset}


@router.get("/evidence/verify")
def verify(ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    return verify_chain(db, ctx.firm.id)


# --- Export --------------------------------------------------------------------------------


@router.get("/export")
def export(ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    data, filename = build_export(db, ctx.firm)
    log_export_if_consultant(db, ctx, "export_zip")
    return Response(content=data, media_type="application/zip",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"', "Cache-Control": "no-store"})

