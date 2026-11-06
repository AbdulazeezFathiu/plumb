"""Book a call from free slots: availability grammar, slot generation (zones, DST, lead time over a
weekend), booking, double-booking, cancel, the .ics invite, alert retries and the daily digest."""
import base64
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import select

from app import booking
from app.db import utcnow
from app.mail import Attachment
from app.models import CallBooking, CallRequest, FunnelEvent

UTC = timezone.utc


def dt(*a, tz=UTC):
    return datetime(*a, tzinfo=tz)


# ------------------------------------------------------------------ grammar

def test_parse_default_and_multi_window():
    [w] = booking.parse_availability("Mon-Thu 15:00-19:00 Africa/Lagos")
    assert w.days == {0, 1, 2, 3} and (w.start.hour, w.end.hour) == (15, 19) and w.tz.key == "Africa/Lagos"
    ws = booking.parse_availability("Mon,Wed 09:00-11:00 Europe/London; Fri-Mon 14:00-14:30 America/New_York; Tue 10:00-11:00")
    assert [sorted(w.days) for w in ws] == [[0, 2], [0, 4, 5, 6], [1]]
    assert [w.tz.key for w in ws] == ["Europe/London", "America/New_York", "America/New_York"]
    assert booking.parse_availability("monday, Wednesday - friday 9:00-10:00 UTC")[0].days == {0, 2, 3, 4}


@pytest.mark.parametrize("bad", ["", "Mon-Thu", "Xyz 10:00-11:00 UTC", "Mon 11:00-10:00 UTC", "Mon 10:00-11:00 Mars/Base",
                                 "Mon 25:00-26:00 UTC"])
def test_parse_rejects(bad):
    with pytest.raises(booking.AvailabilityError):
        booking.parse_availability(bad)


def test_bad_setting_offers_no_slots(client, settings_env):
    settings_env(CALL_AVAILABILITY="whenever")
    r = client.get("/api/call-slots")
    assert r.status_code == 200 and r.json()["slots"] == []


# ------------------------------------------------------------------ slots

LAGOS = booking.parse_availability("Mon-Thu 15:00-19:00 Africa/Lagos")


def test_slots_are_15_minutes_inside_the_window_in_utc():
    now = dt(2026, 11, 9, 8)  # Monday 09:00 Lagos
    slots = booking.offered_slots(LAGOS, now, 21, 1)
    first = slots[0]
    assert first == dt(2026, 11, 10, 14)  # Tuesday 15:00 Lagos (UTC+1), a business day later
    day = [s for s in slots if s.date() == first.date()]
    assert len(day) == 16 and day[-1] == dt(2026, 11, 10, 17, 45)
    assert all(b - a == timedelta(minutes=15) for a, b in zip(day, day[1:]))
    assert all(s.astimezone(ZoneInfo("Africa/Lagos")).weekday() < 4 for s in slots)
    assert max(slots) <= now + timedelta(days=21)


def test_lead_time_skips_the_weekend():
    tz = ZoneInfo("Africa/Lagos")
    # Friday 16:00 Lagos: one business day later is Monday 16:00, so Monday 15:00-15:45 is too soon
    fri = dt(2026, 11, 13, 16, tz=tz)
    assert booking.earliest_start(fri, tz, 1) == dt(2026, 11, 16, 16, tz=tz).astimezone(UTC)
    slots = booking.offered_slots(LAGOS, fri, 21, 1)
    assert slots[0] == dt(2026, 11, 16, 16, tz=tz).astimezone(UTC)
    # Saturday: the count starts Monday 00:00, so the earliest is Tuesday 00:00 and nothing on Monday
    sat = dt(2026, 11, 14, 10, tz=tz)
    assert booking.earliest_start(sat, tz, 1) == dt(2026, 11, 17, 0, tz=tz).astimezone(UTC)
    assert booking.offered_slots(LAGOS, sat, 21, 1)[0] == dt(2026, 11, 17, 15, tz=tz).astimezone(UTC)
    # Thursday 18:00 -> Friday 18:00 (not offered) -> first slot Monday 15:00
    thu = dt(2026, 11, 12, 18, tz=tz)
    assert booking.offered_slots(LAGOS, thu, 21, 1)[0] == dt(2026, 11, 16, 15, tz=tz).astimezone(UTC)


