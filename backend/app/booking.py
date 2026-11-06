"""Book a 15-minute call: weekly availability, free slots, calendar invites, alert retries and the
daily digest.

Availability comes from CALL_AVAILABILITY, a small grammar:

    Mon-Thu 15:00-19:00 Africa/Lagos
    Mon,Wed 09:00-11:00 Europe/London; Fri 14:00-16:00 America/New_York
    Mon-Wed,Fri 10:00-12:00 UTC; Thu 16:00-18:00      (no zone: the previous window's zone)

Days are three-letter names (full names work too), as ranges, lists or both; times are 24-hour
local wall-clock times in the window's IANA zone, so slots follow that zone's daylight saving.
Slots are 15 minutes, offered CALL_HORIZON_DAYS ahead, never sooner than CALL_LEAD_BUSINESS_DAYS
business days (Mon-Fri, in the first window's zone) from now. The API hands out UTC instants;
the page shows them in the visitor's own zone.
"""
from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .db import as_utc, iso, utcnow
from .mail import Attachment, send_mail
from .models import CallBooking, CallRequest

log = logging.getLogger("plumb.booking")

SLOT = timedelta(minutes=15)
UTC = timezone.utc
DAY_NAMES = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
ORGANIZER = "hello@plumbcompliance.com"
RETRY_MAX_AGE = timedelta(days=14)
DIGEST_LOOKBACK = timedelta(days=30)


class AvailabilityError(ValueError):
    """CALL_AVAILABILITY could not be read."""


@dataclass(frozen=True)
class Window:
    days: frozenset[int]  # 0 = Monday
    start: time
    end: time
    tz: ZoneInfo


_WINDOW = re.compile(
    r"^(?P<days>[A-Za-z][A-Za-z ,\-]*?)\s+(?P<start>\d{1,2}:\d{2})\s*-\s*(?P<end>\d{1,2}:\d{2})(?:\s+(?P<tz>\S+))?$"
)


def _day(name: str) -> int:
    key = name.strip().lower()
    if len(key) < 3 or key[:3] not in DAY_NAMES:
        raise AvailabilityError(f"unknown day {name.strip()!r}")
    return DAY_NAMES.index(key[:3])


def _days(spec: str) -> frozenset[int]:
    out: set[int] = set()
    for part in spec.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            a, b = (_day(x) for x in part.split("-", 1))
            i = a
            while True:  # ranges may wrap: Fri-Mon
                out.add(i)
                if i == b:
                    break
                i = (i + 1) % 7
        else:
            out.add(_day(part))
    if not out:
        raise AvailabilityError(f"no days in {spec!r}")
    return frozenset(out)


def _time(v: str) -> time:
    h, m = (int(x) for x in v.split(":"))
    if not (0 <= h < 24 and 0 <= m < 60):
        raise AvailabilityError(f"bad time {v!r}")
    return time(h, m)


def parse_availability(spec: str) -> list[Window]:
    windows: list[Window] = []
    tz: ZoneInfo | None = None
    for raw in spec.split(";"):
        raw = " ".join(raw.split())
        if not raw:
            continue
        m = _WINDOW.match(raw)
        if not m:
            raise AvailabilityError(f"cannot read {raw!r}; expected e.g. 'Mon-Thu 15:00-19:00 Africa/Lagos'")
        if m["tz"]:
            try:
                tz = ZoneInfo(m["tz"])
            except (ZoneInfoNotFoundError, ValueError):
                raise AvailabilityError(f"unknown time zone {m['tz']!r}") from None
        start, end = _time(m["start"]), _time(m["end"])
        if end <= start:
            raise AvailabilityError(f"{raw!r}: the end time must be after the start time")
        windows.append(Window(_days(m["days"]), start, end, tz or ZoneInfo("UTC")))
    if not windows:
        raise AvailabilityError("no availability windows")
    return windows


def windows() -> list[Window]:
    """The configured windows, or none (and a logged error) if the setting cannot be read: the page
    then offers only the request form, rather than times nobody chose."""
    try:
        return parse_availability(get_settings().CALL_AVAILABILITY)
    except AvailabilityError as e:
        log.error("CALL_AVAILABILITY ignored: %s", e)
        return []


