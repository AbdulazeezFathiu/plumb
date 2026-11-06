"""Daily dispatcher, encrypted backup round trip (dump -> encrypt -> restore into an empty db),
retention pruning against a fake Blob store, and the daily fingerprint email."""
from datetime import date, timedelta

import pytest
from sqlalchemy import create_engine, select

from app import backup, blobstore
from app.migrate import upgrade
from app.models import CronRun, FingerprintEmail, Firm
from app.routers import cron
from tests.conftest import activate, signup

KEY = backup.new_key()


class FakeBlob:
    def __init__(self):
        self.items: dict[str, bytes] = {}

    def put(self, pathname, data, **k):
        self.items[pathname] = data
        return {"pathname": pathname, "url": f"https://x.private.blob.vercel-storage.com/{pathname}"}

    def list_blobs(self, prefix, **k):
        return [{"pathname": p, "url": f"https://x.private.blob.vercel-storage.com/{p}"}
                for p in sorted(self.items) if p.startswith(prefix)]

    def delete(self, urls, **k):
        for u in urls:
            self.items.pop(u.split(".com/", 1)[1], None)


@pytest.fixture
def blob(monkeypatch):
    fake = FakeBlob()
    for name in ("put", "list_blobs", "delete"):
        monkeypatch.setattr(blobstore, name, getattr(fake, name))
    return fake


def _some_records(client):
    me = signup(client)
    activate(me["firm"]["id"])
    client.post("/api/reviews", json={"title": "Homepage", "content_text": "Guaranteed returns"})
    rid = client.get("/api/reviews").json()[0]["id"]
    client.post(f"/api/reviews/{rid}/decision", json={"decision": "rejected", "notes": "no guarantees"})
    return me


# --- dispatcher -----------------------------------------------------------------------------


