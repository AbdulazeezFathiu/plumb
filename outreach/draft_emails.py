"""Three-touch email sequences (plain text). NOTHING IS SENT: sending is the owner's decision.

The sender name is left as the literal {SENDER_NAME} placeholder: the agency sends under a product
persona and fills it in at send time.

    python draft_emails.py            # every enriched firm with a usable email
    python draft_emails.py 123456     # specific CRDs

Writes out/drafts/<crd>-<touch>.txt and out/drafts/index.csv.

Variants
  finding     the scan found a lead issue: touch 1 names it (no links), touch 2 sends the prefilled
              check link and what Plumb records about it, touch 3 closes with the record-keeping angle.
  no_finding  the site came through the checks: record-keeping angle on all three touches.

Sending checklist (read before the first send)
  - Send from a separate sending domain and mailbox, never the apex plumbcompliance.com.
  - SPF, DKIM and DMARC set up and passing on that domain; warm the mailbox for about 2 weeks.
  - At most 30 to 50 emails per mailbox per day; ramp up slowly.
  - Plain text, no tracking pixel, no open tracking, at most one link per email (touch 1 has none).
  - Stop the sequence for a firm on ANY reply (including out of office with a real person behind it).
  - Honour "unsubscribe" within 10 business days (do it the same day) and never email them again.
  - The reply address (CONTACT_EMAIL) must be a working mailbox before anything goes out.
  - Advisers archive email under Rule 204-2: write every line as if an examiner will read it later.
"""
from __future__ import annotations

import csv
import json
import re
import sys
from urllib.parse import urlencode, urlparse

from common import CONTACT_EMAIL, DRAFTS, FIRMS, MAILING_ADDRESS, PLUMB_URL, SENDER_NAME
from leads import lead_finding, page_label, plain_issue, plumb_records, short, subject_for

LIMITS = {1: 90, 2: 110, 3: 100}
SEND_DAY = {1: 0, 2: 3, 3: 10}
# Role inboxes that are not a route to the owner (or would be rude to prospect into).
SKIP_LOCAL = re.compile(r"^(privacy|join|careers?|jobs|hr|support|help|no-?reply|unsubscribe|abuse|webmaster|press|media|billing|accounts?)$", re.I)
SIGN = f"{SENDER_NAME}\nPlumb, compliance record-keeping for 1 to 5 person RIAs"


def _check_config() -> None:
    bad = [k for k, v in (("PLUMB_URL", PLUMB_URL), ("MAILING_ADDRESS", MAILING_ADDRESS)) if v.startswith("{")]
    if bad:
        sys.exit(f"draft_emails: {', '.join(bad)} not set (outreach/config.env or environment). Refusing to write drafts.")


def pick_email(emails: list[str], owner: str | None, domain: str) -> str | None:
    if not emails:
        return None
    root = ".".join(domain.split(".")[-2:])
    same = [e for e in emails if e.split("@")[-1].endswith(root)]
    same = [e for e in same if not SKIP_LOCAL.match(e.split("@")[0])]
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


def link(path: str, touch: int, **q: str) -> str:
    return f"{PLUMB_URL}{path}?" + urlencode({**q, "src": "email", "t": str(touch)})


def footer() -> str:
    return (f"--\nPlumb, {MAILING_ADDRESS}\n"
            "You're getting this because your firm's website is listed in the SEC adviser registry. "
            "Reply \"unsubscribe\" and I won't email you again.")


def words(body: str) -> int:
    return len(re.findall(r"\S+", body))


def finding_touches(lead: dict, findings: list[dict], domain: str, pages: list[str], hi: str) -> list[tuple[str, str]]:
    others = sum(1 for f in findings if f["rule_id"] != "RD-2") - 1
    quote = short(lead.get("match") or lead.get("excerpt"), 90) if lead.get("excerpt") and not lead["rule_id"].startswith("TR") else ""
    near = f", next to “{quote}”" if quote else ""
    if lead["rule_id"] == "RD-1":
        n = len(pages)
        saw = (f"Across the {n} page{'s' if n != 1 else ''} I read, I couldn't find a link to your Form CRS. If you work "
               "with retail clients, Rule 204-5(b)(3) asks for it to be posted prominently on the site.")
    else:
        saw = f"On {page_label(lead.get('location'))}{near}, {plain_issue(lead)}."
    num = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five"}.get(others, str(others))
    more = (f" It flagged {num} other item{'s' if others != 1 else ''} too." if others > 0 else "")
    subject = subject_for(lead, domain)

    t1 = "\n\n".join([
        hi,
        f"I ran an automated check of {domain} against the SEC Marketing Rule and the Form CRS posting rule. {saw}{more}",
        "Want me to send the one-page summary? It's an automated check, not legal advice.",
        SIGN,
    ])
    t2 = "\n\n".join([
        hi,
        f"Following up in case the summary is useful. This link reruns the check on {domain} and shows each item "
        f"with the rule it comes from, no account needed:\n{link('/check', 2, url=domain, go='1')}",
        f"Fixing the page is half of it. {plumb_records(lead)} That record is what an examiner asks to see.",
        SIGN,
    ])
    t3 = "\n\n".join([
        hi,
        "Last note from me. Examiners tend to ask for the review record, not only the fixed page: who approved each "
        "piece of marketing and when, the annual review under Rule 206(4)-7, and the Reg S-P vendor list.",
        "Plumb keeps that record and exports it as one binder. Founding firms pay $1,990 a year, locked while "
        "subscribed, with 30 days money back. A read-only sample is here:\n" + link("/demo", 3),
        "If it's not for you, no reply needed.",
        SIGN,
    ])
    return [(subject, t1), (f"Re: {subject}", t2), ("Closing the loop on " + domain, t3)]


