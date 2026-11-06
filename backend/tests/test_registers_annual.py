"""Register logic and the annual review: ratings are not promoters, exceptions show as issues,
and the policies template designates the CCO in one clean sentence."""
import csv
import io
import zipfile
from datetime import date, timedelta
from types import SimpleNamespace

import pytest

from app import annual_review as ar
from app import policies as pol
from app.services import needs_written_agreement, promoter_gaps

TODAY = date.today()

FIVE_STAR = {"name": "Five Star Wealth Manager award", "kind": "third_party_rating", "compensated": True,
             "compensation_12m_usd": 1290, "compensation_description": "Fee to use the award",
             "rating_provider": "Five Star Professional", "rating_date": "2026-09-01",
             "rating_period": "Jan 2025 to Jun 2026",
             "disclosure_text": "Awarded Sept 2026 for Jan 2025 to Jun 2026 by Five Star Professional; a fee was paid to use it."}


def _p(**kw):
    base = dict(kind="endorsement", compensated=False, compensation_12m_usd=None, written_agreement=False,
                disclosure_text="Not a client; paid.", rating_date=None, rating_period=None, rating_provider=None)
    base.update(kw)
    return SimpleNamespace(**base)


# --- (a) third-party ratings are governed by 206(4)-1(c), not the promoter agreement rule ---------


def test_rating_fee_is_never_a_missing_promoter_agreement():
    rating = _p(kind="third_party_rating", compensated=True, compensation_12m_usd=5000, rating_date=date(2026, 9, 1),
                rating_period="2025", rating_provider="Five Star Professional",
                disclosure_text="Rated 2026 for 2025 by Five Star Professional; a fee was paid.")
    assert not needs_written_agreement(rating)
    assert promoter_gaps(rating) == []
    promoter = _p(compensated=True, compensation_12m_usd=1001)
    assert needs_written_agreement(promoter)
    assert [c for c, _ in promoter_gaps(promoter)] == ["TE-4"]
    assert not needs_written_agreement(_p(compensated=True, compensation_12m_usd=1000))  # de minimis


@pytest.mark.parametrize("change,code", [
    ({"rating_date": None}, "TR-1/2"),
    ({"rating_period": ""}, "TR-1/2"),
    ({"rating_provider": None}, "TR-3"),
    ({"disclosure_text": ""}, "TR"),
    ({"disclosure_text": "Rated 2026 for 2025 by Five Star Professional."}, "TR-4"),  # paid, fee not disclosed
])
def test_rating_checked_on_the_c_conditions(change, code):
    fields = dict(kind="third_party_rating", compensated=True, compensation_12m_usd=1290, rating_date=date(2026, 9, 1),
                  rating_period="2025", rating_provider="Five Star Professional",
                  disclosure_text="Rated 2026 for 2025 by Five Star Professional; a fee was paid.")
    fields.update(change)
    assert code in [c for c, _ in promoter_gaps(_p(**fields))]
    assert not needs_written_agreement(_p(**fields))


def test_unpaid_rating_needs_no_fee_disclosure():
    r = _p(kind="third_party_rating", compensated=False, rating_date=date(2026, 9, 1), rating_period="2025",
           rating_provider="Barron's", disclosure_text="Barron's, 2026, based on 2025 data. No compensation.")
    assert promoter_gaps(r) == []


