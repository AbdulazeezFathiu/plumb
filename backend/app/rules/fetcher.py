"""How the free check asks for a page: browser-like headers, one polite retry, robots.txt.

Some advisers' sites sit behind a web application firewall (Cloudflare in front of FMG Suite, for
example) that answers 403 to requests that do not look like a browser. Sending the headers a
current desktop browser sends gets most of those pages. It does not get past an actual JavaScript
or CAPTCHA challenge, and it cannot change where the request comes from: some firewalls block
datacenter address ranges whatever the headers say.

What this module never does:
- read a page that the site's robots.txt asks automated readers (`*` or `PlumbCheck`) not to read;
- bypass the SSRF guard: the httpx client passed in carries GuardedTransport in production, which
  re-checks every request, including each redirect hop and the robots.txt request.

make_fetch(client) returns `fetch(url) -> FetchResult` for site.scan_site. Every call:
1. checks robots.txt for that host (fetched once per host per scan, cached on the fetcher);
2. GETs the page with the primary (Chrome) header set, following redirects;
3. on 403, 429 or 503, waits briefly and tries once more with the alternate (Firefox) header set.
A robots.txt Crawl-delay makes that host's requests sequential, spaced by the delay (capped at
CRAWL_DELAY_CAP_S).
"""
from __future__ import annotations

import asyncio
import importlib.util
from typing import Awaitable, Callable
from urllib.parse import urlsplit, urlunsplit
from urllib.robotparser import RobotFileParser

# The product token robots.txt rules are matched against (plus the `*` group).
ROBOTS_AGENT = "PlumbCheck"
ROBOTS_MAX_BYTES = 500_000
RETRY_STATUSES = frozenset({403, 429, 503})
RETRY_DELAY_S = 1.5
RETRY_AFTER_MAX_S = 4.0
# Crawl-delay is honoured by reading that host's pages one at a time, at most this many seconds
# apart: a full 10-second delay over eight pages would outlast the scan's time budget.
CRAWL_DELAY_CAP_S = 2.0

# Bump with the browser's stable release; the client hints below must name the same major version.
CHROME_MAJOR = "152"
FIREFOX_MAJOR = "154"


def accept_encoding() -> str:
    """Only offer encodings httpx can decode here: gzip and deflate always, br and zstd only when
    their decoder packages are installed (otherwise a server could answer with bytes we cannot read)."""
    enc = ["gzip", "deflate"]
    if importlib.util.find_spec("brotli") or importlib.util.find_spec("brotlicffi"):
        enc.append("br")
    if importlib.util.find_spec("zstandard"):
        enc.append("zstd")
    return ", ".join(enc)


def chrome_headers() -> dict[str, str]:
    return {
        "User-Agent": (
            f"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) "
            f"Chrome/{CHROME_MAJOR}.0.0.0 Safari/537.36"
        ),
        "Accept": (
            "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8"
        ),
        "Accept-Language": "en-US,en;q=0.9",
        "Accept-Encoding": accept_encoding(),
        "sec-ch-ua": f'"Chromium";v="{CHROME_MAJOR}", "Google Chrome";v="{CHROME_MAJOR}", "Not_A Brand";v="99"',
        "sec-ch-ua-mobile": "?0",
        "sec-ch-ua-platform": '"macOS"',
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Sec-Fetch-User": "?1",
        "Upgrade-Insecure-Requests": "1",
        "Cache-Control": "max-age=0",
    }


def firefox_headers() -> dict[str, str]:
    """The alternate set: a different browser family (Firefox does not send client hints)."""
    return {
        "User-Agent": (
            f"Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:{FIREFOX_MAJOR}.0) Gecko/20100101 Firefox/{FIREFOX_MAJOR}.0"
        ),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
        "Accept-Encoding": accept_encoding(),
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Sec-Fetch-User": "?1",
        "Upgrade-Insecure-Requests": "1",
        "Priority": "u=0, i",
    }


class RobotsDisallowed(Exception):
    """The site's robots.txt asks automated readers not to fetch this URL. We do not."""


def _origin(url: str) -> str:
    p = urlsplit(url)
    return urlunsplit((p.scheme, p.netloc, "", "", ""))


