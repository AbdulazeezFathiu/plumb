import hashlib
import hmac
import json
import time

import pytest
import stripe
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.main import app
from app.models import BillingEvent, EvidenceEvent, Firm
from tests.conftest import signup

WHSEC = "whsec_test_secret"


def sign(payload: bytes, secret: str = WHSEC, ts: int | None = None) -> str:
    ts = ts or int(time.time())
    sig = hmac.new(secret.encode(), f"{ts}.".encode() + payload, hashlib.sha256).hexdigest()
    return f"t={ts},v1={sig}"


@pytest.fixture
def stripe_on(settings_env):
    return settings_env(STRIPE_SECRET_KEY="sk_test_x", STRIPE_WEBHOOK_SECRET=WHSEC,
                        STRIPE_PRICE_MONTHLY="price_monthly", STRIPE_PRICE_FOUNDING="price_founding")


def post_event(etype, obj, eid=None):
    body = json.dumps({"id": eid or f"evt_{time.time_ns()}", "type": etype, "data": {"object": obj}}).encode()
    with TestClient(app) as c:
        return c.post("/api/stripe/webhook", content=body, headers={"stripe-signature": sign(body)})


def test_pricing_public(client):
    p = client.get("/api/pricing").json()
    assert p == {"monthly_usd": 249, "founding_usd_per_year": 1990, "founding_remaining": 20, "founding_total": 20,
                 "guarantee_days": 30, "founding_closes": "2026-11-30", "founding_open": p["founding_open"]}


def test_founding_closes_after_deadline(client, settings_env):
    s = settings_env(FOUNDING_CLOSES="2020-01-31")
    assert s.founding_open is False
    p = client.get("/api/pricing").json()
    assert p["founding_open"] is False and p["founding_remaining"] == 0
    s = settings_env(STRIPE_SECRET_KEY="sk_test_x", STRIPE_PRICE_MONTHLY="price_m", STRIPE_PRICE_FOUNDING="price_f")
    signup(client)
    r = client.post("/api/billing/checkout", json={"plan": "founding"})
    assert r.status_code == 409 and r.json()["detail"] == "founding pricing has closed"
    assert settings_env(FOUNDING_CLOSES="2999-12-31").founding_open is True
    assert settings_env(FOUNDING_CLOSES="").founding_open is True


def test_billing_not_configured(client):
    signup(client)
    r = client.post("/api/billing/checkout", json={"plan": "monthly"})
    assert r.status_code == 503 and r.json() == {"detail": "billing not configured"}
    assert client.post("/api/billing/portal").status_code == 503
    assert TestClient(app).post("/api/stripe/webhook", content=b"{}").status_code == 503


def test_webhook_rejects_bad_signatures(client, stripe_on):
    body = json.dumps({"id": "evt_1", "type": "checkout.session.completed", "data": {"object": {}}}).encode()
    c = TestClient(app)
    assert c.post("/api/stripe/webhook", content=body).status_code == 400
    assert c.post("/api/stripe/webhook", content=body, headers={"stripe-signature": "t=1,v1=deadbeef"}).status_code == 400
    assert c.post("/api/stripe/webhook", content=body, headers={"stripe-signature": sign(body, "whsec_wrong")}).status_code == 400
    old = sign(body, ts=int(time.time()) - 3600)  # outside Stripe's 5-minute tolerance
    assert c.post("/api/stripe/webhook", content=body, headers={"stripe-signature": old}).status_code == 400
    tampered = body.replace(b"evt_1", b"evt_2")
    assert c.post("/api/stripe/webhook", content=tampered, headers={"stripe-signature": sign(body)}).status_code == 400


def test_checkout_creates_session(client, stripe_on, monkeypatch):
    me = signup(client)
    captured = {}

    def fake_create(**kw):
        captured.update(kw)
        return {"id": "cs_test_1", "url": "https://checkout.stripe.com/c/pay/cs_test_1"}

    monkeypatch.setattr(stripe.checkout.Session, "create", fake_create)
    r = client.post("/api/billing/checkout", json={"plan": "founding"})
    assert r.status_code == 200 and r.json()["url"].startswith("https://checkout.stripe.com/")
    assert captured["mode"] == "subscription"
    assert captured["line_items"] == [{"price": "price_founding", "quantity": 1}]
    assert captured["client_reference_id"] == str(me["firm"]["id"])
    assert captured["subscription_data"]["metadata"] == {"firm_id": str(me["firm"]["id"]), "plan": "founding"}
    assert captured["customer_email"] == "cco@example.com"
    assert client.post("/api/billing/checkout", json={"plan": "weekly"}).status_code == 422


