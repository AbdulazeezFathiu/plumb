"""Enrich prospects: scan each firm's website (politely) and record contacts and findings.

    python enrich.py --limit 50                    # 50 most recently registered firms
    python enrich.py --new-since 2026-06-01        # everyone registered since a date
    python enrich.py --limit 50 --force            # rescan even if out/firms/<crd>.json exists

Polite: robots.txt is respected for "PlumbBot", at most 1 request per second per host, 2 MB per
page, at most --pages pages per site. Resumable: firms with an existing JSON are skipped.
Writes out/firms/<crd>.json per firm and rebuilds out/prospects_enriched.csv from all of them.
Nothing is ever sent.
"""
from __future__ import annotations

import argparse
import asyncio
import csv
import json
from datetime import datetime, timezone

from common import FIRMS, OUT, PoliteFetcher, clean_url, load_prospects, site_kind
from app.rules import scan_site

LEAD_EXCLUDE = {"RD-2"}  # best-practice items never count as a lead


def select(rows: list[dict], limit: int | None, new_since: str | None) -> list[dict]:
    rows = [r for r in rows if r["crd"] and r["effective"]]
    if new_since:
        cut = datetime.strptime(new_since, "%Y-%m-%d")
        rows = [r for r in rows if r["effective"] >= cut]
    rows.sort(key=lambda r: (r["effective"], int(r["crd"]) if r["crd"].isdigit() else 0), reverse=True)
    return rows[:limit] if limit else rows


async def enrich_one(r: dict, fetcher: PoliteFetcher, pages: int) -> dict:
    kind = site_kind(r["website"])
    rec = {
        "crd": r["crd"],
        "name": r["name"],
        "city": r.get("Main Office City", ""),
        "state": r.get("Main Office State", ""),
        "phone": r.get("Main Office Telephone Number", ""),
        "website": r["website"],
        "employees_5a": r.get("5A", ""),
        "effective_date": r["effective"].strftime("%Y-%m-%d"),
        "site_kind": kind,
        "enriched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "status": None,
        "scan": None,
    }
    if kind != "site":
        rec["status"] = "no_site" if kind == "none" else "social_only"
        return rec
    try:
        res = await scan_site(clean_url(r["website"]), max_pages=pages, fetch=fetcher, use_llm=False)
        rec["scan"] = res.to_dict()
        rec["status"] = "error" if res.error else "scanned"
    except Exception as e:  # bad URL etc.
        rec["status"] = "error"
        rec["scan"] = {"error": f"{type(e).__name__}: {e}", "findings": [], "pages": [], "emails_found": []}
    return rec


def summary_row(rec: dict) -> dict:
    scan = rec.get("scan") or {}
    findings = [f for f in scan.get("findings") or [] if f["rule_id"] not in LEAD_EXCLUDE]
    high = [f for f in findings if f["severity"] == "high"]
    top = findings[0] if findings else None
    return {
        "crd": rec["crd"],
        "name": rec["name"],
        "city": rec["city"],
        "state": rec["state"],
        "phone": rec["phone"],
        "website": rec["website"],
        "effective_date": rec["effective_date"],
        "status": rec["status"],
        "error": scan.get("error") or "",
        "pages_scanned": sum(1 for p in scan.get("pages") or [] if p.get("status") == 200),
        "firm_name_guess": scan.get("firm_name_guess") or "",
        "owner_name_guess": scan.get("owner_name_guess") or "",
        "emails": ";".join(scan.get("emails_found") or []),
        "form_crs_link": scan.get("form_crs_link") or "",
        "n_findings": len(findings),
        "n_high": len(high),
        "rules": ";".join(sorted({f["rule_id"] for f in findings})),
        "top_rule": top["rule_id"] if top else "",
        "top_title": top["title"] if top else "",
        "top_excerpt": (top.get("excerpt") or "") if top else "",
    }


def rebuild_csv() -> int:
    recs = [json.loads(p.read_text()) for p in sorted(FIRMS.glob("*.json"))]
    recs.sort(key=lambda r: r.get("effective_date", ""), reverse=True)
    rows = [summary_row(r) for r in recs]
    path = OUT / "prospects_enriched.csv"
    if rows:
        with open(path, "w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)
    return len(rows)


async def main(limit: int | None, new_since: str | None, force: bool, pages: int, concurrency: int) -> None:
    FIRMS.mkdir(parents=True, exist_ok=True)
    todo = select(load_prospects(), limit, new_since)
    fetcher = PoliteFetcher()
    sem = asyncio.Semaphore(concurrency)
    done = 0

    async def run(r):
        nonlocal done
        path = FIRMS / f"{r['crd']}.json"
        if path.exists() and not force:
            return
        async with sem:
            rec = await enrich_one(r, fetcher, pages)
        path.write_text(json.dumps(rec, indent=2))
        done += 1
        scan = rec.get("scan") or {}
        print(f"{r['crd']:>7} {r['effective'].date()} {r['name'][:38]:38} {rec['status']:11} "
              f"{len(scan.get('findings') or []):>2}f {';'.join(scan.get('emails_found') or [])[:50]}", flush=True)

    try:
        await asyncio.gather(*(run(r) for r in todo))
    finally:
        await fetcher.aclose()
    n = rebuild_csv()
    print(f"enriched {done} new firm(s); {n} rows in {OUT / 'prospects_enriched.csv'}")
    if fetcher.blocked:
        print(f"robots.txt blocked {len(fetcher.blocked)} URL(s)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--limit", type=int, default=None, help="max firms (most recent registrations first)")
    ap.add_argument("--new-since", default=None, help="only firms with SEC Status Effective Date >= YYYY-MM-DD")
    ap.add_argument("--force", action="store_true", help="rescan firms that already have a JSON")
    ap.add_argument("--pages", type=int, default=8, help="max pages per site")
    ap.add_argument("--concurrency", type=int, default=8, help="sites scanned at once (per-host limit still 1 req/s)")
    a = ap.parse_args()
    if not a.limit and not a.new_since:
        ap.error("give --limit and/or --new-since")
    asyncio.run(main(a.limit, a.new_since, a.force, a.pages, a.concurrency))