def test_dst_keeps_local_wall_clock():
    ny = booking.parse_availability("Mon-Fri 09:00-10:00 America/New_York")
    # US clocks go back on Sunday 1 Nov 2026: 09:00 is 13:00 UTC before, 14:00 UTC after
    slots = booking.offered_slots(ny, dt(2026, 10, 26, 12), 14, 1)
    by_day = {s.astimezone(ZoneInfo("America/New_York")).date(): s for s in reversed(slots)}
    assert by_day[datetime(2026, 10, 30).date()] == dt(2026, 10, 30, 13)
    assert by_day[datetime(2026, 11, 2).date()] == dt(2026, 11, 2, 14)
    assert all(s.astimezone(ZoneInfo("America/New_York")).hour == 9 for s in slots)


def test_dst_gap_slots_are_skipped():
    # Europe/London springs forward at 01:00 on Sunday 29 Mar 2026: 01:00-01:59 does not exist
    w = booking.parse_availability("Sun 00:30-02:30 Europe/London")
    slots = booking.offered_slots(w, dt(2026, 3, 20, 12), 14, 1)
    local = [s.astimezone(ZoneInfo("Europe/London")) for s in slots if s.date() == datetime(2026, 3, 29).date()]
    assert [f"{x:%H:%M}" for x in local] == ["00:30", "00:45", "02:00", "02:15"]


def test_multiple_windows_merge_and_dedupe():
    ws = booking.parse_availability("Mon 14:00-14:30 UTC; Mon 15:00-15:30 Africa/Lagos")  # same instants
    slots = booking.offered_slots(ws, dt(2026, 11, 5, 12), 7, 1)
    assert slots == [dt(2026, 11, 9, 14), dt(2026, 11, 9, 14, 15)]


# ------------------------------------------------------------------ booking API

@pytest.fixture
def mails(monkeypatch):
    sent = []

    def fake(to, subject, text, reply_to=None, attachments=None):
        sent.append({"to": to, "subject": subject, "text": text, "reply_to": reply_to, "attachments": attachments or []})
        return True

    monkeypatch.setattr("app.booking.send_mail", fake)
    monkeypatch.setattr("app.routers.public.send_mail", fake)
    return sent


@pytest.fixture
def setup(settings_env):
    settings_env(CALL_ALERT_EMAILS="hello@plumbcompliance.com, ops@example.com",
                 CALL_AVAILABILITY="Mon-Sun 00:00-23:45 UTC")


def book(client, start, **kw):
    body = {"start": start, "name": "Jane Owner", "firm": "Owner Advisers LLC", "email": "Jane@OwnerAdvisers.com",
            "note": "First exam", "timezone": "America/Chicago", "source": "pricing", **kw}
    return client.post("/api/call-booking", json=body)


def test_book_emails_both_sides_with_invite(client, db, mails, setup):
    slots = client.get("/api/call-slots").json()["slots"]
    assert slots and all(s.endswith("Z") for s in slots)
    r = book(client, slots[0])
    assert r.status_code == 200, r.text
    assert r.json()["start"] == slots[0] and r.json()["status"] == "booked"
    row = db.execute(select(CallBooking)).scalars().one()
    assert (row.email, row.timezone, row.alerted, row.confirmation_sent, row.is_test) == (
        "jane@owneradvisers.com", "America/Chicago", True, True, False)
    assert [m["to"] for m in mails] == ["jane@owneradvisers.com", "hello@plumbcompliance.com", "ops@example.com"]
    visitor, alert = mails[0], mails[1]
    assert "America/Chicago" in visitor["subject"] and f"/call?cancel={row.cancel_token}" in visitor["text"]
    assert "The Plumb team" in visitor["text"]
    assert alert["subject"].startswith("Call booked: Jane Owner, Owner Advisers LLC") and alert["reply_to"] == row.email
    for m in mails:
        [att] = m["attachments"]
        assert isinstance(att, Attachment) and att.filename == "invite.ics" and "method=REQUEST" in att.content_type
    assert slots[0] not in client.get("/api/call-slots").json()["slots"]
    ev = db.execute(select(FunnelEvent).where(FunnelEvent.name == "call_booked")).scalars().one()
    assert ev.props["ok"] is True


