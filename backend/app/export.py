"""Exam binder export: one ZIP with a printable index, register CSVs, review contents and the
evidence chain plus its verification result."""
from __future__ import annotations

import csv
import io
import json
import re
import zipfile
from datetime import date
from html import escape

from sqlalchemy import select
from sqlalchemy.orm import Session

from .binder import (
    agreement_cell,
    annual_pdf,
    build_binder_pdf,
    calendar_history,
    jsonable_review,
    manual_pdf,
    requests_to_rows,
)
from .db import iso, utcnow
from .evidence import event_to_dict, verify_chain
from .models import AnnualReview, CrsDelivery, Deadline, EvidenceEvent, Firm, PolicyManual, Promoter, Review, Vendor
from .services import (
    CRS_OCCASIONS,
    NOTICE_72H_LABEL,
    annual_review_to_dict,
    crs_to_dict,
    deadline_to_dict,
    firm_to_dict,
    policy_to_dict,
    promoter_status,
    promoter_to_dict,
    review_to_dict,
    vendor_to_dict,
)

DISCLAIMER = ("Plumb is a record-keeping tool, not legal advice. The firm's Chief Compliance Officer makes "
              "every compliance decision recorded here.")

VERIFY_SCRIPT = '''"""Independently verify evidence_chain.jsonl from a Plumb export. Python 3, standard library only.

    python3 verify_chain.py                      (from the unzipped binder folder)
    python3 verify_chain.py evidence_chain.jsonl FIRM_ID
"""
import hashlib, json, os, sys

FIRM_ID = __FIRM_ID__

def canonical(o):
    return json.dumps(o, sort_keys=True, separators=(",", ":"), ensure_ascii=False)

here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, "evidence_chain.jsonl")
firm_id = int(sys.argv[2]) if len(sys.argv) > 2 else FIRM_ID
prev, n = "0" * 64, 0
for line in open(path, encoding="utf-8"):
    e = json.loads(line)
    n += 1
    event = {"firm_id": firm_id, "seq": e["seq"], "kind": e["kind"], "payload": e["payload"], "created_at": e["created_at"]}
    h = hashlib.sha256((prev + canonical(event)).encode("utf-8")).hexdigest()
    if e["seq"] != n or e["prev_hash"] != prev or e["hash"] != h:
        print(f"BROKEN at seq {n}"); sys.exit(1)
    prev = h
print(f"OK: {n} events, head {prev}")
'''


def _cell(v) -> str:
    """CSV cell that cannot be interpreted as a spreadsheet formula."""
    if v is None:
        return ""
    if isinstance(v, bool):
        return "yes" if v else "no"
    if isinstance(v, (list, tuple)):
        v = "; ".join(str(x) for x in v)
    s = str(v)
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        s = "'" + s
    return s


def _csv(header: list[str], rows: list[dict]) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(header)
    for r in rows:
        w.writerow([_cell(r.get(h)) for h in header])
    return buf.getvalue()


def _slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:40] or "firm"


def _table(headers: list[str], rows: list[list], empty: str) -> str:
    if not rows:
        return f'<p class="empty">{escape(empty)}</p>'
    th = "".join(f"<th>{escape(h)}</th>" for h in headers)
    body = "".join("<tr>" + "".join(f"<td>{escape('' if c is None else str(c))}</td>" for c in row) + "</tr>"
                   for row in rows)
    return f"<table><thead><tr>{th}</tr></thead><tbody>{body}</tbody></table>"


def _yn(v) -> str:
    return "" if v is None else ("Yes" if v else "No")


