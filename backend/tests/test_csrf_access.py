from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import activate, signup


def test_mutations_require_csrf_header(client):
    signup(client)
    bare = TestClient(app)
    bare.cookies = client.cookies
    r = bare.post("/api/reviews", json={"title": "x", "content_text": "hello"})
    assert r.status_code == 403 and "X-Requested-With" in r.json()["detail"]
    assert bare.patch("/api/firm", json={"name": "y"}).status_code == 403
    assert bare.post("/api/auth/logout").status_code == 403
    r = bare.post("/api/auth/login", json={"email": "cco@example.com", "password": "correct horse battery"})
    assert r.status_code == 403
    # Reads do not need it
    assert bare.get("/api/reviews").status_code == 200
    # Webhook is exempt (fails later for a different reason)
    assert bare.post("/api/stripe/webhook", content=b"{}").status_code == 503


def test_unauthenticated_is_401(client):
    assert client.get("/api/firm").status_code == 401
    assert client.get("/api/export").status_code == 401


def test_unpaid_firm_gets_402_on_writes_but_can_read_and_export(client):
    signup(client)
    assert client.post("/api/reviews", json={"title": "Ad", "content_text": "hi"}).status_code == 402
    assert client.post("/api/promoters", json={"name": "P", "kind": "testimonial"}).status_code == 402
    assert client.post("/api/vendors", json={"name": "V"}).status_code == 402
    assert client.patch("/api/firm", json={"files_13f": True}).status_code == 402
    assert client.post("/api/calendar/regenerate").status_code == 402
    for path in ("/api/firm", "/api/reviews", "/api/promoters", "/api/vendors", "/api/calendar",
                 "/api/evidence", "/api/evidence/verify", "/api/export"):
        assert client.get(path).status_code == 200, path


def test_plan_status_gate(client):
    me = signup(client)
    fid = me["firm"]["id"]
    for status, code in (("active", 201), ("trialing", 201), ("past_due", 402), ("canceled", 402),
                         ("refunded", 402), ("incomplete", 402)):
        activate(fid, status=status)
        r = client.post("/api/vendors", json={"name": f"V-{status}"})
        assert r.status_code == code, status
    activate(fid, plan="none", status="active")
    assert client.post("/api/vendors", json={"name": "V"}).status_code == 402


def test_me_reports_can_write(client):
    me = signup(client)
    activate(me["firm"]["id"], plan="founding")
    me2 = client.get("/api/auth/me").json()
    assert me2["can_write"] is True and me2["plan"] == "founding" and me2["plan_status"] == "active"


def test_firms_are_isolated(client):
    me = signup(client)
    activate(me["firm"]["id"])
    rid = client.post("/api/reviews", json={"title": "Ad", "content_text": "hello"}).json()["id"]
    other = TestClient(app, headers={"X-Requested-With": "plumb"})
    me2 = signup(other, email="other@example.com")
    activate(me2["firm"]["id"])
    assert other.get(f"/api/reviews/{rid}").status_code == 404
    assert other.post(f"/api/reviews/{rid}/decision", json={"decision": "approved"}).status_code == 404
    assert other.get("/api/reviews").json() == []


def test_docs_hidden_in_production(settings_env):
    from app.main import create_app

    settings_env(ENV="production")
    prod = create_app()
    with TestClient(prod) as c:
        assert c.get("/docs").status_code == 404
        assert c.get("/openapi.json").status_code == 404