def test_full_lifecycle(client, stripe_on, db):
    me = signup(client)
    fid = me["firm"]["id"]
    assert client.post("/api/vendors", json={"name": "V"}).status_code == 402
    chain_before = client.get("/api/evidence/verify").json()["length"]

    r = post_event("checkout.session.completed", {
        "object": "checkout.session", "id": "cs_1", "client_reference_id": str(fid), "customer": "cus_1",
        "subscription": "sub_1", "payment_status": "paid", "metadata": {"firm_id": str(fid), "plan": "monthly"}})
    assert r.status_code == 200
    me2 = client.get("/api/auth/me").json()
    assert me2["plan"] == "monthly" and me2["plan_status"] == "active" and me2["can_write"]
    assert client.post("/api/vendors", json={"name": "V"}).status_code == 201

    end = int(time.time()) + 30 * 86400
    post_event("customer.subscription.updated", {
        "object": "subscription", "id": "sub_1", "customer": "cus_1", "status": "active", "metadata": {},
        "items": {"data": [{"price": {"id": "price_monthly"}, "current_period_end": end}]}})
    me3 = client.get("/api/auth/me").json()
    assert me3["current_period_end"] is not None and me3["plan"] == "monthly"

    # Full refund (30-day guarantee) switches access off, and a later update cannot re-enable it.
    post_event("charge.refunded", {"object": "charge", "id": "ch_1", "customer": "cus_1", "refunded": True,
                                   "amount_refunded": 24900})
    assert client.get("/api/auth/me").json()["plan_status"] == "refunded"
    assert client.post("/api/vendors", json={"name": "V2"}).status_code == 402
    post_event("customer.subscription.updated", {"object": "subscription", "id": "sub_1", "customer": "cus_1",
                                                 "status": "active", "items": {"data": []}})
    assert client.get("/api/auth/me").json()["plan_status"] == "refunded"
    # Reads + export still work
    assert client.get("/api/vendors").status_code == 200 and client.get("/api/export").status_code == 200

    # Billing history is recorded outside the evidence chain
    types = db.execute(select(BillingEvent.type).where(BillingEvent.firm_id == fid)).scalars().all()
    assert {"checkout.session.completed", "customer.subscription.updated", "charge.refunded"} <= set(types)
    kinds = db.execute(select(EvidenceEvent.kind).where(EvidenceEvent.firm_id == fid)).scalars().all()
    assert not any("checkout" in k or "charge" in k or "subscription" in k for k in kinds)
    assert client.get("/api/evidence/verify").json()["length"] == chain_before + 1  # just vendor.created


def test_subscription_deleted_cancels(client, stripe_on):
    me = signup(client)
    fid = me["firm"]["id"]
    post_event("customer.subscription.updated", {
        "object": "subscription", "id": "sub_9", "customer": "cus_9", "status": "active",
        "metadata": {"firm_id": str(fid), "plan": "founding"},
        "items": {"data": [{"price": {"id": "price_founding"}}]}})
    assert client.get("/api/auth/me").json()["plan"] == "founding"
    post_event("customer.subscription.deleted", {"object": "subscription", "id": "sub_9", "customer": "cus_9",
                                                 "status": "canceled", "items": {"data": []}})
    me2 = client.get("/api/auth/me").json()
    assert me2["plan_status"] == "canceled" and me2["can_write"] is False


def test_duplicate_events_processed_once(client, stripe_on, db):
    me = signup(client)
    obj = {"object": "charge", "id": "ch_x", "customer": None, "refunded": False,
           "metadata": {"firm_id": str(me["firm"]["id"])}}
    post_event("charge.refunded", obj, eid="evt_dup")
    r = post_event("charge.refunded", obj, eid="evt_dup")
    assert r.json().get("duplicate") is True
    n = db.execute(select(func.count()).select_from(BillingEvent).where(BillingEvent.stripe_event_id == "evt_dup")).scalar_one()
    assert n == 1


def test_founding_places_limit(client, stripe_on, settings_env, db, monkeypatch):
    settings_env(FOUNDING_SEATS_LIMIT=1)
    monkeypatch.setattr(stripe.checkout.Session, "create", lambda **kw: {"id": "cs", "url": "https://x"})
    signup(client)
    db.add(Firm(name="Earlier founder", plan="founding", plan_status="active"))
    db.commit()
    assert client.get("/api/pricing").json()["founding_remaining"] == 0
    r = client.post("/api/billing/checkout", json={"plan": "founding"})
    assert r.status_code == 409 and r.json()["detail"] == "founding places are taken"
    assert client.post("/api/billing/checkout", json={"plan": "monthly"}).status_code == 200


def test_checkout_refused_when_already_active(client, stripe_on):
    from tests.conftest import activate

    me = signup(client)
    activate(me["firm"]["id"])
    assert client.post("/api/billing/checkout", json={"plan": "monthly"}).status_code == 409


def test_portal_needs_customer(client, stripe_on, monkeypatch, db):
    me = signup(client)
    assert client.post("/api/billing/portal").status_code == 409
    f = db.get(Firm, me["firm"]["id"])
    f.stripe_customer_id = "cus_1"
    db.commit()
    monkeypatch.setattr(stripe.billing_portal.Session, "create", lambda **kw: {"url": "https://billing.stripe.com/p"})
    assert client.post("/api/billing/portal").json() == {"url": "https://billing.stripe.com/p"}


