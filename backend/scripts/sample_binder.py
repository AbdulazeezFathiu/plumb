"""Build the public sample exam binder (frontend/public/sample-binder.pdf) for a FICTIONAL firm.

Runs the real app against a throwaway sqlite database: signs up a made-up two-person firm, records
a few reviews, register entries, vendors, a policies manual and an annual review, then exports the
binder PDF exactly as a customer would get it. Every name is invented and labeled as fictional.

    cd backend && uv run python scripts/sample_binder.py
"""
from __future__ import annotations

import os
import sys
import tempfile
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
tmp = Path(tempfile.mkdtemp(prefix="plumb-sample-")) / "sample.db"
os.environ.update({
    "DATABASE_URL": f"sqlite:///{tmp}", "ENV": "test", "AUTO_MIGRATE": "false",
    "APP_BASE_URL": "http://localhost:5173", "SESSION_SECRET": "sample", "ANTHROPIC_API_KEY": "",
    "STRIPE_SECRET_KEY": "", "RESEND_API_KEY": "", "TRUST_PROXY": "false",
})
os.environ.pop("VERCEL", None)

from fastapi.testclient import TestClient  # noqa: E402

from app import db as dbmod  # noqa: E402
from app.main import app  # noqa: E402
from app.migrate import upgrade  # noqa: E402
from app.models import Firm  # noqa: E402

FIRM = "Sample Advisers LLC (sample, fictional firm)"
CCO = "Jordan Sample (fictional CCO)"
OUT = ROOT.parent / "frontend" / "public" / "sample-binder.pdf"


def ok(r, code=(200, 201)):
    assert r.status_code in code, (r.status_code, r.text)
    return r.json() if r.content and r.headers.get("content-type", "").startswith("application/json") else r


def main() -> None:
    upgrade(f"sqlite:///{tmp}")
    today = date.today()
    with TestClient(app, headers={"X-Requested-With": "plumb"}) as c:
        me = ok(c.post("/api/auth/signup", json={"email": "cco@sample-advisers.example", "password": "sample binder pass 1",
                                                  "firm_name": FIRM}))
        with dbmod.SessionLocal() as s:
            f = s.get(Firm, me["firm"]["id"])
            f.plan, f.plan_status = "monthly", "active"
            s.commit()
        ok(c.patch("/api/firm", json={"website": "https://sample-advisers.example", "registration": "sec",
                                      "has_retail_clients": True, "has_custody": False, "iar_ce_state": True}))

        r1 = ok(c.post("/api/reviews", json={"title": "Website home page", "channel": "website", "content_text":
            "Sample Advisers LLC. Fee-only planning for families. Rated a Five Star Wealth Manager. "
            "Our clients say: they made retirement planning simple. (J. P.)"}))
        ok(c.post(f"/api/reviews/{r1['id']}/decision", json={"decision": "approved_with_changes", "notes":
            "Added the award date, period, provider and fee statement under the rating, and 'J. P. is a current client "
            "and was not paid' beside the quote."}))
        r2 = ok(c.post("/api/reviews", json={"title": "LinkedIn post, client shout-out", "channel": "social", "content_text":
            "So grateful for clients like Sam, who told us working with us changed her retirement plans!"}))
        ok(c.post(f"/api/reviews/{r2['id']}/decision", json={"decision": "rejected", "notes":
            "Client testimonial without the required disclosures. Reposted with 'Sam is a current client and was not "
            "compensated' as a new review."}))
        r3 = ok(c.post("/api/reviews", json={"title": "Q3 client letter", "channel": "newsletter", "content_text":
            "Markets were mixed this quarter. Here is what we are watching and how we rebalance."}))
        ok(c.post(f"/api/reviews/{r3['id']}/decision", json={"decision": "approved", "notes": ""}))

        ok(c.post("/api/promoters", json={"name": "Five Star Wealth Manager award (sample)", "kind": "third_party_rating",
                                          "compensated": True, "compensation_12m_usd": 1290,
                                          "compensation_description": "Fee to use the award",
                                          "rating_provider": "Five Star Professional", "rating_date": "2026-09-01",
                                          "rating_period": "Jan 2025 to Jun 2026",
                                          "disclosure_text": "Awarded Sept 2026 for Jan 2025 to Jun 2026; a fee was paid to use it."}))
        ok(c.post("/api/promoters", json={"name": "J. P. (fictional client)", "kind": "testimonial", "is_client": True,
                                          "compensated": False, "disclosure_text": "J. P. is a current client and was not paid."}))
        ok(c.post("/api/promoters", json={"name": "Coastal CPA Group (fictional)", "kind": "endorsement", "is_client": False,
                                          "compensated": True, "compensation_12m_usd": 2400, "written_agreement": True,
                                          "agreement_date": (today - timedelta(days=300)).isoformat(),
                                          "disclosure_text": "Not a client; paid for referrals; conflicts stated."}))
        for name, svc, ev in [("Custodian (sample)", "Custody, client accounts", "terms"),
                              ("CRM provider (sample)", "Client contact records", "contract"),
                              ("Email archiving (sample)", "Email retention", "attestation"),
                              ("Plumb", "Compliance records", "contract")]:
            ok(c.post("/api/vendors", json={"name": name, "service": svc, "touches_customer_info": True,
                                            "due_diligence_date": (today - timedelta(days=60)).isoformat(),
                                            "notice_72h_evidence": ev,
                                            "next_review_date": (today + timedelta(days=300)).isoformat()}))

        d = ok(c.post("/api/policies/generate", json={"answers": {
            "cco_name": CCO, "staff_count": 2, "services": ["portfolio_management", "financial_planning"],
            "channels": ["website", "social", "newsletter"], "custody": "fee_deduction", "testimonials": True,
            "vendors": ["Custodian (sample)", "CRM provider (sample)"]}}))
        ok(c.post(f"/api/policies/{d['id']}/adopt", json={"signed_name": CCO, "effective_date": today.isoformat(),
                                                          "confirm": True}))
        ar = ok(c.post("/api/annual-reviews", json={"period_start": (today - timedelta(days=200)).isoformat(),
                                                    "period_end": today.isoformat()}))
        answers = {it["key"]: {"answer": "ok", "note": "Tested; no exceptions (sample)."} for it in ar["items"]}
        ok(c.patch(f"/api/annual-reviews/{ar['id']}", json={"answers": answers, "summary":
            "First annual review since registration (sample, fictional firm). The program works as designed."}))
        ok(c.post(f"/api/annual-reviews/{ar['id']}/complete", json={"signed_name": CCO, "confirm": True}))
        ok(c.post("/api/crs-deliveries", json={"delivered_on": today.isoformat(), "occasion": "new_client", "method": "email"}))

        pdf = c.get("/api/export/pdf")
        assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF-"), pdf.text[:200]
        OUT.write_bytes(pdf.content)
        print(f"wrote {OUT} ({len(pdf.content)} bytes)")


if __name__ == "__main__":
    main()
