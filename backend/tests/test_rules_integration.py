"""Exercise the real app.rules engine through the adapter (skipped until the package is present)."""
import asyncio

import pytest

from app import netguard, review_adapter

rules_pkg = pytest.importorskip("app.rules")


def test_real_review_text_returns_jsonable_findings():
    out = review_adapter.review_text(
        "We offer guaranteed returns with no risk. Named a Five Star Wealth Manager.", "website", None, False)
    assert isinstance(out, list) and out
    assert all(isinstance(f, dict) and f["rule_id"] and f["severity"] in ("high", "medium", "low") for f in out)
    assert any(f["rule_id"] == "GP-1" for f in out)


def test_real_scan_site_is_guarded_per_request(monkeypatch):
    """A host that resolves to a private address is refused inside the crawler's fetch, before any
    connection, even if the caller skipped check_url."""
    monkeypatch.setattr(netguard, "resolve", lambda host: ["10.0.0.7"])
    captured = []
    result = asyncio.run(review_adapter.scan_site("https://intranet.example/", max_pages=2, capture=captured))
    assert captured == []
    assert result.get("error") or all(p.get("status", 0) == 0 for p in result.get("pages", []))


def test_real_engine_runs_without_api_key():
    from fastapi.testclient import TestClient

    from app.main import app
    from tests.conftest import activate, signup

    client = TestClient(app, headers={"X-Requested-With": "plumb"})
    activate(signup(client)["firm"]["id"])
    r = client.post("/api/reviews", json={"title": "Post", "channel": "social",
                                          "content_text": "Best advisor in Texas! Guaranteed results."})
    assert r.status_code == 201
    findings = r.json()["findings"]
    assert findings and r.json()["llm_used"] is False
    assert {"rule_id", "severity", "title", "detail", "citation", "excerpt", "location"} <= set(findings[0])
