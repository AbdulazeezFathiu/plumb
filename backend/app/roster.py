"""SEC roster: lazy, idempotent load of app/data/roster.csv.gz into the roster table, and search."""
from __future__ import annotations

import csv
import gzip
import logging
import threading
from pathlib import Path

from sqlalchemy import func, insert, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .models import RosterFirm

log = logging.getLogger("plumb.roster")
ROSTER_PATH = Path(__file__).resolve().parent / "data" / "roster.csv.gz"
_lock = threading.Lock()
_loaded = False


def _rows(path: Path):
    with gzip.open(path, "rt", encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            emp = r.get("employees") or ""
            yield {
                "crd": r["crd"],
                "name": r["name"],
                "name_lower": r["name"].lower(),
                "city": r.get("city") or None,
                "state": r.get("state") or None,
                "phone": r.get("phone") or None,
                "website": r.get("website") or None,
                "employees": int(emp) if emp.isdigit() else None,
                "status": r.get("status") or None,
                "effective_date": r.get("effective_date") or None,
            }


def ensure_loaded(db: Session, path: Path = ROSTER_PATH) -> int:
    """Load the roster if the table is empty. Safe to call on every request: after the first
    successful check it is a no-op for the life of the process, and a concurrent loader in another
    process loses on the primary key and is ignored."""
    global _loaded
    if _loaded:
        return 0
    with _lock:
        if _loaded:
            return 0
        if db.execute(select(RosterFirm.crd).limit(1)).first() is not None:
            _loaded = True
            return 0
        if not path.exists():
            log.warning("roster file %s missing; run scripts/build_roster.py", path)
            return 0
        rows = list(_rows(path))
        try:
            for i in range(0, len(rows), 2000):
                db.execute(insert(RosterFirm), rows[i : i + 2000])
            db.commit()
        except IntegrityError:
            db.rollback()
            log.info("roster already loaded by another process")
            rows = []
        _loaded = True
        return len(rows)


def reset_loaded_flag() -> None:
    global _loaded
    _loaded = False


def search(db: Session, q: str, limit: int = 10) -> list[RosterFirm]:
    q = " ".join((q or "").split())
    if not q:
        return []
    if q.isdigit():
        exact = db.get(RosterFirm, q)
        return [exact] if exact else []
    if len(q) < 2:
        return []
    ql = q.lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    prefix = db.execute(
        select(RosterFirm).where(RosterFirm.name_lower.like(f"{ql}%", escape="\\"))
        .order_by(func.length(RosterFirm.name), RosterFirm.name).limit(limit)
    ).scalars().all()
    if len(prefix) >= limit:
        return list(prefix)
    seen = {r.crd for r in prefix}
    contains = db.execute(
        select(RosterFirm).where(
            RosterFirm.name_lower.like(f"%{ql}%", escape="\\"),
            RosterFirm.crd.notin_(seen) if seen else True,
        ).order_by(func.length(RosterFirm.name), RosterFirm.name).limit(limit)
    ).scalars().all()
    out = list(prefix) + [r for r in contains if r.crd not in seen]
    return out[:limit]


def to_dict(r: RosterFirm) -> dict:
    return {"crd": r.crd, "name": r.name, "city": r.city, "state": r.state,
            "website": r.website, "employees": r.employees}