def test_cron_endpoint_auth(client, settings_env):
    assert client.get("/api/cron/daily").status_code == 404  # CRON_SECRET unset: off
    settings_env(CRON_SECRET="s3cret")
    assert client.get("/api/cron/daily").status_code == 401
    assert client.get("/api/cron/daily", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_jobs_are_isolated_and_logged(client, settings_env, db, monkeypatch):
    settings_env(CRON_SECRET="s3cret")
    ran = []

    def boom(_db):
        raise RuntimeError("kaput")

    monkeypatch.setattr(cron, "JOBS", [("first", boom), ("second", lambda _db: ran.append(1) or {"n": 1})])
    r = client.get("/api/cron/daily", headers={"Authorization": "Bearer s3cret"})
    assert r.status_code == 200
    d = r.json()
    assert d["ok"] is False and [j["ok"] for j in d["jobs"]] == [False, True] and ran == [1]
    assert "kaput" in d["jobs"][0]["detail"]["error"]
    runs = db.execute(select(CronRun).order_by(CronRun.id)).scalars().all()
    assert [(x.job, x.ok) for x in runs] == [("first", False), ("second", True)]


def test_register_job_is_idempotent(monkeypatch):
    monkeypatch.setattr(cron, "JOBS", list(cron.JOBS))
    cron.register_job("calls", lambda db: {})
    cron.register_job("calls", lambda db: {})
    assert [n for n, _ in cron.JOBS].count("calls") == 1
    assert [n for n, _ in cron.JOBS][:2] == ["backup", "fingerprint_email"]


def test_backup_not_configured_fails_loudly(client, settings_env):
    settings_env(CRON_SECRET="s3cret")
    d = client.get("/api/cron/daily", headers={"Authorization": "Bearer s3cret"}).json()
    job = next(j for j in d["jobs"] if j["job"] == "backup")
    assert job["ok"] is False and "BACKUP_ENCRYPTION_KEY" in job["detail"]["error"]


# --- backup ---------------------------------------------------------------------------------


def test_encryption_rejects_wrong_key_and_tampering():
    k = backup.load_key(KEY)
    blob_ = backup.encrypt(b"hello", k)
    assert backup.decrypt(blob_, k) == b"hello"
    with pytest.raises(Exception):
        backup.decrypt(blob_, backup.load_key(backup.new_key()))
    bad = bytearray(blob_)
    bad[-1] ^= 1
    with pytest.raises(Exception):
        backup.decrypt(bytes(bad), k)
    with pytest.raises(backup.BackupNotConfigured):
        backup.load_key("dG9vc2hvcnQ=")


def test_backup_round_trip_restores_into_empty_db(client, settings_env, blob, tmp_path, fresh_db):
    from app import db as dbmod
    from app.evidence import verify_chain

    me = _some_records(client)
    settings_env(CRON_SECRET="s3cret", BACKUP_ENCRYPTION_KEY=KEY, BLOB_READ_WRITE_TOKEN="vercel_blob_rw_store_x")
    d = client.get("/api/cron/daily", headers={"Authorization": "Bearer s3cret"}).json()
    job = next(j for j in d["jobs"] if j["job"] == "backup")
    assert job["ok"] is True, job
    (name,) = blob.items
    assert name == backup.pathname_for(date.today()) or name.startswith("backups/plumb-")
    payload = blob.items[name]
    assert payload.startswith(backup.MAGIC) and b"Acme" not in payload  # encrypted, not just gzip

    doc = backup.deserialize(payload, backup.load_key(KEY))
    assert doc["alembic_revision"] and "roster" not in doc["tables"] and doc["tables"]["firms"]["rows"]

    target_url = f"sqlite:///{tmp_path / 'restored.db'}"
    upgrade(target_url)
    engine = create_engine(target_url)
    counts = backup.restore(doc, engine)
    assert counts["firms"] == 1 and counts["evidence_events"] >= 3 and counts["reviews"] == 1
    with pytest.raises(RuntimeError):
        backup.restore(doc, engine)  # never into a database that already has data

    # The restored database is a working Plumb: chains verify, records read back identically.
    dbmod.configure(target_url)
    with dbmod.SessionLocal() as s:
        v = verify_chain(s, me["firm"]["id"])
        assert v["ok"] is True and v["length"] == counts["evidence_events"]
        f = s.get(Firm, me["firm"]["id"])
        assert f.name == "Acme Advisers LLC" and f.chain_head == v["head"]
    r = client.post("/api/auth/login", json={"email": "cco@example.com", "password": "correct horse battery"})
    assert r.status_code == 200 and r.json()["firm"]["name"] == "Acme Advisers LLC"
    assert client.get("/api/evidence/verify").json()["ok"] is True
    engine.dispose()


def test_prune_keeps_30_days(blob):
    today = date(2026, 12, 31)
    for i in range(40):
        blob.items[backup.pathname_for(today - timedelta(days=i))] = b"x"
    blob.items["backups/notes.txt"] = b"keep me"
    gone = backup.prune(30, today=today)
    assert len(gone) == 10
    kept = [p for p in blob.items if p.endswith(".enc")]
    assert len(kept) == 30 and backup.pathname_for(today - timedelta(days=29)) in kept
    assert "backups/notes.txt" in blob.items


# --- daily fingerprint ----------------------------------------------------------------------


@pytest.fixture
def mails(monkeypatch):
    sent = []
    monkeypatch.setattr("app.fingerprint.send_mail",
                        lambda to, subject, text, headers=None, **k: sent.append((to, subject, text, headers)) or True)
    return sent


def test_fingerprint_email_sent_once_per_new_events(client, db, mails):
    from app.fingerprint import send_daily_fingerprints

    me = _some_records(client)
    firm = db.get(Firm, me["firm"]["id"])
    r = send_daily_fingerprints(db)
    assert r["sent"] == 1 and len(mails) == 1
    to, subject, text, headers = mails[0]
    db.refresh(firm)
    assert to == "cco@example.com" and firm.chain_head in text and f"holds {firm.chain_length} events" in text
    assert "The chain verified" in text and "/fingerprint/unsubscribe?f=" in text
    assert headers["List-Unsubscribe-Post"] == "List-Unsubscribe=One-Click"
    assert firm.fingerprint_last_seq == firm.chain_length
    # No new events: nothing sent, and sending did not itself grow the chain.
    length = firm.chain_length
    assert send_daily_fingerprints(db)["sent"] == 0 and len(mails) == 1
    db.refresh(firm)
    assert firm.chain_length == length
    # New event: sent again, reporting only what is new.
    client.post("/api/reviews", json={"title": "Post", "content_text": "hello"})
    assert send_daily_fingerprints(db)["sent"] == 1
    assert "New since the last fingerprint: 1." in mails[-1][2]
    rows = client.get("/api/fingerprints").json()
    assert len(rows) == 2 and rows[0]["chain_head"] and rows[0]["recipients"] == ["cco@example.com"]
    assert db.execute(select(FingerprintEmail)).scalars().all()


def test_fingerprint_skips_unpaid_and_opted_out(client, db, mails):
    from app.fingerprint import send_daily_fingerprints

    signup(client)  # plan "none"
    assert send_daily_fingerprints(db)["sent"] == 0
    f = db.execute(select(Firm)).scalar_one()
    activate(f.id)
    r = client.patch("/api/firm/security", json={"fingerprint_email": False})
    assert r.status_code == 200 and r.json()["fingerprint_email"] is False
    db.expire_all()
    assert send_daily_fingerprints(db)["sent"] == 0 and mails == []


def test_failed_send_is_retried_next_day(client, db, monkeypatch):
    from app.fingerprint import send_daily_fingerprints

    _some_records(client)
    monkeypatch.setattr("app.fingerprint.send_mail", lambda *a, **k: False)
    assert send_daily_fingerprints(db)["failed"] == 1
    monkeypatch.setattr("app.fingerprint.send_mail", lambda *a, **k: True)
    assert send_daily_fingerprints(db)["sent"] == 1


def test_unsubscribe_link_and_one_click(client, db, mails):
    from app.fingerprint import send_daily_fingerprints, unsubscribe_token

    me = _some_records(client)
    fid = me["firm"]["id"]
    assert client.post("/api/fingerprint/unsubscribe", json={"f": str(fid), "t": "bad"}).status_code == 400
    # One-click from a mail client: no session, no CSRF header, token in the URL.
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as bare:
        r = bare.post(f"/api/fingerprint/unsubscribe?f={fid}&t={unsubscribe_token(fid)}",
                      content="List-Unsubscribe=One-Click", headers={"content-type": "application/x-www-form-urlencoded"})
        assert r.status_code == 200 and r.json()["firm_name"] == "Acme Advisers LLC"
    db.expire_all()
    assert db.get(Firm, fid).fingerprint_email is False
    assert send_daily_fingerprints(db)["sent"] == 0
    kinds = [e["kind"] for e in client.get("/api/evidence").json()["items"]]
    assert "firm.security_updated" in kinds
    # Page flow (JSON body) is idempotent.
    r = client.post("/api/fingerprint/unsubscribe", json={"f": str(fid), "t": unsubscribe_token(fid)})
    assert r.status_code == 200


def test_new_firm_defaults(client):
    me = signup(client)
    f = me["firm"]
    assert f["ai_prereview"] is False and f["require_mfa"] is False and f["fingerprint_email"] is True
    assert me["user"]["mfa_enabled"] is False and me["mfa_enrollment_required"] is False