def _retry_wait(resp_headers) -> float:
    ra = (resp_headers.get("retry-after") or "").strip()
    if ra.isdigit():
        return min(float(ra), RETRY_AFTER_MAX_S)
    return RETRY_DELAY_S


def make_fetch(client, *, max_bytes: int, result_cls, capture: list | None = None,
               sleep: Callable[[float], Awaitable[None]] = asyncio.sleep, respect_robots: bool = True):
    """Build the crawler's fetch over an httpx.AsyncClient (follow_redirects=True; in production its
    transport is netguard.GuardedTransport). `result_cls` is site.FetchResult."""
    robots: dict[str, RobotFileParser | None] = {}
    robots_lock = asyncio.Lock()
    pace: dict[str, tuple[asyncio.Lock, float, list[float]]] = {}  # origin -> (lock, delay, [last request time])
    loop_time = lambda: asyncio.get_running_loop().time()  # noqa: E731

    async def _robots_for(url: str) -> RobotFileParser | None:
        origin = _origin(url)
        async with robots_lock:
            if origin in robots:
                return robots[origin]
            rp: RobotFileParser | None = None
            try:
                async with client.stream("GET", origin + "/robots.txt", headers=chrome_headers()) as r:
                    if 200 <= r.status_code < 300:
                        buf = bytearray()
                        async for chunk in r.aiter_bytes():
                            buf.extend(chunk)
                            if len(buf) >= ROBOTS_MAX_BYTES:
                                break
                        body = bytes(buf[:ROBOTS_MAX_BYTES]).decode("utf-8", errors="replace")
                        # an HTML page served at /robots.txt (a soft 404, a challenge page) is not a robots file
                        if "<html" not in body[:2000].lower():
                            rp = RobotFileParser()
                            rp.parse(body.splitlines())
                    # 4xx: no robots file, everything allowed (the common crawler convention).
                    # 5xx or a network error: unknown; we read the few pages anyway rather than fail the check.
            except Exception:  # noqa: BLE001 - robots trouble must not break the check
                rp = None
            robots[origin] = rp
            delay = 0.0
            if rp is not None:
                try:
                    delay = float(rp.crawl_delay(ROBOTS_AGENT) or 0)
                except (TypeError, ValueError):
                    delay = 0.0
            if delay > 0:
                pace[origin] = (asyncio.Lock(), min(delay, CRAWL_DELAY_CAP_S), [])
            return rp

    async def _get(url: str, headers: dict[str, str]):
        async with client.stream("GET", url, headers=headers) as r:
            ctype = r.headers.get("content-type", "")
            buf = bytearray()
            if "html" in ctype.lower() or not ctype or r.status_code >= 400:
                async for chunk in r.aiter_bytes():
                    buf.extend(chunk)
                    if len(buf) >= max_bytes:
                        break
            try:
                text = bytes(buf[:max_bytes]).decode(r.encoding or "utf-8", errors="replace")
            except LookupError:
                text = bytes(buf[:max_bytes]).decode("utf-8", errors="replace")
            return str(r.url), r.status_code, ctype, text, r.headers

    async def _fetch_with_retry(url: str):
        got = await _get(url, chrome_headers())
        if got[1] in RETRY_STATUSES:
            await sleep(_retry_wait(got[4]))
            got = await _get(url, firefox_headers())
        return got

    async def fetch(url: str):
        if respect_robots:
            rp = await _robots_for(url)
            if rp is not None and not rp.can_fetch(ROBOTS_AGENT, url):
                raise RobotsDisallowed(f"robots.txt asks automated readers not to read {urlsplit(url).path or '/'}")
        paced = pace.get(_origin(url))
        if paced is None:
            final, status, ctype, text, hdrs = await _fetch_with_retry(url)
        else:
            lock, delay, last = paced
            async with lock:
                if last:
                    wait = last[0] + delay - loop_time()
                    if wait > 0:
                        await sleep(wait)
                try:
                    final, status, ctype, text, hdrs = await _fetch_with_retry(url)
                finally:
                    last[:] = [loop_time()]
        if capture is not None:
            capture.append((final, status, text))
        return result_cls(final, status, ctype, text)

    return fetch
