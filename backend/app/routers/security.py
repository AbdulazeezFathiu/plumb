"""Firm security settings (owner), the daily fingerprint log, and fingerprint unsubscribe."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session as DBSession

from .. import fingerprint
from ..db import get_db, iso
from ..deps import Ctx, current_ctx
from ..evidence import append_event
from ..models import FingerprintEmail, Firm
from ..services import firm_to_dict

router = APIRouter(prefix="/api", tags=["security"])


class SecurityPatch(BaseModel):
    require_mfa: bool | None = None
    fingerprint_email: bool | None = None


@router.patch("/firm/security")
def patch_security(body: SecurityPatch, ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    """Owner only. Not gated on billing: protecting access is never a paid feature."""
    if ctx.role != "owner":
        raise HTTPException(403, "only the firm's owner can change security settings")
    firm = ctx.firm
    changed: dict[str, list] = {}
    if body.require_mfa is not None and bool(firm.require_mfa) != body.require_mfa:
        if body.require_mfa and ctx.user.mfa_enabled_at is None:
            raise HTTPException(409, "turn on two-step sign-in for your own account first")
        changed["require_mfa"] = [bool(firm.require_mfa), body.require_mfa]
        firm.require_mfa = body.require_mfa
    if body.fingerprint_email is not None and (firm.fingerprint_email is not False) != body.fingerprint_email:
        changed["fingerprint_email"] = [firm.fingerprint_email is not False, body.fingerprint_email]
        firm.fingerprint_email = body.fingerprint_email
    if changed:
        append_event(db, firm.id, "firm.security_updated", {"actor": ctx.user.email, "changes": changed})
    db.commit()
    return firm_to_dict(firm)


@router.get("/fingerprints")
def list_fingerprints(ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    rows = db.execute(
        select(FingerprintEmail).where(FingerprintEmail.firm_id == ctx.firm.id, FingerprintEmail.sent.is_(True))
        .order_by(FingerprintEmail.id.desc()).limit(30)
    ).scalars().all()
    return [{"sent_at": iso(r.created_at), "chain_length": r.chain_length, "chain_head": r.chain_head,
             "new_events": r.new_events, "chain_ok": r.chain_ok,
             "recipients": [x for x in r.recipients.split(",") if x]} for r in rows]


class UnsubscribeIn(BaseModel):
    f: str
    t: str


@router.post("/fingerprint/unsubscribe")
async def unsubscribe(request: Request, db: DBSession = Depends(get_db)):
    """From the email's link (the page POSTs {f, t}) or a mail client's RFC 8058 one-click POST
    (?f=&t= in the URL). The signed token is the authorization; no session needed."""
    f, t = request.query_params.get("f"), request.query_params.get("t")
    if not (f and t) and request.headers.get("content-type", "").startswith("application/json"):
        try:
            body = UnsubscribeIn(**(await request.json()))
            f, t = body.f, body.t
        except Exception:  # noqa: BLE001
            f = t = None
    if not f or not str(f).isdigit() or not t or not fingerprint.check_unsubscribe(int(f), t):
        raise HTTPException(400, "this unsubscribe link is not valid")
    firm = db.get(Firm, int(f))
    if firm is None:
        raise HTTPException(400, "this unsubscribe link is not valid")
    if firm.fingerprint_email is not False:
        firm.fingerprint_email = False
        append_event(db, firm.id, "firm.security_updated", {
            "actor": "unsubscribe link", "changes": {"fingerprint_email": [True, False]}})
        db.commit()
    return {"ok": True, "firm_name": firm.name}