def host_zone(ws: list[Window]) -> ZoneInfo:
    return ws[0].tz if ws else ZoneInfo("UTC")


def earliest_start(now: datetime, tz: ZoneInfo, business_days: int = 1) -> datetime:
    """The first instant that is at least `business_days` business days (Mon-Fri in `tz`) after now.
    From a weekend the count starts at Monday 00:00: Friday 16:00 -> Monday 16:00, Saturday -> Tuesday 00:00."""
    local = as_utc(now).astimezone(tz)
    if local.weekday() >= 5:
        d = local.date() + timedelta(days=7 - local.weekday())
        local = datetime.combine(d, time(0), tzinfo=tz)
    d, t = local.date(), local.timetz().replace(tzinfo=None)
    for _ in range(max(0, business_days)):
        d += timedelta(days=1)
        while d.weekday() >= 5:
            d += timedelta(days=1)
    return datetime.combine(d, t, tzinfo=tz).astimezone(UTC)


def _local_instant(d: date, t: time, tz: ZoneInfo) -> datetime | None:
    """`d t` in `tz` as UTC, or None when that wall-clock time does not exist (spring-forward gap)."""
    naive = datetime.combine(d, t)
    u = naive.replace(tzinfo=tz).astimezone(UTC)
    return u if u.astimezone(tz).replace(tzinfo=None) == naive else None


def offered_slots(ws: list[Window], now: datetime, horizon_days: int, lead_business_days: int) -> list[datetime]:
    """Every slot start (UTC) offered right now, booked or not."""
    if not ws:
        return []
    now = as_utc(now)
    earliest = earliest_start(now, host_zone(ws), lead_business_days)
    latest = now + timedelta(days=horizon_days)
    out: set[datetime] = set()
    for w in ws:
        first = now.astimezone(w.tz).date()
        for i in range(horizon_days + 2):
            d = first + timedelta(days=i)
            if d.weekday() not in w.days:
                continue
            t = datetime.combine(d, w.start)
            end = datetime.combine(d, w.end)
            while t + SLOT <= end:
                u = _local_instant(d, t.time(), w.tz)
                if u is not None and earliest <= u <= latest:
                    out.add(u)
                t += SLOT
    return sorted(out)


def slot_key(dt: datetime) -> str:
    return iso(dt) or ""


def taken_keys(db: Session, now: datetime) -> set[str]:
    rows = db.execute(select(CallBooking.active_slot).where(
        CallBooking.status == "booked", CallBooking.active_slot.is_not(None),
        CallBooking.slot_start >= now - SLOT,
    )).scalars().all()
    return set(rows)


def free_slots(db: Session, now: datetime | None = None) -> list[datetime]:
    s = get_settings()
    now = as_utc(now or utcnow())
    taken = taken_keys(db, now)
    return [x for x in offered_slots(windows(), now, s.CALL_HORIZON_DAYS, s.CALL_LEAD_BUSINESS_DAYS)
            if slot_key(x) not in taken]


# ------------------------------------------------------------------ test rows

_TEST_WORD = re.compile(r"\btest\b|^(smoke|livecheck|sample)\+", re.I)


def is_test(name: str | None, email: str | None, firm: str | None = None) -> bool:
    """An operator's own booking: TEST in the name or email (any case as a word, or TEST in capitals
    anywhere), or an internal smoke+/livecheck+/sample+ address. Kept out of the funnel numbers."""
    vals = [v or "" for v in (name, email, firm)]
    return any("TEST" in v for v in vals[:2]) or any(_TEST_WORD.search(v) for v in vals)


# ------------------------------------------------------------------ people-facing text

def zone_or_utc(name: str | None) -> ZoneInfo:
    try:
        return ZoneInfo(name) if name else ZoneInfo("UTC")
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo("UTC")


def when(dt: datetime, tz: ZoneInfo) -> str:
    """'Tuesday 10 November 2026, 15:00 to 15:15 (Africa/Lagos)'."""
    a = as_utc(dt).astimezone(tz)
    b = (as_utc(dt) + SLOT).astimezone(tz)
    return f"{a:%A} {a.day} {a:%B %Y}, {a:%H:%M} to {b:%H:%M} ({tz.key})"


