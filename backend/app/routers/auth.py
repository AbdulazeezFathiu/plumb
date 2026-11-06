from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DBSession

from .. import funnel, mfa
from ..calendar import default_annual_review_date
from ..config import get_settings
from ..consultants import is_consultant
from ..db import as_utc, get_db, iso, utcnow
from ..deps import COOKIE_NAME, Ctx, client_ip, current_ctx, has_write_access
from ..evidence import append_event
from ..mail import send_mail
from ..models import Firm, MfaRecoveryCode, Membership, PasswordReset, RosterFirm, Session, User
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


def mfa_enabled(user: User) -> bool:
    return user.mfa_enabled_at is not None and bool(user.mfa_secret)


def me_payload(ctx_user: User, firm: Firm, role: str) -> dict:
    return {
        "user": {"id": ctx_user.id, "email": ctx_user.email, "role": role, "mfa_enabled": mfa_enabled(ctx_user)},
        "mfa_enrollment_required": bool(firm.require_mfa) and not mfa_enabled(ctx_user),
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
                annual_review_date=default_annual_review_date(today), plan="none",
                # AI processing (Anthropic) is off until the owner turns it on in Settings.
                ai_prereview=False)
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
    if mfa_enabled(user):
        # Password is right; no session until the second step. The challenge is bound to this
        # user and password hash and lasts five minutes.
        db.commit()
        response.set_cookie(
            mfa.CHALLENGE_COOKIE, mfa.make_challenge(user.id, user.password_hash), max_age=mfa.CHALLENGE_SECONDS,
            httponly=True, samesite="strict", secure=get_settings().is_production, path="/api/auth",
        )
        return {"mfa_required": True}
    db.execute(delete(Session).where(Session.user_id == user.id, Session.expires_at < utcnow()))
    _start_session(db, response, user.id)
    if is_consultant(membership.role):
        # A consultant opening the firm's record is logged in the firm's evidence chain for the owner.
        append_event(db, membership.firm_id, "consultant.signed_in", {"actor": user.email})
    db.commit()
    return me_payload(user, db.get(Firm, membership.firm_id), membership.role)


class CodeIn(BaseModel):
    code: str = Field(min_length=1, max_length=64)


MFA_WINDOW = timedelta(minutes=15)
MFA_FAILS_PER_USER = 5
MFA_FAILS_PER_IP = 30


def _mfa_guard(db: DBSession, request: Request, user: User) -> None:
    ip = client_ip(request)
    if (count(db, "mfa-fail-user", str(user.id), MFA_WINDOW) >= MFA_FAILS_PER_USER
            or count(db, "mfa-fail-ip", ip, MFA_WINDOW) >= MFA_FAILS_PER_IP):
        raise HTTPException(429, "too many wrong codes, try again in 15 minutes")


def _mfa_fail(db: DBSession, request: Request, user: User) -> None:
    record(db, "mfa-fail-user", str(user.id))
    record(db, "mfa-fail-ip", client_ip(request))


def check_second_factor(db: DBSession, request: Request, user: User, code: str, *, secret: str | None = None,
                        allow_recovery: bool = True) -> str:
    """Verify an authenticator code (or, if allowed, a recovery code) for `user`, rate limited.
    Consumes what it accepts (the TOTP step, or the recovery code). Returns "totp" or "recovery";
    raises 429 or 400 (400, not 401, so the app does not treat a typo as an ended session). Does not commit."""
    _mfa_guard(db, request, user)
    secret = secret or mfa.decrypt_secret(user.mfa_secret)
    if secret and mfa.looks_like_totp(code):
        step = mfa.match_totp(secret, code, user.mfa_last_step)
        if step is not None:
            user.mfa_last_step = step
            return "totp"
    elif allow_recovery and mfa.normalize_recovery(code):
        rc = db.execute(select(MfaRecoveryCode).where(
            MfaRecoveryCode.user_id == user.id, MfaRecoveryCode.code_hash == mfa.recovery_hash(code),
            MfaRecoveryCode.used_at.is_(None),
        )).scalar_one_or_none()
        if rc is not None:
            rc.used_at = utcnow()
            return "recovery"
    db.rollback()
    _mfa_fail(db, request, user)
    raise HTTPException(400, "that code is not right")


def _issue_recovery_codes(db: DBSession, user: User) -> list[str]:
    db.execute(delete(MfaRecoveryCode).where(MfaRecoveryCode.user_id == user.id))
    codes = mfa.new_recovery_codes()
    now = utcnow()
    db.add_all([MfaRecoveryCode(user_id=user.id, code_hash=mfa.recovery_hash(c), created_at=now) for c in codes])
    return codes


def _recovery_remaining(db: DBSession, user: User) -> int:
    from sqlalchemy import func

    return db.execute(select(func.count()).select_from(MfaRecoveryCode).where(
        MfaRecoveryCode.user_id == user.id, MfaRecoveryCode.used_at.is_(None))).scalar_one()


