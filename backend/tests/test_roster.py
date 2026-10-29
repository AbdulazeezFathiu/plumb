import csv
import gzip
import importlib.util
from pathlib import Path

import pytest

from app import roster

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("build_roster", ROOT / "scripts" / "build_roster.py")
build_roster = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build_roster)

HEADER = ["Organization CRD#", "Primary Business Name", "Main Office City", "Main Office State",
          "Main Office Telephone Number", "Website Address", "5A", "SEC Current Status", "SEC Status Effective Date",
          "Other"]


@pytest.fixture
def small_roster(tmp_path):
    src = tmp_path / "ia.csv"
    with open(src, "w", encoding="latin-1", newline="") as f:
        w = csv.writer(f)
        w.writerow(HEADER)
        w.writerow(["111", "ACME  ADVISERS LLC", "Austin", "TX", "512-555-0100", "https://acme.example", "3",
                    "Approved", "01/02/2025", "x"])
        w.writerow(["222", "BRIGHT PATH WEALTH", "Denver", "CO", "", "", "1,204", "Approved", "03/04/2026", "x"])
        w.writerow(["333", "THE ACME GROUP", "Reno", "NV", "", "", "", "Approved", "", "x"])
        w.writerow(["444", "CAFÉ CAPITAL", "Miami", "FL", "", "", "2", "Approved", "", "x"])
        w.writerow(["111", "DUPLICATE CRD", "", "", "", "", "", "", "", "x"])
        w.writerow(["", "NO CRD", "", "", "", "", "", "", "", "x"])
        w.writerow(["555", "100%_PURE ADVISORS", "", "", "", "", "", "", "", "x"])
    out = tmp_path / "roster.csv.gz"
    assert build_roster.build(src, out) == 5
    return out


def test_build_output(small_roster):
    with gzip.open(small_roster, "rt", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    assert rows[0] == {"crd": "111", "name": "ACME ADVISERS LLC", "city": "Austin", "state": "TX",
                       "phone": "512-555-0100", "website": "https://acme.example", "employees": "3",
                       "status": "Approved", "effective_date": "01/02/2025"}
    assert rows[1]["employees"] == "1204"
    assert rows[3]["name"] == "CAFÉ CAPITAL"


def test_load_idempotent_and_search(small_roster, db, client):
    assert roster.ensure_loaded(db, small_roster) == 5
    roster.reset_loaded_flag()
    assert roster.ensure_loaded(db, small_roster) == 0
    names = [r.name for r in roster.search(db, "acme")]
    assert names == ["ACME ADVISERS LLC", "THE ACME GROUP"]  # prefix match first, then contains
    assert [r.crd for r in roster.search(db, "222")] == ["222"]
    assert roster.search(db, "999") == []
    assert roster.search(db, "a") == []
    assert [r.name for r in roster.search(db, "café")] == ["CAFÉ CAPITAL"]
    # LIKE wildcards in the query are literal
    assert [r.crd for r in roster.search(db, "100%_")] == ["555"]
    assert roster.search(db, "%") == [] or all("%" in r.name for r in roster.search(db, "%"))


def test_search_endpoint_loads_bundled_roster(client):
    r = client.get("/api/firms/search", params={"q": "american investors"})
    assert r.status_code == 200
    hits = r.json()
    assert hits and hits[0]["crd"] == "38"
    assert set(hits[0]) == {"crd", "name", "city", "state", "website", "employees"}
    assert client.get("/api/firms/search", params={"q": "38"}).json()[0]["name"] == "AMERICAN INVESTORS CO"
    assert len(client.get("/api/firms/search", params={"q": "capital"}).json()) == 10
    assert client.get("/api/firms/search").json() == []
