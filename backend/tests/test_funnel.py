"""First-party funnel events and the 'email me this report' capture."""
import pytest
from sqlalchemy import select

from app import netguard
from app.models import FunnelEvent, ReportRequest

from .conftest import signup


@pytest.fixture
def public_dns(monkeypatch):
    monkeypatch.setattr(netguard, "resolve", lambda host: ["93.184.216.34"])


def events(db):
    db.expire_all()
    return db.execute(select(FunnelEvent).order_by(FunnelEvent.id)).scalars().all()


def test_client_event_is_stored_without_query_or_pii(client, db):
    r = client.post("/api/events", json={
        "name": "report_viewed", "visit": "v_abc123", "path": "/r/xyz?email=a@b.com#top",
        "ref": "https://mail.google.com/mail/u/0/#inbox", "src": "email",
        "props": {"scan": "xyz", "findings": 2, "email": "a@b.com", "nested": {"x": 1}},
    })
    assert r.status_code == 204
    (e,) = events(db)
    assert (e.name, e.source, e.visit, e.path, e.ref, e.src) == ("report_viewed", "client", "v_abc123", "/r/xyz", "mail.google.com", "email")
    assert e.props == {"scan": "xyz", "findings": 2}


def test_unknown_client_event_is_ignored(client, db):
    assert client.post("/api/events", json={"name": "paid"}).status_code == 204  # server-only name
    assert client.post("/api/events", json={"name": "drop table"}).status_code == 204
    assert events(db) == []


def test_events_need_csrf_header(rules):
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as anon:
        assert anon.post("/api/events", json={"name": "landing_view"}).status_code == 403


def test_server_events_scan_and_signup(client, db, public_dns):
    sid = client.post("/api/scan", json={"url": "adviser.example"}).json()["id"]
    me = signup(client)
    names = [(e.name, e.source) for e in events(db)]
    assert ("scan_created", "server") in names and ("scan_finished", "server") in names
    assert ("account_created", "server") in names
    fin = next(e for e in events(db) if e.name == "scan_finished")
    assert fin.props["scan"] == sid and fin.props["findings"] == 1 and fin.props["crs"] is False
    acct = next(e for e in events(db) if e.name == "account_created")
    assert acct.firm_id == me["firm"]["id"]


def test_email_report_sends_link_and_records(client, db, public_dns, monkeypatch):
    sent = []
    monkeypatch.setattr("app.routers.public.send_mail", lambda to, subj, text: sent.append((to, subj, text)) or True)
    sid = client.post("/api/scan", json={"url": "adviser.example"}).json()["id"]
    r = client.post(f"/api/scan/{sid}/email", json={"email": "Owner@Adviser.example"})
    assert r.status_code == 200 and r.json()["sent"] is True, r.text
    (to, subj, text) = sent[0]
    assert to == "owner@adviser.example" and "adviser.example" in subj and f"/r/{sid}" in text
    assert "not legal advice" in text
    db.expire_all()
    (rr,) = db.execute(select(ReportRequest)).scalars().all()
    assert rr.scan_id == sid and rr.sent is True
    assert any(e.name == "report_emailed" for e in events(db))


def test_email_report_unknown_scan_and_limits(client, public_dns, monkeypatch):
    monkeypatch.setattr("app.routers.public.send_mail", lambda *a: True)
    assert client.post("/api/scan/nope/email", json={"email": "a@b.example"}).status_code == 404
    sid = client.post("/api/scan", json={"url": "adviser.example"}).json()["id"]
    assert client.post(f"/api/scan/{sid}/email", json={"email": "not-an-email"}).status_code == 422
    codes = [client.post(f"/api/scan/{sid}/email", json={"email": "same@b.example"}).status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429]
