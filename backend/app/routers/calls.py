"""Book a 15-minute call from a list of free slots (app/booking.py has the rules).

GET  /api/call-slots                      free slot starts, UTC
POST /api/call-booking                    book one (rate limited, double-booking impossible)
GET  /api/call-booking/{token}            what the cancel link points at
POST /api/call-booking/{token}/cancel     cancel it and free the slot

The free-text request form (POST /api/call-request, in public.py) stays as the fallback for
visitors none of the times suit.
"""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DBSession

from .. import booking, funnel
from ..config import get_settings
from ..db import as_utc, get_db, iso, utcnow
from ..deps import client_ip
from ..models import CallBooking
from ..ratelimit import hit
from ..security import ip_hash

router = APIRouter(prefix="/api", tags=["calls"])

BOOKINGS_PER_EMAIL = 2  # standing future bookings per address
TAKEN = "That time was just booked by someone else. Please pick another."


def _one_line(v: str) -> str:
    return " ".join(v.split())


@router.get("/call-slots")
def call_slots(response: Response, db: DBSession = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    s = get_settings()
    ws = booking.windows()
    return {
        "slots": [booking.slot_key(x) for x in booking.free_slots(db)],
        "slot_minutes": int(booking.SLOT.total_seconds() // 60),
        "horizon_days": s.CALL_HORIZON_DAYS,
        "host_timezone": booking.host_zone(ws).key if ws else None,
    }


class BookingIn(BaseModel):
    start: str = Field(min_length=10, max_length=40)
    name: str = Field(min_length=1, max_length=120)
    firm: str = Field(default="", max_length=200)
    email: EmailStr
    note: str = Field(default="", max_length=2000)
    timezone: str = Field(default="", max_length=64)
    source: str = Field(default="", max_length=80)
    website: str = Field(default="", max_length=200)  # honeypot


def _parse_start(v: str) -> datetime:
    try:
        dt = datetime.fromisoformat(v.strip().replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(422, "that is not a time we offer, please pick one from the list")
    if dt.tzinfo is None:
        raise HTTPException(422, "that is not a time we offer, please pick one from the list")
    return as_utc(dt)


def _out(b: CallBooking) -> dict:
    return {"ok": True, "start": iso(b.slot_start), "end": iso(as_utc(b.slot_start) + booking.SLOT),
            "status": b.status, "email": b.email, "timezone": b.timezone}


@router.post("/call-booking")
def book_call(body: BookingIn, request: Request, db: DBSession = Depends(get_db)):
    if body.website.strip():
        return {"ok": True, "start": body.start, "status": "booked"}
    now = utcnow()
    start = _parse_start(body.start)
    key = booking.slot_key(start)
    s = get_settings()
    offered = {booking.slot_key(x) for x in booking.offered_slots(
        booking.windows(), now, s.CALL_HORIZON_DAYS, s.CALL_LEAD_BUSINESS_DAYS)}
    if key not in offered:
        raise HTTPException(422, "that time is no longer offered, please pick another from the list")
    if key in booking.taken_keys(db, now):
        raise HTTPException(409, TAKEN)
    raw_email = str(body.email).strip()
    email = raw_email.lower()
    standing = db.execute(select(func.count()).select_from(CallBooking).where(
        CallBooking.email == email, CallBooking.status == "booked", CallBooking.slot_start >= now)).scalar_one()
    if standing >= BOOKINGS_PER_EMAIL:
        raise HTTPException(409, f"this address already has {standing} calls booked; cancel one from its email first")
    # counted only for bookings that would go through, so a stale slot list costs no attempts
    if not hit(db, "call-book", ip_hash(client_ip(request)), 5, timedelta(hours=1)):
        raise HTTPException(429, "limit of 5 bookings an hour reached, or write to hello@plumbcompliance.com")
    name, firm = _one_line(body.name), _one_line(body.firm) or None
    tz = booking.zone_or_utc(_one_line(body.timezone)).key if body.timezone.strip() else None
    row = CallBooking(
        name=name, firm=firm, email=email, note=body.note.strip() or None, timezone=tz,
        source=funnel.clip(body.source, 80), slot_start=start, active_slot=key, status="booked",
        cancel_token=secrets.token_urlsafe(24), is_test=booking.is_test(name, raw_email, firm),
        alerted=False, confirmation_sent=False, created_at=now,
    )
    db.add(row)
    try:
        db.commit()  # the unique active_slot settles a race for the same slot here
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, TAKEN)

    row.confirmation_sent = booking.send_confirmation(row)
    row.alerted = booking.send_booking_alert(row)
    if not row.is_test:
        funnel.record(db, "call_booked", props={"where": row.source, "ok": row.alerted})
    db.commit()
    if row.alerted:  # mail works again: clear any backlog of failed alerts
        booking.retry_unalerted(db, limit=3, exclude_booking=row.id)
    return _out(row)


def _by_token(db: DBSession, token: str) -> CallBooking:
    row = db.execute(select(CallBooking).where(CallBooking.cancel_token == token[:64])).scalars().first() \
        if token else None
    if row is None:
        raise HTTPException(404, "we could not find that booking; the link may be incomplete")
    return row


@router.get("/call-booking/{token}")
def get_booking(token: str, response: Response, db: DBSession = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    return _out(_by_token(db, token))


@router.post("/call-booking/{token}/cancel")
def cancel_booking(token: str, request: Request, db: DBSession = Depends(get_db)):
    if not hit(db, "call-cancel", ip_hash(client_ip(request)), 20, timedelta(hours=1)):
        raise HTTPException(429, "too many attempts, try again later or write to hello@plumbcompliance.com")
    row = _by_token(db, token)
    if row.status == "cancelled":
        return _out(row)
    if as_utc(row.slot_start) < utcnow():
        raise HTTPException(409, "this call's time has passed, so it can no longer be cancelled")
    row.status, row.active_slot, row.cancelled_at = "cancelled", None, utcnow()
    db.commit()
    booking.send_cancellation(row)
    if not row.is_test:
        funnel.record(db, "call_cancelled", props={"where": row.source}, commit=True)
    return _out(row)