@router.post("/login/mfa")
def login_mfa(body: CodeIn, request: Request, response: Response, db: DBSession = Depends(get_db)):
    """Second step of sign-in: an authenticator code or a recovery code."""
    value = request.cookies.get(mfa.CHALLENGE_COOKIE)
    uid = mfa.challenge_user_id(value)
    user = db.get(User, uid) if uid else None
    if user is None or not mfa.check_challenge(value, user.id, user.password_hash) or not mfa_enabled(user):
        raise HTTPException(400, "sign in again: the sign-in step expired")
    membership = db.execute(select(Membership).where(Membership.user_id == user.id)).scalars().first()
    if membership is None:
        raise HTTPException(400, "sign in again: the sign-in step expired")
    try:
        method = check_second_factor(db, request, user, body.code)
    except HTTPException as e:
        # Not signed in yet, so 401 is safe here (the app's global 401 handler is not involved).
        if e.status_code == 400:
            raise HTTPException(401, e.detail) from None
        raise
    db.execute(delete(Session).where(Session.user_id == user.id, Session.expires_at < utcnow()))
    _start_session(db, response, user.id)
    if method == "recovery":
        append_event(db, membership.firm_id, "user.mfa_recovery_code_used", {
            "actor": user.email, "remaining": _recovery_remaining(db, user)})
    db.commit()
    response.delete_cookie(mfa.CHALLENGE_COOKIE, path="/api/auth", httponly=True, samesite="strict",
                           secure=get_settings().is_production)
    return me_payload(user, db.get(Firm, membership.firm_id), membership.role)


@router.get("/mfa")
def mfa_status(ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    return {
        "enabled": mfa_enabled(ctx.user),
        "enabled_at": iso(ctx.user.mfa_enabled_at),
        "recovery_codes_remaining": _recovery_remaining(db, ctx.user) if mfa_enabled(ctx.user) else 0,
        "required_by_firm": bool(ctx.firm.require_mfa),
    }


@router.post("/mfa/setup")
def mfa_setup(ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    """Start enrolment: a new secret, kept pending until a code from it is confirmed."""
    if mfa_enabled(ctx.user):
        raise HTTPException(409, "two-step sign-in is already on; turn it off first to move it to a new device")
    secret = mfa.new_secret()
    ctx.user.mfa_pending_secret = mfa.encrypt_secret(secret)
    db.commit()
    uri = mfa.otpauth_uri(ctx.user.email, secret)
    return {"secret": secret, "otpauth_uri": uri, "qr_svg": mfa.qr_svg(uri)}


@router.post("/mfa/enable")
def mfa_enable(body: CodeIn, request: Request, ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    user = ctx.user
    if mfa_enabled(user):
        raise HTTPException(409, "two-step sign-in is already on")
    pending = mfa.decrypt_secret(user.mfa_pending_secret)
    if not pending:
        raise HTTPException(400, "start the set-up again")
    check_second_factor(db, request, user, body.code, secret=pending, allow_recovery=False)
    user.mfa_secret, user.mfa_pending_secret, user.mfa_enabled_at = user.mfa_pending_secret, None, utcnow()
    codes = _issue_recovery_codes(db, user)
    append_event(db, ctx.firm.id, "user.mfa_enabled", {"actor": user.email, "method": "totp",
                                                       "recovery_codes_issued": len(codes)})
    db.commit()
    return {"enabled": True, "recovery_codes": codes}


@router.post("/mfa/disable")
def mfa_disable(body: CodeIn, request: Request, ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    user = ctx.user
    if not mfa_enabled(user):
        raise HTTPException(409, "two-step sign-in is not on")
    if ctx.firm.require_mfa:
        raise HTTPException(409, "your firm requires two-step sign-in, so it cannot be turned off")
    check_second_factor(db, request, user, body.code)
    user.mfa_secret, user.mfa_pending_secret, user.mfa_enabled_at, user.mfa_last_step = None, None, None, None
    db.execute(delete(MfaRecoveryCode).where(MfaRecoveryCode.user_id == user.id))
    append_event(db, ctx.firm.id, "user.mfa_disabled", {"actor": user.email})
    db.commit()
    return {"enabled": False}


@router.post("/mfa/recovery-codes")
def mfa_new_recovery_codes(body: CodeIn, request: Request, ctx: Ctx = Depends(current_ctx),
                           db: DBSession = Depends(get_db)):
    user = ctx.user
    if not mfa_enabled(user):
        raise HTTPException(409, "two-step sign-in is not on")
    check_second_factor(db, request, user, body.code)
    codes = _issue_recovery_codes(db, user)
    append_event(db, ctx.firm.id, "user.mfa_recovery_codes_replaced", {"actor": user.email, "issued": len(codes)})
    db.commit()
    return {"recovery_codes": codes}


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
                  "If this was not you, ignore this email; your password is unchanged.\n\nThe Plumb team",
                  reply_to=get_settings().SUPPORT_EMAIL)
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