def test_rating_register_api_binder_and_csv(client, paid):
    rating = client.post("/api/promoters", json=FIVE_STAR).json()
    assert rating["needs_written_agreement"] is False and rating["gaps"] == []
    unpaid_agreementless = client.post("/api/promoters", json={
        "name": "Coastal CPA", "kind": "endorsement", "compensated": True, "compensation_12m_usd": 2400,
        "disclosure_text": "Not a client; paid for referrals."}).json()
    assert unpaid_agreementless["needs_written_agreement"] is True
    bad_rating = client.post("/api/promoters", json={**FIVE_STAR, "name": "Undated award", "rating_date": None}).json()
    assert bad_rating["needs_written_agreement"] is False and bad_rating["gaps"]

    z = zipfile.ZipFile(io.BytesIO(client.get("/api/export").content))
    rows = {r["name"]: r for r in csv.DictReader(io.StringIO(z.read("promoters.csv").decode()))}
    assert rows["Five Star Wealth Manager award"]["needs_written_agreement"] == "no"
    assert rows["Coastal CPA"]["needs_written_agreement"] == "yes"
    html = z.read("index.html").decode()
    row = html.split("Five Star Wealth Manager award", 1)[1].split("</tr>", 1)[0]
    assert "AGREEMENT MISSING" not in row and "n/a (rating)" in row
    undated = html.split("Undated award", 1)[1].split("</tr>", 1)[0]
    assert "RATING DISCLOSURE GAP" in undated and "AGREEMENT MISSING" not in undated


# --- (b) annual review: exceptions in the facts are issues -------------------------------------


def _all_ok(items, note=""):
    return {i["key"]: {"answer": "ok", "note": note} for i in items}


def _adopt(client):
    d = client.post("/api/policies/generate", json={"answers": {"cco_name": "Dana Whitfield"}}).json()
    client.post(f"/api/policies/{d['id']}/adopt", json={"signed_name": "Dana Whitfield",
                                                        "effective_date": TODAY.isoformat(), "confirm": True})


def test_rating_fee_does_not_flag_the_promoters_area(client, paid):
    _adopt(client)
    client.post("/api/promoters", json=FIVE_STAR)
    r = client.post("/api/annual-reviews", json={"period_start": (TODAY - timedelta(days=100)).isoformat(),
                                                 "period_end": TODAY.isoformat()}).json()
    assert "promoters" not in r["exceptions"]
    assert not any("no written agreement" in f for f in r["facts"]["promoters"])


def test_exception_shows_as_issue_and_blocks_a_clean_sign_off(client, paid):
    _adopt(client)
    client.post("/api/promoters", json={"name": "Jane", "kind": "endorsement", "compensated": True,
                                        "compensation_12m_usd": 5000, "disclosure_text": "Paid, not a client."})
    client.post("/api/vendors", json={"name": "Orion", "notice_72h_evidence": "contract",
                                      "due_diligence_date": (TODAY - timedelta(days=400)).isoformat(),
                                      "next_review_date": (TODAY - timedelta(days=35)).isoformat()})
    r = client.post("/api/annual-reviews", json={"period_start": (TODAY - timedelta(days=200)).isoformat(),
                                                 "period_end": TODAY.isoformat()}).json()
    assert set(r["exceptions"]) == {"promoters", "privacy"}
    assert "Jane" in r["exceptions"]["promoters"][0] and "overdue: Orion" in r["exceptions"]["privacy"][0]
    assert r["issue_counts"]["with_issue"] == 2  # flagged before anyone answers
    sign = {"signed_name": "Dana Whitfield", "confirm": True}

    # Everything marked fine, no notes, and a summary claiming a clean program: refused.
    saved = client.patch(f"/api/annual-reviews/{r['id']}", json={
        "answers": _all_ok(r["items"]), "summary": "0 with an issue. The program works as designed."}).json()
    assert saved["issue_counts"]["flagged"] == ["promoters", "privacy"]
    bad = client.post(f"/api/annual-reviews/{r['id']}/complete", json=sign)
    assert bad.status_code == 422
    assert "exception" in bad.json()["detail"] and "Testimonials" in bad.json()["detail"]

    # Notes added, but the summary still claims a clean result: refused.
    client.patch(f"/api/annual-reviews/{r['id']}", json={"answers": {
        "promoters": {"answer": "issue", "note": "Jane's agreement missing; signing this week."},
        "privacy": {"answer": "ok", "note": "Orion re-reviewed by phone; written review booked."}}})
    bad = client.post(f"/api/annual-reviews/{r['id']}/complete", json=sign)
    assert bad.status_code == 422 and "summary" in bad.json()["detail"]

    client.patch(f"/api/annual-reviews/{r['id']}", json={
        "summary": "Two exceptions: a missing promoter agreement (being signed) and an overdue vendor review."})
    done = client.post(f"/api/annual-reviews/{r['id']}/complete", json=sign)
    assert done.status_code == 200, done.text
    d = done.json()
    assert d["issue_counts"]["with_issue"] == 2 and d["exceptions"]["privacy"]  # frozen with the report

    from tests.test_program import _pdf_text
    t = _pdf_text(client.get(f"/api/annual-reviews/{r['id']}/pdf").content)
    assert "2 with an issue" in t and "0 with an issue" not in t
    assert "ISSUE FOUND" in t and "FLAGGED" in t


