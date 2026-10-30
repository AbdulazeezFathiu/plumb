"""Choosing and wording the findings that go in front of a prospect (audit page and email)."""
from __future__ import annotations

import re
from urllib.parse import urlparse

# Lead order: definite, visible, examiner-cited issues first. Conditional items (TE-2/TE-3 say
# "if any compensation/conflict") and best-practice items never lead an email.
LEAD_ORDER = [
    ("TR-2", "high"), ("TR-4", "high"), ("TR-1", "high"), ("TR-3", "high"),
    ("TE-1", "high"), ("PF-1", "high"), ("PF-3", "high"), ("PF-2", "high"), ("PF-5", "high"),
    ("GP-3", "high"), ("GP-1", "high"), ("TE-5", "medium"), ("TE-1", "medium"),
    ("TR-2", "medium"), ("TR-4", "medium"), ("TR-1", "medium"), ("RD-1", "medium"),
    ("PF-1", "medium"), ("GP-1", "medium"), ("PF-4", "medium"), ("GP-4", "medium"),
]
NEVER_LEAD = {"RD-2", "TE-2", "TE-3"}
SEV = {"high": 0, "medium": 1, "low": 2}

_AWARD = re.compile(
    r"five[- ]?star wealth manager|forbes[^.,;]{0,40}?(?:best[- ]in[- ]state|top)[^.,;]{0,40}|best[- ]in[- ]state[^.,;]{0,30}|"
    r"barron'?s[^.,;]{0,30}|investopedia[^.,;]{0,20}|advisorhub[^.,;]{0,25}|financial times[^.,;]{0,12}|ft ?300|cnbc[^.,;]{0,20}|"
    r"investmentnews[^.,;]{0,25}|expertise\.com|advisoryhq|threebestrated",
    re.I,
)


def award_name(f: dict) -> str:
    m = _AWARD.search(f.get("match") or f.get("excerpt") or "")
    if not m:
        return "award"
    name = " ".join(m.group(0).split()).strip(" ”\"'")
    return re.sub(r"\b(\w)", lambda x: x.group(1).upper(), name) if name.islower() else name


def rank_key(f: dict) -> tuple:
    try:
        i = LEAD_ORDER.index((f["rule_id"], f["severity"]))
    except ValueError:
        i = len(LEAD_ORDER) + SEV.get(f["severity"], 3)
    return (i, f.get("source") == "llm")


def top_findings(findings: list[dict], n: int = 3) -> list[dict]:
    """Up to n findings, distinct rule groups where possible, best leads first."""
    fs = [f for f in findings if not f.get("llm_disputed")]
    fs.sort(key=rank_key)
    out: list[dict] = []
    groups: set[str] = set()
    for f in fs:  # first pass: one per rule family (TR, TE, PF, GP, RD)
        g = f["rule_id"].split("-")[0]
        if g in groups or f["rule_id"] == "RD-2":
            continue
        groups.add(g)
        out.append(f)
        if len(out) == n:
            return out
    for f in fs:  # fill with whatever is left
        if f not in out and f["rule_id"] != "RD-2":
            out.append(f)
            if len(out) == n:
                break
    return out


def lead_finding(findings: list[dict]) -> dict | None:
    for f in sorted(findings, key=rank_key):
        if f["rule_id"] in NEVER_LEAD or f.get("llm_disputed"):
            continue
        return f
    return None


def page_label(url: str | None) -> str:
    if not url or not url.startswith("http"):
        return "your homepage"
    p = urlparse(url)
    path = p.path.strip("/")
    return f"your {path.split('/')[-1].replace('-', ' ')} page" if path else "your homepage"


def short(text: str | None, n: int = 110) -> str:
    t = " ".join((text or "").split()).strip("…")
    if len(t) <= n:
        return t
    cut = t.rfind(" ", 0, n)
    return t[: cut if cut > 40 else n].rstrip(",;:") + "…"


def plain_issue(f: dict) -> str:
    """One plain-English sentence naming the issue (used in emails)."""
    rid = f["rule_id"]
    if rid.startswith("TR"):
        what = {
            "TR-1": "the date it was given",
            "TR-2": "the period the rating was based on",
            "TR-3": "who created the rating",
            "TR-4": "whether a fee was paid to obtain or use it",
        }[rid]
        return f"the {award_name(f)} mention doesn't show {what}, which the Marketing Rule asks you to disclose clearly with the award"
    return {
        "TE-1": "the client testimonials don't say, next to each quote, whether the person is a current client",
        "TE-5": "the Google-style reviews shown on the site don't carry the testimonial disclosures",
        "PF-1": "the returns shown aren't paired with net-of-fee figures",
        "PF-2": "the returns shown don't include 1, 5 and 10-year periods",
        "PF-3": "a backtested or hypothetical return is shown on a public page",
        "PF-4": "a track record from a previous firm is shown without the predecessor disclosures",
        "PF-5": "the wording links the SEC to the performance figures",
        "GP-3": "the wording implies SEC approval or uses \"RIA\" like a credential",
        "GP-1": "there's a claim (\"guaranteed\", \"best\", \"#1\" or similar) an examiner would ask you to substantiate",
        "GP-4": "a single winning pick is shown without the full results",
        "RD-1": "I couldn't find a link to your Form CRS, which has to be posted prominently on the site",
    }.get(rid, f["title"].lower())


def subject_for(f: dict, domain: str) -> str:
    rid = f["rule_id"]
    if rid.startswith("TR"):
        miss = {"TR-1": "date", "TR-2": "rating period", "TR-3": "provider", "TR-4": "fee"}[rid]
        return f"{award_name(f)} on {domain}: missing {miss} disclosure"
    return {
        "TE-1": f"Client testimonials on {domain}",
        "TE-5": f"Online reviews shown on {domain}",
        "PF-1": f"Gross-only returns on {domain}",
        "PF-2": f"Performance periods on {domain}",
        "PF-3": f"Backtested returns on {domain}",
        "PF-4": f"Prior-firm track record on {domain}",
        "PF-5": f"SEC wording near returns on {domain}",
        "GP-3": f"SEC/\"RIA\" wording on {domain}",
        "GP-1": f"A claim on {domain} worth checking",
        "GP-4": f"Single-pick results on {domain}",
        "RD-1": f"Form CRS link on {domain}",
    }.get(rid, f"Marketing Rule check of {domain}")


def plumb_records(f: dict) -> str:
    """One sentence: what Plumb keeps about this kind of finding (used in touch 2 and audit pages)."""
    fam = f["rule_id"].split("-")[0]
    return {
        "RD": "Plumb puts \"Form CRS posted on the website\" on your compliance calendar and logs your review of the "
              "updated page, with the date and a fingerprint of exactly what you approved.",
        "TE": "Plumb keeps a register of each testimonial and endorsement with the disclosure text you used, and logs "
              "your review of the page that shows them, dated and fingerprinted.",
        "TR": "Plumb keeps a ratings register with each award's date, period, provider and any fee paid, and logs your review of "
              "the page that shows it.",
        "PF": "Plumb logs your review of the performance page, including the net of fee and time period checks, "
              "with the date and the exact version you approved.",
        "GP": "Plumb logs your decision on the claim, with your substantiation notes, dated and locked so it can be "
              "shown later.",
    }.get(fam, "Plumb logs your review of the page and your decision, dated and locked so it can be shown later.")
