"""Request dependencies: current user/firm, write-access gate, client IP."""
from __future__ import annotations

from dataclasses import dataclass

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session as DBSession

from .config import get_settings
from .db import as_utc, get_db, utcnow
from .models import Firm, Membership, Session, User
from .security import token_hash

COOKIE_NAME = "plumb_session"
ACTIVE_STATUSES = {"active", "trialing"}


MFA_ENROLL_REQUIRED = "your firm requires two-step sign-in: set it up to continue"
# What a signed-in user who still has to enrol can reach: who am I, and the enrolment itself.
_MFA_EXEMPT_PREFIXES = ("/api/auth/mfa",)
_MFA_EXEMPT_PATHS = {"/api/auth/me", "/api/auth/logout"}


def _mfa_exempt(path: str) -> bool:
    return path in _MFA_EXEMPT_PATHS or path.startswith(_MFA_EXEMPT_PREFIXES)


@dataclass
class Ctx:
    user: User
    firm: Firm
    role: str
    session: Session


def current_ctx(request: Request, db: DBSession = Depends(get_db)) -> Ctx:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(401, "not signed in")
    # One round trip for session, user, membership and firm: every authenticated request pays
    # this, and from a serverless function each query is a network hop to the database.
    row = db.execute(
        select(Session, User, Membership, Firm)
        .join(User, User.id == Session.user_id)
        .join(Membership, Membership.user_id == Session.user_id)
        .join(Firm, Firm.id == Membership.firm_id)
        .where(Session.token_hash == token_hash(token))
        .order_by(Membership.id)
        .limit(1)
    ).first()
    if row is None:
        raise HTTPException(401, "session expired")
    sess, user, membership, firm = row
    if as_utc(sess.expires_at) <= utcnow():
        raise HTTPException(401, "session expired")
    if firm.require_mfa and user.mfa_enabled_at is None and not _mfa_exempt(request.url.path):
        raise HTTPException(403, MFA_ENROLL_REQUIRED)
    return Ctx(user=user, firm=firm, role=membership.role, session=sess)


def has_write_access(firm: Firm) -> bool:
    """No free trial: writes need a paid plan that Stripe reports as active (or trialing)."""
    if (firm.plan or "none") == "none" or firm.plan_status not in ACTIVE_STATUSES:
        return False
    end = as_utc(firm.current_period_end)
    # Stripe keeps status in sync via webhooks; the period end is a backstop if a webhook is lost.
    # A small grace window covers the gap between period end and the renewal webhook.
    if end is not None:
        from datetime import timedelta

        if end + timedelta(days=3) < utcnow():
            return False
    return True


def writable_ctx(ctx: Ctx = Depends(current_ctx)) -> Ctx:
    """Write endpoints. Reads and export never use this: a firm's records are never held hostage."""
    if ctx.role == "viewer":
        raise HTTPException(403, "you have read-only access to this firm's record; ask the owner if you need to record")
    if not has_write_access(ctx.firm):
        raise HTTPException(402, "an active plan is required to add or change records")
    return ctx


def owner_ctx(ctx: Ctx = Depends(writable_ctx)) -> Ctx:
    """Managing seats: the owner only, and only on an active plan."""
    if ctx.role != "owner":
        raise HTTPException(403, "only the firm's owner can manage who has access")
    return ctx


def revoking_owner_ctx(ctx: Ctx = Depends(current_ctx)) -> Ctx:
    """Taking access away: the owner only, with or without an active plan. A lapsed plan must
    never stop an owner from ending a consultant's or colleague's access to the record."""
    if ctx.role != "owner":
        raise HTTPException(403, "only the firm's owner can manage who has access")
    return ctx


def client_ip(request: Request) -> str:
    if get_settings().trust_proxy:
        for header in ("x-vercel-forwarded-for", "x-real-ip", "x-forwarded-for"):
            value = request.headers.get(header)
            if value:
                return value.split(",")[0].strip()
    return request.client.host if request.client else "unknown"