def _gather(db: Session, firm: Firm) -> dict:
    """Everything the binder needs, read once."""
    reviews = db.execute(select(Review).where(Review.firm_id == firm.id).order_by(Review.id)).scalars().all()
    promoters = db.execute(select(Promoter).where(Promoter.firm_id == firm.id).order_by(Promoter.id)).scalars().all()
    vendors = db.execute(select(Vendor).where(Vendor.firm_id == firm.id).order_by(Vendor.id)).scalars().all()
    deadlines = db.execute(select(Deadline).where(Deadline.firm_id == firm.id)).scalars().all()
    deadlines.sort(key=lambda d: (d.due_date is None, d.due_date or date.max, d.title))
    events = db.execute(
        select(EvidenceEvent).where(EvidenceEvent.firm_id == firm.id).order_by(EvidenceEvent.seq)
    ).scalars().all()
    manuals = db.execute(select(PolicyManual).where(PolicyManual.firm_id == firm.id)
                         .order_by(PolicyManual.version)).scalars().all()
    annual = db.execute(select(AnnualReview).where(AnnualReview.firm_id == firm.id)
                        .order_by(AnnualReview.period_end, AnnualReview.id)).scalars().all()
    crs = db.execute(select(CrsDelivery).where(CrsDelivery.firm_id == firm.id)
                     .order_by(CrsDelivery.delivered_on, CrsDelivery.id)).scalars().all()
    ev = [event_to_dict(e) for e in events]
    return {
        "review_rows": reviews, "event_rows": events,
        "reviews": [review_to_dict(db, r) for r in reviews],
        "promoters": [promoter_to_dict(p) for p in promoters],
        "vendors": [vendor_to_dict(v) for v in vendors],
        "deadlines": [deadline_to_dict(db, d) for d in deadlines],
        "manuals": [policy_to_dict(db, m) for m in manuals],
        "annual": [annual_review_to_dict(db, r) for r in annual],
        "crs": [crs_to_dict(db, c) for c in crs],
        "events": ev,
        "calendar_history": calendar_history(ev),
    }


def build_binder(db: Session, firm: Firm) -> tuple[bytes, str]:
    """The binder as a PDF only."""
    generated = utcnow()
    data = _gather(db, firm)
    pdf, _ = build_binder_pdf(firm, firm_to_dict(firm), iso(generated) or "", verify_chain(db, firm.id), data)
    return pdf, f"plumb-binder-{_slug(firm.name)}-{generated.date().isoformat()}.pdf"


