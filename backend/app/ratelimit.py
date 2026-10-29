"""Sliding-window rate limits stored in the database (shared across processes/instances)."""
from __future__ import annotations

from datetime import timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from .db import utcnow
from .models import RateEvent


def count(db: Session, bucket: str, key: str | None, window: timedelta) -> int:
    q = select(func.count()).select_from(RateEvent).where(
        RateEvent.bucket == bucket, RateEvent.created_at > utcnow() - window
    )
    if key is not None:
        q = q.where(RateEvent.key == key)
    return db.execute(q).scalar_one()


def record(db: Session, bucket: str, key: str) -> None:
    now = utcnow()
    db.add(RateEvent(bucket=bucket, key=key, created_at=now))
    # Opportunistic cleanup of old rows for this bucket.
    db.execute(delete(RateEvent).where(RateEvent.bucket == bucket, RateEvent.created_at < now - timedelta(days=2)))
    db.commit()


def hit(db: Session, bucket: str, key: str, limit: int, window: timedelta) -> bool:
    """Record an attempt. Returns False (and records nothing) if the limit is already reached."""
    if count(db, bucket, key, window) >= limit:
        return False
    record(db, bucket, key)
    return True
