from app.models import CallRequest, FunnelEvent
from app.db import utcnow
from tests.conftest import signup


def _ev(db, name, **kw):
    db.add(FunnelEvent(name=name, source=kw.pop("source", "client"), created_at=utcnow(), **kw))


def test_admin_funnel_off_without_token(client):
    assert client.get("/api/admin/funnel").status_code == 404


def test_admin_funnel_needs_bearer(client, settings_env):
    settings_env(ADMIN_FUNNEL_TOKEN="t0k3n-long-random")
    assert client.get("/api/admin/funnel").status_code == 401
    assert client.get("/api/admin/funnel", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_admin_funnel_counts_and_excludes_internal(client, settings_env, db):
    settings_env(ADMIN_FUNNEL_TOKEN="t0k3n-long-random")
    smoke = signup(client, email="smoke+1@plumbcompliance.com")["firm"]["id"]
    client.post("/api/auth/logout", headers={"X-Requested-With": "plumb"})
    for _ in range(4):
        _ev(db, "landing_view", visit="v1", ref="www.linkedin.com")
    _ev(db, "landing_view", visit="v2", ref="google.com")
    _ev(db, "scan_created", source="server")
    _ev(db, "scan_finished", source="server", props={"findings": 2})
    _ev(db, "report_viewed", visit="v1", src="email")
    _ev(db, "report_cta", visit="v1", props={"cta": "signup"})
    _ev(db, "text_checked", source="server")
    _ev(db, "paid", source="server", firm_id=smoke)  # internal: excluded
    # our own walk-through tab: its client events go too, once it signs up an internal firm
    _ev(db, "landing_view", visit="v9")
    _ev(db, "report_cta", visit="v9", props={"cta": "founding"})
    _ev(db, "signup_completed", visit="v9", props={"firm": str(smoke)})
    _ev(db, "checkout_started", visit="v2", props={"plan": "monthly"})
    db.add(CallRequest(name="Jane Owner", firm="Owner LLC", email="jane@example.com", created_at=utcnow()))
    db.add(CallRequest(name="TEST", firm=None, email="x@example.com", created_at=utcnow()))
    db.commit()

    r = client.get("/api/admin/funnel?days=7", headers={"Authorization": "Bearer t0k3n-long-random"})
    assert r.status_code == 200, r.text
    d = r.json()
    steps = {s["step"]: s for s in d["steps"]}
    assert steps["landing_view"]["events"] == 5 and steps["landing_view"]["unique_visits"] == 2
    assert steps["scan_created"]["from_previous"] == 0.2
    assert steps["paid"]["events"] == 0 and d["excluded_internal_firms"] == 1
    assert d["excluded_internal_visits"] == 1 and "signup_completed" not in d["totals"]
    assert steps["checkout_started"]["events"] == 1 and steps["account_created"]["events"] == 0
    assert d["call_requested"] == 1 and d["text_checked"] == 1 and d["scans_with_findings"] == 1
    assert d["top_referrers"][0] == {"host": "linkedin.com", "events": 4}
    assert d["report_cta"] == {"signup": 1}
    assert d["by_src"] == {"email": {"report_viewed": 1}}  # clicks from cold email links (src=email)
    assert sum(sum(v.values()) for v in d["by_day"].values()) == d["events"]
    # counts only: no emails or names anywhere in the response
    assert "@" not in r.text and "Jane" not in r.text


def test_activate_internal_firm_only(client, settings_env):
    settings_env(ADMIN_FUNNEL_TOKEN="t0k3n-long-random")
    auth = {"Authorization": "Bearer t0k3n-long-random", "X-Requested-With": "plumb"}
    signup(client, email="sample+walkthrough@plumbcompliance.com", firm_name="Sample Advisers LLC")
    client.post("/api/auth/logout", headers={"X-Requested-With": "plumb"})
    signup(client, email="owner@realfirm.example", firm_name="Real Firm LLC")
    client.post("/api/auth/logout", headers={"X-Requested-With": "plumb"})
    url = "/api/admin/internal-firm/activate"
    assert client.post(url, json={"email": "sample+walkthrough@plumbcompliance.com"},
                       headers={"X-Requested-With": "plumb"}).status_code == 401
    assert client.post(url, json={"email": "owner@realfirm.example"}, headers=auth).status_code == 403
    r = client.post(url, json={"email": "sample+walkthrough@plumbcompliance.com"}, headers=auth)
    assert r.status_code == 200 and r.json()["plan_status"] == "active"
    f = client.get("/api/admin/funnel", headers=auth).json()
    assert f["excluded_internal_firms"] == 1