def build_export(db: Session, firm: Firm) -> tuple[bytes, str]:
    generated = utcnow()
    verification = verify_chain(db, firm.id)
    data = _gather(db, firm)
    reviews, events = data["review_rows"], data["event_rows"]
    rv, pr, vd, dl = data["reviews"], data["promoters"], data["vendors"], data["deadlines"]
    stamp = iso(generated) or ""
    pdf, reqs = build_binder_pdf(firm, firm_to_dict(firm), stamp, verification, data)

    review_csv_rows = []
    for d in rv:
        row = dict(d)
        row["findings_json"] = json.dumps(d["findings"], ensure_ascii=False)
        row["rule_ids"] = " ".join(sorted({f.get("rule_id", "") for f in d["findings"] if f.get("rule_id")}))
        row["content_file"] = f"reviews/{d['id']}.txt"
        review_csv_rows.append(row)

    files: dict[str, str] = {
        "reviews.csv": _csv(["id", "title", "channel", "url", "status", "decision", "decision_notes", "decided_by",
                             "decided_at", "content_sha256", "content_file", "attachment_name", "attachment_sha256",
                             "supersedes_id", "created_by", "created_at", "findings_count", "high_count",
                             "rule_ids", "llm_used", "findings_json"], review_csv_rows),
        "promoters.csv": _csv(["id", "name", "kind", "is_client", "compensated", "compensation_description",
                               "compensation_12m_usd", "written_agreement", "agreement_date",
                               "needs_written_agreement", "gaps", "disclosure_text", "conflicts", "rating_provider",
                               "rating_date", "rating_period", "notes", "archived", "archived_at", "created_at",
                               "updated_at"], pr),
        "vendors.csv": _csv(["id", "name", "service", "touches_customer_info", "due_diligence_date",
                             "notice_72h_evidence", "contract_on_file", "next_review_date", "review_overdue",
                             "notes", "archived", "archived_at", "created_at", "updated_at"], vd),
        "calendar.csv": _csv(["id", "title", "due_date", "standing", "approximate", "custom", "source", "completed",
                              "completed_at", "completed_by", "completion_note", "overdue", "description"], dl),
        "evidence_chain.jsonl": "".join(
            json.dumps(event_to_dict(e), ensure_ascii=False, sort_keys=True) + "\n" for e in events
        ),
        "verify_chain.py": VERIFY_SCRIPT.replace("__FIRM_ID__", str(int(firm.id))),
    }
    for r in reviews:
        files[f"reviews/{r.id}.txt"] = r.content_text or ""

    files["document_request_index.csv"] = _csv(
        ["n", "category", "typically_requested", "status", "where", "binder_section"], requests_to_rows(reqs))
    files["crs_deliveries.csv"] = _csv(["id", "delivered_on", "occasion", "method", "crs_version_date", "recipients",
                                        "reference", "notes", "created_by", "created_at"], data["crs"])
    files["policies/policies.csv"] = _csv(["version", "title", "status", "effective_date", "signed_name", "signed_title",
                                           "adopted_by", "adopted_at", "content_sha256", "generator", "created_by",
                                           "created_at", "updated_at"], data["manuals"])
    binary: dict[str, bytes] = {"binder.pdf": pdf}
    for m in data["manuals"]:
        base = f"policies/v{m['version']}-{m['status']}"
        files[base + ".md"] = m["content"]
        binary[base + ".pdf"] = manual_pdf(firm, m, stamp)
    files["annual_reviews/annual_reviews.csv"] = _csv(
        ["id", "period_start", "period_end", "status", "signed_name", "signed_title", "completed_by", "completed_at",
         "report_sha256"], data["annual"])
    for r in data["annual"]:
        base = f"annual_reviews/{r['period_end']}-{r['id']}-{r['status']}"
        files[base + ".json"] = jsonable_review(r)
        binary[base + ".pdf"] = annual_pdf(firm, r, stamp)

    files["index.html"] = _index_html(firm, generated, verification, rv, pr, vd, dl, data, reqs)

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        first = ["index.html", "document_request_index.csv", "reviews.csv", "promoters.csv", "vendors.csv",
                 "calendar.csv", "crs_deliveries.csv", "evidence_chain.jsonl", "verify_chain.py"]
        for name in first + sorted(k for k in files if k not in first):
            z.writestr(name, files[name])
        for name in sorted(binary):
            z.writestr(name, binary[name])
    filename = f"plumb-binder-{_slug(firm.name)}-{generated.date().isoformat()}.zip"
    return buf.getvalue(), filename


