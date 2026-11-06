"""Print the conversion funnel from first-party events (docs/FUNNEL.md).

    uv run python scripts/funnel.py            # last 30 days
    uv run python scripts/funnel.py 7          # last 7 days
    DATABASE_URL=postgresql://... uv run python scripts/funnel.py 90
"""
import sys
from collections import Counter, defaultdict
from datetime import timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select  # noqa: E402

from app.db import SessionLocal, utcnow  # noqa: E402
from app.models import CallBooking, FunnelEvent, ReportRequest  # noqa: E402

STEPS = [
    ("landing_view", "visits"), ("check_view", "visits"), ("check_started", "visits"), ("scan_finished", "events"),
    ("report_viewed", "visits"), ("report_cta", "visits"), ("signup_started", "visits"),
    ("account_created", "events"), ("checkout_started", "visits"), ("checkout_created", "events"),
    ("paid", "events"), ("refunded", "events"),
]


def main(days: int) -> None:
    since = utcnow() - timedelta(days=days)
    with SessionLocal() as db:
        rows = db.execute(select(FunnelEvent).where(FunnelEvent.created_at >= since)).scalars().all()
        emailed = db.execute(select(ReportRequest).where(ReportRequest.created_at >= since)).scalars().all()
        booked = db.execute(select(CallBooking).where(CallBooking.created_at >= since,
                                                      CallBooking.is_test.is_(False))).scalars().all()
    visits: dict[str, set] = defaultdict(set)
    counts: Counter = Counter()
    by_src: dict[str, Counter] = defaultdict(Counter)
    for e in rows:
        counts[e.name] += 1
        if e.visit:
            visits[e.name].add(e.visit)
        if e.source == "client":
            by_src[e.src or "(none)"][e.name] += 1
    print(f"Funnel, last {days} days ({len(rows)} events)\n")
    print(f"{'step':<20}{'unique visits':>14}{'events':>9}")
    for name, _ in STEPS:
        print(f"{name:<20}{len(visits[name]) or '':>14}{counts[name]:>9}")
    reports = [e for e in rows if e.name == "scan_finished"]
    with_findings = sum(1 for e in reports if (e.props or {}).get("findings", 0) > 0)
    if reports:
        print(f"\nscans with at least one finding: {with_findings}/{len(reports)}")
    print(f"report emails requested: {len(emailed)} ({sum(r.sent for r in emailed)} sent)")
    print(f"calls booked: {len(booked)} ({sum(b.status == 'cancelled' for b in booked)} cancelled; TEST bookings excluded)")
    ctas = Counter((e.props or {}).get("cta", "?") for e in rows if e.name == "report_cta")
    if ctas:
        print("report CTA clicks: " + ", ".join(f"{k} {v}" for k, v in ctas.most_common()))
    if by_src:
        print("\nclient events by src:")
        for src, c in sorted(by_src.items(), key=lambda kv: -sum(kv[1].values())):
            print(f"  {src:<18}" + ", ".join(f"{k} {v}" for k, v in c.most_common(6)))


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 30)
