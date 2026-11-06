from app import mail
from app.routers import auth as auth_router
from tests.conftest import signup


def test_signup_creates_unpaid_firm_and_session(client):
    me = signup(client)
    assert me["user"]["email"] == "cco@example.com"
    assert me["plan"] == "none" and me["plan_status"] is None and me["can_write"] is False
    assert "current_period_end" in me
    assert "plumb_session" in client.cookies
    r = client.get("/api/auth/me")
    assert r.status_code == 200 and r.json()["firm"]["name"] == "Acme Advisers LLC"


def test_session_cookie_flags(client):
    r = client.post("/api/auth/signup", json={"email": "a@b.com", "password": "x" * 12, "firm_name": "F"})
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie
    assert "secure" not in cookie  # not production


def test_duplicate_email_case_insensitive(client):
    signup(client, email="Owner@Example.com")
    r = client.post("/api/auth/signup", json={"email": "owner@example.com", "password": "x" * 12, "firm_name": "F"})
    assert r.status_code == 409


def test_short_password_rejected_with_string_detail(client):
    r = client.post("/api/auth/signup", json={"email": "a@b.com", "password": "short", "firm_name": "F"})
    assert r.status_code == 422 and isinstance(r.json()["detail"], str)


def test_login_logout(client):
    signup(client)
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401
    assert client.post("/api/auth/login", json={"email": "cco@example.com", "password": "wrong password"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "whatever1234"}).status_code == 401
    r = client.post("/api/auth/login", json={"email": "CCO@example.com", "password": "correct horse battery"})
    assert r.status_code == 200
    assert client.get("/api/auth/me").status_code == 200


def test_login_lockout_after_failures(client):
    signup(client)
    client.post("/api/auth/logout")
    for _ in range(10):
        client.post("/api/auth/login", json={"email": "cco@example.com", "password": "wrong password"})
    r = client.post("/api/auth/login", json={"email": "cco@example.com", "password": "correct horse battery"})
    assert r.status_code == 429


def test_forgot_and_reset(client, monkeypatch):
    sent = []
    monkeypatch.setattr(auth_router, "send_mail", lambda to, subj, text, **kw: sent.append((to, text)) or True)
    signup(client)
    assert client.post("/api/auth/forgot", json={"email": "unknown@example.com"}).json() == {"ok": True}
    assert sent == []
    assert client.post("/api/auth/forgot", json={"email": "cco@example.com"}).json() == {"ok": True}
    assert len(sent) == 1
    token = sent[0][1].split("token=")[1].split()[0]
    assert client.post("/api/auth/reset", json={"token": "bogus-token-xyz", "password": "new password 123"}).status_code == 400
    r = client.post("/api/auth/reset", json={"token": token, "password": "new password 123"})
    assert r.status_code == 200
    # all sessions revoked; token single-use
    assert client.get("/api/auth/me").status_code == 401
    assert client.post("/api/auth/reset", json={"token": token, "password": "another pass 123"}).status_code == 400
    assert client.post("/api/auth/login", json={"email": "cco@example.com", "password": "new password 123"}).status_code == 200


def test_mail_logs_without_key(caplog):
    with caplog.at_level("INFO"):
        assert mail.send_mail("x@y.com", "Hi", "Body") is False
    assert "x@y.com" in caplog.text


def test_signup_with_crd_prefills_website(client, db):
    from app.models import RosterFirm

    db.add(RosterFirm(crd="123456", name="ACME ADVISERS LLC", name_lower="acme advisers llc",
                      website="HTTPS://ACME.EXAMPLE"))
    db.commit()
    r = client.post("/api/auth/signup", json={"email": "a@b.com", "password": "x" * 12, "firm_name": "Acme",
                                              "crd": "123456"})
    assert r.status_code == 201
    assert r.json()["firm"]["crd"] == "123456" and r.json()["firm"]["website"] == "https://acme.example"
