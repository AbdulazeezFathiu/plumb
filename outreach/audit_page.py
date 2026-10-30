"""One printable HTML audit page per firm, from out/firms/<crd>.json.

    python audit_page.py            # every enriched firm with at least one finding
    python audit_page.py 123456     # specific CRDs

Writes out/audits/<crd>.html. Plain English, top 3 findings, automated-check disclaimer.
"""
from __future__ import annotations

import html
import json
import sys
from datetime import datetime
from urllib.parse import urlparse

from urllib.parse import urlencode

from common import AUDITS, CONTACT_EMAIL, FIRMS, PLUMB_URL
from leads import plumb_records, top_findings

CSS = """
:root{--paper:#f5f4f2;--ink:#121213;--grey:#eceae6;--slate:#3b3846;--alarm:#b82e29;--muted:#5d5a63}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);
font:15px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}
main{max-width:760px;margin:0 auto;padding:40px 24px}
.eyebrow{font:12px ui-monospace,Menlo,monospace;letter-spacing:.08em;color:var(--muted);text-transform:uppercase}
h1{font-size:26px;margin:6px 0 4px}h2{font-size:17px;margin:0 0 6px}
.meta{color:var(--muted);font-size:13px}.meta a{color:inherit}
.f{border:1px dashed #b9b6b0;background:#fff;padding:16px 18px;margin:18px 0;break-inside:avoid}
.sev{display:inline-block;font:11px ui-monospace,Menlo,monospace;padding:2px 6px;border:1px solid currentColor;margin-right:8px;vertical-align:2px}
.sev.high{color:var(--alarm)}.sev.medium{color:var(--slate)}.sev.low{color:var(--muted)}
blockquote{margin:10px 0;padding:8px 12px;background:var(--grey);border-left:3px solid var(--slate);font-size:14px}
mark{background:#e6f19a}
.k{font:11px ui-monospace,Menlo,monospace;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}
.cite{font-size:12px;color:var(--muted)}
.note{margin-top:28px;padding:14px 16px;background:var(--grey);font-size:13px}
.cta{margin-top:18px;font-size:14px}
.rec{font-size:14px;border-top:1px dashed #b9b6b0;padding-top:10px}
.who{margin-top:22px;font-size:13px;color:var(--muted)}.who a{color:inherit}
@media print{body{background:#fff}main{padding:0}.f{border-color:#999}}
"""


def esc(s: str | None) -> str:
    return html.escape(s or "")


def excerpt_html(f: dict) -> str:
    ex, m = f.get("excerpt") or "", f.get("match")
    if m and m in ex:
        i = ex.index(m)
        return esc(ex[:i]) + "<mark>" + esc(m) + "</mark>" + esc(ex[i + len(m):])
    return esc(ex)


def render(rec: dict) -> str | None:
    scan = rec.get("scan") or {}
    fs = top_findings(scan.get("findings") or [], 3)
    if not fs:
        return None
    name = scan.get("firm_name_guess") or rec["name"].title()
    url = scan.get("url") or rec["website"]
    date = (scan.get("scanned_at") or datetime.utcnow().isoformat())[:10]
    total = sum(1 for f in scan.get("findings") or [] if f["rule_id"] != "RD-2")
    pages = sum(1 for p in scan.get("pages") or [] if p.get("status") == 200)
    items = []
    for i, f in enumerate(fs, 1):
        loc = f.get("location") or ""
        loc_html = f'<a href="{esc(loc)}">{esc(urlparse(loc).path or "/")}</a>' if loc.startswith("http") else esc(loc)
        quote = f"<blockquote>{excerpt_html(f)}</blockquote>" if f.get("excerpt") else ""
        items.append(f"""
<section class="f">
  <div class="k">[ {i:02d} / {esc(f['rule_id'])} ]</div>
  <h2><span class="sev {esc(f['severity'])}">{esc(f['severity'].upper())}</span>{esc(f['title'])}</h2>
  <p>{esc(f['detail'])}</p>
  {quote}
  <p class="meta">Where: {loc_html}</p>
  <p><span class="k">What to add</span><br>{esc(f.get('fix'))}</p>
  <p class="rec"><span class="k">What Plumb records about this</span><br>{esc(plumb_records(f))}</p>
  <p class="cite">{esc(f['citation'])}</p>
</section>""")
    domain = (urlparse(url if "://" in url else "https://" + url).hostname or "").removeprefix("www.")
    check = f"{PLUMB_URL}/check?" + urlencode({"url": domain, "go": "1", "src": "audit"})
    demo = f"{PLUMB_URL}/demo?" + urlencode({"src": "audit"})
    more = total - len(fs)
    more_html = f"<p>{more} more item{'s' if more != 1 else ''} came up in the scan and are in the full report.</p>" if more > 0 else ""
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Website check: {esc(name)}</title><style>{CSS}</style></head>
<body><main>
<div class="eyebrow">[ Plumb / website marketing check ]</div>
<h1>{esc(name)}</h1>
<p class="meta"><a href="{esc(url)}">{esc(url)}</a> &middot; checked {esc(date)} &middot; {pages} page{'s' if pages != 1 else ''} read &middot; SEC CRD {esc(rec['crd'])}</p>
<p>Plumb read your public website and compared it with the SEC Marketing Rule (Rule 206(4)-1), the SEC's
16 Dec 2025 risk alert on testimonials and ratings, and the Form CRS posting requirement. These are
the items most worth a look.</p>
{''.join(items)}
{more_html}
<div class="note"><strong>This is an automated check, not legal advice.</strong> It reads up to 8 public
pages, can miss things and can be wrong. Your CCO decides what, if anything, to change.</div>
<p class="cta">Rerun the free check on {esc(domain)} (up to 8 pages, every finding with its rule, a report at its own
link, no account): <a href="{esc(check)}">{esc(PLUMB_URL)}/check</a><br>
See a read-only sample of the record Plumb keeps: <a href="{esc(demo)}">{esc(PLUMB_URL)}/demo</a></p>
<div class="who"><strong>Who sent this.</strong> Plumb, a small independent software company that builds
compliance record-keeping for one to five person advisers. Questions about a finding:
<a href="mailto:{esc(CONTACT_EMAIL)}">{esc(CONTACT_EMAIL)}</a>. Anything about an account or a refund is handled by a person.
We are engineers, not lawyers or compliance consultants. Plumb keeps the record; the firm and its CCO make every
decision in it.</div>
</main></body></html>"""


def main(crds: list[str]) -> None:
    AUDITS.mkdir(parents=True, exist_ok=True)
    paths = [FIRMS / f"{c}.json" for c in crds] if crds else sorted(FIRMS.glob("*.json"))
    n = 0
    for p in paths:
        rec = json.loads(p.read_text())
        out = render(rec)
        if out:
            (AUDITS / f"{rec['crd']}.html").write_text(out)
            n += 1
    print(f"wrote {n} audit page(s) to {AUDITS}")


if __name__ == "__main__":
    main(sys.argv[1:])
