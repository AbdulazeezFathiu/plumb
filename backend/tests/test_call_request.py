"""Book-a-call requests: stored, alerted by email with reply-to, rate limited, honeypot dropped."""
from sqlalchemy import select

from app.models import CallRequest, FunnelEvent

GOOD = {
    "name": "Jane Owner", "firm": "Owner Advisers LLC", "email": "Jane@OwnerAdvisers.com", "phone": "+1 555 0100",
    "times": "Tue or Wed after 2pm", "timezone": "America/Chicago", "topic": "First SEC exam prep", "source": "/pricing",
}


def test_call_request_stored_and_alerted(client, db, monkeypatch, settings_env):
    settings_env(CALL_ALERT_EMAILS="hello@plumbcompliance.com, founder@example.com")
    sent = []
    monkeypatch.setattr("app.routers.public.send_mail",
                        lambda to, subj, text, reply_to=None: sent.append((to, subj, text, reply_to)) or True)
    r = client.post("/api/call-request", json=GOOD)
    assert r.status_code == 200 and r.json() == {"ok": True}
    row = db.execute(select(CallRequest)).scalars().one()
    assert (row.name, row.firm, row.email, row.timezone, row.alerted) == (
        "Jane Owner", "Owner Advisers LLC", "jane@owneradvisers.com", "America/Chicago", True)
    assert [s[0] for s in sent] == ["hello@plumbcompliance.com", "founder@example.com"]
    to, subj, text, reply_to = sent[0]
    assert subj == "Call request: Jane Owner, Owner Advisers LLC" and reply_to == "jane@owneradvisers.com"
    assert "Tue or Wed after 2pm" in text and "First SEC exam prep" in text and "+1 555 0100" in text
    ev = db.execute(select(FunnelEvent).where(FunnelEvent.name == "call_requested")).scalars().one()
    assert ev.props["ok"] is True


def test_call_request_validation_honeypot_and_limit(client, db, monkeypatch):
    monkeypatch.setattr("app.routers.public.send_mail", lambda *a, **k: True)
    assert client.post("/api/call-request", json={**GOOD, "email": "not-an-email"}).status_code == 422
    assert client.post("/api/call-request", json={**GOOD, "name": ""}).status_code == 422
    assert client.post("/api/call-request", json={**GOOD, "website": "http://spam"}).json() == {"ok": True}
    assert db.execute(select(CallRequest)).scalars().all() == []
    for _ in range(5):
        assert client.post("/api/call-request", json=GOOD).status_code == 200
    assert client.post("/api/call-request", json=GOOD).status_code == 429


def test_call_request_needs_csrf_header(rules):
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as c:
        assert c.post("/api/call-request", json=GOOD).status_code in (403, 400)