def test_validate_for_completion_unit():
    firm = SimpleNamespace(registration="sec", has_retail_clients=True)
    facts = {"privacy": ["1 provider.", ar.EXCEPTION_PREFIX + "1 vendor review overdue: X."]}
    answers = {it.key: {"answer": "ok", "note": ""} for it in ar.applicable_items(firm)}
    probs = ar.validate_for_completion(firm, answers, facts, "Reviewed.")
    assert len(probs) == 1 and "Privacy" in probs[0]
    answers["privacy"] = {"answer": "na", "note": ""}
    assert ar.validate_for_completion(firm, answers, facts, "Reviewed.")  # n/a also needs the note
    answers["privacy"] = {"answer": "ok", "note": "Re-reviewed."}
    assert ar.validate_for_completion(firm, answers, facts, "Reviewed.") == []
    for claim in ("No exceptions found.", "The program works as designed.", "0 issues", "zero exceptions"):
        assert ar.validate_for_completion(firm, answers, facts, claim), claim
    # A clean record may say it is clean.
    assert ar.validate_for_completion(firm, answers, {"privacy": ["1 provider."]}, "No exceptions found.") == []
    assert ar.area_status("ok", True) == "flagged_ok" and ar.area_status("ok", False) == "ok"


# --- (c) policies: the CCO designation sentence ------------------------------------------------


@pytest.mark.parametrize("name,title,expected", [
    ("Jordan Sample", "Chief Compliance Officer", "designates Jordan Sample as Chief Compliance Officer (CCO)."),
    ("Jordan Sample (fictional CCO)", "Chief Compliance Officer",
     "designates Jordan Sample (fictional CCO) as Chief Compliance Officer (CCO)."),
    ("Jordan Sample", "", "designates Jordan Sample as Chief Compliance Officer (CCO)."),
    ("Jordan Sample", "CCO", "designates Jordan Sample as Chief Compliance Officer (CCO)."),
    ("Jordan Sample", "chief compliance officer", "designates Jordan Sample as Chief Compliance Officer (CCO)."),
    ("Jordan Sample", "Chief Compliance Officer (CCO)", "designates Jordan Sample as Chief Compliance Officer (CCO)."),
    ("Jordan Sample", "Managing Member", "designates Jordan Sample, Managing Member, as Chief Compliance Officer (CCO)."),
    ("Jordan Sample", "Managing Member and CCO",
     "designates Jordan Sample, Managing Member, as Chief Compliance Officer (CCO)."),
    ("Jordan Sample, Chief Compliance Officer", "Chief Compliance Officer",
     "designates Jordan Sample as Chief Compliance Officer (CCO)."),
    ("", "Chief Compliance Officer",
     "designates [name of the Chief Compliance Officer] as Chief Compliance Officer (CCO)."),
    ("", "", "designates [name of the Chief Compliance Officer] as Chief Compliance Officer (CCO)."),
    ("Rocco Ricci", "President", "designates Rocco Ricci, President, as Chief Compliance Officer (CCO)."),
])
def test_cco_designation_sentence(name, title, expected):
    text = pol.generate_manual("Acme LLC", pol.normalise({"cco_name": name, "cco_title": title}), date(2026, 11, 6))
    assert f"The firm {expected}" in text
    sentence = text.split("The firm designates", 1)[1].split("(CCO).", 1)[0]
    assert sentence.lower().count("chief compliance officer") <= 1 or not name
    assert ", Chief Compliance Officer as" not in text
