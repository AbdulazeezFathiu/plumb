"""ORM models. The schema itself is owned by Alembic (alembic/versions)."""
from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    event,
    false as sa_false,
    true as sa_true,
    inspect,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base, utcnow


class ImmutableRecordError(Exception):
    """Raised when code tries to change a record that the system of record declares immutable."""


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    # Two-step sign-in (TOTP). Secrets are encrypted (app/mfa.py), never stored in the clear.
    mfa_secret: Mapped[str | None] = mapped_column(String(255), nullable=True)
    mfa_pending_secret: Mapped[str | None] = mapped_column(String(255), nullable=True)
    mfa_enabled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    mfa_last_step: Mapped[int | None] = mapped_column(BigInteger, nullable=True)

    memberships: Mapped[list["Membership"]] = relationship(back_populates="user")


class Firm(Base):
    __tablename__ = "firms"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    crd: Mapped[str | None] = mapped_column(String(32), nullable=True)
    website: Mapped[str | None] = mapped_column(String(512), nullable=True)

    # Calendar inputs
    registration: Mapped[str] = mapped_column(String(8), default="sec")  # sec | state
    fiscal_year_end_month: Mapped[int] = mapped_column(Integer, default=12)
    fiscal_year_end_day: Mapped[int] = mapped_column(Integer, default=31)
    has_retail_clients: Mapped[bool] = mapped_column(Boolean, default=True)
    files_13f: Mapped[bool] = mapped_column(Boolean, default=False)
    has_private_funds: Mapped[bool] = mapped_column(Boolean, default=False)
    has_custody: Mapped[bool] = mapped_column(Boolean, default=False)
    iar_ce_state: Mapped[bool] = mapped_column(Boolean, default=False)
    # Form PF applies only from $150M private fund AUM at fiscal year end (Rule 204(b)-1).
    private_fund_aum_150m: Mapped[bool] = mapped_column(Boolean, default=False, server_default=sa_false())
    # Rule 204A-1(d): an adviser whose only access person is the owner files no reports to itself,
    # but keeps records of its holdings and transactions.
    sole_access_person: Mapped[bool] = mapped_column(Boolean, default=False, server_default=sa_false())
    # Last time the owner saved the firm profile (drives the first-run checklist).
    profile_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Optional AI processing (Anthropic): the AI pre-review of in-app marketing reviews and reading
    # text from uploaded screenshots. OFF for new firms (migration 0007); the owner can switch it
    # on. Off = only the deterministic rule checks run and screenshots are refused.
    ai_prereview: Mapped[bool] = mapped_column(Boolean, default=False, server_default=sa_false())
    # Every user must have two-step sign-in before using the app (owner setting).
    require_mfa: Mapped[bool] = mapped_column(Boolean, default=False, server_default=sa_false())
    # Daily fingerprint email to the owner (opt-out), and the chain position last emailed.
    fingerprint_email: Mapped[bool] = mapped_column(Boolean, default=True, server_default=sa_true())
    fingerprint_last_seq: Mapped[int | None] = mapped_column(Integer, nullable=True)
    fingerprint_last_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    annual_review_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    custody_exam_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    # Billing. No free trial: a new firm has plan "none" until Stripe confirms a subscription.
    plan: Mapped[str] = mapped_column(String(16), default="none")  # none | monthly | founding
    plan_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    current_period_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    stripe_customer_id: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    stripe_subscription_id: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)

    # Evidence chain head, updated in the same transaction as each appended event. Locking this
    # row serialises appends per firm; comparing it on verify detects truncation of the chain tail.
    chain_length: Mapped[int] = mapped_column(Integer, default=0)
    chain_head: Mapped[str | None] = mapped_column(String(64), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Membership(Base):
    __tablename__ = "memberships"
    __table_args__ = (UniqueConstraint("user_id", "firm_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    firm_id: Mapped[int] = mapped_column(ForeignKey("firms.id"), index=True)
    role: Mapped[str] = mapped_column(String(16), default="owner")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped[User] = relationship(back_populates="memberships")
    firm: Mapped[Firm] = relationship()


class Session(Base):
    __tablename__ = "sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class PasswordReset(Base):
    __tablename__ = "password_resets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Review(Base):
    __tablename__ = "reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    firm_id: Mapped[int] = mapped_column(ForeignKey("firms.id"), index=True)
    title: Mapped[str] = mapped_column(String(255))
    channel: Mapped[str] = mapped_column(String(32))
    url: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    content_text: Mapped[str] = mapped_column(Text, default="")
    content_sha256: Mapped[str] = mapped_column(String(64))
    attachment_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    attachment_sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    findings: Mapped[list] = mapped_column(JSON, default=list)
    llm_used: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(16), default="open")  # open | decided
    decision: Mapped[str | None] = mapped_column(String(32), nullable=True)
    decision_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    decided_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    supersedes_id: Mapped[int | None] = mapped_column(ForeignKey("reviews.id"), nullable=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Promoter(Base):
    __tablename__ = "promoters"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    firm_id: Mapped[int] = mapped_column(ForeignKey("firms.id"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    # testimonial | endorsement | third_party_rating
    kind: Mapped[str] = mapped_column(String(32))
    is_client: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    compensated: Mapped[bool] = mapped_column(Boolean, default=False)
    compensation_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    compensation_12m_usd: Mapped[int | None] = mapped_column(Integer, nullable=True)
    written_agreement: Mapped[bool] = mapped_column(Boolean, default=False)
    agreement_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    disclosure_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    conflicts: Mapped[str | None] = mapped_column(Text, nullable=True)
    rating_provider: Mapped[str | None] = mapped_column(String(255), nullable=True)
    rating_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    rating_period: Mapped[str | None] = mapped_column(String(255), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Vendor(Base):
    __tablename__ = "vendors"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    firm_id: Mapped[int] = mapped_column(ForeignKey("firms.id"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    service: Mapped[str | None] = mapped_column(String(255), nullable=True)
    touches_customer_info: Mapped[bool] = mapped_column(Boolean, default=True)
    due_diligence_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    # Evidence that the provider will notify the firm within 72 hours of a breach
    # (Reg S-P 248.30(a)(5)(i)(B)). A contract is not required by the rule.
    notice_72h_evidence: Mapped[str] = mapped_column(String(16), default="none", server_default="none")
    # Kept in step (evidence != "none") for older readers; superseded by notice_72h_evidence.
    breach_notice_72h: Mapped[bool] = mapped_column(Boolean, default=False)
    contract_on_file: Mapped[bool] = mapped_column(Boolean, default=False)
    next_review_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Deadline(Base):
    __tablename__ = "deadlines"
    __table_args__ = (UniqueConstraint("firm_id", "key"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    firm_id: Mapped[int] = mapped_column(ForeignKey("firms.id"), index=True)
    key: Mapped[str] = mapped_column(String(128))
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)  # None = standing item
    source: Mapped[str | None] = mapped_column(String(255), nullable=True)
    approximate: Mapped[bool] = mapped_column(Boolean, default=False)
    standing: Mapped[bool] = mapped_column(Boolean, default=False)
    custom: Mapped[bool] = mapped_column(Boolean, default=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    completion_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class EvidenceEvent(Base):
    """Append-only per-firm hash chain. Never updated or deleted (enforced in ORM and, on
    Postgres, by a trigger created in the initial migration)."""

    __tablename__ = "evidence_events"
    __table_args__ = (UniqueConstraint("firm_id", "seq", name="uq_evidence_firm_seq"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    firm_id: Mapped[int] = mapped_column(ForeignKey("firms.id"), index=True)
    seq: Mapped[int] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(String(64))
    # Canonical JSON text, exactly as hashed. Stored as text so no database JSON type can
    # reorder keys or reformat numbers underneath the hash.
    payload: Mapped[str] = mapped_column(Text)
    prev_hash: Mapped[str] = mapped_column(String(64))
    hash: Mapped[str] = mapped_column(String(64))
    # ISO 8601 UTC string, exactly as hashed.
    created_at: Mapped[str] = mapped_column(String(40))


class Scan(Base):
    __tablename__ = "scans"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    url: Mapped[str] = mapped_column(String(2048))
    status: Mapped[str] = mapped_column(String(16), default="pending")  # pending | done | error
    result: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    ip_hash: Mapped[str] = mapped_column(String(64), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class RateEvent(Base):
    """Generic sliding-window rate limiting store (works across serverless instances)."""

    __tablename__ = "rate_events"
    __table_args__ = (Index("ix_rate_bucket_key_at", "bucket", "key", "created_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    bucket: Mapped[str] = mapped_column(String(32))
    key: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class StripeEvent(Base):
    """Processed Stripe webhook ids, for idempotency."""

    __tablename__ = "stripe_events"

    id: Mapped[str] = mapped_column(String(255), primary_key=True)
    type: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class BillingEvent(Base):
    """Billing history (checkout, subscription changes, refunds). Deliberately kept OUT of the
    compliance evidence chain."""

    __tablename__ = "billing_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    firm_id: Mapped[int | None] = mapped_column(ForeignKey("firms.id"), nullable=True, index=True)
    stripe_event_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    type: Mapped[str] = mapped_column(String(64))
    detail: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class RosterFirm(Base):
    __tablename__ = "roster"

    crd: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    name_lower: Mapped[str] = mapped_column(String(255), index=True)
    city: Mapped[str | None] = mapped_column(String(128), nullable=True)
    state: Mapped[str | None] = mapped_column(String(8), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(64), nullable=True)
    website: Mapped[str | None] = mapped_column(String(512), nullable=True)
    employees: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str | None] = mapped_column(String(64), nullable=True)
    effective_date: Mapped[str | None] = mapped_column(String(16), nullable=True)


# --- ORM-level immutability guards ---------------------------------------------------------


@event.listens_for(EvidenceEvent, "before_update")
def _evidence_no_update(_mapper, _conn, _target):
    raise ImmutableRecordError("evidence events are append-only")


@event.listens_for(EvidenceEvent, "before_delete")
def _evidence_no_delete(_mapper, _conn, _target):
    raise ImmutableRecordError("evidence events are append-only")


@event.listens_for(Review, "before_update")
def _review_frozen_once_decided(_mapper, _conn, target: Review):
    hist = inspect(target).attrs.decision.history
    previous = hist.deleted[0] if hist.deleted else (hist.unchanged[0] if hist.unchanged else None)
    if previous is not None:
        raise ImmutableRecordError("a decided review cannot be modified")


@event.listens_for(Review, "before_delete")
def _review_no_delete(_mapper, _conn, _target):
    raise ImmutableRecordError("reviews are never deleted")


class FunnelEvent(Base):
    """Anonymous conversion-funnel events (docs/FUNNEL.md). No cookies, no IP, no user agent:
    `visit` is a random per-tab id from the browser, `firm_id` only appears on server-side events
    for accounts that already exist. Deliberately kept OUT of the compliance evidence chain."""

    __tablename__ = "funnel_events"
    __table_args__ = (Index("ix_funnel_name_at", "name", "created_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(40))
    source: Mapped[str] = mapped_column(String(8), default="client")  # client | server
    visit: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)
    firm_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    path: Mapped[str | None] = mapped_column(String(200), nullable=True)
    ref: Mapped[str | None] = mapped_column(String(120), nullable=True)
    src: Mapped[str | None] = mapped_column(String(80), nullable=True)
    props: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


# --- Exam readiness (migration 0005) -------------------------------------------------------


class PolicyManual(Base):
    """Written policies and procedures (Rule 206(4)-7). One row per version. A draft may be
    edited; once adopted (CCO sign-off) a version is frozen, and a revision is a new version."""

    __tablename__ = "policy_manuals"
    __table_args__ = (UniqueConstraint("firm_id", "version", name="uq_policy_firm_version"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    firm_id: Mapped[int] = mapped_column(ForeignKey("firms.id"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(255))
    answers: Mapped[dict] = mapped_column(JSON, default=dict)
    content: Mapped[str] = mapped_column(Text, default="")
    content_sha256: Mapped[str] = mapped_column(String(64))
    generator: Mapped[str] = mapped_column(String(32), default="template")
    status: Mapped[str] = mapped_column(String(16), default="draft")  # draft | adopted
    supersedes_id: Mapped[int | None] = mapped_column(ForeignKey("policy_manuals.id"), nullable=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    adopted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    adopted_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    effective_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    signed_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    signed_title: Mapped[str | None] = mapped_column(String(255), nullable=True)


class AnnualReview(Base):
    """Annual review of the compliance program (Rule 206(4)-7(b); records kept under
    Rule 204-2(a)(17)(ii)). Frozen once completed and signed."""

    __tablename__ = "annual_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    firm_id: Mapped[int] = mapped_column(ForeignKey("firms.id"), index=True)
    period_start: Mapped[date] = mapped_column(Date)
    period_end: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(16), default="draft")  # draft | completed
    answers: Mapped[dict] = mapped_column(JSON, default=dict)  # {item_key: {answer, note}}
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    actions: Mapped[str | None] = mapped_column(Text, nullable=True)
    facts: Mapped[dict | None] = mapped_column(JSON, nullable=True)  # snapshot frozen at completion
    report_sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    signed_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    signed_title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)


class Invite(Base):
    """An invitation for another seat (a colleague, or an outside consultant with read access)."""

    __tablename__ = "invites"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    firm_id: Mapped[int] = mapped_column(ForeignKey("firms.id"), index=True)
    email: Mapped[str] = mapped_column(String(320), index=True)
    role: Mapped[str] = mapped_column(String(16), default="member")  # member | viewer
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CrsDelivery(Base):
    """Form CRS delivery log (Rule 204-5; dates kept under Rule 204-2(a)(14)). No client names:
    an optional reference the firm chooses (e.g. an internal account number) and a count."""

    __tablename__ = "crs_deliveries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    firm_id: Mapped[int] = mapped_column(ForeignKey("firms.id"), index=True)
    delivered_on: Mapped[date] = mapped_column(Date)
    occasion: Mapped[str] = mapped_column(String(32))
    method: Mapped[str] = mapped_column(String(32))
    crs_version_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    recipients: Mapped[int] = mapped_column(Integer, default=1)
    reference: Mapped[str | None] = mapped_column(String(255), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


def _previous(target, attr: str):
    hist = getattr(inspect(target).attrs, attr).history
    return hist.deleted[0] if hist.deleted else (hist.unchanged[0] if hist.unchanged else None)


@event.listens_for(PolicyManual, "before_update")
def _policy_frozen_once_adopted(_mapper, _conn, target: PolicyManual):
    if _previous(target, "status") == "adopted":
        raise ImmutableRecordError("an adopted policy manual cannot be modified; start a revision")


@event.listens_for(PolicyManual, "before_delete")
def _policy_no_delete(_mapper, _conn, _target):
    raise ImmutableRecordError("policy manuals are never deleted")


@event.listens_for(AnnualReview, "before_update")
def _annual_frozen_once_completed(_mapper, _conn, target: AnnualReview):
    if _previous(target, "status") == "completed":
        raise ImmutableRecordError("a completed annual review cannot be modified")


@event.listens_for(AnnualReview, "before_delete")
def _annual_no_delete(_mapper, _conn, _target):
    raise ImmutableRecordError("annual reviews are never deleted")


class ReportRequest(Base):
    """'Email me this report' requests from the public report page: a person asked for the link."""

    __tablename__ = "report_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    scan_id: Mapped[str] = mapped_column(String(32), index=True)
    email: Mapped[str] = mapped_column(String(320), index=True)
    sent: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CallRequest(Base):
    """'Book a 15-minute call' requests from the public site. Answered by a person by email."""

    __tablename__ = "call_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    firm: Mapped[str | None] = mapped_column(String(200), nullable=True)
    email: Mapped[str] = mapped_column(String(320), index=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    times: Mapped[str | None] = mapped_column(Text, nullable=True)
    timezone: Mapped[str | None] = mapped_column(String(64), nullable=True)
    topic: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str | None] = mapped_column(String(80), nullable=True)
    alerted: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


# --- Trust and security (migration 0007) ---------------------------------------------------


class MfaRecoveryCode(Base):
    """One-time recovery codes for two-step sign-in. Only a keyed hash is stored."""

    __tablename__ = "mfa_recovery_codes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class FingerprintEmail(Base):
    """A daily fingerprint email (the chain head emailed to the firm). Deliberately kept OUT of
    the evidence chain: recording it there would itself be a new event every day."""

    __tablename__ = "fingerprint_emails"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    firm_id: Mapped[int] = mapped_column(ForeignKey("firms.id"), index=True)
    chain_length: Mapped[int] = mapped_column(Integer)
    chain_head: Mapped[str] = mapped_column(String(64))
    new_events: Mapped[int] = mapped_column(Integer)
    chain_ok: Mapped[bool] = mapped_column(Boolean)
    recipients: Mapped[str] = mapped_column(Text)
    sent: Mapped[bool] = mapped_column(Boolean)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CronRun(Base):
    """One run of one job in the daily dispatcher (app/routers/cron.py)."""

    __tablename__ = "cron_runs"
    __table_args__ = (Index("ix_cron_runs_job_started", "job", "started_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    job: Mapped[str] = mapped_column(String(64))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ok: Mapped[bool] = mapped_column(Boolean, default=False)
    detail: Mapped[dict | None] = mapped_column(JSON, nullable=True)


class CallBooking(Base):
    """A 15-minute call booked from the slot picker on /call (see app/booking.py).

    `active_slot` holds the slot start (UTC, ISO text) while the booking stands and is cleared on
    cancel. Its unique constraint is what makes double-booking impossible, even for two requests
    racing for the same slot; NULLs never collide, so cancelled rows free the slot."""

    __tablename__ = "call_bookings"
    __table_args__ = (UniqueConstraint("active_slot", name="uq_call_bookings_active_slot"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    firm: Mapped[str | None] = mapped_column(String(200), nullable=True)
    email: Mapped[str] = mapped_column(String(320), index=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    timezone: Mapped[str | None] = mapped_column(String(64), nullable=True)
    source: Mapped[str | None] = mapped_column(String(80), nullable=True)
    slot_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    active_slot: Mapped[str | None] = mapped_column(String(32), nullable=True)
    status: Mapped[str] = mapped_column(String(16), default="booked")  # booked | cancelled
    cancel_token: Mapped[str] = mapped_column(String(64), unique=True)
    # name or email says TEST: an operator's own booking, kept out of the funnel numbers
    is_test: Mapped[bool] = mapped_column(Boolean, default=False)
    alerted: Mapped[bool] = mapped_column(Boolean, default=False)
    confirmation_sent: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
