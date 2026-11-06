"""Annual compliance program review (Rule 206(4)-7(b)).

A fixed checklist (keys are stable) the CCO answers item by item: "ok" (reviewed, no issue),
"issue" (found something: a note saying what and what is being done is required) or "na" (does not
apply). Next to each item Plumb shows facts from the firm's own records for the review period, so the
review is grounded in evidence rather than memory. Completing the review freezes the answers and a
snapshot of those facts into a dated, signed report whose hash goes into the evidence chain.

Some facts are exceptions (a paid promoter with no written agreement, an overdue vendor review, a
missed deadline). They start with EXCEPTION_PREFIX, so the frozen snapshot carries them too. An area
with an exception always shows as an issue: the CCO may still judge it fine, but only with a note
saying why, and the report counts it as flagged rather than clean.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date, datetime, time, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import as_utc
from .evidence import verify_chain
from .models import CrsDelivery, Deadline, Firm, PolicyManual, Promoter, Review, Vendor
from .services import promoter_gaps

ANSWERS = ("ok", "issue", "na")
EXCEPTION_PREFIX = "Exception: "


@dataclass(frozen=True)
class Item:
    key: str
    area: str
    prompt: str
    citation: str
    applies: str = "all"  # all | sec_retail | custody | pm


ITEMS: list[Item] = [
    Item("policies", "Policies and procedures",
         "The written policies and procedures are adopted, current, and describe how the firm actually works today.",
         "Rule 206(4)-7(a); Rule 204-2(a)(17)(i)"),
    Item("business_changes", "Changes in the business",
         "Changes this year (services, staff, custodian, vendors, office, ownership) are reflected in the policies and in Form ADV.",
         "Rule 206(4)-7(b)"),
    Item("form_adv", "Form ADV and brochures",
         "The Form ADV annual amendment was filed on time and the brochure or summary of material changes was delivered.",
         "Rule 204-1; Rule 204-3"),
    Item("form_crs", "Form CRS",
         "Form CRS is current, posted on the website, and was delivered when required; delivery dates are recorded.",
         "Rule 204-5; Rule 204-2(a)(14)", "sec_retail"),
    Item("marketing", "Marketing review",
         "Every advertisement used this year was reviewed before use, decided, and the record is complete.",
         "Rule 206(4)-1; Rule 204-2(a)(11)"),
    Item("promoters", "Testimonials, endorsements and ratings",
         "Required disclosures are in place, and every promoter paid over $1,000 in 12 months has a written agreement.",
         "Rule 206(4)-1(b); Rule 204-2(a)(15)"),
    Item("code_of_ethics", "Code of ethics",
         "Acknowledgements, holdings and transaction reports were collected and reviewed (or, for a sole access person, records of own holdings and trades kept).",
         "Rule 204A-1; Rule 204-2(a)(12)-(13)"),
    Item("books_records", "Books and records",
         "Required records, including email and messages, are kept, backed up and can be produced promptly.",
         "Rule 204-2"),
    Item("custody", "Custody",
         "Client assets are with a qualified custodian, statements go to clients, and any required surprise examination took place.",
         "Rule 206(4)-2", "custody"),
    Item("trading_fees", "Trading, best execution and fees",
         "Best execution was reviewed, trade errors logged and fixed, and a sample of fee bills checked against agreements.",
         "Fiduciary duty; Advisers Act Section 206", "pm"),
    Item("privacy", "Privacy and Reg S-P",
         "Privacy notice delivered, safeguards working, incident response program reviewed, and every service provider overseen.",
         "Regulation S-P, 17 CFR 248.30"),
    Item("security_bcp", "Information security and continuity",
         "Access controls and backups were checked, and the business continuity and succession plan was tested.",
         "Rule 206(4)-7"),
    Item("deadlines", "Filings and deadlines",
         "Every compliance calendar deadline in the period was met, or a late item is explained.",
         "Rule 204-1; Rule 204-3; others as listed"),
    Item("conflicts", "Conflicts and outside activities",
         "Conflicts of interest and outside business activities were reviewed and are disclosed.",
         "Fiduciary duty; Form ADV Part 2A"),
    Item("complaints", "Complaints and errors",
         "Complaints, errors and regulatory correspondence were logged, resolved and reviewed for patterns.",
         "Rule 204-2(a)(7)"),
    Item("training", "Training",
         "Everyone received compliance training and acknowledged the current policies and code of ethics.",
         "Rule 206(4)-7; Rule 204A-1(a)(5)"),
    Item("record_integrity", "Integrity of the compliance record",
         "Plumb's evidence chain verifies, so the record shows nothing was altered or back-dated.",
         "Rule 204-2(g) (electronic records)"),
]
ITEM_BY_KEY = {i.key: i for i in ITEMS}


def applicable_items(firm: Firm) -> list[Item]:
    out = []
    for it in ITEMS:
        if it.applies == "sec_retail" and not (firm.registration == "sec" and firm.has_retail_clients):
            continue
        out.append(it)
    return out


def _dt(d: date, end: bool = False) -> datetime:
    return datetime.combine(d, time.max if end else time.min, tzinfo=timezone.utc)


def _in(dt, start: date, end: date) -> bool:
    dt = as_utc(dt)
    return dt is not None and _dt(start) <= dt <= _dt(end, True)


def collect_facts(db: Session, firm: Firm, start: date, end: date, today: date | None = None) -> dict:
    """Facts from Plumb's records for the review period, keyed by checklist item."""
    today = today or date.today()
    facts: dict[str, list[str]] = {}

    manuals = db.execute(select(PolicyManual).where(PolicyManual.firm_id == firm.id)
                         .order_by(PolicyManual.version)).scalars().all()
    adopted = [m for m in manuals if m.status == "adopted"]
    if adopted:
        cur = adopted[-1]
        f = [f"Version {cur.version} adopted {cur.effective_date.isoformat() if cur.effective_date else ''}, signed by {cur.signed_name}."]
        if any(m.status == "draft" for m in manuals):
            f.append("A draft revision is open and not yet adopted.")
        facts["policies"] = f
    else:
        facts["policies"] = [EXCEPTION_PREFIX + "No policies and procedures adopted in Plumb yet."]

    reviews = db.execute(select(Review).where(Review.firm_id == firm.id)).scalars().all()
    in_period = [r for r in reviews if _in(r.created_at, start, end)]
    decided = [r for r in in_period if r.decision]
    open_ = [r for r in reviews if not r.decision]
    rejected = [r for r in decided if r.decision == "rejected"]
    high = sum(1 for r in in_period for f in (r.findings or []) if f.get("severity") == "high")
    facts["marketing"] = [
        f"{len(in_period)} marketing review{'s' if len(in_period) != 1 else ''} opened in the period; "
        f"{len(decided)} decided ({len(rejected)} rejected).",
        f"{high} high-severity finding{'s' if high != 1 else ''} raised in the period.",
        (EXCEPTION_PREFIX + f"{len(open_)} review{'s' if len(open_) != 1 else ''} still open (no decision): "
         + ", ".join(r.title for r in open_[:5]) + ".") if open_ else "No reviews left open.",
    ]

    promoters = db.execute(select(Promoter).where(Promoter.firm_id == firm.id, Promoter.archived_at.is_(None))).scalars().all()
    gaps = {p.id: dict(promoter_gaps(p)) for p in promoters}
    ratings = [p for p in promoters if p.kind == "third_party_rating"]
    # Written agreements are a promoter condition (206(4)-1(b)(2)(ii)); ratings are checked on (c) instead.
    missing = [p for p in promoters if "TE-4" in gaps[p.id]]
    no_disc = [p for p in promoters if "TE-1" in gaps[p.id]]
    rating_gaps = [p for p in ratings if gaps[p.id]]
    facts["promoters"] = [f"{len(promoters)} active entr{'ies' if len(promoters) != 1 else 'y'} in the promoters register"
                          + (f", including {len(ratings)} third-party rating{'s' if len(ratings) != 1 else ''}." if ratings else ".")]
    if missing:
        facts["promoters"].append(EXCEPTION_PREFIX + f"{len(missing)} promoter{'s' if len(missing) != 1 else ''} paid over "
                                  f"$1,000 in 12 months with no written agreement: {', '.join(p.name for p in missing[:5])}.")
    if no_disc:
        facts["promoters"].append(EXCEPTION_PREFIX + f"{len(no_disc)} testimonial{'s' if len(no_disc) != 1 else ''} or "
                                  f"endorsement{'s' if len(no_disc) != 1 else ''} with no disclosure text recorded: "
                                  f"{', '.join(p.name for p in no_disc[:5])}.")
    for p in rating_gaps[:5]:
        facts["promoters"].append(EXCEPTION_PREFIX + f"Rating '{p.name}': " + "; ".join(gaps[p.id].values()) + ".")
    if ratings and not rating_gaps:
        facts["promoters"].append("Every rating records its date, period, provider and disclosure (Rule 206(4)-1(c)).")

    vendors = db.execute(select(Vendor).where(Vendor.firm_id == firm.id, Vendor.archived_at.is_(None))).scalars().all()
    overdue_v = [v for v in vendors if v.next_review_date and v.next_review_date < today]
    no_notice = [v for v in vendors if v.touches_customer_info and (v.notice_72h_evidence or "none") == "none"]
    facts["privacy"] = [f"{len(vendors)} service provider{'s' if len(vendors) != 1 else ''} in the vendor register."]
    if overdue_v:
        facts["privacy"].append(EXCEPTION_PREFIX + f"{len(overdue_v)} vendor review{'s' if len(overdue_v) != 1 else ''} "
                                f"overdue: {', '.join(v.name for v in overdue_v[:5])}.")
    if no_notice:
        facts["privacy"].append(EXCEPTION_PREFIX + f"{len(no_notice)} with no evidence of 72-hour breach notice: "
                                f"{', '.join(v.name for v in no_notice[:5])}.")

    deadlines = db.execute(select(Deadline).where(Deadline.firm_id == firm.id)).scalars().all()
    due = [d for d in deadlines if d.due_date and start <= d.due_date <= min(end, today)]
    done = [d for d in due if d.completed_at]
    late = [d for d in done if as_utc(d.completed_at).date() > d.due_date]
    open_due = [d for d in due if not d.completed_at]
    # Past due and still open. An item due today is not late yet (the annual review's own deadline is
    # usually due the day the review is signed, and signing ticks it off).
    missed = [d for d in open_due if d.due_date < today]
    facts["deadlines"] = [f"{len(due)} calendar deadline{'s' if len(due) != 1 else ''} fell due in the period; "
                          f"{len(done)} completed ({len(late)} after the due date), {len(open_due)} still open."]
    if missed:
        facts["deadlines"].append(EXCEPTION_PREFIX + "past due and still open: " + "; ".join(d.title for d in missed[:6])
                                  + ("." if len(missed) <= 6 else "; and more."))
    if late:
        facts["deadlines"].append(EXCEPTION_PREFIX + "completed after the due date: " + "; ".join(d.title for d in late[:6])
                                  + ("." if len(late) <= 6 else "; and more."))

    def cal(prefix: str) -> list[str]:
        items = [d for d in due if d.key.startswith(prefix)]
        if not items:
            return []
        ok = sum(1 for d in items if d.completed_at)
        line = f"Calendar: {ok} of {len(items)} '{items[0].title.split('(')[0].strip()}' item{'s' if len(items) != 1 else ''} completed."
        overdue = any(not d.completed_at and d.due_date < today for d in items)
        return [(EXCEPTION_PREFIX + line) if overdue else line]

    facts["form_adv"] = cal("adv-") or ["No Form ADV deadline fell in the period."]
    facts["code_of_ethics"] = cal("coe-") or ["No code of ethics deadline fell in the period."]
    facts["security_bcp"] = cal("bcp") or []
    if firm.has_custody:
        facts["custody"] = cal("custody") or ["No custody deadline fell in the period."]

    crs = db.execute(select(CrsDelivery).where(CrsDelivery.firm_id == firm.id)).scalars().all()
    crs_in = [c for c in crs if start <= c.delivered_on <= end]
    facts["form_crs"] = [f"{len(crs_in)} Form CRS deliver{'ies' if len(crs_in) != 1 else 'y'} logged in the period "
                         f"({sum(c.recipients or 0 for c in crs_in)} recipients)."]

    v = verify_chain(db, firm.id)
    facts["record_integrity"] = [("" if v["ok"] else EXCEPTION_PREFIX)
                                 + f"Evidence chain {'verified' if v['ok'] else 'did NOT verify'}: {v['length']} events."
                                 + ("" if v["ok"] else f" {v.get('reason') or ''}")]
    return {k: v for k, v in facts.items() if v}


