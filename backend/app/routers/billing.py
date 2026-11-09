"""Stripe billing: checkout, customer portal, webhook. Billing history goes to billing_events,
never into the compliance evidence chain."""
import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Literal

import stripe
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DBSession

from .. import funnel
from ..config import get_settings
from ..db import get_db
from ..deps import Ctx, current_ctx, has_write_access
from ..models import BillingEvent, Firm, StripeEvent
from .public import founding_taken

log = logging.getLogger("plumb.billing")
router = APIRouter(prefix="/api", tags=["billing"])


class CheckoutIn(BaseModel):
    plan: Literal["monthly", "founding"]


def _require_stripe():
    s = get_settings()
    if not s.stripe_configured:
        raise HTTPException(503, "billing not configured")
    return s


@router.post("/billing/checkout")
def checkout(body: CheckoutIn, ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    s = _require_stripe()
    firm = ctx.firm
    if has_write_access(firm):
        raise HTTPException(409, "this firm already has an active plan; manage it in the billing portal")
    if body.plan == "founding" and firm.plan != "founding" and founding_taken(db) >= s.FOUNDING_SEATS_LIMIT:
        raise HTTPException(409, "founding places are taken")
    if body.plan == "founding" and firm.plan != "founding" and not s.founding_open:
        raise HTTPException(409, "founding pricing has closed")
    price = s.STRIPE_PRICE_MONTHLY if body.plan == "monthly" else s.STRIPE_PRICE_FOUNDING
    base = s.APP_BASE_URL.rstrip("/")
    params = dict(
        mode="subscription",
        line_items=[{"price": price, "quantity": 1}],
        success_url=f"{base}/app?checkout=success&session_id={{CHECKOUT_SESSION_ID}}",
        cancel_url=f"{base}/app/billing?checkout=cancel",
        client_reference_id=str(firm.id),
        metadata={"firm_id": str(firm.id), "plan": body.plan},
        subscription_data={"metadata": {"firm_id": str(firm.id), "plan": body.plan}},
        # the Stripe account's public name is the parent company, so say so where the buyer pays
        custom_text={"submit": {"message": "Plumb is a product of The Meridian Intelligence, the name on this page "
                                           "and on your card statement (PLUMBCOMPLIANCE.COM). 30-day money back."}},
    )
    if firm.stripe_customer_id:
        params["customer"] = firm.stripe_customer_id
    else:
        params["customer_email"] = ctx.user.email
    try:
        session = stripe.checkout.Session.create(api_key=s.STRIPE_SECRET_KEY, **params)
    except stripe.StripeError as e:
        log.error("checkout create failed: %s", e)
        raise HTTPException(502, "could not start checkout, please try again")
    db.add(BillingEvent(firm_id=firm.id, type="checkout.started",
                        detail={"plan": body.plan, "session_id": session["id"], "by": ctx.user.email}))
    funnel.record(db, "checkout_created", firm_id=firm.id, props={"plan": body.plan})
    db.commit()
    return {"url": session["url"]}


# --- monthly -> founding upgrade ------------------------------------------------------------

UPGRADE_WINDOW_DAYS = 60


def monthly_started_at(db: DBSession, firm: Firm) -> datetime | None:
    """When the firm's monthly plan was first paid (the first completed monthly checkout)."""
    rows = db.execute(
        select(BillingEvent).where(BillingEvent.firm_id == firm.id, BillingEvent.type == "checkout.session.completed")
        .order_by(BillingEvent.created_at)
    ).scalars().all()
    for r in rows:
        if (r.detail or {}).get("plan") == "monthly":
            t = r.created_at
            return t if t.tzinfo else t.replace(tzinfo=timezone.utc)
    return None


def upgrade_eligibility(db: DBSession, firm: Firm, now: datetime | None = None) -> dict:
    """A monthly subscriber may move to founding annual within 60 days of starting monthly, even
    after founding pricing has closed to new firms, provided the monthly plan started before it
    closed and a founding place is still free."""
    s = get_settings()
    now = now or datetime.now(timezone.utc)
    out: dict = {"eligible": False, "reason": None, "deadline": None}
    if firm.plan != "monthly" or firm.plan_status not in ("active", "trialing"):
        out["reason"] = "only an active monthly plan can be upgraded"
        return out
    if not firm.stripe_subscription_id:
        out["reason"] = "no subscription on file"
        return out
    started = monthly_started_at(db, firm)
    if started is None:
        out["reason"] = "no record of when the monthly plan started"
        return out
    deadline = started + timedelta(days=UPGRADE_WINDOW_DAYS)
    out["deadline"] = deadline.isoformat()
    closes = s.founding_closes_at
    if closes is not None and started >= closes:
        out["reason"] = "the monthly plan started after founding pricing closed"
        return out
    if now > deadline:
        out["reason"] = f"the {UPGRADE_WINDOW_DAYS}-day upgrade window has passed"
        return out
    if founding_taken(db) >= s.FOUNDING_SEATS_LIMIT:
        out["reason"] = "founding places are taken"
        return out
    out["eligible"] = True
    return out


@router.get("/billing/upgrade-founding")
def upgrade_status(ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    return upgrade_eligibility(db, ctx.firm)


@router.post("/billing/upgrade-founding")
def upgrade_founding(ctx: Ctx = Depends(current_ctx), db: DBSession = Depends(get_db)):
    """Switch the monthly subscription to the founding annual price. Stripe charges the year now,
    less a credit for the unused part of the current month (proration), and the webhook moves the
    firm to plan "founding"."""
    s = _require_stripe()
    if ctx.role != "owner":
        raise HTTPException(403, "only the account owner can change the plan")
    firm = ctx.firm
    el = upgrade_eligibility(db, firm)
    if not el["eligible"]:
        raise HTTPException(409, el["reason"] or "not eligible")
    try:
        sub = stripe.Subscription.retrieve(firm.stripe_subscription_id, api_key=s.STRIPE_SECRET_KEY)
        item = sub["items"]["data"][0]
        stripe.Subscription.modify(
            firm.stripe_subscription_id, api_key=s.STRIPE_SECRET_KEY,
            items=[{"id": item["id"], "price": s.STRIPE_PRICE_FOUNDING}],
            proration_behavior="always_invoice",
            metadata={"firm_id": str(firm.id), "plan": "founding", "upgraded_from": "monthly"},
        )
    except stripe.StripeError as e:
        log.error("founding upgrade failed: %s", e)
        raise HTTPException(502, "could not change the plan, please try again")
    db.add(BillingEvent(firm_id=firm.id, type="upgrade.founding", detail={"by": ctx.user.email, "deadline": el["deadline"]}))
    funnel.record(db, "checkout_created", firm_id=firm.id, props={"plan": "founding", "from": "upgrade"})
    db.commit()
    return {"ok": True}


@router.post("/billing/portal")
def portal(ctx: Ctx = Depends(current_ctx)):
    s = _require_stripe()
    if not ctx.firm.stripe_customer_id:
        raise HTTPException(409, "no billing account yet; choose a plan first")
    try:
        session = stripe.billing_portal.Session.create(
            api_key=s.STRIPE_SECRET_KEY, customer=ctx.firm.stripe_customer_id,
            return_url=f"{s.APP_BASE_URL.rstrip('/')}/app/billing",
        )
    except stripe.StripeError as e:
        log.error("portal create failed: %s", e)
        raise HTTPException(502, "could not open the billing portal, please try again")
    return {"url": session["url"]}


# --- webhook -------------------------------------------------------------------------------


def _ts(v) -> datetime | None:
    return datetime.fromtimestamp(int(v), tz=timezone.utc) if v else None


def _find_firm(db: DBSession, obj: dict) -> Firm | None:
    meta = obj.get("metadata") or {}
    firm_id = meta.get("firm_id") or obj.get("client_reference_id")
    if firm_id and str(firm_id).isdigit():
        firm = db.get(Firm, int(firm_id))
        if firm:
            return firm
    conds = []
    if obj.get("object") == "subscription" and obj.get("id"):
        conds.append(Firm.stripe_subscription_id == obj["id"])
    if obj.get("subscription"):
        conds.append(Firm.stripe_subscription_id == obj["subscription"])
    if obj.get("customer"):
        conds.append(Firm.stripe_customer_id == obj["customer"])
    if not conds:
        return None
    return db.execute(select(Firm).where(or_(*conds))).scalars().first()


def _plan_from_subscription(sub: dict) -> str | None:
    s = get_settings()
    for item in (sub.get("items") or {}).get("data", []):
        price_id = (item.get("price") or {}).get("id")
        if price_id == s.STRIPE_PRICE_MONTHLY:
            return "monthly"
        if price_id == s.STRIPE_PRICE_FOUNDING:
            return "founding"
    plan = (sub.get("metadata") or {}).get("plan")
    return plan if plan in ("monthly", "founding") else None


def _period_end(sub: dict) -> datetime | None:
    if sub.get("current_period_end"):
        return _ts(sub["current_period_end"])
    ends = [i.get("current_period_end") for i in (sub.get("items") or {}).get("data", []) if i.get("current_period_end")]
    return _ts(max(ends)) if ends else None


def handle_event(db: DBSession, event: dict) -> None:
    etype = event.get("type", "")
    obj = (event.get("data") or {}).get("object") or {}
    firm = _find_firm(db, obj)
    detail: dict = {"object_id": obj.get("id")}

    if firm is None:
        log.warning("stripe event %s (%s) matched no firm", event.get("id"), etype)
    elif etype == "checkout.session.completed":
        plan = (obj.get("metadata") or {}).get("plan")
        if obj.get("customer"):
            firm.stripe_customer_id = obj["customer"]
        if obj.get("subscription"):
            firm.stripe_subscription_id = obj["subscription"]
        if plan in ("monthly", "founding"):
            firm.plan = plan
        if obj.get("payment_status") in ("paid", "no_payment_required"):
            firm.plan_status = "active"
            funnel.record(db, "paid", firm_id=firm.id, props={"plan": plan})
        detail.update(plan=plan, payment_status=obj.get("payment_status"))
    elif etype in ("customer.subscription.created", "customer.subscription.updated"):
        same_sub = firm.stripe_subscription_id in (None, obj.get("id"))
        if obj.get("customer"):
            firm.stripe_customer_id = obj["customer"]
        firm.stripe_subscription_id = obj.get("id") or firm.stripe_subscription_id
        plan = _plan_from_subscription(obj)
        if plan:
            firm.plan = plan
        status = obj.get("status")
        # A refund turns access off; a later update to the same subscription must not turn it back on.
        # "incomplete" is only ever a subscription's first status (Checkout creates it so, then updates it
        # to active once paid). Stripe does not guarantee delivery order, so a late or retried
        # subscription.created(incomplete) must not lock out a firm already marked active.
        stale_incomplete = same_sub and status in ("incomplete", "incomplete_expired") \
            and firm.plan_status in ("active", "trialing", "past_due", "canceled", "unpaid", "paused")
        if not (firm.plan_status == "refunded" and same_sub) and not stale_incomplete:
            firm.plan_status = status
        firm.current_period_end = _period_end(obj) or firm.current_period_end
        detail.update(status=status, plan=plan)
    elif etype == "customer.subscription.deleted":
        if firm.stripe_subscription_id in (None, obj.get("id")):
            if firm.plan_status != "refunded":
                firm.plan_status = "canceled"
            firm.current_period_end = _period_end(obj) or firm.current_period_end
        detail.update(status="canceled")
        funnel.record(db, "canceled", firm_id=firm.id, props={"plan": firm.plan})
    elif etype == "charge.refunded":
        full = bool(obj.get("refunded"))
        if full:
            firm.plan_status = "refunded"
            funnel.record(db, "refunded", firm_id=firm.id, props={"plan": firm.plan})
        detail.update(amount_refunded=obj.get("amount_refunded"), full_refund=full)

    db.add(BillingEvent(firm_id=firm.id if firm else None, stripe_event_id=event.get("id"), type=etype,
                        detail=detail))


@router.post("/stripe/webhook")
async def stripe_webhook(request: Request, db: DBSession = Depends(get_db)):
    s = get_settings()
    if not s.STRIPE_WEBHOOK_SECRET:
        raise HTTPException(503, "billing not configured")
    payload = await request.body()
    sig = request.headers.get("stripe-signature", "")
    try:
        stripe.Webhook.construct_event(payload, sig, s.STRIPE_WEBHOOK_SECRET)
    except (ValueError, stripe.SignatureVerificationError):
        raise HTTPException(400, "invalid signature")
    event = json.loads(payload)
    try:
        db.add(StripeEvent(id=event["id"], type=event.get("type", "")))
        db.flush()
    except IntegrityError:
        db.rollback()
        return {"received": True, "duplicate": True}
    handle_event(db, event)
    db.commit()
    return {"received": True}
