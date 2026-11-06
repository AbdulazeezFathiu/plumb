"""Outside consultants: free read-only seats, and an access log the firm owner can see.

A consultant is a member with the read-only role ("viewer"). Read-only seats do not count toward
the firm's SEATS_PER_FIRM cap (they have their own, separate READ_ONLY_SEATS_PER_FIRM cap so a seat
page cannot grow without limit). What a consultant does with the record is written to the firm's
evidence chain, so the owner sees it in the activity log and it travels with the binder export:

    consultant.signed_in        a consultant started a session on the firm's record
    consultant.exported         a consultant downloaded the binder, the ZIP export or a PDF
    consultant.access_revoked   the owner removed a consultant's seat (sessions end at once)

Joining (team.joined) and invitation changes (team.invited, team.invite_revoked) are logged by the
team endpoints themselves.
"""
from __future__ import annotations

from sqlalchemy.orm import Session as DBSession

from .evidence import append_event

READ_ONLY_ROLE = "viewer"


def is_consultant(role: str | None) -> bool:
    return role == READ_ONLY_ROLE


def log_access(db: DBSession, firm_id: int, actor: str, kind: str, detail: dict | None = None) -> None:
    """Append one consultant access event and commit it on its own (reads have no other write)."""
    append_event(db, firm_id, kind, {"actor": actor, **(detail or {})})
    db.commit()


def log_export_if_consultant(db: DBSession, ctx, what: str, detail: dict | None = None) -> None:
    """Record a download made by a read-only seat. Owners and members are not logged here."""
    if is_consultant(ctx.role):
        log_access(db, ctx.firm.id, ctx.user.email, "consultant.exported", {"what": what, **(detail or {})})
