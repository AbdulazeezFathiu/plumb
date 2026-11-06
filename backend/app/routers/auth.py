from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DBSession

from .. import funnel
from ..calendar import default_annual_review_date
from ..config import get_settings
from ..consultants import is_consultant
from ..db import as_utc, get_db, iso, utcnow
from ..deps import COOKIE_NAME, Ctx, client_ip, current_ctx, has_write_access
from ..evidence import append_event
from ..mail import send_mail
from ..models import Firm, Membership, PasswordReset, RosterFirm, Session, User
from ..ratelimit import count, hit, record
from ..security import hash_password, needs_rehash, new_token, token_hash, verify_password
from ..services import firm_to_dict, regenerate_calendar

router = APIRouter(prefix="/api/auth", tags=["auth"])

MIN_PASSWORD = 10


class SignupIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=MIN_PASSWORD, max_length=256)
    firm_name: str = Field(min_length=1, max_length=255)
    crd: str | None = Field(default=None, max_length=32)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=256)


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    token: str = Field(min_length=10, max_length=256)
    password: str = Field(min_length=MIN_PASSWORD, max_length=256)


def _norm_email(e: str) -> str:
    return e.strip().lower()


def _start_session(db: DBSession, response: Response, user_id: int) -> None:
    s = get_settings()
    token = new_token()
    db.add(Session(token_hash=token_hash(token), user_id=user_id,
                   expires_at=utcnow() + timedelta(days=s.SESSION_DAYS)))
    response.set_cookie(
        COOKIE_NAME, token, max_age=s.SESSION_DAYS * 86400, httponly=True, samesite="lax",
        secure=s.is_production, path="/",
    )


def me_payload(ctx_user: User, firm: Firm, role: str) -> dict:
    return {
        "user": {"id": ctx_user.id, "email": ctx_user.email, "role": role},
        "firm": firm_to_dict(firm),
        "plan": firm.plan or "none",
        "plan_status": firm.plan_status,
        "current_period_end": iso(firm.current_period_end),
        "can_write": has_write_access(firm),
    }


@router.post("/signup", status_code=201)
def signup(body: SignupIn, request: Request, response: Response, db: DBSession = Depends(get_db)):
    if not hit(db, "signup", client_ip(request), 20, timedelta(hours=1)):
        raise HTTPException(429, "too many signups from this address, try again later")
    email = _norm_email(body.email)
    if db.execute(select(User).where(User.email == email)).scalar_one_or_none():
        raise HTTPException(409, "an account with this email already exists")
    crd = (body.crd or "").strip() or None
    website = None
    if crd:
        if not crd.isdigit():
            raise HTTPException(422, "CRD must be digits")
        roster = db.get(RosterFirm, crd)
        website = roster.website.lower() if roster and roster.website else None

    today = utcnow().date()
    user = User(email=email, password_hash=hash_password(body.password))
    firm = Firm(name=body.firm_name.strip(), crd=crd, website=website,
                annual_review_date=default_annual_review_date(today), plan="none")
    db.add_all([user, firm])
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "an account with this email already exists")
    db.add(Membership(user_id=user.id, firm_id=firm.id, role="owner"))
    append_event(db, firm.id, "firm.created", {
        "actor": user.email, "firm_name": firm.name, "crd": crd, "owner_email": user.email,
    })
    regenerate_calendar(db, firm, actor=user.email, today=today)
    _start_session(db, response, user.id)
    funnel.record(db, "account_created", firm_id=firm.id, props={"from": "roster" if crd else "typed"})
    db.commit()
    return me_payload(user, firm, "owner")


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response, db: DBSession = Depends(get_db)):
    email = _norm_email(body.email)
    ip, email_key = client_ip(request), token_hash(email)
    window = timedelta(minutes=15)
    # Only failed attempts count towards the limits.
    if count(db, "login-fail-ip", ip, window) >= 30 or count(db, "login-fail-email", email_key, window) >= 10:
        raise HTTPException(429, "too many failed attempts, try again in 15 minutes")
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if not verify_password(user.password_hash if user else None, body.password) or user is None:
        record(db, "login-fail-ip", ip)
        record(db, "login-fail-email", email_key)
        raise HTTPException(401, "email or password is incorrect")
    if needs_rehash(user.password_hash):
        user.password_hash = hash_password(body.password)
    membership = db.execute(select(Membership).where(Membership.user_id == user.id)).scalars().first()
    if membership is None:
        raise HTTPException(401, "email or password is incorrect")
    db.execute(delete(Session).where(Session.user_id == user.id, Session.expires_at < utcnow()))
    _start_session(db, response, user.id)
    if is_consultant(membership.role):
        # A consultant opening the firm's record is logged in the firm's evidence chain for the owner.
        append_event(db, membership.firm_id, "consultant.signed_in", {"actor": user.email})
    db.commit()
    return me_payload(user, db.get(Firm, membership.firm_id), membership.role)


@router.post("/logout")
def logout(request: Request, response: Response, db: DBSession = Depends(get_db)):
    token = request.cookies.get(COOKIE_NAME)
    if token:
        db.execute(delete(Session).where(Session.token_hash == token_hash(token)))
        db.commit()
    response.delete_cookie(COOKIE_NAME, path="/", httponly=True, samesite="lax", secure=get_settings().is_production)
    return {"ok": True}


@router.get("/me")
def me(ctx: Ctx = Depends(current_ctx)):
    return me_payload(ctx.user, ctx.firm, ctx.role)


@router.post("/forgot")
def forgot(body: ForgotIn, request: Request, db: DBSession = Depends(get_db)):
    """Always answers the same way, whether or not the email exists."""
    email = _norm_email(body.email)
    ok_ip = hit(db, "forgot", client_ip(request), 10, timedelta(hours=1))
    ok_email = ok_ip and hit(db, "forgot-email", token_hash(email), 3, timedelta(hours=1))
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user and ok_email:
        token = new_token()
        db.add(PasswordReset(token_hash=token_hash(token), user_id=user.id,
                             expires_at=utcnow() + timedelta(hours=1)))
        db.commit()
        link = f"{get_settings().APP_BASE_URL.rstrip('/')}/reset?token={token}"
        send_mail(user.email, "Reset your Plumb password",
                  f"Someone asked to reset the password for {user.email} on Plumb.\n\n"
                  f"Use this link within one hour:\n{link}\n\n"
                  "If this was not you, ignore this email; your password is unchanged.\n\nThe Plumb team")
    return {"ok": True}


@router.post("/reset")
def reset(body: ResetIn, db: DBSession = Depends(get_db)):
    pr = db.execute(select(PasswordReset).where(PasswordReset.token_hash == token_hash(body.token))).scalar_one_or_none()
    if pr is None or pr.used_at is not None or as_utc(pr.expires_at) <= utcnow():
        raise HTTPException(400, "this reset link is invalid or has expired")
    user = db.get(User, pr.user_id)
    user.password_hash = hash_password(body.password)
    pr.used_at = utcnow()
    # Sign out everywhere and burn other outstanding reset links.
    db.execute(delete(Session).where(Session.user_id == user.id))
    db.execute(delete(PasswordReset).where(PasswordReset.user_id == user.id, PasswordReset.id != pr.id))
    db.commit()
    return {"ok": True}
