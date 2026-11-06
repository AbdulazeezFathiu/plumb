"""The daily fingerprint email: a copy of each firm's evidence-chain head kept outside Plumb.

For each firm on an active plan whose chain has grown since its last fingerprint, the owner(s)
get the latest chain head hash (SHA-256), the event count, how many events are new, and whether
the chain verified when the email was made. Anyone holding that email can later show whether the
record was edited or back-dated afterwards: a changed chain no longer reproduces that hash at that
position. Each send is recorded in `fingerprint_emails`, NOT in the evidence chain (an event per
email would itself grow the chain every day).

Owners opt out in Settings or with the email's unsubscribe link (signed per firm).
"""
from __future__ import annotations

import hashlib
import hmac
import logging
from urllib.parse import urlencode

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .db import iso, utcnow
from .deps import has_write_access
from .evidence import verify_chain
from .mail import send_mail
from .models import FingerprintEmail, Firm, Membership, User

log = logging.getLogger("plumb.fingerprint")


def unsubscribe_token(firm_id: int) -> str:
    key = get_settings().session_secret.encode()
    return hmac.new(key, f"fingerprint-unsubscribe:{firm_id}".encode(), hashlib.sha256).hexdigest()[:32]


def check_unsubscribe(firm_id: int, token: str) -> bool:
    return hmac.compare_digest(unsubscribe_token(firm_id), token or "")


def unsubscribe_url(firm_id: int) -> str:
    base = get_settings().APP_BASE_URL.rstrip("/")
    return f"{base}/fingerprint/unsubscribe?{urlencode({'f': firm_id, 't': unsubscribe_token(firm_id)})}"


def one_click_url(firm_id: int) -> str:
    """RFC 8058 one-click target (mail clients POST here without a browser)."""
    base = get_settings().APP_BASE_URL.rstrip("/")
    return f"{base}/api/fingerprint/unsubscribe?{urlencode({'f': firm_id, 't': unsubscribe_token(firm_id)})}"


def _owner_emails(db: Session, firm_id: int) -> list[str]:
    rows = db.execute(
        select(User.email).join(Membership, Membership.user_id == User.id)
        .where(Membership.firm_id == firm_id, Membership.role == "owner").order_by(Membership.id)
    ).scalars().all()
    return list(dict.fromkeys(rows))


def _body(firm: Firm, new_events: int, ok: bool, broken_at, when: str) -> str:
    status = ("The chain verified: every event reproduces its stored hash." if ok else
              f"WARNING: the chain did NOT verify (first mismatch at event {broken_at}). Reply to this email "
              "and we will look at it with you today.")
    return (
        f"Daily fingerprint for {firm.name}\n\n"
        f"As of {when} (UTC) your Plumb record holds {firm.chain_length} events.\n"
        f"New since the last fingerprint: {new_events}.\n\n"
        f"Latest fingerprint (SHA-256 of event {firm.chain_length}):\n{firm.chain_head}\n\n"
        f"{status}\n\n"
        "Why this email: keep it. It is a copy of your record's fingerprint held outside Plumb. If any event up to "
        f"number {firm.chain_length} were later edited, deleted or back-dated, by anyone including Plumb's operator, "
        "the chain in your next export would no longer reproduce this hash at that position. In the export, "
        f"evidence_chain.jsonl lists every event with its hash: find event {firm.chain_length} and compare.\n\n"
        "This email is a record-keeping aid, not legal advice.\n\n"
        f"Stop these emails: {unsubscribe_url(firm.id)}\n"
        "(or turn them off in Plumb under Settings).\n\nThe Plumb team"
    )


def send_daily_fingerprints(db: Session) -> dict:
    """One job of the daily dispatcher. Returns counts for the cron log."""
    sent = skipped = failed = 0
    firms = db.execute(select(Firm).where(Firm.chain_length > 0).order_by(Firm.id)
                       .execution_options(populate_existing=True)).scalars().all()
    for firm in firms:
        if firm.fingerprint_email is False or not has_write_access(firm):
            skipped += 1
            continue
        last = firm.fingerprint_last_seq or 0
        if (firm.chain_length or 0) <= last or not firm.chain_head:
            skipped += 1
            continue
        to = _owner_emails(db, firm.id)
        if not to:
            skipped += 1
            continue
        try:
            v = verify_chain(db, firm.id)
            ok, broken_at = bool(v.get("ok")), v.get("broken_at")
        except Exception:  # noqa: BLE001 - never let one firm stop the run
            log.exception("fingerprint: verify failed for firm %s", firm.id)
            ok, broken_at = False, None
        now = utcnow()
        new_events = firm.chain_length - last
        subject = f"Plumb daily fingerprint: {firm.chain_length} events, {firm.chain_head[:12]}"
        body = _body(firm, new_events, ok, broken_at, iso(now))
        delivered = all([send_mail(addr, subject, body, reply_to=get_settings().SUPPORT_EMAIL, headers={
            "List-Unsubscribe": f"<{one_click_url(firm.id)}>",
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        }) for addr in to])
        db.add(FingerprintEmail(firm_id=firm.id, chain_length=firm.chain_length, chain_head=firm.chain_head,
                                new_events=new_events, chain_ok=ok, recipients=",".join(to), sent=delivered,
                                created_at=now))
        if delivered:
            firm.fingerprint_last_seq = firm.chain_length
            firm.fingerprint_last_sent_at = now
            sent += 1
        else:
            failed += 1  # retried tomorrow: last_seq is not advanced
        db.commit()
    return {"sent": sent, "skipped": skipped, "failed": failed}
