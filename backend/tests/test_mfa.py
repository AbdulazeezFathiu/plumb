"""Two-step sign-in: enrolment, login, recovery codes, rate limits, firm requirement, chain events."""
import time

from sqlalchemy import select

from app import mfa
from app.models import EvidenceEvent, MfaRecoveryCode, User
from tests.conftest import activate, signup

PW = "correct horse battery"


def code_for(secret, offset=0):
    return mfa.totp_at(secret, mfa.current_step() + offset)


def enroll(client):
    r = client.post("/api/auth/mfa/setup")
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["otpauth_uri"].startswith("otpauth://totp/Plumb:") and "secret=" + d["secret"] in d["otpauth_uri"]
    assert d["qr_svg"].lstrip().startswith("<svg")
    r = client.post("/api/auth/mfa/enable", json={"code": code_for(d["secret"])})
    assert r.status_code == 200, r.text
    codes = r.json()["recovery_codes"]
    assert len(codes) == 10 and len(set(codes)) == 10
    return d["secret"], codes


def kinds(db):
    return [e.kind for e in db.execute(select(EvidenceEvent).order_by(EvidenceEvent.id)).scalars()]


def test_totp_matches_rfc6238_vector():
    # RFC 6238 appendix B, SHA1, T=59s -> 94287082 (8 digits); the 6-digit code is its last 6.
    secret = __import__("base64").b32encode(b"12345678901234567890").decode()
    assert mfa.totp_at(secret, 59 // 30) == "287082"
    assert mfa.totp_at(secret, 1111111109 // 30) == "081804"


def test_secret_encrypted_at_rest_and_codes_hashed(client, db):
    signup(client)
    secret, codes = enroll(client)
    u = db.execute(select(User)).scalar_one()
    assert secret not in (u.mfa_secret or "") and u.mfa_secret.startswith("v1:")
    assert mfa.decrypt_secret(u.mfa_secret) == secret
    stored = db.execute(select(MfaRecoveryCode.code_hash)).scalars().all()
    assert len(stored) == 10 and not set(codes) & set(stored)


def test_enable_needs_a_correct_code_and_is_recorded(client, db):
    signup(client)
    client.post("/api/auth/mfa/setup")
    assert client.post("/api/auth/mfa/enable", json={"code": "000000"}).status_code == 400
    assert client.get("/api/auth/mfa").json()["enabled"] is False
    enroll(client)
    st = client.get("/api/auth/mfa").json()
    assert st["enabled"] is True and st["recovery_codes_remaining"] == 10
    assert client.get("/api/auth/me").json()["user"]["mfa_enabled"] is True
    assert "user.mfa_enabled" in kinds(db)
    assert client.post("/api/auth/mfa/setup").status_code == 409
    assert client.get("/api/evidence/verify").json()["ok"] is True


def test_login_requires_code_then_recovery_code_once(client, db):
    signup(client)
    secret, codes = enroll(client)
    client.post("/api/auth/logout")
    r = client.post("/api/auth/login", json={"email": "cco@example.com", "password": PW})
    assert r.status_code == 200 and r.json() == {"mfa_required": True}
    assert client.get("/api/auth/me").status_code == 401  # no session yet
    assert client.post("/api/auth/login/mfa", json={"code": "123456"}).status_code == 401
    # The code used at enrolment is spent; the next step's code works (drift window).
    r = client.post("/api/auth/login/mfa", json={"code": code_for(secret, 1)})
    assert r.status_code == 200 and r.json()["user"]["email"] == "cco@example.com"
    assert client.get("/api/auth/me").status_code == 200
    # Replay of the same code is refused.
    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"email": "cco@example.com", "password": PW})
    assert client.post("/api/auth/login/mfa", json={"code": code_for(secret, 1)}).status_code == 401
    # A recovery code works once, in any case and spacing.
    r = client.post("/api/auth/login/mfa", json={"code": codes[0].upper().replace("-", " ")})
    assert r.status_code == 200
    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"email": "cco@example.com", "password": PW})
    assert client.post("/api/auth/login/mfa", json={"code": codes[0]}).status_code == 401
    assert "user.mfa_recovery_code_used" in kinds(db)