def report_sha256(firm_id: int, r, facts: dict, signed_name: str, signed_title: str | None, completed_at: str) -> str:
    """Hash of the signed report: the answers, summary, actions, facts snapshot and sign-off."""
    from .evidence import canonical_json
    from .security import sha256_text

    payload = {
        "firm_id": firm_id, "annual_review_id": r.id, "period_start": r.period_start.isoformat(),
        "period_end": r.period_end.isoformat(), "answers": r.answers or {}, "summary": r.summary,
        "actions": r.actions, "facts": facts, "signed_name": signed_name, "signed_title": signed_title,
        "completed_at": completed_at,
    }
    return sha256_text(canonical_json(payload))


def exceptions_in(facts: dict | None) -> dict[str, list[str]]:
    """The exception lines in a facts snapshot (live or frozen), keyed by checklist item."""
    out: dict[str, list[str]] = {}
    for k, lines in (facts or {}).items():
        exc = [ln[len(EXCEPTION_PREFIX):] for ln in (lines or []) if isinstance(ln, str) and ln.startswith(EXCEPTION_PREFIX)]
        if exc:
            out[k] = exc
    return out


def area_status(answer: str | None, flagged: bool) -> str:
    """issue | flagged_ok | ok | na | unanswered. An area whose facts show an exception is never shown as
    clean: answered "ok" it reads "flagged in the records, CCO judged it fine (see note)"."""
    if answer == "issue":
        return "issue"
    if flagged and answer in ("ok", "na"):
        return "flagged_ok"
    return answer if answer in ANSWERS else "unanswered"