def test_double_booking_refused(client, db, mails, setup):
    start = client.get("/api/call-slots").json()["slots"][3]
    assert book(client, start).status_code == 200
    r = book(client, start, email="other@example.com", name="Other")
    assert r.status_code == 409 and "just booked" in r.json()["detail"]
    assert db.execute(select(CallBooking)).scalars().all().__len__() == 1


def test_race_is_settled_by_the_unique_slot(client, db, mails, setup, monkeypatch):
    start = client.get("/api/call-slots").json()["slots"][0]
    assert book(client, start).status_code == 200
    # the second request's pre-check misses the first booking (as if they ran at the same moment)
    monkeypatch.setattr("app.booking.taken_keys", lambda db, now: set())
    r = book(client, start, email="racer@example.com", name="Racer")
    assert r.status_code == 409
    assert [b.email for b in db.execute(select(CallBooking)).scalars().all()] == ["jane@owneradvisers.com"]


def test_only_real_future_slots(client, mails, settings_env):
    settings_env(CALL_AVAILABILITY="Mon-Thu 15:00-19:00 Africa/Lagos")
    slots = client.get("/api/call-slots").json()["slots"]
    s0 = datetime.fromisoformat(slots[0].replace("Z", "+00:00"))
    for bad in [(s0 + timedelta(minutes=5)).isoformat(), (utcnow() + timedelta(hours=1)).isoformat(),
                (utcnow() - timedelta(days=3)).isoformat(), "2026-13-01T00:00:00Z", "2030-01-01T10:00:00"]:
        assert book(client, bad).status_code == 422, bad
    # the same instant written in another offset is the same slot
    assert book(client, s0.astimezone(ZoneInfo("Asia/Tokyo")).isoformat()).status_code == 200


def test_honeypot_validation_rate_limit_and_per_email_cap(client, db, mails, setup):
    slots = client.get("/api/call-slots").json()["slots"]
    assert book(client, slots[0], website="http://spam").status_code == 200
    assert db.execute(select(CallBooking)).scalars().all() == []
    assert book(client, slots[0], email="nope").status_code == 422
    assert book(client, slots[0], name="").status_code == 422
    assert book(client, slots[0]).status_code == 200
    assert book(client, slots[1]).status_code == 200
    r = book(client, slots[2])  # a third standing booking for the same address
    assert r.status_code == 409 and "already has 2" in r.json()["detail"]
    assert book(client, slots[3], email="a@example.com").status_code == 200
    assert book(client, slots[4], email="b@example.com").status_code == 200
    assert book(client, slots[5], email="c@example.com").status_code == 200
    assert book(client, slots[6], email="d@example.com").status_code == 429  # 5 bookings an hour per IP


def test_cancel_frees_slot_and_sends_cancel_invite(client, db, mails, setup):
    start = client.get("/api/call-slots").json()["slots"][0]
    book(client, start)
    row = db.execute(select(CallBooking)).scalars().one()
    got = client.get(f"/api/call-booking/{row.cancel_token}").json()
    assert got["start"] == start and got["status"] == "booked"
    mails.clear()
    r = client.post(f"/api/call-booking/{row.cancel_token}/cancel")
    assert r.status_code == 200 and r.json()["status"] == "cancelled"
    db.refresh(row)
    assert row.status == "cancelled" and row.active_slot is None and row.cancelled_at is not None
    assert [m["to"] for m in mails] == ["jane@owneradvisers.com", "hello@plumbcompliance.com", "ops@example.com"]
    att = mails[0]["attachments"][0]
    body = att.content.decode()
    assert att.filename == "cancel.ics" and "METHOD:CANCEL" in body and "STATUS:CANCELLED" in body and "SEQUENCE:1" in body
    assert f"UID:plumb-call-{row.id}@plumbcompliance.com" in body
    # idempotent, and the slot can be booked again
    mails.clear()
    assert client.post(f"/api/call-booking/{row.cancel_token}/cancel").status_code == 200 and mails == []
    assert start in client.get("/api/call-slots").json()["slots"]
    assert book(client, start, email="next@example.com").status_code == 200
    assert client.get("/api/call-booking/not-a-token").status_code == 404
    assert client.post("/api/call-booking/not-a-token/cancel").status_code == 404


