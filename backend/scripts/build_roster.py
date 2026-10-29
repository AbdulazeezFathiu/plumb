"""Build app/data/roster.csv.gz (slim SEC adviser roster) from the SEC IA bulk CSV.

    uv run python scripts/build_roster.py [path/to/ia09012026.csv]
"""
from __future__ import annotations

import csv
import gzip
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_SRC = HERE.parents[1] / "data" / "ia100226" / "ia09012026.csv"
OUT = HERE.parent / "app" / "data" / "roster.csv.gz"

COLUMNS = {
    "crd": "Organization CRD#",
    "name": "Primary Business Name",
    "city": "Main Office City",
    "state": "Main Office State",
    "phone": "Main Office Telephone Number",
    "website": "Website Address",
    "employees": "5A",
    "status": "SEC Current Status",
    "effective_date": "SEC Status Effective Date",
}


def build(src: Path, out: Path) -> int:
    rows = 0
    seen: set[str] = set()
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(src, encoding="latin-1", newline="") as f, gzip.open(out, "wt", encoding="utf-8", newline="") as g:
        reader = csv.DictReader(f)
        missing = [c for c in COLUMNS.values() if c not in (reader.fieldnames or [])]
        if missing:
            raise SystemExit(f"source CSV is missing columns: {missing}")
        writer = csv.writer(g)
        writer.writerow(list(COLUMNS))
        for rec in reader:
            crd = (rec[COLUMNS["crd"]] or "").strip()
            name = " ".join((rec[COLUMNS["name"]] or "").split())
            if not crd or not name or crd in seen:
                continue
            seen.add(crd)
            emp = (rec[COLUMNS["employees"]] or "").strip().replace(",", "")
            writer.writerow([
                crd,
                name,
                (rec[COLUMNS["city"]] or "").strip(),
                (rec[COLUMNS["state"]] or "").strip(),
                (rec[COLUMNS["phone"]] or "").strip(),
                (rec[COLUMNS["website"]] or "").strip(),
                emp if emp.isdigit() else "",
                (rec[COLUMNS["status"]] or "").strip(),
                (rec[COLUMNS["effective_date"]] or "").strip(),
            ])
            rows += 1
    return rows


if __name__ == "__main__":
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC
    n = build(src, OUT)
    print(f"wrote {n} firms to {OUT} ({OUT.stat().st_size // 1024} KB)")
