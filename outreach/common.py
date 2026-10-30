"""Shared helpers for the outreach scripts: prospect CSV, polite fetching, paths, placeholders."""
from __future__ import annotations

import asyncio
import csv
import os
import re
import sys
import time
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse
from urllib.robotparser import RobotFileParser

ROOT = Path(__file__).resolve().parent
PLUMB = ROOT.parent
sys.path.insert(0, str(PLUMB / "backend"))

from app.rules import FetchResult  # noqa: E402
from app.rules.site import MAX_BYTES  # noqa: E402

OUT = ROOT / "out"
FIRMS = OUT / "firms"
AUDITS = OUT / "audits"
DRAFTS = OUT / "drafts"
PROSPECTS = PLUMB / "prospects_small_retail.csv"

def _config() -> dict:
    """outreach/config.env (KEY=VALUE lines); environment variables win."""
    cfg: dict[str, str] = {}
    path = ROOT / "config.env"
    if path.exists():
        for ln in path.read_text().splitlines():
            ln = ln.strip()
            if ln and not ln.startswith("#") and "=" in ln:
                k, v = ln.split("=", 1)
                cfg[k.strip()] = v.strip().strip('"')
    cfg.update({k: v for k, v in os.environ.items() if k in ("PLUMB_URL", "MAILING_ADDRESS", "CONTACT_EMAIL")})
    return cfg


_CFG = _config()
PLUMB_URL = _CFG.get("PLUMB_URL") or "{PLUMB_URL}"
MAILING_ADDRESS = _CFG.get("MAILING_ADDRESS") or "{MAILING_ADDRESS}"
CONTACT_EMAIL = _CFG.get("CONTACT_EMAIL") or "hello@plumbcompliance.com"
# Sender persona: the agency fills this in at send time (owner decision 30 Oct, no founder name).
SENDER_NAME = "{SENDER_NAME}"
BOT_UA = f"PlumbBot/0.1 (+{PLUMB_URL if PLUMB_URL.startswith('http') else 'https://plumb.example'}/bot)"
BOT_NAME = "PlumbBot"

SOCIAL = re.compile(
    r"linkedin\.com|facebook\.com|fb\.com|twitter\.com|x\.com/|instagram\.com|youtube\.com|tiktok\.com|"
    r"yelp\.com|google\.com|goo\.gl|wealthtender\.com|smartasset\.com|brokercheck|adviserinfo\.sec\.gov|"
    r"linktr\.ee|calendly\.com|about\.me|medium\.com|substack\.com|opensea\.io|wix\.com/|sites\.google\.com|business\.site",
    re.I,
)


def parse_date(s: str) -> datetime | None:
    try:
        return datetime.strptime((s or "").strip(), "%m/%d/%Y")
    except ValueError:
        return None


def load_prospects() -> list[dict]:
    with open(PROSPECTS, newline="", encoding="utf-8-sig") as fh:
        rows = list(csv.DictReader(fh))
    for r in rows:
        r["crd"] = (r.get("Organization CRD#") or "").strip()
        r["name"] = (r.get("Primary Business Name") or "").strip()
        r["website"] = (r.get("Website Address") or "").strip()
        r["effective"] = parse_date(r.get("SEC Status Effective Date", ""))
    return rows


def site_kind(url: str) -> str:
    """'site' for a scannable own website, 'social' for profiles/directories, 'none' when blank."""
    if not url:
        return "none"
    if SOCIAL.search(url):
        return "social"
    u = url if "://" in url else "https://" + url
    if not urlparse(u).hostname or "." not in (urlparse(u).hostname or ""):
        return "none"
    return "site"


def clean_url(url: str) -> str:
    u = url.strip()
    if "://" not in u:
        u = "https://" + u
    p = urlparse(u)
    return p._replace(scheme=p.scheme.lower(), netloc=p.netloc.lower()).geturl()


class PoliteFetcher:
    """robots.txt-respecting fetcher, at most 1 request per second per host, 2 MB per page."""

    def __init__(self, min_interval: float = 1.0, timeout: float = 20.0, cache_dir: Path | None = None):
        import httpx

        self.cache_dir = cache_dir
        if cache_dir:
            cache_dir.mkdir(parents=True, exist_ok=True)

        self.client = httpx.AsyncClient(
            follow_redirects=True, timeout=httpx.Timeout(timeout, connect=10.0), max_redirects=6,
            headers={"User-Agent": BOT_UA, "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5"},
        )
        self.min_interval = min_interval
        self.last: dict[str, float] = {}
        self.locks: dict[str, asyncio.Lock] = {}
        self.robots: dict[str, RobotFileParser | None] = {}
        self.blocked: list[str] = []

    async def _wait(self, host: str):
        lock = self.locks.setdefault(host, asyncio.Lock())
        async with lock:
            gap = time.monotonic() - self.last.get(host, 0)
            if gap < self.min_interval:
                await asyncio.sleep(self.min_interval - gap)
            self.last[host] = time.monotonic()

    async def _robots(self, scheme: str, host: str) -> RobotFileParser | None:
        key = f"{scheme}://{host}"
        if key in self.robots:
            return self.robots[key]
        rp = None
        try:
            await self._wait(host)
            r = await self.client.get(f"{key}/robots.txt")
            if r.status_code == 200 and "text" in r.headers.get("content-type", "text"):
                rp = RobotFileParser()
                rp.parse(r.text.splitlines())
            elif r.status_code in (401, 403):
                rp = RobotFileParser()
                rp.disallow_all = True
        except Exception:
            rp = None
        self.robots[key] = rp
        return rp

    def _cache_path(self, url: str) -> Path | None:
        if not self.cache_dir:
            return None
        import hashlib

        return self.cache_dir / (hashlib.sha1(url.encode()).hexdigest() + ".json")

    async def __call__(self, url: str) -> FetchResult:
        cp = self._cache_path(url)
        if cp and cp.exists():
            import json

            d = json.loads(cp.read_text())
            if d.get("error"):
                raise ConnectionError(d["error"])
            return FetchResult(**d)
        try:
            fr = await self._fetch(url)
        except Exception as e:
            if cp and not isinstance(e, PermissionError):
                import json

                cp.write_text(json.dumps({"error": f"{type(e).__name__}: {e}"}))
            raise
        if cp:
            import json

            cp.write_text(json.dumps(fr.__dict__))
        return fr

    async def _fetch(self, url: str) -> FetchResult:
        p = urlparse(url)
        host = p.hostname or ""
        rp = await self._robots(p.scheme, host)
        if rp is not None and not rp.can_fetch(BOT_NAME, url):
            self.blocked.append(url)
            raise PermissionError(f"robots.txt disallows {url}")
        await self._wait(host)
        async with self.client.stream("GET", url) as r:
            ctype = r.headers.get("content-type", "")
            buf = bytearray()
            if "html" in ctype.lower() or not ctype:
                async for chunk in r.aiter_bytes():
                    buf.extend(chunk)
                    if len(buf) >= MAX_BYTES:
                        break
            # a redirect to another host is a new host for rate limiting too
            final_host = urlparse(str(r.url)).hostname or ""
            if final_host != host:
                self.last[final_host] = time.monotonic()
            try:
                text = bytes(buf[:MAX_BYTES]).decode(r.encoding or "utf-8", errors="replace")
            except LookupError:
                text = bytes(buf[:MAX_BYTES]).decode("utf-8", errors="replace")
            return FetchResult(str(r.url), r.status_code, ctype, text)

    async def aclose(self):
        await self.client.aclose()
