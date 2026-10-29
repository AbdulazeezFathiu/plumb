"""Calibration run: scan a random sample of real small-adviser websites and save every finding.

    python live_sample.py [--n 10] [--seed 7] [--out out/live_sample.json]

The sample is drawn from prospects with their own website (social profiles and blanks excluded).
"""
from __future__ import annotations

import argparse
import asyncio
import json
import random

from common import OUT, PoliteFetcher, clean_url, load_prospects, site_kind
from app.rules import scan_site


async def main(n: int, seed: int, out: str, pages: int, cache: bool = False) -> None:
    rows = [r for r in load_prospects() if site_kind(r["website"]) == "site"]
    sample = random.Random(seed).sample(rows, n)
    fetcher = PoliteFetcher(cache_dir=(OUT / 'cache') if cache else None)
    results = []

    async def one(r):
        try:
            res = await scan_site(clean_url(r["website"]), max_pages=pages, fetch=fetcher, use_llm=False)
            d = res.to_dict()
        except Exception as e:
            d = {"url": r["website"], "error": f"{type(e).__name__}: {e}", "findings": []}
        d["crd"], d["firm"] = r["crd"], r["name"]
        print(f"{r['crd']:>7} {r['name'][:40]:40} {len(d.get('pages', []))}p {len(d['findings'])}f {d.get('error') or ''}", flush=True)
        return d

    results = await asyncio.gather(*(one(r) for r in sample))
    await fetcher.aclose()
    path = OUT / out if not out.startswith("/") else out
    with open(path, "w") as fh:
        json.dump({"seed": seed, "n": n, "results": results}, fh, indent=2)
    print("saved", path)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=10)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--pages", type=int, default=8)
    ap.add_argument("--out", default="live_sample.json")
    ap.add_argument("--cache", action="store_true", help="cache fetched pages in out/cache (calibration reruns)")
    a = ap.parse_args()
    asyncio.run(main(a.n, a.seed, a.out, a.pages, a.cache))
