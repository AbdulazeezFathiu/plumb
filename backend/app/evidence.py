"""Per-firm append-only evidence hash chain.

    event     = {"firm_id", "seq", "kind", "payload", "created_at"}
    hash      = sha256(prev_hash + canonical_json(event))
    canonical = json.dumps(obj, sort_keys=True, separators=(",", ":"))

The first event of a firm has prev_hash = GENESIS ("0" * 64). Appends happen in the caller's
transaction, so a record change and its evidence event commit (or roll back) together.
"""
from __future__ import annotations

import hashlib
import json
from datetime import date, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import iso, utcnow
from .models import EvidenceEvent, Firm, Review
from .security import sha256_text

GENESIS = "0" * 64


def canonical_json(obj: Any) -> str:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def jsonable(value: Any) -> Any:
    """Convert values into plain JSON types (dates become ISO strings)."""
    if isinstance(value, datetime):
        return iso(value)
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, dict):
        return {str(k): jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [jsonable(v) for v in value]
    return value


def compute_hash(prev_hash: str, firm_id: int, seq: int, kind: str, payload: Any, created_at: str) -> str:
    event = {"firm_id": firm_id, "seq": seq, "kind": kind, "payload": payload, "created_at": created_at}
    return hashlib.sha256((prev_hash + canonical_json(event)).encode("utf-8")).hexdigest()


def append_event(db: Session, firm_id: int, kind: str, payload: dict) -> EvidenceEvent:
    """Append one event. Locks the firm row (SELECT ... FOR UPDATE on Postgres) so concurrent
    appends for the same firm serialise; the unique (firm_id, seq) constraint is the backstop."""
    firm = db.execute(select(Firm).where(Firm.id == firm_id).with_for_update()).scalar_one()
    payload = jsonable(payload)
    payload_text = canonical_json(payload)
    seq = (firm.chain_length or 0) + 1
    prev_hash = firm.chain_head or GENESIS
    created_at = iso(utcnow())
    h = compute_hash(prev_hash, firm_id, seq, kind, payload, created_at)
    ev = EvidenceEvent(
        firm_id=firm_id, seq=seq, kind=kind, payload=payload_text,
        prev_hash=prev_hash, hash=h, created_at=created_at,
    )
    db.add(ev)
    firm.chain_length = seq
    firm.chain_head = h
    db.flush()
    return ev


def event_to_dict(ev: EvidenceEvent) -> dict:
    return {
        "seq": ev.seq,
        "kind": ev.kind,
        "payload": json.loads(ev.payload),
        "prev_hash": ev.prev_hash,
        "hash": ev.hash,
        "created_at": ev.created_at,
    }


def verify_chain(db: Session, firm_id: int) -> dict:
    """Recompute the chain from stored rows.

    Returns {ok, length, head, broken_at?, reason?, mismatches}. `broken_at` is the seq of the
    first event whose linkage or hash does not verify. `mismatches` lists live records whose
    current content disagrees with what the chain recorded (e.g. review text edited in the DB).
    """
    firm = db.get(Firm, firm_id)
    events = db.execute(
        select(EvidenceEvent).where(EvidenceEvent.firm_id == firm_id).order_by(EvidenceEvent.seq)
    ).scalars().all()

    result: dict[str, Any] = {"ok": True, "length": len(events), "head": None, "mismatches": []}
    prev = GENESIS
    expected_seq = 1
    review_hashes: dict[int, str] = {}
    review_decisions: dict[int, dict] = {}
    policy_adoptions: dict[int, dict] = {}
    annual_reports: dict[int, dict] = {}

    for ev in events:
        reason = None
        payload: Any = None
        try:
            payload = json.loads(ev.payload)
        except ValueError:
            reason = "payload is not valid JSON"
        if reason is None and ev.seq != expected_seq:
            reason = f"sequence gap: expected {expected_seq}, found {ev.seq}"
        elif reason is None and ev.prev_hash != prev:
            reason = "prev_hash does not match the previous event"
        elif reason is None and compute_hash(ev.prev_hash, firm_id, ev.seq, ev.kind, payload, ev.created_at) != ev.hash:
            reason = "hash does not match event contents"
        if reason:
            result.update(ok=False, broken_at=ev.seq if ev.seq == expected_seq else expected_seq, reason=reason)
            break
        if ev.kind in ("review.created", "review.content_uploaded") and isinstance(payload, dict):
            review_hashes[payload.get("review_id")] = payload.get("content_sha256")
        if ev.kind == "review.decided" and isinstance(payload, dict):
            review_decisions[payload.get("review_id")] = payload
        if ev.kind == "policy.adopted" and isinstance(payload, dict):
            policy_adoptions[payload.get("policy_id")] = payload
        if ev.kind == "annual_review.completed" and isinstance(payload, dict):
            annual_reports[payload.get("annual_review_id")] = payload
        prev = ev.hash
        expected_seq += 1

    result["head"] = prev if events else None

    if result["ok"] and firm is not None:
        if (firm.chain_length or 0) != len(events) or (firm.chain_head or None) != (result["head"]):
            result.update(
                ok=False,
                broken_at=min(len(events), firm.chain_length or 0) + 1,
                reason="chain is shorter or different than the recorded head (events removed?)",
            )

    # Cross-check live review records against what the chain recorded.
    if result["ok"]:
        reviews = db.execute(select(Review).where(Review.firm_id == firm_id)).scalars().all()
        for r in reviews:
            recorded = review_hashes.get(r.id)
            if recorded is None:
                result["mismatches"].append({"record": "review", "id": r.id, "field": "missing from chain"})
                continue
            if recorded != r.content_sha256 or sha256_text(r.content_text or "") != r.content_sha256:
                result["mismatches"].append({"record": "review", "id": r.id, "field": "content"})
            dec = review_decisions.get(r.id)
            if dec is None and r.decision is not None:
                result["mismatches"].append({"record": "review", "id": r.id, "field": "decision not in chain"})
            elif dec is not None and (
                dec.get("decision") != r.decision
                or dec.get("notes") != r.decision_notes
                or dec.get("decided_at") != iso(r.decided_at)
            ):
                result["mismatches"].append({"record": "review", "id": r.id, "field": "decision"})
        # Adopted policy manuals and signed annual review reports are frozen records too.
        from .annual_review import report_sha256
        from .models import AnnualReview, PolicyManual

        for m in db.execute(select(PolicyManual).where(PolicyManual.firm_id == firm_id,
                                                       PolicyManual.status == "adopted")).scalars().all():
            rec = policy_adoptions.get(m.id)
            if rec is None:
                result["mismatches"].append({"record": "policy", "id": m.id, "field": "adoption not in chain"})
            elif (rec.get("content_sha256") != m.content_sha256 or sha256_text(m.content or "") != m.content_sha256
                  or rec.get("effective_date") != (m.effective_date.isoformat() if m.effective_date else None)
                  or rec.get("signed_name") != m.signed_name):
                result["mismatches"].append({"record": "policy", "id": m.id, "field": "adopted text or sign-off"})
        for r in db.execute(select(AnnualReview).where(AnnualReview.firm_id == firm_id,
                                                       AnnualReview.status == "completed")).scalars().all():
            rec = annual_reports.get(r.id)
            if rec is None:
                result["mismatches"].append({"record": "annual_review", "id": r.id, "field": "completion not in chain"})
                continue
            recomputed = report_sha256(firm_id, r, r.facts or {}, r.signed_name or "", r.signed_title, iso(r.completed_at) or "")
            if rec.get("report_sha256") != r.report_sha256 or recomputed != r.report_sha256:
                result["mismatches"].append({"record": "annual_review", "id": r.id, "field": "signed report"})
        if result["mismatches"]:
            n = len(result["mismatches"])
            result["ok"] = False
            result["reason"] = (f"{n} record{'s' if n != 1 else ''} no longer match{'es' if n == 1 else ''} "
                                "what the evidence chain recorded (changed outside Plumb)")
    return result
