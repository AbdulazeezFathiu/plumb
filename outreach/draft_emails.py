"""First-touch email drafts (plain text). NOTHING IS SENT: sending is Subomi's decision.

    python draft_emails.py            # every enriched firm with an email and a lead finding
    python draft_emails.py 123456     # specific CRDs

Writes out/drafts/<crd>.txt and out/drafts/index.csv. Body <= 120 words (footer excluded), the
subject names one concrete finding, footer carries the physical address and an opt-out (CAN-SPAM).
"""
from __future__ import annotations

import csv
import json
import re
import sys
from urllib.parse import urlparse

from common import DRAFTS, FIRMS, MAILING_ADDRESS, PLUMB_URL
from leads import lead_finding, page_label, plain_issue, short, subject_for

MAX_WORDS = 120


def pick_email(emails: list[str], owner: str | None, domain: str) -> str | None:
    if not emails:
        return None
    root = ".".join(domain.split(".")[-2:])
    same = [e for e in emails if e.split("@")[-1].endswith(root)]
    if not same:
        return None  # an address on another business's domain is not the firm's inbox
    if owner:
        first, last = owner.split()[0].lower(), owner.split()[-1].lower()
        for e in same:
            local = e.split("@")[0]
            if local.startswith(first) or local in (first[0] + last, f"{first}.{last}", last):
                return e
    for pref in ("info", "hello", "contact", "office", "admin"):
        for e in same:
            if e.startswith(pref + "@"):
                return e
    return same[0]


def greeting(owner: str | None, email: str) -> str:
    if owner:
        first = owner.split()[0]
        local = email.split("@")[0].lower()
        if local.startswith(first.lower()) or local.startswith(first[0].lower() + owner.split()[-1].lower()):
            return f"Hi {first},"
    return "Hello,"


def build(rec: dict) -> dict | None:
    scan = rec.get("scan") or {}
    findings = scan.get("findings") or []
    lead = lead_finding(findings)
    if not lead:
        return None
    pages = [p["url"] for p in scan.get("pages") or [] if p.get("status") == 200]
    url = pages[0] if pages else (scan.get("url") or rec["website"])
    domain = (urlparse(url).hostname or "").removeprefix("www.")
    owner = scan.get("owner_name_guess")
    to = pick_email(scan.get("emails_found") or [], owner, domain)
    if not to:
        return None
    others = sum(1 for f in findings if f["rule_id"] != "RD-2") - 1
    # award findings already name the award, so the quote would repeat it
    quote = short(lead.get("match") or lead.get("excerpt"), 90) if lead.get("excerpt") and not lead["rule_id"].startswith("TR") else ""
    where = page_label(lead.get("location"))
    near = f", next to \u201c{quote}\u201d" if quote else ""
    if lead["rule_id"] == "RD-1":
        n_pages = len(pages)
        saw = f"Across the {n_pages} page{'s' if n_pages != 1 else ''} I read, I couldn't find a link to your Form CRS, which has to be posted prominently on the site."
    else:
        saw = f"On {where}{near}, {plain_issue(lead)}."
    if others > 1:
        more = f"The scan flagged {others} other items too; I put the main ones on a one-page summary."
    elif others == 1:
        more = "The scan flagged one other item too; both are on a one-page summary."
    else:
        more = "I put the details on a one-page summary."
    body = "\n\n".join([
        greeting(owner, to),
        f"I ran an automated SEC marketing and disclosure check on {domain}. {saw}",
        f"{more} Happy to send it over, or you can run the full check free at {PLUMB_URL}/check.",
        "It's an automated check, not legal advice, so treat it as a second pair of eyes.",
        "Subomi Olagoke\nPlumb (compliance record-keeping for small RIAs)",
    ])
    footer = (f"--\n{MAILING_ADDRESS}\n"
              "You're getting this because your firm's website is listed in the SEC adviser registry. "
              "Reply \"unsubscribe\" and I won't email you again.")
    words = len(re.findall(r"\S+", body))
    if words > MAX_WORDS:  # drop the courtesy line first, then shorten the quote
        body = body.replace("\n\nIt's an automated check, not legal advice, so treat it as a second pair of eyes.", "\n\nAutomated check, not legal advice.")
        words = len(re.findall(r"\S+", body))
    subject = subject_for(lead, domain)
    return {
        "crd": rec["crd"], "to": to, "subject": subject, "lead_rule": lead["rule_id"], "words": words,
        "text": f"To: {to}\nFrom: Subomi Olagoke\nSubject: {subject}\n\n{body}\n\n{footer}\n",
    }


def main(crds: list[str]) -> None:
    DRAFTS.mkdir(parents=True, exist_ok=True)
    paths = [FIRMS / f"{c}.json" for c in crds] if crds else sorted(FIRMS.glob("*.json"))
    rows = []
    for p in paths:
        rec = json.loads(p.read_text())
        d = build(rec)
        if not d:
            continue
        (DRAFTS / f"{rec['crd']}.txt").write_text(d["text"])
        rows.append({k: d[k] for k in ("crd", "to", "subject", "lead_rule", "words")} | {"firm": rec["name"]})
    if rows:
        with open(DRAFTS / "index.csv", "w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)
    over = [r for r in rows if r["words"] > MAX_WORDS]
    print(f"wrote {len(rows)} draft(s) to {DRAFTS}" + (f"; {len(over)} over {MAX_WORDS} words" if over else ""))


if __name__ == "__main__":
    main(sys.argv[1:])