def test_second_step_without_password_step_is_refused(client):
    signup(client)
    secret, _ = enroll(client)
    client.post("/api/auth/logout")
    client.cookies.clear()
    r = client.post("/api/auth/login/mfa", json={"code": code_for(secret, 1)})
    assert r.status_code == 400
    # A forged challenge for the user is refused too.
    client.cookies.set(mfa.CHALLENGE_COOKIE, f"1.{int(time.time()) + 200}.abc.{'0' * 64}", path="/api/auth")
    assert client.post("/api/auth/login/mfa", json={"code": code_for(secret, 1)}).status_code == 400


def test_code_attempts_are_rate_limited(client):
    signup(client)
    secret, _ = enroll(client)
    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"email": "cco@example.com", "password": PW})
    for _ in range(5):
        assert client.post("/api/auth/login/mfa", json={"code": "000000"}).status_code == 401
    r = client.post("/api/auth/login/mfa", json={"code": code_for(secret, 1)})
    assert r.status_code == 429  # even the right code waits out the window


def test_disable_needs_code_and_is_recorded(client, db):
    signup(client)
    secret, codes = enroll(client)
    assert client.post("/api/auth/mfa/disable", json={"code": "000000"}).status_code == 400
    assert client.post("/api/auth/mfa/disable", json={"code": codes[3]}).status_code == 200
    assert client.get("/api/auth/mfa").json()["enabled"] is False
    assert db.execute(select(MfaRecoveryCode)).first() is None
    assert "user.mfa_disabled" in kinds(db)
    client.post("/api/auth/logout")
    r = client.post("/api/auth/login", json={"email": "cco@example.com", "password": PW})
    assert r.status_code == 200 and "firm" in r.json()


def test_regenerate_recovery_codes(client):
    signup(client)
    secret, codes = enroll(client)
    r = client.post("/api/auth/mfa/recovery-codes", json={"code": codes[0]})
    assert r.status_code == 200
    new = r.json()["recovery_codes"]
    assert len(new) == 10 and not set(new) & set(codes)
    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"email": "cco@example.com", "password": PW})
    assert client.post("/api/auth/login/mfa", json={"code": codes[1]}).status_code == 401
    assert client.post("/api/auth/login/mfa", json={"code": new[1]}).status_code == 200


def test_require_mfa_owner_setting_gates_other_users(client, db):
    me = signup(client)
    activate(me["firm"]["id"])
    # The owner must have it on first.
    r = client.patch("/api/firm/security", json={"require_mfa": True})
    assert r.status_code == 409
    secret, _ = enroll(client)
    r = client.patch("/api/firm/security", json={"require_mfa": True})
    assert r.status_code == 200 and r.json()["require_mfa"] is True
    assert "firm.security_updated" in kinds(db)
    # Invite a member; once they accept, they must enrol before anything else.
    inv = client.post("/api/team/invites", json={"email": "member@example.com", "role": "member"})
    assert inv.status_code in (200, 201), inv.text
    token = _invite_token(client, db, inv)
    client.post("/api/auth/logout")
    client.cookies.clear()
    r = client.post(f"/api/invites/{token}/accept", json={"password": "another long password"})
    assert r.status_code in (200, 201), r.text
    me2 = client.get("/api/auth/me").json()
    assert me2["mfa_enrollment_required"] is True
    blocked = client.get("/api/reviews")
    assert blocked.status_code == 403 and "two-step sign-in" in blocked.json()["detail"]
    assert client.post("/api/auth/mfa/disable", json={"code": "000000"}).status_code == 409  # not on, nothing to do
    s2, _ = enroll(client)
    assert client.get("/api/reviews").status_code == 200
    assert client.get("/api/auth/me").json()["mfa_enrollment_required"] is False
    # While required, turning it off is refused.
    assert client.post("/api/auth/mfa/disable", json={"code": code_for(s2, 1)}).status_code == 409
    # Only the owner may change the setting.
    assert client.patch("/api/firm/security", json={"require_mfa": False}).status_code == 403


def _invite_token(client, db, inv_response):
    import re

    return re.search(r"token=([^&]+)", inv_response.json()["link"]).group(1)