def cancel_link(b: CallBooking) -> str:
    return f"{get_settings().APP_BASE_URL.rstrip('/')}/call?cancel={b.cancel_token}"


# ------------------------------------------------------------------ calendar invite

def _ics_escape(v: str) -> str:
    return v.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\r\n", "\\n").replace("\n", "\\n")


def _fold(line: str) -> str:
    """RFC 5545: lines over 75 octets continue on the next line after CRLF + space."""
    out, cur = [], b""
    for ch in line:
        enc = ch.encode("utf-8")
        if len(cur) + len(enc) > (75 if not out else 74):
            out.append(cur.decode("utf-8"))
            cur = b""
        cur += enc
    out.append(cur.decode("utf-8"))
    return "\r\n ".join(out)


def _ics_time(dt: datetime) -> str:
    return as_utc(dt).strftime("%Y%m%dT%H%M%SZ")


def ics(b: CallBooking, method: str = "REQUEST", now: datetime | None = None) -> bytes:
    """A one-event calendar for the booking. REQUEST when booked, CANCEL (same UID, higher
    SEQUENCE) when cancelled. The organizer is the Plumb mailbox, never a person."""
    cancel = method == "CANCEL"
    desc = ("15-minute call with the Plumb team about Plumb, marketing review and exam records. "
            f"We email the video link before the call. To cancel: {cancel_link(b)}")
    if cancel:
        desc = "This call was cancelled. Book another time at " + f"{get_settings().APP_BASE_URL.rstrip('/')}/call"
    lines = [
        "BEGIN:VCALENDAR",
        "PRODID:-//Plumb//Book a call//EN",
        "VERSION:2.0",
        "CALSCALE:GREGORIAN",
        f"METHOD:{method}",
        "BEGIN:VEVENT",
        f"UID:plumb-call-{b.id}@plumbcompliance.com",
        f"DTSTAMP:{_ics_time(now or utcnow())}",
        f"DTSTART:{_ics_time(b.slot_start)}",
        f"DTEND:{_ics_time(as_utc(b.slot_start) + SLOT)}",
        f"SEQUENCE:{1 if cancel else 0}",
        f"STATUS:{'CANCELLED' if cancel else 'CONFIRMED'}",
        "SUMMARY:" + _ics_escape("Plumb: 15-minute call"),
        "DESCRIPTION:" + _ics_escape(desc),
        "LOCATION:" + _ics_escape("Video call, link sent by email before the call"),
        f"ORGANIZER;CN=Plumb:mailto:{ORGANIZER}",
        f"ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:mailto:{b.email}",
        "TRANSP:OPAQUE",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    return ("\r\n".join(_fold(x) for x in lines) + "\r\n").encode("utf-8")


def invite(b: CallBooking, method: str = "REQUEST") -> Attachment:
    name = "cancel.ics" if method == "CANCEL" else "invite.ics"
    return Attachment(name, ics(b, method), f"text/calendar; charset=utf-8; method={method}")


# ------------------------------------------------------------------ emails

FOOTER = ["The Plumb team",
          "Plumb, a product of The Meridian Intelligence: marketing review and exam records for small investment advisers"]


def _host_label(ws: list[Window] | None = None) -> ZoneInfo:
    return host_zone(windows() if ws is None else ws)


def booking_alert(b: CallBooking) -> tuple[str, str]:
    host = _host_label()
    visitor = zone_or_utc(b.timezone)
    a = as_utc(b.slot_start).astimezone(host)
    subject = ("[TEST] " if b.is_test else "") + f"Call booked: {b.name}" + (f", {b.firm}" if b.firm else "") + \
        f", {a:%a} {a.day} {a:%b} {a:%H:%M} {host.key}"
    text = "\n".join([
        "A 15-minute call was booked on plumbcompliance.com." + (" This is a TEST booking." if b.is_test else ""),
        "",
        f"When:      {when(b.slot_start, host)}",
        f"Visitor:   {when(b.slot_start, visitor)}" if visitor.key != host.key else f"UTC:       {when(b.slot_start, ZoneInfo('UTC'))}",
        f"Name:      {b.name}",
        f"Firm:      {b.firm or '-'}",
        f"Email:     {b.email}",
        f"From page: {b.source or '-'}",
        "",
        "Note:",
        b.note or "-",
        "",
        "Send the video link before the call. The invitation is attached.",
        f"Cancel link (the visitor has it too): {cancel_link(b)}",
        f"Booking #{b.id}, stored in call_bookings. Replying to this email goes to {b.email}.",
    ])
    return subject, text


def booking_confirmation(b: CallBooking) -> tuple[str, str]:
    tz = zone_or_utc(b.timezone)
    a = as_utc(b.slot_start).astimezone(tz)
    subject = f"Your call with Plumb: {a:%a} {a.day} {a:%b}, {a:%H:%M} ({tz.key})"
    text = "\n".join([
        f"Hello {b.name},",
        "",
        "Your 15-minute call with Plumb is booked:",
        "",
        f"    {when(b.slot_start, tz)}",
        "",
        "The calendar invitation is attached. We will email the video link before the call.",
        "If there is something you would like us to look at first, reply to this email.",
        "",
        f"Need to cancel? {cancel_link(b)}",
        "To move the call, cancel it there and pick another time.",
        "",
        *FOOTER,
        "",
        "You are getting this because this address booked a call on plumbcompliance.com. You are not on a mailing list.",
    ])
    return subject, text


def cancel_texts(b: CallBooking) -> tuple[tuple[str, str], tuple[str, str]]:
    tz = zone_or_utc(b.timezone)
    host = _host_label()
    base = get_settings().APP_BASE_URL.rstrip("/")
    visitor = (f"Cancelled: your call with Plumb on {when(b.slot_start, tz)}", "\n".join([
        f"Hello {b.name},",
        "",
        f"Your call on {when(b.slot_start, tz)} is cancelled. The attached update removes it from your calendar.",
        "",
        f"To book another time: {base}/call",
        "",
        *FOOTER,
    ]))
    team = (("[TEST] " if b.is_test else "") + f"Call cancelled: {b.name}" + (f", {b.firm}" if b.firm else ""), "\n".join([
        f"The visitor cancelled their call on {when(b.slot_start, host)}. The slot is free again.",
        "",
        f"Name:  {b.name}",
        f"Firm:  {b.firm or '-'}",
        f"Email: {b.email}",
        f"Booking #{b.id}.",
    ]))
    return visitor, team


def request_alert(row: CallRequest) -> tuple[str, str]:
    """The alert for a free-text call request (the 'none of these times work' form)."""
    text = "\n".join([
        "Someone asked for a 15-minute call on plumbcompliance.com. Reply within one business day.",
        "",
        f"Name:      {row.name}",
        f"Firm:      {row.firm or '-'}",
        f"Email:     {row.email}",
        f"Phone:     {row.phone or '-'}",
        f"Timezone:  {row.timezone or '-'}",
        f"Times:     {row.times or '-'}",
        f"From page: {row.source or '-'}",
        "",
        "What they want help with:",
        row.topic or "-",
        "",
        f"Request #{row.id}, stored in call_requests. Replying to this email goes to {row.email}.",
    ])
    return f"Call request: {row.name}" + (f", {row.firm}" if row.firm else ""), text


def send_booking_alert(b: CallBooking) -> bool:
    subject, text = booking_alert(b)
    sent = [send_mail(to, subject, text, reply_to=b.email, attachments=[invite(b)])
            for to in get_settings().call_alert_emails]
    return any(sent)


def send_confirmation(b: CallBooking) -> bool:
    subject, text = booking_confirmation(b)
    return send_mail(b.email, subject, text, reply_to=get_settings().CONTACT_EMAIL, attachments=[invite(b)])


def send_cancellation(b: CallBooking) -> None:
    (vs, vt), (ts, tt) = cancel_texts(b)
    att = invite(b, "CANCEL")
    send_mail(b.email, vs, vt, reply_to=get_settings().CONTACT_EMAIL, attachments=[att])
    for to in get_settings().call_alert_emails:
        send_mail(to, ts, tt, reply_to=b.email, attachments=[att])


def send_request_alert(row: CallRequest) -> bool:
    subject, text = request_alert(row)
    return any([send_mail(to, subject, text, reply_to=row.email) for to in get_settings().call_alert_emails])


# ------------------------------------------------------------------ retries and the daily digest

def _unalerted(db: Session, since: datetime, limit: int | None = None):
    rq = select(CallRequest).where(CallRequest.alerted.is_(False), CallRequest.created_at >= since) \
        .order_by(CallRequest.created_at)
    bq = select(CallBooking).where(CallBooking.alerted.is_(False), CallBooking.status == "booked",
                                   CallBooking.created_at >= since).order_by(CallBooking.created_at)
    if limit:
        rq, bq = rq.limit(limit), bq.limit(limit)
    return db.execute(rq).scalars().all(), db.execute(bq).scalars().all()


def retry_unalerted(db: Session, limit: int = 3, now: datetime | None = None,
                    exclude_booking: int | None = None, exclude_request: int | None = None) -> dict:
    """Send the alert again for recent requests and bookings whose alert failed. Stops at the
    first failure (mail is still down; no point waiting on every timeout). Commits."""
    now = as_utc(now or utcnow())
    reqs, books = _unalerted(db, now - RETRY_MAX_AGE, limit)
    done = failed = 0
    for row in [r for r in reqs if r.id != exclude_request] + [b for b in books if b.id != exclude_booking]:
        if done >= limit:
            break
        ok = send_booking_alert(row) if isinstance(row, CallBooking) else send_request_alert(row)
        if not ok:
            failed += 1
            break
        row.alerted = True
        done += 1
        db.commit()
    return {"retried": done, "failed": failed}


def run_call_digest(db: Session, now: datetime | None = None) -> dict:
    """Daily job. Retries failed alerts, then emails CONTACT_EMAIL a digest of call requests and
    bookings that still have no alert (marking them alerted once the digest is sent) plus the booked
    calls in the next 24 hours. Sends nothing when there is nothing to say. Never raises."""
    now = as_utc(now or utcnow())
    s = get_settings()
    try:
        retried = retry_unalerted(db, limit=50, now=now)
        reqs, books = _unalerted(db, now - DIGEST_LOOKBACK)
        soon = db.execute(select(CallBooking).where(
            CallBooking.status == "booked", CallBooking.slot_start >= now,
            CallBooking.slot_start < now + timedelta(days=1)).order_by(CallBooking.slot_start)).scalars().all()
        result = {"ok": True, "retried": retried["retried"], "unalerted_requests": len(reqs),
                  "unalerted_bookings": len(books), "upcoming_24h": len(soon), "sent": False}
        if not (reqs or books or soon):
            return result
        host = _host_label()
        lines = ["Plumb call digest.", ""]
        if books or reqs:
            lines += ["These never got their alert email (the mail service failed). Please reply to them:", ""]
            for b in books:
                lines += [f"- Booking #{b.id}{' (TEST)' if b.is_test else ''}: {b.name}, {b.firm or '-'}, {b.email}",
                          f"  {when(b.slot_start, host)}", f"  Note: {b.note or '-'}"]
            for r in reqs:
                lines += [f"- Request #{r.id}: {r.name}, {r.firm or '-'}, {r.email}, phone {r.phone or '-'}",
                          f"  Times: {r.times or '-'} ({r.timezone or 'no zone'})",
                          "  Topic: " + " ".join((r.topic or "-").split())]
            lines.append("")
        if soon:
            lines += ["Booked calls in the next 24 hours:", ""]
            lines += [f"- {when(b.slot_start, host)}: {b.name}, {b.firm or '-'}, {b.email}{' (TEST)' if b.is_test else ''}"
                      for b in soon]
            lines.append("")
        lines += ["Sent by the daily job (run_call_digest)."]
        n = len(reqs) + len(books)
        subject = f"Plumb calls: {n} without an alert" if n else f"Plumb calls: {len(soon)} in the next 24 hours"
        sent = send_mail(s.CONTACT_EMAIL, subject, "\n".join(lines))
        if sent:
            for row in [*reqs, *books]:
                row.alerted = True
            db.commit()
        result["sent"] = sent
        return result
    except Exception as e:  # noqa: BLE001 - a cron job reports, it does not crash the dispatcher
        log.exception("call digest failed")
        db.rollback()
        return {"ok": False, "error": str(e)[:200]}