def no_finding_touches(domain: str, hi: str) -> list[tuple[str, str]]:
    subject = f"Marketing review records at {domain}"
    t1 = "\n\n".join([
        hi,
        f"I ran an automated check of {domain} against the SEC Marketing Rule and the Form CRS posting rule, and it "
        "came through without the usual issues. That's not the same as a clean bill of health, but it's a good sign.",
        "Quick question: do you keep a dated record of each marketing review (the version you approved, when and by "
        "whom)? That's usually what an examiner asks for next.",
        SIGN,
    ])
    t2 = "\n\n".join([
        hi,
        "In case it's useful, here's a read-only sample of the record Plumb keeps for a small adviser:\n"
        + link("/demo", 2),
        "The exam binder is one export: the marketing review log with the exact content reviewed, the promoters and "
        "ratings register, the compliance calendar with completion notes, and the Reg S-P vendor list.",
        SIGN,
    ])
    t3 = "\n\n".join([
        hi,
        "Last note from me. Besides marketing reviews, the records examiners ask small firms for are the annual "
        "review under Rule 206(4)-7 and, since June, the Reg S-P vendor list. Plumb keeps all three in one place.",
        "Founding firms pay $1,990 a year, locked while subscribed, with 30 days money back, and the record is yours "
        "to export whatever happens. Plumb records your decisions; it doesn't make them.",
        "If the timing's wrong or it's not for you, no reply needed.",
        SIGN,
    ])
    return [(subject, t1), (f"Re: {subject}", t2), ("Closing the loop on " + domain, t3)]


def build(rec: dict) -> list[dict]:
    scan = rec.get("scan") or {}
    if not scan:
        return []
    findings = scan.get("findings") or []
    pages = [p["url"] for p in scan.get("pages") or [] if p.get("status") == 200]
    url = pages[0] if pages else (scan.get("url") or rec["website"])
    domain = (urlparse(url).hostname or "").removeprefix("www.")
    owner = scan.get("owner_name_guess")
    to = pick_email(scan.get("emails_found") or [], owner, domain)
    if not to:
        return []
    hi = greeting(owner, to)
    lead = lead_finding(findings)
    if lead:
        variant, touches = "finding", finding_touches(lead, findings, domain, pages, hi)
    else:
        variant, touches = "no_finding", no_finding_touches(domain, hi)
    out = []
    for n, (subject, body) in enumerate(touches, 1):
        out.append({
            "crd": rec["crd"], "firm": rec["name"], "to": to, "variant": variant, "touch": n,
            "send_day": SEND_DAY[n], "subject": subject, "words": words(body),
            "lead_rule": lead["rule_id"] if lead else "",
            "text": (f"Send: day {SEND_DAY[n]} (touch {n} of 3; skip if they have replied)\n"
                     f"To: {to}\nFrom: {SENDER_NAME}\nReply-To: {CONTACT_EMAIL}\nSubject: {subject}\n\n"
                     f"{body}\n\n{footer()}\n"),
        })
    return out


def main(crds: list[str]) -> None:
    _check_config()
    DRAFTS.mkdir(parents=True, exist_ok=True)
    for old in DRAFTS.glob("*.txt"):  # replace the whole set, including old single-touch drafts
        old.unlink()
    paths = [FIRMS / f"{c}.json" for c in crds] if crds else sorted(FIRMS.glob("*.json"))
    rows = []
    for p in paths:
        for d in build(json.loads(p.read_text())):
            (DRAFTS / f"{d['crd']}-{d['touch']}.txt").write_text(d["text"])
            rows.append({k: d[k] for k in ("crd", "firm", "to", "variant", "touch", "send_day", "subject", "words", "lead_rule")})
    if rows:
        with open(DRAFTS / "index.csv", "w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)
    over = [r for r in rows if r["words"] > LIMITS[r["touch"]]]
    firms = {(r["crd"], r["variant"]) for r in rows}
    by = {v: sum(1 for _, x in firms if x == v) for v in ("finding", "no_finding")}
    print(f"wrote {len(rows)} draft(s) for {len(firms)} firm(s) to {DRAFTS}: {by}")
    for r in over:
        print(f"  OVER LIMIT: {r['crd']} touch {r['touch']} {r['words']} words (max {LIMITS[r['touch']]})")


if __name__ == "__main__":
    main(sys.argv[1:])