def _index_html(firm: Firm, generated, verification: dict, rv, pr, vd, dl, data: dict, reqs) -> str:
    f = firm_to_dict(firm)
    ok = verification["ok"]
    if ok:
        chain = (f'<p class="ok"><strong>Evidence chain verified.</strong> {verification["length"]} events; '
                 f'head hash <code>{escape(str(verification["head"]))}</code>. Every recorded change links to the '
                 'one before it, so no entry has been altered, removed or back-dated since it was written.</p>')
    else:
        detail = verification.get("reason") or "records disagree with the chain"
        where = f' at event {verification["broken_at"]}' if verification.get("broken_at") else ""
        chain = (f'<p class="bad"><strong>Evidence chain did NOT verify{escape(where)}.</strong> '
                 f'{escape(detail)}.</p>')
        if verification.get("mismatches"):
            chain += _table(["Record", "ID", "Problem"],
                            [[m["record"], m["id"], m["field"]] for m in verification["mismatches"]], "")

    reviews_tbl = _table(
        ["#", "Title", "Channel", "Findings (high)", "Decision", "Decided by", "Decided at", "Content SHA-256"],
        [[d["id"], d["title"], d["channel"], f'{d["findings_count"]} ({d["high_count"]})',
          (d["decision"] or "open").replace("_", " "), d["decided_by"], d["decided_at"], d["content_sha256"][:16] + "…"]
         for d in rv], "No marketing reviews recorded.")
    promoters_tbl = _table(
        ["Name", "Type", "Client", "Paid", "12m comp. ($)", "Written agreement", "Agreement date", "Rating provider",
         "Rating date", "Rating period", "Status"],
        [[p["name"], p["kind"].replace("_", " "), _yn(p["is_client"]), _yn(p["compensated"]),
          p["compensation_12m_usd"], agreement_cell(p), p["agreement_date"], p["rating_provider"],
          p["rating_date"], p["rating_period"],
          promoter_status(p) + (": " + "; ".join(p["gaps"]) if p["gaps"] and not p["archived"] else "")]
         for p in pr], "No promoters, testimonials or ratings recorded.")
    vendors_tbl = _table(
        ["Vendor", "Service", "Customer info", "Due diligence", "72-hour notice evidence", "Contract on file",
         "Next review", "Status"],
        [[v["name"], v["service"], _yn(v["touches_customer_info"]), v["due_diligence_date"],
          NOTICE_72H_LABEL.get(v["notice_72h_evidence"], v["notice_72h_evidence"]), _yn(v["contract_on_file"]),
          v["next_review_date"],
          "archived" if v["archived"] else ("REVIEW OVERDUE" if v["review_overdue"] else "active")]
         for v in vd], "No service providers recorded.")
    cal_tbl = _table(
        ["Due", "Item", "Source", "Status", "Completed", "Evidence note"],
        [[(d["due_date"] or "standing") + (" (approx.)" if d["approximate"] else ""), d["title"], d["source"],
          "done" if d["completed"] else ("OVERDUE" if d["overdue"] else "open"), d["completed_at"],
          d["completion_note"]] for d in dl], "No calendar items.")
    index_tbl = _table(
        ["#", "Category", "Typically requested", "Status", "Where / what to add"],
        [[q.n, q.title, q.asks, q.label, q.where] for q in reqs], "")
    policies_tbl = _table(
        ["Version", "Status", "Effective", "Signed by", "Adopted at", "Files", "SHA-256"],
        [[m["version"], m["status"], m["effective_date"], m["signed_name"], m["adopted_at"],
          f'policies/v{m["version"]}-{m["status"]}.pdf', m["content_sha256"][:16] + "…"] for m in data["manuals"]],
        "No written policies and procedures recorded in Plumb.")
    annual_tbl = _table(
        ["Period", "Status", "Signed by", "Completed", "File", "Report SHA-256"],
        [[f'{r["period_start"]} to {r["period_end"]}', r["status"], r["signed_name"], r["completed_at"],
          f'annual_reviews/{r["period_end"]}-{r["id"]}-{r["status"]}.pdf', (r["report_sha256"] or "")[:16]]
         for r in data["annual"]], "No annual compliance review recorded in Plumb.")
    crs_tbl = _table(
        ["Delivered", "Occasion", "Method", "CRS dated", "Recipients", "Reference"],
        [[c["delivered_on"], CRS_OCCASIONS.get(c["occasion"], c["occasion"]), c["method"].replace("_", " "),
          c["crs_version_date"], c["recipients"], c["reference"]] for c in data["crs"]],
        "No Form CRS deliveries logged.")

    profile_rows = [
        ["Firm", f["name"]], ["CRD", f["crd"] or ""], ["Registration", (f["registration"] or "").upper()],
        ["Fiscal year end", f'{f["fiscal_year_end_month"]:02d}-{f["fiscal_year_end_day"]:02d}'],
        ["Retail clients", _yn(f["has_retail_clients"])], ["Files 13F", _yn(f["files_13f"])],
        ["Private funds", _yn(f["has_private_funds"])], ["Custody", _yn(f["has_custody"])],
    ]
    profile_tbl = "<table>" + "".join(
        f"<tr><th>{escape(k)}</th><td>{escape(str(v))}</td></tr>" for k, v in profile_rows) + "</table>"

    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Compliance record: {escape(firm.name)}</title>
