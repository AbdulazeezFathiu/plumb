import pytest
from fastapi.testclient import TestClient

from app import netguard
from app.main import app


@pytest.fixture
def public_dns(monkeypatch):
    monkeypatch.setattr(netguard, "resolve", lambda host: ["93.184.216.34"])


@pytest.fixture
def anon(rules):
    # Public endpoint: no CSRF header, no session.
    with TestClient(app) as c:
        yield c


def test_scan_roundtrip(anon, rules, public_dns):
    r = anon.post("/api/scan", json={"url": "adviser.example"})
    assert r.status_code == 202
    sid = r.json()["id"]
    assert len(sid) >= 16
    g = anon.get(f"/api/scan/{sid}").json()
    assert g["status"] == "done" and g["url"] == "https://adviser.example/"
    assert g["result"]["findings"][0]["rule_id"] == "RD-1"
    assert rules.scan_calls == [{"url": "https://adviser.example/", "max_pages": 8, "use_llm": False}]


def test_scan_llm_only_when_enabled(anon, rules, public_dns, settings_env):
    settings_env(ANTHROPIC_API_KEY="sk-test")
    anon.post("/api/scan", json={"url": "a.example"})
    settings_env(ENABLE_LLM_PUBLIC_SCAN="true")
    anon.post("/api/scan", json={"url": "b.example"})
    assert [c["use_llm"] for c in rules.scan_calls] == [False, True]


def test_scan_ssrf_blocked_before_engine(anon, rules):
    for url in ("http://127.0.0.1/", "file:///etc/passwd", "http://169.254.169.254/", "http://localhost:8000/"):
        r = anon.post("/api/scan", json={"url": url})
        assert r.status_code == 422, url
    assert rules.scan_calls == []


def test_scan_rate_limit_per_ip(anon, public_dns):
    for i in range(5):
        assert anon.post("/api/scan", json={"url": f"s{i}.example"}).status_code == 202
    r = anon.post("/api/scan", json={"url": "s6.example"})
    assert r.status_code == 429 and isinstance(r.json()["detail"], str)


def test_scan_global_daily_cap(anon, public_dns, settings_env):
    settings_env(PUBLIC_SCAN_DAILY_CAP=2, SCAN_RATE_PER_HOUR=100)
    assert anon.post("/api/scan", json={"url": "a.example"}).status_code == 202
    assert anon.post("/api/scan", json={"url": "b.example"}).status_code == 202
    assert anon.post("/api/scan", json={"url": "c.example"}).status_code == 429


def test_scan_error_is_generic(anon, rules, public_dns):
    rules.scan_error = RuntimeError("secret internal detail")
    sid = anon.post("/api/scan", json={"url": "a.example"}).json()["id"]
    g = anon.get(f"/api/scan/{sid}").json()
    assert g["status"] == "error" and "secret" not in g["error"]


def test_scan_inline_mode(anon, rules, public_dns, settings_env):
    settings_env(SCAN_MODE="inline")
    sid = anon.post("/api/scan", json={"url": "a.example"}).json()["id"]
    assert anon.get(f"/api/scan/{sid}").json()["status"] == "done"


def test_unknown_scan_404(anon):
    assert anon.get("/api/scan/nope").status_code == 404


def test_stale_pending_becomes_error(anon, db):
    from datetime import timedelta

    from app.db import utcnow
    from app.models import Scan

    db.add(Scan(id="stale1234567890", url="https://x.example/", status="pending", ip_hash="h",
                created_at=utcnow() - timedelta(hours=1)))
    db.commit()
    assert anon.get("/api/scan/stale1234567890").json()["status"] == "error"


def test_health(anon):
    assert anon.get("/api/health").json()["ok"] is True


def test_unreadable_site_is_an_error_not_a_clean_report(anon, rules, public_dns, monkeypatch):
    from app import review_adapter

    async def blocked(url, max_pages=8, use_llm=False):
        return {"url": url, "pages": [{"url": url, "title": "", "status": 403}], "findings": [],
                "error": "blocked by bot protection (HTTP 403)"}

    monkeypatch.setattr(review_adapter, "scan_site", blocked)
    sid = anon.post("/api/scan", json={"url": "a.example"}).json()["id"]
    g = anon.get(f"/api/scan/{sid}").json()
    assert g["status"] == "error" and "bot protection" in g["error"]