def test_cannot_cancel_a_past_call(client, db, mails, setup):
    start = client.get("/api/call-slots").json()["slots"][0]
    book(client, start)
    row = db.execute(select(CallBooking)).scalars().one()
    row.slot_start = utcnow() - timedelta(hours=1)
    db.commit()
    assert client.post(f"/api/call-booking/{row.cancel_token}/cancel").status_code == 409


# ------------------------------------------------------------------ the invite

def test_ics_content(db):
    b = CallBooking(id=42, name="Jane", email="jane@example.com", slot_start=dt(2026, 11, 10, 14),
                    status="booked", cancel_token="tok123", is_test=False)
    raw = booking.ics(b, now=dt(2026, 11, 6, 9))
    text = raw.decode()
    assert "\r\n" in text and text.endswith("\r\n")
    unfolded = text.replace("\r\n ", "")
    lines = unfolded.split("\r\n")
    for want in ["BEGIN:VCALENDAR", "VERSION:2.0", "METHOD:REQUEST", "BEGIN:VEVENT", "UID:plumb-call-42@plumbcompliance.com",
                 "DTSTAMP:20261106T090000Z", "DTSTART:20261110T140000Z", "DTEND:20261110T141500Z", "SEQUENCE:0",
                 "STATUS:CONFIRMED", "ORGANIZER;CN=Plumb:mailto:hello@plumbcompliance.com", "END:VCALENDAR"]:
        assert want in lines, want
    assert any(x.startswith("ATTENDEE;") and x.endswith("mailto:jane@example.com") for x in lines)
    assert "call?cancel=tok123" in unfolded and "\\," in unfolded  # commas escaped in DESCRIPTION
    assert all(len(x.encode()) <= 75 for x in text.split("\r\n"))
    assert "Jane" not in unfolded  # no person's name in the invite, organizer is the Plumb mailbox
    att = booking.invite(b)
    assert base64.b64decode(att.to_resend()["content"]) == att.content


# ------------------------------------------------------------------ test rows

def test_test_bookings_are_marked_and_kept_out_of_the_funnel(client, db, mails, setup, settings_env):
    assert booking.is_test("TEST booking", "ops@plumbcompliance.com")
    assert booking.is_test("Ops", "hello+test@plumbcompliance.com")
    assert booking.is_test("Ops", "TESTER@example.com")
    assert not booking.is_test("Celeste Attestation", "c@latest.com")
    slots = client.get("/api/call-slots").json()["slots"]
    assert book(client, slots[0], name="TEST Ops", email="ops@plumbcompliance.com").status_code == 200
    row = db.execute(select(CallBooking)).scalars().one()
    assert row.is_test and mails[1]["subject"].startswith("[TEST] Call booked")
    assert db.execute(select(FunnelEvent).where(FunnelEvent.name == "call_booked")).scalars().all() == []
    settings_env(ADMIN_FUNNEL_TOKEN="t0k")
    auth = {"Authorization": "Bearer t0k"}
    assert client.get("/api/admin/funnel", headers=auth).json()["call_booked"] == 0
    book(client, slots[1])
    assert client.get("/api/admin/funnel", headers=auth).json()["call_booked"] == 1
    # the operator deletes their TEST rows; real ones are never touched
    client.post("/api/call-request", json={"name": "TEST", "email": "ops@plumbcompliance.com"})
    assert client.post("/api/admin/call-bookings/delete-test", json={"email": "ops@plumbcompliance.com"}).status_code == 401
    r = client.post("/api/admin/call-bookings/delete-test", json={"email": "OPS@plumbcompliance.com"}, headers=auth)
    assert r.json() == {"deleted_bookings": 1, "deleted_requests": 1}
    r = client.post("/api/admin/call-bookings/delete-test", json={"email": "jane@owneradvisers.com"}, headers=auth)
    assert r.json() == {"deleted_bookings": 0, "deleted_requests": 0}
    assert [b.email for b in db.execute(select(CallBooking)).scalars().all()] == ["jane@owneradvisers.com"]
    assert slots[0] in client.get("/api/call-slots").json()["slots"]


