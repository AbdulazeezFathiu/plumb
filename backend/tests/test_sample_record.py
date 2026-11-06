"""The public sample record: /demo (frontend/src/content/sample-record.json) and /sample-binder.pdf must
agree, because both are written by one run of scripts/sample_binder.py. This catches a PDF or JSON
regenerated or edited on its own."""
import io
import json
import re
from datetime import date
from pathlib import Path

import pypdf
import pytest

from app.calendar import add_months

REPO = Path(__file__).resolve().parents[2]
JSON_PATH = REPO / "frontend" / "src" / "content" / "sample-record.json"
PDF_PATH = REPO / "frontend" / "public" / "sample-binder.pdf"


@pytest.fixture(scope="module")
def record():
    return json.loads(JSON_PATH.read_text())


@pytest.fixture(scope="module")
def pdf_text():
    r = pypdf.PdfReader(io.BytesIO(PDF_PATH.read_bytes()))
    return " ".join(" ".join(p.extract_text() for p in r.pages).split())


def test_pdf_and_demo_agree(record, pdf_text):
    t = pdf_text
    assert record["generated"] in t
    assert f"Record kept in Plumb since {record['firm']['created_at'][:10]}" in t
    assert record["chain"]["ok"] and f"Evidence chain verified: {record['chain']['events']} events" in t
    assert record["chain"]["head"] in t
    assert record["firm"]["name"] in t and "SAMPLE." in t  # labelled as a sample on the front page

    for r in record["reviews"]:
        assert r["sha256"][:12] in t, r["title"]
        assert r["created_at"][:10] in t and (r["decided_at"] or "")[:10] in t
    for v in record["vendors"]:
        assert v["due_diligence_date"] in t and v["next_review_date"] in t and v["notice_label"] in t, v["name"]
    assert ("REVIEW OVERDUE" in t) == any(v["status"] != "active" for v in record["vendors"])

    # The award is a third-party rating: no written-agreement flag anywhere, in the PDF or on /demo.
    rating = next(p for p in record["promoters"] if p["kind"] == "third_party_rating")
    assert rating["status"] == "active" and not rating["needs_written_agreement"] and not rating["gaps"]
    assert "AGREEMENT MISSING" not in t and "n/a (rating)" in t
    assert f"{rating['rating_date']} / {rating['rating_period']}" in t

    ar = record["annual_review"]
    assert f"{ar['areas']} areas reviewed, {ar['with_issue']} with an issue" in t
    assert f"{ar['period_start']} to {ar['period_end']}" in t
    assert "Partly: text of each piece; keep the original file" in t
    for q in record["index"]:
        assert q["category"] in t


def test_sample_history_is_coherent(record):
    created = record["firm"]["created_at"][:10]
    generated = record["generated"][:10]
    blob = json.dumps(record)
    dates = set(re.findall(r"\b20\d\d-\d\d-\d\d\b", blob))
    # Nothing in the sample's record predates the sample firm. Calendar due dates may run ahead.
    assert min(dates) >= created, sorted(dates)[:5]
    assert date.fromisoformat(generated) - date.fromisoformat(created) >= (date(2026, 11, 1) - date(2026, 5, 15))

    times = [r["created_at"] for r in record["reviews"]]
    assert times == sorted(times) and len({t[:7] for t in times}) >= 4  # spread over several months
    for r in record["reviews"]:
        if r["decision"] == "rejected":
            assert r["findings"] and r["notes"].startswith("Rejected:")  # never "rejected with 0 findings"
        assert r["decided_at"] >= r["created_at"]

    ar = record["annual_review"]
    done = date.fromisoformat(ar["completed_at"][:10])
    assert ar["next_due"] == add_months(done, 12).isoformat()
    assert ar["period_start"] >= created and ar["with_issue"] == len(ar["issues"])

    iar = next(c for c in record["calendar"] if c["key"].startswith("iar-ce:"))
    assert "individual obligation" in iar["description"] and "adopted the NASAA" in iar["description"]

    ads = next(q for q in record["index"] if q["category"] == "Advertising and marketing")
    assert ads["status"] == "Partly: text of each piece; keep the original file"
