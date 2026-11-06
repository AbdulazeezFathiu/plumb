"""Shaping a check result for people: findings grouped by the item they are about, and an honest
statement of how much of the site the check could actually read.

group_findings(findings) -> list[item]
    One item per thing on the page (an award, a testimonial section, a sentence). An award missing
    its period and its fee statement is ONE item with two notes, not two findings, so the counts on
    the report match what a person would fix.

read_coverage(result) -> {"level": "ok" | "limited" | "none", "reason": str | None, ...}
    "limited" means the check read too little to say the site is clean: the report must say so and
    offer the paste-text check instead of showing a clean result.
"""
from __future__ import annotations

import re
from typing import Any

_RANK = {"high": 0, "medium": 1, "low": 2}

# A readable site page carries thousands of characters; one short page is not enough to judge.
LIMITED_CHARS = 1500


def _key(f: dict) -> tuple:
    ex = " ".join((f.get("excerpt") or "").lower().split())[:160]
    if not ex:
        return ("rule", f.get("rule_id"), f.get("location") or "")
    return ("item", ex, (f.get("location") or "").rstrip("/"))


def _group_title(fs: list[dict]) -> str:
    if len(fs) == 1:
        return fs[0].get("title") or ""
    fams = {(f.get("rule_id") or "").split("-")[0] for f in fs}
    if fams == {"TR"}:
        return "Award or rating shown without the required disclosures"
    if fams == {"TE"}:
        return "Testimonial without the required disclosures"
    if fams == {"TE", "TR"}:
        return "Review or testimonial shown without the required disclosures"
    if fams == {"PF"}:
        return "Performance shown without the required presentation"
    return fs[0].get("title") or ""


def _locs(f: dict) -> list[str]:
    out = []
    for loc in [f.get("location")] + list(f.get("also_at") or []):
        if loc and loc not in out:
            out.append(loc)
    return out


def group_findings(findings: list[dict] | None) -> list[dict[str, Any]]:
    """Two passes. First, one item per thing on the page (same excerpt, same place). Then items that
    raise exactly the same checks at the same severity are folded into ONE item with several
    occurrences (the same superlative on four pages, three testimonials missing the same
    disclosures): the reader fixes one kind of problem, in the places listed."""
    groups: dict[tuple, list[dict]] = {}
    order: list[tuple] = []
    for f in findings or []:
        if not isinstance(f, dict):
            continue
        k = _key(f)
        if k not in groups:
            groups[k] = []
            order.append(k)
        groups[k].append(f)
    singles = []
    for k in order:
        fs = sorted(groups[k], key=lambda f: (_RANK.get(f.get("severity"), 9), f.get("rule_id") or ""))
        head = fs[0]
        locs: list[str] = []
        for f in fs:
            for loc in _locs(f):
                if loc not in locs:
                    locs.append(loc)
        singles.append({
            "severity": head.get("severity") or "low",
            "title": _group_title(fs),
            "excerpt": head.get("excerpt"),
            "match": next((f.get("match") for f in fs if f.get("match")), None),
            "location": head.get("location"),
            "rule_ids": [f.get("rule_id") for f in fs],
            "conditional": any(f.get("conditional") for f in fs),
            "source": "llm" if all(f.get("source") == "llm" for f in fs) else "deterministic",
            "findings": fs,
            "_locs": locs,
        })
    merged: dict[tuple, dict] = {}
    items: list[dict] = []
    for it in singles:
        sig = (tuple(sorted(it["rule_ids"])), it["severity"], it["source"])
        occ = {"excerpt": it["excerpt"], "match": it["match"], "locations": it.pop("_locs")}
        if it["excerpt"] and sig in merged:
            host = merged[sig]
            host["occurrences"].append(occ)
            for loc in occ["locations"]:
                if loc not in host["locations"]:
                    host["locations"].append(loc)
            host["conditional"] = host["conditional"] or it["conditional"]
            continue
        it["occurrences"] = [occ]
        it["locations"] = list(occ["locations"])
        if it["excerpt"]:
            merged[sig] = it
        items.append(it)
    items.sort(key=lambda it: (_RANK.get(it["severity"], 9), it["rule_ids"][0] or ""))
    return items


def item_counts(items: list[dict]) -> dict[str, int]:
    out = {"high": 0, "medium": 0, "low": 0}
    for it in items:
        out[it["severity"]] = out.get(it["severity"], 0) + 1
    return out


def read_coverage(result: dict | None) -> dict[str, Any]:
    r = result if isinstance(result, dict) else {}
    pages = [p for p in (r.get("pages") or []) if isinstance(p, dict)]
    ok = [p for p in pages if isinstance(p.get("status"), int) and 200 <= p["status"] < 300]
    failed = [p for p in pages if p not in ok]
    chars = r.get("text_chars")
    cov: dict[str, Any] = {"pages_ok": len(ok), "pages_failed": len(failed), "chars": chars, "level": "ok", "reason": None}
    if not ok:
        cov["level"] = "none"
        err = str(r.get("error") or "")
        cov["reason"] = ("robots" if "robots.txt" in err else "blocked" if re.search(r"bot|blocked|refused|403|429|captcha", err, re.I) else "unreadable")
        return cov
    if r.get("thin_content"):
        cov["level"] = "limited"
        cov["reason"] = "javascript" if r.get("js_rendered") else "thin"
    elif isinstance(chars, int) and len(ok) <= 1 and chars < LIMITED_CHARS:
        cov["level"] = "limited"
        cov["reason"] = "one_page"
    elif len(ok) <= 2 and len(failed) >= 2:
        cov["level"] = "limited"
        cov["reason"] = "pages_failed"
    return cov