# ------------------------------------------------------------------ retries and digest

def test_failed_alert_is_retried_on_the_next_request(client, db, setup, monkeypatch):
    up = {"ok": False}
    sent = []

    def fake(to, subject, text, reply_to=None, attachments=None):
        sent.append(subject)
        return up["ok"]

    monkeypatch.setattr("app.booking.send_mail", fake)
    monkeypatch.setattr("app.routers.public.send_mail", fake)
    slots = client.get("/api/call-slots").json()["slots"]
    assert book(client, slots[0]).status_code == 200  # still booked even though mail is down
    assert client.post("/api/call-request", json={"name": "Ann", "email": "ann@example.com"}).status_code == 200
    first = db.execute(select(CallBooking)).scalars().one()
    req = db.execute(select(CallRequest)).scalars().one()
    assert (first.alerted, first.confirmation_sent, req.alerted) == (False, False, False)
    up["ok"] = True
    sent.clear()
    assert book(client, slots[1], email="bob@example.com", name="Bob").status_code == 200
    db.expire_all()
    assert db.get(CallBooking, first.id).alerted and db.get(CallRequest, req.id).alerted
    assert any(s.startswith("Call request: Ann") for s in sent) and any(s.startswith("Call booked: Jane") for s in sent)


def test_digest_retries_lists_unalerted_and_upcoming(client, db, setup, monkeypatch):
    sent = []
    mode = {"alerts": False, "digest": True}

    def fake(to, subject, text, reply_to=None, attachments=None):
        sent.append((to, subject, text))
        return mode["digest"] if subject.startswith("Plumb calls") else mode["alerts"]

    monkeypatch.setattr("app.booking.send_mail", fake)
    monkeypatch.setattr("app.routers.public.send_mail", fake)
    assert booking.run_call_digest(db) == {"ok": True, "retried": 0, "unalerted_requests": 0, "unalerted_bookings": 0,
                                           "upcoming_24h": 0, "sent": False}
    assert sent == []
    slots = client.get("/api/call-slots").json()["slots"]
    book(client, slots[0])
    client.post("/api/call-request", json={"name": "Ann", "email": "ann@example.com", "times": "Fri am"})
    old = CallRequest(name="Ancient", email="old@example.com", alerted=False, created_at=utcnow() - timedelta(days=60))
    db.add(old)
    db.commit()
    sent.clear()
    res = booking.run_call_digest(db)
    assert res["ok"] and res["sent"] and res["unalerted_requests"] == 1 and res["unalerted_bookings"] == 1
    [digest] = [m for m in sent if m[1].startswith("Plumb calls")]
    assert digest[0] == "hello@plumbcompliance.com" and digest[1] == "Plumb calls: 2 without an alert"
    assert "Jane Owner" in digest[2] and "Ann" in digest[2] and "Fri am" in digest[2] and "Ancient" not in digest[2]
    db.expire_all()
    assert all(r.alerted for r in db.execute(select(CallRequest).where(CallRequest.email != "old@example.com")).scalars())
    # next day: nothing unalerted; a call in the next 24 hours still gets a heads-up
    sent.clear()
    row = db.execute(select(CallBooking)).scalars().one()
    res = booking.run_call_digest(db, now=row.slot_start - timedelta(hours=3))
    assert res["sent"] and res["upcoming_24h"] == 1 and sent[-1][1] == "Plumb calls: 1 in the next 24 hours"


def test_digest_with_mail_down_keeps_rows_unalerted(client, db, setup, monkeypatch):
    monkeypatch.setattr("app.booking.send_mail", lambda *a, **k: False)
    monkeypatch.setattr("app.routers.public.send_mail", lambda *a, **k: False)
    client.post("/api/call-request", json={"name": "Ann", "email": "ann@example.com"})
    res = booking.run_call_digest(db)
    assert res["ok"] and res["sent"] is False and res["unalerted_requests"] == 1
    assert db.execute(select(CallRequest)).scalars().one().alerted is False