<style>
:root {{ --paper:#ffffff; --ink:#121213; --muted:#5b5a5e; --rule:#d9d6d0; --ok:#1f6b3a; --bad:#b82e29; }}
* {{ box-sizing:border-box; }}
body {{ margin:0 auto; max-width:1100px; padding:32px 24px; background:var(--paper); color:var(--ink);
  font:14px/1.5 -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; }}
h1 {{ font-size:24px; margin:0 0 4px; }} h2 {{ font-size:17px; margin:32px 0 8px; padding-top:12px;
  border-top:2px solid var(--ink); }}
.meta, .empty, .disclaimer {{ color:var(--muted); }}
table {{ width:100%; border-collapse:collapse; margin:8px 0; font-size:12.5px; }}
th, td {{ text-align:left; vertical-align:top; padding:5px 6px; border-bottom:1px solid var(--rule); }}
th {{ font-weight:600; }}
code {{ font:12px ui-monospace, Menlo, monospace; word-break:break-all; }}
.ok {{ color:var(--ok); }} .bad {{ color:var(--bad); }}
ul.files li {{ margin:2px 0; }}
@media print {{ body {{ padding:0; max-width:none; }} h2 {{ break-after:avoid; }} tr {{ break-inside:avoid; }} }}
</style></head>
<body>
<h1>Compliance record: {escape(firm.name)}</h1>
<p class="meta">Generated {escape(iso(generated) or "")} by Plumb. All times UTC.</p>
<p class="disclaimer">{escape(DISCLAIMER)}</p>

<p>The same record as a printable, indexed PDF: <code>binder.pdf</code>.</p>

<h2>Index: typical document request, mapped to this binder</h2>
<p class="meta">Categories commonly found in SEC Division of Examinations initial document request letters to small
advisers. A guide only: the letter the firm receives governs.</p>
{index_tbl}

<h2>1. Evidence chain</h2>
{chain}
<p class="meta">Each event's hash is SHA-256 of the previous hash followed by the canonical JSON of the event.
Verify independently from this folder: <code>python3 verify_chain.py</code></p>

<h2>2. Firm profile</h2>
{profile_tbl}

<h2>Written policies and procedures (Rule 206(4)-7)</h2>
{policies_tbl}

<h2>Annual compliance reviews (Rule 206(4)-7(b))</h2>
{annual_tbl}

<h2>Form CRS delivery log (Rule 204-5; Rule 204-2(a)(14))</h2>
{crs_tbl}

<h2>3. Marketing review log (Rule 206(4)-1; Rule 204-2(a)(11))</h2>
<p class="meta">Exact reviewed content for each item is in <code>reviews/&lt;id&gt;.txt</code>; its SHA-256 is in
reviews.csv and in the evidence chain.</p>
{reviews_tbl}

<h2>4. Promoters, testimonials, endorsements and third-party ratings</h2>
{promoters_tbl}

<h2>5. Service providers (Regulation S-P)</h2>
{vendors_tbl}

<h2>6. Compliance calendar</h2>
{cal_tbl}

<h2>7. Files in this binder</h2>
<ul class="files">
<li><code>binder.pdf</code>: indexed, printable binder; <code>document_request_index.csv</code>: the index above</li>
<li><code>policies/</code>: every policies and procedures version (.md and .pdf); <code>annual_reviews/</code>: review reports</li>
<li><code>crs_deliveries.csv</code>: Form CRS delivery log</li>
<li><code>reviews.csv</code>, <code>reviews/&lt;id&gt;.txt</code>: review log and exact content reviewed</li>
<li><code>promoters.csv</code>, <code>vendors.csv</code>, <code>calendar.csv</code>: registers</li>
<li><code>evidence_chain.jsonl</code>, <code>verify_chain.py</code>: hash chain and an independent verifier</li>
</ul>
</body></html>
"""
