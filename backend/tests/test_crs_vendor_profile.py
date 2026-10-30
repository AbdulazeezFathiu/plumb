"""Form CRS (RD-1) depends on registration; vendor 72-hour notice evidence; profile fields."""
from app import crs
from app.rules.site import registration_hint

RD1 = {"rule_id": "RD-1", "severity": "medium", "title": "No Form CRS link found on the website",
       "detail": "An SEC-registered adviser with retail investors must post its current Form CRS."}
TR1 = {"rule_id": "TR-1", "severity": "high", "title": "Rating without date", "detail": "Add the date."}


def test_apply_registration():
    res = {"url": "https://a.example/", "findings": [RD1, TR1]}
    sec = crs.apply_registration(res, "sec", "roster")
    assert [f["rule_id"] for f in sec["findings"]] == ["RD-1", "TR-1"] and sec["findings"][0] == RD1
    assert sec["registration"] == "sec" and sec["registration_source"] == "roster"
    state = crs.apply_registration(res, "state", "site")
    assert [f["rule_id"] for f in state["findings"]] == ["TR-1"]
    unknown = crs.apply_registration(res, None)
    f = unknown["findings"][0]
    assert f["conditional"] and "if you are SEC-registered" in f["title"]
    assert f["detail"].startswith("Form CRS applies only to SEC-registered advisers")
    assert f["detail"].endswith(RD1["detail"])
    # idempotent, and the input is not mutated
    assert crs.apply_registration(unknown, None)["findings"][0]["detail"] == f["detail"]
    assert res["findings"][0] == RD1


def test_registration_hint_from_site_text():
    assert registration_hint("Acme is an investment adviser registered with the Securities and Exchange Commission.") == "sec"
    assert registration_hint("Acme is an SEC-registered investment adviser.") == "sec"
    assert registration_hint("Acme is a registered investment adviser in the State of Texas.") == "state"
    assert registration_hint("Acme is registered with the Texas State Securities Board.") == "state"
    assert registration_hint("Acme is a state-registered investment adviser.") == "state"
    assert registration_hint("We help families plan for retirement.") is None
    # boilerplate mentioning both counts as SEC
    assert registration_hint("registered with the SEC and notice filed in the State of Ohio") == "sec"


def test_roster_lookup_by_domain(client, db):
    from app import roster
    from app.models import RosterFirm

    roster.ensure_loaded(db)
    any_site = db.query(RosterFirm).filter(RosterFirm.website.isnot(None)).first()
    host = any_site.website.lower().split("://")[-1].split("/")[0]
    assert crs.roster_says_sec(db, f"https://{host}/about")
    assert not crs.roster_says_sec(db, "https://definitely-not-an-adviser.example/")


def test_public_scan_rd1_is_conditional_when_unknown(rules, monkeypatch):
    from fastapi.testclient import TestClient

    from app import netguard
    from app.main import app

    monkeypatch.setattr(netguard, "resolve", lambda host: ["93.184.216.34"])
    with TestClient(app) as anon:
        sid = anon.post("/api/scan", json={"url": "adviser.example"}).json()["id"]
        res = anon.get(f"/api/scan/{sid}").json()["result"]
    f = next(x for x in res["findings"] if x["rule_id"] == "RD-1")
    assert f["conditional"] and res["registration"] is None


def _fake_url_review(monkeypatch):
    from app.routers import records

    async def fake_scan(url, max_pages=8, use_llm=False, capture=None):
        capture.append((url, 200, "<html><body><p>Plan with us.</p></body></html>"))
        return {"url": url, "findings": [dict(RD1), dict(TR1)]}

    monkeypatch.setattr(records, "check_url", lambda u: u)
    monkeypatch.setattr(records.review_adapter, "scan_site", fake_scan)


def test_in_app_review_drops_rd1_for_state_firm(client, paid, monkeypatch):
    _fake_url_review(monkeypatch)
    r = client.post("/api/reviews", json={"title": "Home", "url": "https://adviser.example/"})
    assert [f["rule_id"] for f in r.json()["findings"]] == ["RD-1", "TR-1"]  # SEC by default
    assert client.patch("/api/firm", json={"registration": "state"}).status_code == 200
    r = client.post("/api/reviews", json={"title": "Home again", "url": "https://adviser.example/"})
    assert [f["rule_id"] for f in r.json()["findings"]] == ["TR-1"]


def test_vendor_notice_evidence(client, paid):
    v = client.post("/api/vendors", json={"name": "Custodian", "notice_72h_evidence": "terms"}).json()
    assert v["notice_72h_evidence"] == "terms" and v["breach_notice_72h"] is True
    v2 = client.post("/api/vendors", json={"name": "CRM"}).json()
    assert v2["notice_72h_evidence"] == "none" and v2["breach_notice_72h"] is False
    legacy = client.post("/api/vendors", json={"name": "Archive", "breach_notice_72h": True}).json()
    assert legacy["notice_72h_evidence"] == "contract"
    p = client.patch(f"/api/vendors/{v2['id']}", json={"notice_72h_evidence": "attestation"}).json()
    assert p["notice_72h_evidence"] == "attestation" and p["breach_notice_72h"] is True
    # a patch that does not touch the field leaves it alone
    p = client.patch(f"/api/vendors/{v2['id']}", json={"notes": "asked for SOC 2"}).json()
    assert p["notice_72h_evidence"] == "attestation"
    assert client.post("/api/vendors", json={"name": "X", "notice_72h_evidence": "maybe"}).status_code == 422
    ev = client.get("/api/evidence?limit=50").json()
    items = ev["items"] if isinstance(ev, dict) else ev
    assert any(e["kind"] == "vendor.updated" and "notice_72h_evidence" in e["payload"]["changes"] for e in items)


def test_profile_fields_and_saved_stamp(client, paid):
    f = client.get("/api/firm").json()
    assert f["profile_updated_at"] is None and f["sole_access_person"] is False and f["private_fund_aum_150m"] is False
    r = client.patch("/api/firm", json={}).json()  # saving unchanged still counts as reviewed
    assert r["profile_updated_at"]
    r = client.patch("/api/firm", json={"sole_access_person": True}).json()
    assert r["sole_access_person"] is True
    keys = [i["key"] for i in client.get("/api/calendar").json()]
    assert any(k.startswith("coe-records:") for k in keys) and not any(k.startswith("coe-transactions:") for k in keys)