def issue_counts(firm: Firm, answers: dict, facts: dict | None) -> dict:
    """Areas with an issue: marked "issue" by the CCO, or flagged by an exception in the records."""
    exc = exceptions_in(facts)
    marked, flagged = [], []
    for it in applicable_items(firm):
        ans = ((answers or {}).get(it.key) or {}).get("answer")
        if ans == "issue":
            marked.append(it.key)
        elif it.key in exc:
            flagged.append(it.key)
    return {"areas": len(applicable_items(firm)), "marked": marked, "flagged": flagged,
            "with_issue": len(marked) + len(flagged)}


# Summary wording that claims a clean result. Not allowed when any area has an issue or an exception.
CLEAN_CLAIMS = re.compile(
    r"\bworks?\s+as\s+designed\b|\bworking\s+as\s+designed\b|\bno\s+(?:exceptions?|issues?|deficienc\w+|findings?)\b"
    r"|\b(?:0|zero)\s+(?:areas?\s+)?(?:with\s+(?:an?\s+)?)?(?:exceptions?|issues?)\b|\bwithout\s+exceptions?\b"
    r"|\bfully\s+(?:effective|compliant)\b", re.I)


def validate_for_completion(firm: Firm, answers: dict, facts: dict | None = None, summary: str | None = None) -> list[str]:
    """What stops the review being signed. With facts: an area whose records show an exception needs a
    note whatever the answer (what was found, or why it is fine). With a summary: it must not claim a
    clean result while any area has an issue."""
    problems = []
    exc = exceptions_in(facts)
    for it in applicable_items(firm):
        a = (answers or {}).get(it.key) or {}
        note = (a.get("note") or "").strip()
        if a.get("answer") not in ANSWERS:
            problems.append(f"answer '{it.area}'")
        elif a.get("answer") == "issue" and not note:
            problems.append(f"say what the issue is under '{it.area}'")
        elif it.key in exc and not note:
            problems.append(f"Plumb's records show an exception under '{it.area}' ({exc[it.key][0].rstrip('.')}): "
                            "mark it as an issue, or add a note saying why it is not one")
    if summary is not None and facts is not None:
        counts = issue_counts(firm, answers, facts)
        if counts["with_issue"] and CLEAN_CLAIMS.search(summary):
            problems.append(f"the summary says the program is clean, but {counts['with_issue']} "
                            f"area{'s have' if counts['with_issue'] != 1 else ' has'} an issue or an exception; "
                            "say what was found and what is being done")
    return problems
