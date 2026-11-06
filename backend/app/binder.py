"""Exam binder PDF, the document request index, and printable PDFs of single records.

The index maps the categories an SEC (or state) examiner typically asks a small adviser for in the
initial document request letter to what this binder holds. It is honest about gaps: categories Plumb
does not hold (client files, trade blotters, email archives, financial statements) are listed as
"Keep with your records", so the CCO knows what else to gather before the exam.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from types import SimpleNamespace
from datetime import date

from .annual_review import ITEM_BY_KEY, applicable_items, area_status, exceptions_in, issue_counts
from .pdf import ALARM, MUTED, OK, Doc, render_markdown
from .policies import DRAFT_NOTICE
from .services import CRS_METHODS, CRS_OCCASIONS, NOTICE_72H_LABEL, promoter_status

DISCLAIMER = ("Plumb is a record-keeping tool, not legal advice. The firm's Chief Compliance Officer makes "
              "every compliance decision recorded here.")
INDEX_NOTE = ("The request categories below follow those commonly found in SEC Division of Examinations initial "
              "document request letters to small investment advisers. They are a guide only: the letter the firm "
              "actually receives governs what must be produced, and when.")


@dataclass
class Request:
    n: int
    title: str
    asks: str
    section: str | None  # anchor key in the binder, None when Plumb holds nothing
    status: str  # held | partial | gap | keep
    where: str
    status_label: str | None = None  # overrides STATUS_LABEL[status] where the generic words would overstate

    @property
    def label(self) -> str:
        return self.status_label or STATUS_LABEL[self.status]


def document_requests(firm, ctx: dict) -> list[Request]:
    """ctx: counts from the record (see build_binder_pdf)."""
    sec_retail = firm.registration == "sec" and firm.has_retail_clients
    adopted = ctx["adopted_manual"]
    r: list[Request] = []

    def add(title, asks, section, status, where, label=None):
        r.append(Request(len(r) + 1, title, asks, section, status, where, label))

    add("Form ADV, Form CRS and firm organization",
        "Current Form ADV Parts 1, 2A and 2B and amendments filed in the period; Form CRS; organization chart and staff list.",
        "profile", "partial",
        "Firm profile and ADV filing deadlines in this binder. Download the filed forms from IARD and add your staff list.")
    add("Written compliance policies and procedures",
        "Policies and procedures in force during the exam period, with dates of adoption (Rule 206(4)-7; Rule 204-2(a)(17)(i)).",
        "policies", "held" if adopted else ("partial" if ctx["draft_manual"] else "gap"),
        (f"Version {adopted.version}, effective {adopted.effective_date}, signed by {adopted.signed_name}."
         if adopted else ("A draft exists but has not been adopted. Adopt it in Plumb." if ctx["draft_manual"]
                          else "None in Plumb. Generate and adopt a manual in Plumb, or add your own.")))
    add("Annual compliance review",
        "Documentation of the most recent annual review of the compliance program (Rule 206(4)-7(b); Rule 204-2(a)(17)(ii)).",
        "annual", "held" if ctx["completed_reviews"] else "gap",
        (f"{ctx['completed_reviews']} completed review report{'s' if ctx['completed_reviews'] != 1 else ''}."
         if ctx["completed_reviews"] else "No completed annual review in Plumb yet."))
    add("Code of ethics and personal trading",
        "Code of ethics, list of access persons, acknowledgements, holdings and transaction reports, pre-clearances (Rule 204A-1).",
        "policies" if adopted or ctx["draft_manual"] else "calendar", "partial",
        "The code is section 3 of the policies; reporting deadlines and completion notes are in the calendar. Keep the reports themselves with your records.")
    # Plumb stores the text of each advertisement (and its hash), not the designed original file, so this
    # category is never fully "in this binder".
    add("Advertising and marketing",
        "Copies of advertisements, review and approval records, testimonials, endorsements, third-party ratings and promoter agreements (Rule 206(4)-1; Rule 204-2(a)(11), (15), (16)).",
        "reviews", "partial" if ctx["reviews"] else "gap",
        (f"{ctx['reviews']} reviewed item{'s' if ctx['reviews'] != 1 else ''} with the text reviewed and its SHA-256 hash, "
         f"and {ctx['promoters']} promoter register entr{'ies' if ctx['promoters'] != 1 else 'y'}. Keep the original "
         "file of each piece as used (PDF, image or page capture) and signed promoter agreements with your records."
         if ctx["reviews"] else "No marketing reviews yet. Review your website and any material in use before the exam."),
        ADS_PARTIAL_LABEL if ctx["reviews"] else None)
    if sec_retail:
        add("Form CRS delivery records",
            "Dates each Form CRS was provided to retail investors (Rule 204-5; Rule 204-2(a)(14)).",
            "crs", "held" if ctx["crs"] else "gap",
            f"{ctx['crs']} deliver{'ies' if ctx['crs'] != 1 else 'y'} logged." if ctx["crs"] else "No deliveries logged in Plumb yet.")
    add("Privacy, Regulation S-P and service providers",
        "Privacy notice, safeguards and incident response program, service provider oversight and 72-hour breach notice (17 CFR 248.30).",
        "vendors", "held" if ctx["vendors"] else "gap",
        (f"{ctx['vendors']} service provider{'s' if ctx['vendors'] != 1 else ''} with due diligence and 72-hour notice "
         "evidence. Keep the privacy notice itself with your records." if ctx["vendors"]
         else "No service providers recorded. Add your custodian, CRM, email and other vendors that hold client data."))
    add("Regulatory filings and deadlines",
        "Evidence of required filings (Form ADV, Form 13F, Form PF, IARD renewal, state filings) and the compliance calendar.",
        "calendar", "held", f"{ctx['deadlines']} calendar item{'s' if ctx['deadlines'] != 1 else ''} with completion notes and history.")
    if firm.has_custody:
        add("Custody",
            "List of qualified custodians, account statements process, surprise examination reports (Rule 206(4)-2).",
            "calendar", "partial", "Surprise examination dates are in the calendar. Keep the accountant's reports with your records.")
    add("Business continuity and information security",
        "Business continuity and succession plan, tests, cybersecurity policies and incidents.",
        "policies" if adopted or ctx["draft_manual"] else "calendar", "partial",
        "Covered in the policies and the yearly continuity test in the calendar. Keep test notes and incident logs.")
    add("Clients, agreements and fees", "Client list with AUM, advisory agreements, fee calculations and invoices.",
        None, "keep", "Plumb holds no client account data. Keep with your records (CRM, custodian, billing system).")
    add("Trading and portfolio management", "Trade blotter, best execution reviews, trade errors, allocations.",
        None, "keep", "Not held in Plumb. Export from your custodian or portfolio system.")
    add("Written communications", "Email and other electronic communications relating to advice and transactions (Rule 204-2(a)(7)).",
        None, "keep", "Not held in Plumb. Produce from your email archiving provider.")
    add("Financial records", "Balance sheet, general ledger, bank statements and bills (Rule 204-2(a)(1)-(6)).",
        None, "keep", "Not held in Plumb. Keep with the firm's accounts.")
    add("Complaints and regulatory correspondence", "Complaint log and correspondence with regulators.",
        None, "keep", "Not held in Plumb. Keep a complaint log with your records.")
    add("Integrity of the compliance record", "Assurance that records are complete and unaltered (Rule 204-2(g) for electronic records).",
        "chain", "held" if ctx["chain_ok"] else "gap",
        f"Evidence chain of {ctx['chain_length']} events {'verified' if ctx['chain_ok'] else 'did NOT verify'} at export; verifiable independently with verify_chain.py.")
    return r


STATUS_LABEL = {"held": "In this binder", "partial": "Partly in this binder", "gap": "Missing in Plumb",
                "keep": "Keep with your records"}
ADS_PARTIAL_LABEL = "Partly: text of each piece; keep the original file"
STATUS_COLOR = {"held": OK, "partial": None, "gap": ALARM, "keep": MUTED}


def requests_to_rows(reqs: list[Request]) -> list[dict]:
    return [{"n": q.n, "category": q.title, "typically_requested": q.asks, "status": q.label,
             "where": q.where, "binder_section": q.section or ""} for q in reqs]


def agreement_cell(p: dict) -> str:
    """Written agreement column. Ratings have no written-agreement condition (Rule 206(4)-1(c))."""
    if p["kind"] == "third_party_rating":
        return "n/a (rating)"
    return _yn(p["written_agreement"])


def _yn(v) -> str:
    return "" if v is None else ("Yes" if v else "No")


def _short(h: str | None, n: int = 16) -> str:
    return (h or "")[:n]


def display_content(m: dict) -> str:
    """Once adopted, the generator's draft banner is replaced (for display and print only; the stored,
    hashed text is unchanged) by a line saying which version is in force."""
    if m["status"] != "adopted":
        return m["content"]
    return m["content"].replace(
        f"> {DRAFT_NOTICE}",
        f"> Adopted version {m['version']}, effective {m['effective_date']}, signed by {m['signed_name']}. "
        "Plumb is a record-keeping tool, not legal advice.")


def manual_body(doc: Doc, m: dict, nested: bool = False) -> None:
    """Render one manual version (dict from policy_to_dict) into doc."""
    render_markdown(doc, display_content(m), nested)
    (doc.h2 if nested else doc.h1)("Sign-off")
    if m["status"] == "adopted":
        doc.status(f"Adopted. Version {m['version']}, effective {m['effective_date']}.", True)
        doc.kv([("Signed by", f"{m['signed_name']}, {m['signed_title'] or ''}".strip(", ")),
                ("Recorded in Plumb by", m["adopted_by"] or ""), ("Signed at", m["adopted_at"] or ""),
                ("Content SHA-256", m["content_sha256"])])
    else:
        doc.status(f"DRAFT version {m['version']}. Not adopted: not yet the firm's policy.", False)
        doc.kv([("Content SHA-256", m["content_sha256"]), ("Last edited", m["updated_at"] or "")])


def annual_body(doc: Doc, firm, r: dict) -> None:
    items = [it for it in applicable_items(firm)]
    facts = r.get("facts") or {}
    answers = r.get("answers") or {}
    label = {"ok": "Reviewed, no issue", "issue": "ISSUE FOUND", "na": "Not applicable",
             "flagged_ok": "FLAGGED in the records; CCO judged no issue (see note)", "unanswered": "Not answered"}
    exc = exceptions_in(facts)
    doc.kv([("Review period", f"{r['period_start']} to {r['period_end']}"),
            ("Status", "Completed and signed" if r["status"] == "completed" else "Draft, not completed"),
            ("Signed by", f"{r['signed_name'] or ''}{', ' + r['signed_title'] if r['signed_title'] else ''}"),
            ("Completed at", r["completed_at"] or ""), ("Report SHA-256", r["report_sha256"] or "")])
    counts = issue_counts(firm, answers, facts)
    head = f"{len(items)} areas reviewed, {counts['with_issue']} with an issue"
    if counts["flagged"]:
        head += (f" ({len(counts['marked'])} marked by the CCO, {len(counts['flagged'])} flagged by exceptions in "
                 "Plumb's records)")
    doc.h3(head)
    rows, colors = [], []
    for it in items:
        a = answers.get(it.key) or {}
        st = area_status(a.get("answer"), it.key in exc)
        rows.append([it.area, label[st], (a.get("note") or "").strip(),
                     " ".join(facts.get(it.key, [])), it.citation])
        colors.append([None, ALARM if st in ("issue", "flagged_ok") else (OK if st == "ok" else MUTED), None,
                       ALARM if it.key in exc else MUTED, MUTED])
    doc.table(["Area", "Result", "CCO note", "From Plumb's records", "Rule"], rows, [1.3, 1, 2, 2.2, 1.2], size=8,
              colors=colors)
    doc.h3("Summary of the review")
    doc.p(r.get("summary") or "None recorded.")
    doc.h3("Actions and recommendations")
    doc.p(r.get("actions") or "None recorded.")


def manual_pdf(firm, m: dict, generated: str) -> bytes:
    doc = Doc(f"{m['title']} v{m['version']}", f"{firm.name} · Policies and procedures v{m['version']} · "
              f"{'adopted' if m['status'] == 'adopted' else 'DRAFT'} · printed {generated}")
    manual_body(doc, m)
    return doc.render()


def annual_pdf(firm, r: dict, generated: str) -> bytes:
    doc = Doc(f"Annual compliance review {r['period_end']}", f"{firm.name} · Annual compliance review "
              f"{r['period_start']} to {r['period_end']} · printed {generated}")
    doc.eyebrow("Annual compliance review · Rule 206(4)-7(b)")
    doc.title_block(firm.name, 20)
    doc.muted(DISCLAIMER)
    annual_body(doc, firm, r)
    return doc.render()


def readiness_ctx(data: dict, verification: dict) -> dict:
    adopted = [m for m in data["manuals"] if m["status"] == "adopted"]
    return {
        "adopted_manual": SimpleNamespace(**adopted[-1]) if adopted else None,
        "draft_manual": any(m["status"] == "draft" for m in data["manuals"]),
        "completed_reviews": sum(1 for r in data["annual"] if r["status"] == "completed"),
        "reviews": len(data["reviews"]), "promoters": len([p for p in data["promoters"] if not p["archived"]]),
        "vendors": len([v for v in data["vendors"] if not v["archived"]]), "deadlines": len(data["deadlines"]),
        "crs": len(data["crs"]), "chain_ok": verification["ok"], "chain_length": verification["length"],
    }


def build_binder_pdf(firm, f: dict, generated: str, verification: dict, data: dict) -> tuple[bytes, list[Request]]:
    """data: dicts of reviews, promoters, vendors, deadlines, manuals, annual, crs, events, calendar_history."""
    adopted = [m for m in data["manuals"] if m["status"] == "adopted"]
    drafts = [m for m in data["manuals"] if m["status"] == "draft"]
    completed = [r for r in data["annual"] if r["status"] == "completed"]
    reqs = document_requests(firm, readiness_ctx(data, verification))
    footer = f"{firm.name} · Exam binder generated {generated} · Not legal advice"
    body = Doc(f"Exam binder: {firm.name}", footer)

    # A. Evidence chain
    body.h1("A. Integrity of this record", anchor="chain")
    if verification["ok"]:
        body.status(f"Evidence chain verified: {verification['length']} events, nothing altered, removed or back-dated.", True)
    else:
        where = f" at event {verification['broken_at']}" if verification.get("broken_at") else ""
        body.status(f"Evidence chain did NOT verify{where}: {verification.get('reason') or 'records disagree with the chain'}.", False)
    body.kv([("Events", str(verification["length"])), ("Head hash", verification.get("head") or "none")])
    body.muted("Every change to this record is appended to a per-firm hash chain: each event's hash is SHA-256 of the "
               "previous hash followed by the canonical JSON of the event. The ZIP contains evidence_chain.jsonl and "
               "verify_chain.py (Python 3, standard library only), so anyone can recompute every hash without "
               "relying on Plumb.")

    # B. Profile
    body.h1("B. Firm profile", anchor="profile")
    body.kv([("Firm", f["name"]), ("CRD", f["crd"] or ""), ("Registration", (f["registration"] or "").upper()),
             ("Website", f["website"] or ""),
             ("Fiscal year end", f'{f["fiscal_year_end_month"]:02d}-{f["fiscal_year_end_day"]:02d}'),
             ("Retail clients", _yn(f["has_retail_clients"])), ("Custody", _yn(f["has_custody"])),
             ("Private funds", _yn(f["has_private_funds"])), ("Files Form 13F", _yn(f["files_13f"])),
             ("Owner is sole access person", _yn(f["sole_access_person"])),
             ("Record opened in Plumb", f["created_at"] or "")])

    # C. Policies
    body.h1("C. Written policies and procedures", anchor="policies")
    if data["manuals"]:
        body.table(["Version", "Status", "Effective", "Signed by", "Adopted at", "SHA-256"],
                   [[m["version"], m["status"], m["effective_date"] or "", m["signed_name"] or "", m["adopted_at"] or "",
                     _short(m["content_sha256"])] for m in data["manuals"]], [0.7, 0.8, 1, 1.5, 1.5, 1.4])
        current = adopted[-1] if adopted else drafts[-1]
        body.p(f"Full text of version {current['version']} ({'in force' if adopted else 'draft, not adopted'}) follows. "
               "Every version, with its hash, is in the ZIP under policies/.", color=MUTED, size=9)
        manual_body(body, current, nested=True)
    else:
        body.status("No written policies and procedures recorded in Plumb.", False)
        body.muted("Rule 206(4)-7 requires them for SEC-registered advisers. Generate a draft in Plumb under Policies, "
                   "edit it to match how the firm works, and adopt it.")

    # D. Annual review
    body.h1("D. Annual compliance reviews", anchor="annual")
    if data["annual"]:
        body.table(["Period", "Status", "Signed by", "Completed", "Report SHA-256"],
                   [[f"{r['period_start']} to {r['period_end']}", r["status"], r["signed_name"] or "", r["completed_at"] or "",
                     _short(r["report_sha256"])] for r in data["annual"]], [1.8, 0.9, 1.4, 1.4, 1.3])
        if completed:
            body.h2(f"Most recent report: {completed[-1]['period_start']} to {completed[-1]['period_end']}")
            annual_body(body, firm, completed[-1])
    else:
        body.status("No annual compliance review recorded in Plumb.", False)

    # E. Marketing
    body.h1("E. Marketing review log", anchor="reviews")
    body.muted("Rule 206(4)-1; Rule 204-2(a)(11). The exact content of each item is in the ZIP under reviews/<id>.txt; "
               "its SHA-256 hash is shown here and recorded in the evidence chain.")
    body.table(["#", "Opened", "Title", "Channel", "Findings (high)", "Decision", "Decided by / at", "Content SHA-256"],
               [[d["id"], (d["created_at"] or "")[:10], d["title"], d["channel"], f'{d["findings_count"]} ({d["high_count"]})',
                 (d["decision"] or "OPEN").replace("_", " "), f'{d["decided_by"] or ""} {(d["decided_at"] or "")[:10]}',
                 _short(d["content_sha256"], 12)] for d in data["reviews"]],
               [0.4, 0.9, 2.2, 0.9, 0.8, 1.1, 1.6, 1.3], size=7.5, empty="No marketing reviews recorded.")
    body.h2("Promoters, testimonials, endorsements and third-party ratings")
    body.table(["Name", "Type", "Client", "Paid", "12m $", "Agreement", "Rating date / period / provider", "Status"],
               [[p["name"], p["kind"].replace("_", " "), _yn(p["is_client"]), _yn(p["compensated"]),
                 p["compensation_12m_usd"] or "", f'{agreement_cell(p)} {p["agreement_date"] or ""}'.strip(),
                 " / ".join(x for x in [p["rating_date"], p["rating_period"], p["rating_provider"]] if x),
                 promoter_status(p)]
                for p in data["promoters"]], [1.4, 1, 0.6, 0.5, 0.6, 1, 1.8, 1.1], size=7.5,
               empty="No promoters, testimonials or ratings recorded.")

    # F. Vendors
    body.h1("F. Service provider oversight (Regulation S-P)", anchor="vendors")
    body.table(["Vendor", "Service", "Customer info", "Due diligence", "72-hour notice evidence", "Next review", "Status"],
               [[v["name"], v["service"] or "", _yn(v["touches_customer_info"]), v["due_diligence_date"] or "",
                 NOTICE_72H_LABEL.get(v["notice_72h_evidence"], v["notice_72h_evidence"]), v["next_review_date"] or "",
                 "archived" if v["archived"] else ("REVIEW OVERDUE" if v["review_overdue"] else "active")]
                for v in data["vendors"]], [1.3, 1.3, 0.8, 0.9, 1.4, 0.9, 1], size=7.5,
               empty="No service providers recorded.")

    # G. CRS
    if data["crs"] or (firm.registration == "sec" and firm.has_retail_clients):
        body.h1("G. Form CRS delivery log", anchor="crs")
        body.muted("Rule 204-5; Rule 204-2(a)(14). Plumb records dates and counts, not client names.")
        body.table(["Delivered", "Occasion", "Method", "CRS dated", "Recipients", "Reference"],
                   [[c["delivered_on"], CRS_OCCASIONS.get(c["occasion"], c["occasion"]), CRS_METHODS.get(c["method"], c["method"]),
                     c["crs_version_date"] or "", c["recipients"], c["reference"] or ""] for c in data["crs"]],
                   [0.9, 2.4, 0.9, 0.9, 0.8, 1.3], empty="No Form CRS deliveries logged.")

    # H. Calendar
    body.h1("H. Compliance calendar and history", anchor="calendar")
    dl = data["deadlines"]
    done = [d for d in dl if d["completed"]]
    open_ = [d for d in dl if not d["completed"]]
    body.h2("Completed, with evidence notes")
    body.table(["Due", "Item", "Completed", "By", "Evidence note"],
               [[d["due_date"] or "standing", d["title"], (d["completed_at"] or "")[:10], d["completed_by"] or "",
                 d["completion_note"] or ""] for d in done], [0.8, 2.2, 0.9, 1.3, 2.4], size=7.5,
               empty="No calendar items completed yet.")
    body.h2("Open and upcoming")
    body.table(["Due", "Item", "Source", "Status"],
               [[(d["due_date"] or "standing") + (" (approx.)" if d["approximate"] else ""), d["title"], d["source"] or "",
                 "OVERDUE" if d["overdue"] else "open"] for d in open_], [1, 2.8, 2, 0.8], size=7.5,
               colors=[[None, None, None, ALARM if d["overdue"] else None] for d in open_], empty="Nothing open.")
    body.h2("Calendar history (from the evidence chain)")
    body.table(["When (UTC)", "Event", "Detail", "Event hash"],
               [[e["created_at"], e["kind"], e["detail"], _short(e["hash"], 12)] for e in data["calendar_history"]],
               [1.3, 1.2, 3, 1], size=7.5, empty="No calendar events.")

    # I. Event log
    body.h1("I. Evidence chain event log", anchor="events")
    evs = data["events"]
    shown = evs[-400:]
    if len(evs) > len(shown):
        body.muted(f"The most recent {len(shown)} of {len(evs)} events. The complete chain is in evidence_chain.jsonl.")
    body.table(["Seq", "When (UTC)", "Event", "Actor", "Hash"],
               [[e["seq"], e["created_at"], e["kind"], (e["payload"] or {}).get("actor", "") if isinstance(e["payload"], dict) else "",
                 _short(e["hash"], 16)] for e in shown], [0.5, 1.4, 1.5, 2, 1.4], size=7.5, empty="No events.")

    # J. Files
    body.h1("J. Files in the ZIP", anchor="files")
    body.bullets([
        "binder.pdf: this document.",
        "document_request_index.csv: the index on page 2, as a spreadsheet.",
        "index.html: the same record as a web page that prints cleanly.",
        "policies/: every policies and procedures version (.md text and .pdf) with policies.csv.",
        "annual_reviews/: each annual review as .json (answers and facts) and .pdf, with annual_reviews.csv.",
        "reviews.csv and reviews/<id>.txt: marketing review log and the exact content reviewed.",
        "promoters.csv, vendors.csv, calendar.csv, crs_deliveries.csv: registers.",
        "evidence_chain.jsonl and verify_chain.py: the hash chain and an independent verifier.",
    ])

    def front(page_of: dict[str, int]) -> Doc:
        d = Doc(body.title, footer)
        d.eyebrow("Exam binder · compliance record")
        d.space(30)
        d.title_block(firm.name, 26)
        bits = [f"CRD {f['crd']}" if f["crd"] else None, "SEC-registered" if f["registration"] == "sec" else "State-registered"]
        d.p(" · ".join(b for b in bits if b), color=MUTED, size=11)
        d.space(10)
        d.kv([("Generated", f"{generated} (UTC)"), ("Record kept in Plumb since", (f["created_at"] or "")[:10]),
              ("Evidence chain", f"{'verified' if verification['ok'] else 'NOT verified'}, {verification['length']} events"),
              ("Head hash", verification.get("head") or "none")], 0.32)
        held = sum(1 for q in reqs if q.status == "held")
        gaps = [q for q in reqs if q.status == "gap"]
        d.status(f"{held} of {len(reqs)} typical request categories are fully in this binder." if not gaps else
                 f"{held} of {len(reqs)} typical request categories are fully in this binder; {len(gaps)} missing in Plumb: "
                 + ", ".join(q.title.lower() for q in gaps) + ".", not gaps)
        d.muted(DISCLAIMER)
        d.page_break()
        d.h1("Index: typical document request, mapped to this binder")
        d.muted(INDEX_NOTE)
        rows, colors = [], []
        for q in reqs:
            page = f"p. {page_of[q.section]}" if q.section and q.section in page_of else ""
            rows.append([q.n, q.title, q.asks, q.label, q.where, page])
            colors.append([None, None, MUTED, STATUS_COLOR[q.status], None, None])
        d.table(["#", "Category", "Typically requested", "Status", "Where / what to add", "Page"], rows,
                [0.3, 1.3, 2.2, 1, 2.2, 0.5], size=7.5, colors=colors)
        d.h2("Contents")
        for key, label in [("chain", "A. Integrity of this record"), ("profile", "B. Firm profile"),
                           ("policies", "C. Written policies and procedures"), ("annual", "D. Annual compliance reviews"),
                           ("reviews", "E. Marketing review log and promoters"), ("vendors", "F. Service provider oversight"),
                           ("crs", "G. Form CRS delivery log"), ("calendar", "H. Compliance calendar and history"),
                           ("events", "I. Evidence chain event log"), ("files", "J. Files in the ZIP")]:
            if key in page_of:
                d.toc_line(label, key)
        return d

    return body.render(front), reqs


def calendar_history(events: list[dict]) -> list[dict]:
    out = []
    for e in events:
        if not (e["kind"].startswith("deadline.") or e["kind"] == "calendar.regenerated"):
            continue
        p = e["payload"] if isinstance(e["payload"], dict) else {}
        if e["kind"] == "calendar.regenerated":
            detail = f"Generated from profile: {len(p.get('added') or [])} added, {len(p.get('removed') or [])} removed"
        elif e["kind"] == "deadline.completed":
            detail = f"{p.get('title', '')} (due {p.get('due_date') or 'standing'}) completed: {p.get('note') or 'no note'}"
        else:
            detail = f"{p.get('title', '')} due {p.get('due_date') or ''}"
        out.append({"created_at": e["created_at"], "kind": e["kind"], "detail": detail, "hash": e["hash"]})
    return out


def jsonable_review(r: dict) -> str:
    return json.dumps(r, ensure_ascii=False, sort_keys=True, indent=2)


__all__ = ["build_binder_pdf", "manual_pdf", "annual_pdf", "document_requests", "requests_to_rows",
           "calendar_history", "jsonable_review", "ITEM_BY_KEY", "date"]
