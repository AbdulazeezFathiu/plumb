import csv
import io
import subprocess
import sys
import zipfile

from sqlalchemy import text


def _setup(client):
    rv = client.post("/api/reviews", json={"title": "=HYPERLINK(\"evil\")", "content_text": "Guaranteed <b>returns</b>"}).json()
    client.post(f"/api/reviews/{rv['id']}/decision", json={"decision": "approved_with_changes", "notes": "Fixed"})
    client.post("/api/promoters", json={"name": "Jane", "kind": "endorsement", "compensated": True,
                                        "compensation_12m_usd": 5000})
    client.post("/api/vendors", json={"name": "Orion", "service": "Portfolio accounting", "breach_notice_72h": True})
    client.patch("/api/firm", json={"name": "Acme & Sons <Advisers>"})
    return rv


def _zip(client):
    r = client.get("/api/export")
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/zip"
    assert "attachment" in r.headers["content-disposition"]
    return zipfile.ZipFile(io.BytesIO(r.content))


def test_export_contents(client, paid, tmp_path):
    rv = _setup(client)
    z = _zip(client)
    names = set(z.namelist())
    assert {"index.html", "reviews.csv", "promoters.csv", "vendors.csv", "calendar.csv",
            "evidence_chain.jsonl", "verify_chain.py", f"reviews/{rv['id']}.txt"} <= names

    html = z.read("index.html").decode()
    assert "Acme &amp; Sons &lt;Advisers&gt;" in html and "<Advisers>" not in html
    assert "Evidence chain verified." in html and "Generated 20" in html
    assert "not legal advice" in html

    assert z.read(f"reviews/{rv['id']}.txt").decode() == "Guaranteed <b>returns</b>"

    reviews = list(csv.DictReader(io.StringIO(z.read("reviews.csv").decode())))
    assert reviews[0]["decision"] == "approved_with_changes"
    assert reviews[0]["title"].startswith("'=")  # CSV formula injection neutralised
    assert reviews[0]["rule_ids"] == "GP-1"
    promoters = list(csv.DictReader(io.StringIO(z.read("promoters.csv").decode())))
    assert promoters[0]["needs_written_agreement"] == "yes"
    vendors = list(csv.DictReader(io.StringIO(z.read("vendors.csv").decode())))
    # sent with the legacy yes/no field: yes maps to "contract"
    assert vendors[0]["notice_72h_evidence"] == "contract"
    cal = list(csv.DictReader(io.StringIO(z.read("calendar.csv").decode())))
    assert cal and all(row["source"] for row in cal)

    # The bundled verifier independently verifies the chain with only the standard library.
    (tmp_path / "chain.jsonl").write_bytes(z.read("evidence_chain.jsonl"))
    (tmp_path / "verify.py").write_bytes(z.read("verify_chain.py"))
    out = subprocess.run([sys.executable, str(tmp_path / "verify.py"), str(tmp_path / "chain.jsonl"),
                          str(paid["firm"]["id"])], capture_output=True, text=True)
    assert out.returncode == 0 and out.stdout.startswith("OK:"), out.stdout + out.stderr
    # ...and with no arguments from the unzipped folder (the firm id is baked in).
    folder = tmp_path / "binder"
    z.extractall(folder)
    out = subprocess.run([sys.executable, "verify_chain.py"], cwd=folder, capture_output=True, text=True)
    assert out.returncode == 0 and out.stdout.startswith("OK:"), out.stdout + out.stderr


def test_export_reports_broken_chain(client, paid, db):
    _setup(client)
    db.execute(text("UPDATE evidence_events SET kind = 'tampered' WHERE seq = 2"))
    db.commit()
    html = _zip(client).read("index.html").decode()
    assert "Evidence chain did NOT verify at event 2" in html


def test_export_allowed_without_plan(client):
    from tests.conftest import signup

    signup(client)
    z = _zip(client)
    assert "index.html" in z.namelist()