def test_late_incomplete_subscription_event_does_not_lock_out_paid_firm(client, stripe_on):
    """Stripe does not guarantee event order: Checkout's subscription.created(status=incomplete) can be
    delivered (or retried) after checkout.session.completed and subscription.updated(active)."""
    me = signup(client)
    fid = me["firm"]["id"]
    sub = {"object": "subscription", "id": "sub_late", "customer": "cus_late",
           "metadata": {"firm_id": str(fid), "plan": "founding"},
           "items": {"data": [{"price": {"id": "price_founding"}, "current_period_end": int(time.time()) + 365 * 86400}]}}
    post_event("checkout.session.completed", {
        "object": "checkout.session", "id": "cs_late", "client_reference_id": str(fid), "customer": "cus_late",
        "subscription": "sub_late", "payment_status": "paid", "metadata": {"firm_id": str(fid), "plan": "founding"}})
    post_event("customer.subscription.updated", {**sub, "status": "active"})
    post_event("customer.subscription.created", {**sub, "status": "incomplete"})  # arrives last
    me2 = client.get("/api/auth/me").json()
    assert me2["plan"] == "founding" and me2["plan_status"] == "active" and me2["can_write"]

    # A firm that has heard nothing yet still records incomplete when that genuinely comes first.
    with TestClient(app, headers={"X-Requested-With": "plumb"}) as other:
        me3 = signup(other, email="second@example.com", firm_name="Second Advisers")
        post_event("customer.subscription.created", {**sub, "id": "sub_new", "customer": "cus_new", "status": "incomplete",
                                                     "metadata": {"firm_id": str(me3["firm"]["id"]), "plan": "monthly"}})
        assert other.get("/api/auth/me").json()["plan_status"] == "incomplete"


# --- monthly -> founding upgrade (start monthly, keep founding pricing within 60 days) ------

def _monthly_firm(client):
    me = signup(client)
    fid = me["firm"]["id"]
    post_event("checkout.session.completed", {
        "object": "checkout.session", "id": f"cs_{fid}", "client_reference_id": str(fid), "customer": f"cus_{fid}",
        "subscription": f"sub_{fid}", "payment_status": "paid", "metadata": {"firm_id": str(fid), "plan": "monthly"}})
    return fid


def test_upgrade_to_founding_within_window(client, stripe_on, monkeypatch):
    fid = _monthly_firm(client)
    st = client.get("/api/billing/upgrade-founding").json()
    assert st["eligible"] is True and st["deadline"]
    calls = {}
    monkeypatch.setattr(stripe.Subscription, "retrieve", lambda sid, **kw: {"items": {"data": [{"id": "si_1"}]}})

    def fake_modify(sid, **kw):
        calls.update(sid=sid, **kw)
        return {"id": sid}

    monkeypatch.setattr(stripe.Subscription, "modify", fake_modify)
    r = client.post("/api/billing/upgrade-founding")
    assert r.status_code == 200, r.text
    assert calls["sid"] == f"sub_{fid}" and calls["items"] == [{"id": "si_1", "price": "price_founding"}]
    assert calls["proration_behavior"] == "always_invoice"
    # Stripe then reports the new price and the firm becomes founding.
    post_event("customer.subscription.updated", {
        "object": "subscription", "id": f"sub_{fid}", "customer": f"cus_{fid}", "status": "active", "metadata": {},
        "items": {"data": [{"price": {"id": "price_founding"}, "current_period_end": int(time.time()) + 365 * 86400}]}})
    assert client.get("/api/auth/me").json()["plan"] == "founding"


def test_upgrade_allowed_after_close_if_monthly_started_before(client, stripe_on, settings_env, db):
    from datetime import datetime, timedelta, timezone
    from app.routers.billing import upgrade_eligibility

    s = settings_env(FOUNDING_CLOSES="2026-11-30")
    closes = s.founding_closes_at
    fid = _monthly_firm(client)
    ev = db.execute(select(BillingEvent).where(BillingEvent.firm_id == fid,
                                               BillingEvent.type == "checkout.session.completed")).scalars().first()
    ev.created_at = closes - timedelta(days=10)
    db.commit()
    firm = db.get(Firm, fid)
    db.refresh(firm)
    assert upgrade_eligibility(db, firm, now=closes + timedelta(days=5))["eligible"] is True
    # ... but not after the 60 days
    late = upgrade_eligibility(db, firm, now=closes + timedelta(days=51))
    assert late["eligible"] is False and "60-day" in late["reason"]
    # Starting monthly after the close does not qualify
    ev.created_at = closes + timedelta(days=1)
    db.commit()
    assert upgrade_eligibility(db, firm, now=closes + timedelta(days=2))["eligible"] is False
    # New founding checkouts stay closed after the deadline
    assert not settings_env(FOUNDING_CLOSES="2020-01-31").founding_open


def test_upgrade_refused_without_monthly_plan(client, stripe_on):
    signup(client)
    assert client.get("/api/billing/upgrade-founding").json()["eligible"] is False
    assert client.post("/api/billing/upgrade-founding").status_code == 409


def test_upgrade_refused_when_places_taken(client, stripe_on, settings_env):
    _monthly_firm(client)
    settings_env(FOUNDING_SEATS_LIMIT=0)
    st = client.get("/api/billing/upgrade-founding").json()
    assert st["eligible"] is False and "taken" in st["reason"]
