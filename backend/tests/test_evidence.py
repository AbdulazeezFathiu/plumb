import hashlib
import json

import pytest
from sqlalchemy import select, text

from app.evidence import GENESIS, canonical_json
from app.models import EvidenceEvent, ImmutableRecordError


def _populate(client):
    rv = client.post("/api/reviews", json={"title": "Ad", "content_text": "guaranteed"}).json()
    client.post(f"/api/reviews/{rv['id']}/decision", json={"decision": "approved"})
    client.post("/api/promoters", json={"name": "Jane Client", "kind": "testimonial", "is_client": True})
    v = client.post("/api/vendors", json={"name": "Custodian", "breach_notice_72h": True}).json()
    client.patch(f"/api/vendors/{v['id']}", json={"next_review_date": "2027-06-01"})
    client.delete(f"/api/vendors/{v['id']}")
    client.patch("/api/firm", json={"files_13f": True})
    return rv


def test_every_write_appends_an_event(client, paid):
    _populate(client)
    kinds = [e["kind"] for e in client.get("/api/evidence?order=asc&limit=500").json()["items"]]
    assert kinds[:2] == ["firm.created", "calendar.regenerated"]
    for k in ("review.created", "review.decided", "promoter.created", "vendor.created", "vendor.updated",
              "vendor.archived", "firm.updated"):
        assert k in kinds
    # firm.updated on a calendar field also regenerates the calendar
    assert kinds[-2:] == ["firm.updated", "calendar.regenerated"]


def test_chain_formula_and_verify_ok(client, paid, db):
    _populate(client)
    events = db.execute(select(EvidenceEvent).order_by(EvidenceEvent.seq)).scalars().all()
    prev = GENESIS
    for e in events:
        ev = {"firm_id": e.firm_id, "seq": e.seq, "kind": e.kind, "payload": json.loads(e.payload),
              "created_at": e.created_at}
        expect = hashlib.sha256((prev + json.dumps(ev, sort_keys=True, separators=(",", ":"))).encode()).hexdigest()
        assert e.prev_hash == prev and e.hash == expect
        prev = e.hash
    v = client.get("/api/evidence/verify").json()
    assert v["ok"] is True and v["length"] == len(events) and v["head"] == prev and "broken_at" not in v


def test_tampered_payload_detected(client, paid, db):
    _populate(client)
    target = db.execute(select(EvidenceEvent).where(EvidenceEvent.kind == "review.decided")).scalar_one()
    payload = json.loads(target.payload)
    payload["decision"] = "rejected"
    db.execute(text("UPDATE evidence_events SET payload = :p WHERE id = :id"),
               {"p": canonical_json(payload), "id": target.id})
    db.commit()
    v = client.get("/api/evidence/verify").json()
    assert v["ok"] is False and v["broken_at"] == target.seq


def test_tampered_created_at_detected(client, paid, db):
    _populate(client)
    db.execute(text("UPDATE evidence_events SET created_at = '2020-01-01T00:00:00Z' WHERE seq = 3"))
    db.commit()
    v = client.get("/api/evidence/verify").json()
    assert v["ok"] is False and v["broken_at"] == 3


def test_rehashed_forgery_breaks_the_link(client, paid, db):
    """Recomputing a tampered event's own hash still breaks the next event's prev_hash link."""
    _populate(client)
    e = db.execute(select(EvidenceEvent).where(EvidenceEvent.seq == 3)).scalar_one()
    from app.evidence import compute_hash

    forged = compute_hash(e.prev_hash, e.firm_id, e.seq, "forged", json.loads(e.payload), e.created_at)
    db.execute(text("UPDATE evidence_events SET kind='forged', hash=:h WHERE id=:id"), {"h": forged, "id": e.id})
    db.commit()
    v = client.get("/api/evidence/verify").json()
    assert v["ok"] is False and v["broken_at"] == 4


def test_deleted_tail_detected(client, paid, db):
    _populate(client)
    last = db.execute(select(EvidenceEvent).order_by(EvidenceEvent.seq.desc())).scalars().first()
    db.execute(text("DELETE FROM evidence_events WHERE id = :id"), {"id": last.id})
    db.commit()
    v = client.get("/api/evidence/verify").json()
    assert v["ok"] is False and v["broken_at"] == last.seq


def test_review_content_edit_detected(client, paid, db):
    rv = _populate(client)
    db.execute(text("UPDATE reviews SET content_text = 'harmless text' WHERE id = :id"), {"id": rv["id"]})
    db.commit()
    v = client.get("/api/evidence/verify").json()
    assert v["ok"] is False
    assert {"record": "review", "id": rv["id"], "field": "content"} in v["mismatches"]


def test_review_decision_edit_detected(client, paid, db):
    rv = _populate(client)
    db.execute(text("UPDATE reviews SET decision = 'rejected' WHERE id = :id"), {"id": rv["id"]})
    db.commit()
    v = client.get("/api/evidence/verify").json()
    assert v["ok"] is False
    assert {"record": "review", "id": rv["id"], "field": "decision"} in v["mismatches"]
    assert "no longer match" in v["reason"]


def test_orm_blocks_evidence_update_and_delete(client, paid, db):
    e = db.execute(select(EvidenceEvent)).scalars().first()
    e.kind = "x"
    with pytest.raises(ImmutableRecordError):
        db.commit()
    db.rollback()
    with pytest.raises(ImmutableRecordError):
        db.delete(db.execute(select(EvidenceEvent)).scalars().first())
        db.commit()


def test_failed_write_appends_nothing(client, paid):
    before = client.get("/api/evidence/verify").json()["length"]
    client.post("/api/reviews", json={"title": "", "content_text": "x"})  # 422
    rv = client.post("/api/reviews", json={"title": "Ad", "content_text": "x"}).json()
    client.post(f"/api/reviews/{rv['id']}/decision", json={"decision": "approved"})
    client.post(f"/api/reviews/{rv['id']}/decision", json={"decision": "approved"})  # 409
    assert client.get("/api/evidence/verify").json()["length"] == before + 2


def test_evidence_paging(client, paid):
    _populate(client)
    total = client.get("/api/evidence").json()["total"]
    page = client.get("/api/evidence?limit=2&offset=0").json()
    assert len(page["items"]) == 2 and page["items"][0]["seq"] == total
    asc = client.get("/api/evidence?limit=2&order=asc").json()
    assert [i["seq"] for i in asc["items"]] == [1, 2]


def test_chains_are_per_firm(client, paid):
    from fastapi.testclient import TestClient

    from app.main import app
    from tests.conftest import activate, signup

    other = TestClient(app, headers={"X-Requested-With": "plumb"})
    me2 = signup(other, email="b@example.com")
    activate(me2["firm"]["id"])
    other.post("/api/vendors", json={"name": "V"})
    _populate(client)
    assert other.get("/api/evidence/verify").json()["ok"] is True
    assert client.get("/api/evidence/verify").json()["ok"] is True
    assert other.get("/api/evidence?order=asc").json()["items"][0]["seq"] == 1
