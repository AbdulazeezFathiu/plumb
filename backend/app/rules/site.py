"""Crawl up to N pages of an adviser's website and run the text detectors on each.

SSRF note: this module only validates the scheme. Private-address checks live in the API layer
(app/netguard.py), which must vet the URL before calling scan_site. Callers that need politeness
(robots.txt, rate limits) pass their own `fetch`.
"""
from __future__ import annotations

import asyncio
import os
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Awaitable, Callable
from urllib.parse import urldefrag, urlparse

from .catalog import make_finding, sort_findings
from .htmltext import Extracted, extract
from .models import Finding, ScanResult
from .text import review_text

MAX_BYTES = 2 * 1024 * 1024
TIMEOUT = 15.0
THIN_TEXT_CHARS = 400
MAX_PER_RULE = 8  # distinct hits of one rule kept per site (shown as one item with several places)
ROBOTS_ERROR = "the site's robots.txt asks automated tools not to read it, so the check did not"  # below this across all pages we do not judge site-level absences


@dataclass
class FetchResult:
    url: str  # final URL after redirects
    status: int
    content_type: str
    text: str


Fetch = Callable[[str], Awaitable[FetchResult]]

# ---------------------------------------------------------------------------------- URLs

_MULTI_SUFFIX = {
    "co.uk", "org.uk", "ac.uk", "gov.uk", "com.au", "net.au", "org.au", "co.nz", "co.jp", "com.br", "com.mx",
    "co.za", "com.sg", "com.hk", "co.in", "us.com",
}


def registrable_domain(host: str) -> str:
    host = (host or "").lower().strip(".")
    if host.startswith("www."):
        host = host[4:]
    parts = host.split(".")
    if len(parts) >= 3 and ".".join(parts[-2:]) in _MULTI_SUFFIX:
        return ".".join(parts[-3:])
    return ".".join(parts[-2:])


_SEC_REG = re.compile(
    r"\bSEC[- ]registered\b"
    r"|registered (?:as an? investment advis[eo]r )?with the (?:U\.?S\.? )?(?:Securities and Exchange Commission|SEC)\b"
    r"|registered investment advis[eo]r with the (?:U\.?S\.? )?(?:Securities and Exchange Commission|SEC)\b",
    re.I,
)
_STATE_REG = re.compile(
    r"\bstate[- ]registered (?:investment )?advis[eo]r"
    r"|registered (?:as an? )?(?:investment advis[eo]r )?(?:with|in) the (?:states?|commonwealth) of\b"
    r"|registered investment advis[eo]r (?:with|in) the (?:states?|commonwealth) of\b"
    r"|registered (?:as an? investment advis[eo]r )?with the [A-Z][A-Za-z ]{2,40}(?:Securities (?:Board|Division|Commission|Department)|Department of (?:Financial|Banking|Commerce)|Division of Securities)",
    re.I,
)


def registration_hint(text: str) -> str | None:
    """'sec' or 'state' when the site says how the firm is registered, else None. A site that
    says both (common in boilerplate) counts as SEC."""
    if _SEC_REG.search(text or ""):
        return "sec"
    if _STATE_REG.search(text or ""):
        return "state"
    return None


def normalize_start_url(url: str) -> str:
    url = (url or "").strip()
    if not url:
        raise ValueError("empty url")
    if "://" not in url:
        url = "https://" + url
    p = urlparse(url)
    if p.scheme.lower() not in ("http", "https"):
        raise ValueError("only http(s) URLs can be scanned")
    if not p.hostname:
        raise ValueError("url has no host")
    return p._replace(scheme=p.scheme.lower(), netloc=p.netloc.lower(), fragment="").geturl()


_PRIORITY = [
    (re.compile(r"form[\s_-]?crs|relationship[\s_-]?summary|\bcrs\b|adv|disclos|legal|important[\s_-]?info", re.I), 9),
    (re.compile(r"testimonial|review|what[\s_-]?clients|kind[\s_-]?words", re.I), 8),
    (re.compile(r"award|recognition|accolade|press|media|in[\s_-]?the[\s_-]?news|honou?r", re.I), 7),
    (re.compile(r"performance|results|returns|track[\s_-]?record|strateg|portfolio", re.I), 6),
    (re.compile(r"about|team|who[\s_-]?we[\s_-]?are|our[\s_-]?story|people|founder|meet", re.I), 5),
    (re.compile(r"services|what[\s_-]?we[\s_-]?do|how[\s_-]?we|approach|process|fees|pricing|planning|wealth", re.I), 4),
]
_NOT_PAGES = re.compile(
    r"\.(?:pdf|jpe?g|png|gif|webp|svg|zip|docx?|xlsx?|pptx?|mp4|mp3|mov|ics|xml|rss|css|js|json)(?:$|\?)|"
    r"/wp-admin|/wp-login|/login|/sign-?in|/cart|/feed/?$|/tag/|/category/|/author/|/page/\d|\?replytocom|/wp-json|"
    r"/cdn-cgi/|calendly|/blog/.+|/news/.+|/insights?/.+|/articles?/.+|/podcast|/events?/.+|/\d{4}/\d{2}/",
    re.I,
)


def _score(link_url: str, link_text: str) -> int:
    hay = f"{urlparse(link_url).path} {link_text}"
    best = 0
    for pat, sc in _PRIORITY:
        if pat.search(hay):
            best = max(best, sc)
    return best


_CRS_TEXT = re.compile(r"form\s*crs|client\s+relationship\s+summary|relationship\s+summary|\bcrs\b|adv\s*part\s*3|part\s*3\s*(?:of\s*)?(?:form\s*)?adv", re.I)
_CRS_HREF = re.compile(r"(?<![a-z])crs(?![a-z])|relationship[-_ ]?summary|adv[-_ ]?part[-_ ]?3|form[-_ ]?adv[-_ ]?3|reports\.adviserinfo\.sec\.gov/crs", re.I)
_ADV_TEXT = re.compile(r"\badv\b|brochure|part\s*2|adviserinfo|iapd|investment adviser public disclosure|firm\s+disclosure", re.I)
_ADV_HREF = re.compile(r"adviserinfo\.sec\.gov|reports\.adviserinfo|adv[-_ ]?part[-_ ]?2|part[-_ ]?2a|form[-_ ]?adv|(?<![a-z])adv(?:[-_.]|$)|brochure|iapd", re.I)
_EMAIL = re.compile(r"\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,24}\b")
_BAD_EMAIL = re.compile(
    r"\.(?:png|jpe?g|gif|webp|svg)$|@(?:example|domain|email|yourdomain|sentry|wixpress|sentry-next|"
    r"[a-z0-9-]*\.?ingest)\.|^(?:name|user|your|you|email|john\.?doe|jane\.?doe)@|u00",
    re.I,
)
_OWNER = re.compile(
    r"([A-Z][a-z]+(?:\s+[A-Z]\.)?\s+[A-Z][a-zA-Z'\-]+)(?:,\s*(?:[A-Z][A-Za-z]{1,6}®?,?\s*){0,4})?\s*[\n,|–—-]\s*"
    r"(?:\w+\s+){0,2}(?:Founder|Owner|President|Principal|CEO|Managing (?:Partner|Director|Member)|Chief Compliance Officer)",
)


_LEGAL_PATH = re.compile(r"terms|tos\b|privacy|legal|disclos|disclaimer|policy|policies|form-?crs|/adv(?:[-_/]|$)|compliance|regulatory", re.I)


_SEC_HOSTS = ("adviserinfo.sec.gov", "reports.adviserinfo.sec.gov", "files.adviserinfo.sec.gov")
# links that are never the filing itself, whatever their text says ("Part 2" of a podcast, a blog post)
_NOT_DOC = re.compile(
    r"podcast|episode|/ep[-_]?\d|/blog/|/news/|/insights?/|/articles?/|/videos?/|youtube\.|youtu\.be|spotify\.|"
    r"apple\.com/.*podcast|soundcloud|vimeo|facebook\.|linkedin\.|instagram\.|twitter\.|//(?:www\.)?x\.com/|calendly|/events?/",
    re.I,
)
_ADV_NAMED = re.compile(
    r"form[-_\s]*adv|\badv\b|(?<![a-z])adv[-_.]|adv[-_\s]*part[-_\s]*2|part[-_\s]*2a\b|firm[-_\s]*brochure|"
    r"\bbrochure\b|iapd|investment adviser public disclosure",
    re.I,
)


def _host(href: str) -> str:
    return (urlparse(href or "").hostname or "").lower()


def _is_sec_host(href: str) -> bool:
    h = _host(href)
    return any(h == s or h.endswith("." + s) for s in _SEC_HOSTS)


def _is_pdf(href: str) -> bool:
    return urlparse(href or "").path.lower().endswith(".pdf")


def _doc_link_ok(href: str, site_domains: set[str] | None) -> bool:
    """A link that could plausibly be the filing: SEC's own pages, any PDF, or a page on the firm's
    own site; never a podcast, blog post, video or social profile."""
    if _is_sec_host(href):
        return True
    if _NOT_DOC.search(href or ""):
        return False
    if _is_pdf(href):
        return True
    if site_domains is None:
        return True
    return registrable_domain(_host(href)) in site_domains


def _is_crs_link(href: str, text: str, site_domains: set[str] | None = None) -> bool:
    if "reports.adviserinfo.sec.gov/crs" in (href or "").lower():
        return True
    p = urlparse(href or "")
    named = bool(_CRS_TEXT.search(text or "")) or bool(_CRS_HREF.search(p.path + "?" + p.query))
    return named and _doc_link_ok(href, site_domains)


def _is_adv_link(href: str, text: str, site_domains: set[str] | None = None) -> bool:
    """Label a link as the ADV only if it points at adviserinfo.sec.gov, or is a PDF or a page
    clearly named as the ADV / brochure (in its address or its link text)."""
    if _is_sec_host(href):
        return True
    p = urlparse(href or "")
    named = bool(_ADV_NAMED.search(text or "")) or bool(_ADV_NAMED.search(p.path + "?" + p.query))
    if not named:
        return False
    if "brochure" in ((text or "") + p.path).lower() and not re.search(r"adv|part[-_\s]*2|firm[-_\s]*brochure", (text or "") + p.path, re.I):
        # a bare "brochure" is often a marketing brochure: only a PDF counts
        return _is_pdf(href) and not _NOT_DOC.search(href or "")
    return _doc_link_ok(href, site_domains)


_FIRM_CRD_HREF = re.compile(
    r"adviserinfo\.sec\.gov/(?:firm/(?:summary/|brochure/)?|reports/ADV/|crs/crs_)(\d{1,8})"
    r"|adviserinfo\.sec\.gov/[^\s\"']*?[?&](?:ORG_PK|FIRM_CRD|firmId|crd)=(\d{1,8})",
    re.I,
)
_TEXT_CRD = re.compile(r"\bCRD\s*(?:#|No\.?|Number)?\s*[:#]?\s*(\d{2,8})\b", re.I)


def firm_crds(links: list[tuple[str, str, str]], text: str) -> tuple[list[str], list[str]]:
    """(firm CRDs from SEC links on the site, every CRD-looking number in the text). Links to
    adviserinfo.sec.gov/firm/... name the firm; a "CRD #" in prose may be a person's number."""
    from_links: list[str] = []
    for href, _t, _p in links:
        if "/individual/" in (href or "").lower():
            continue
        m = _FIRM_CRD_HREF.search(href or "")
        if m:
            crd = m.group(1) or m.group(2)
            if crd not in from_links:
                from_links.append(crd)
    in_text: list[str] = []
    for m in _TEXT_CRD.finditer(text or ""):
        if m.group(1) not in in_text and m.group(1) not in from_links:
            in_text.append(m.group(1))
    return from_links[:5], in_text[:10]


# SEO page titles that describe a service and a place rather than naming the firm:
# "Fee-Only Financial Advisor in Charlotte, NC", "Financial Planning for Young Professionals"
_GENERIC_TITLE = re.compile(
    r"^(?:(?:fee[- ]only|independent|fiduciary|trusted|local|top|best|certified|flat[- ]fee|virtual)\s+)*"
    r"(?:financial|wealth|investment|retirement|tax)\s+(?:advis[oe]rs?|advice|planners?|planning|management|managers?|services)"
    r"\b.*\b(?:in|near|for|serving)\b"
    r"|\b(?:in|near|serving)\s+[A-Z][a-zA-Z .]+,\s*[A-Z]{2}\b",
    re.I,
)


def _clean_title_firm(title: str, og: str) -> str | None:
    if og and 2 <= len(og) <= 80:
        return og.strip()
    if not title:
        return None
    parts = [p.strip() for p in re.split(r"\s+[|\-–—:•·]\s+", title) if p.strip()]
    generic = re.compile(r"^(?:home|homepage|welcome|about(?: us)?|index|contact)$", re.I)
    parts = [p for p in parts if not generic.match(p)]
    if not parts:
        return None
    parts = [p for p in parts if not _GENERIC_TITLE.search(p)]
    if not parts:
        return None
    firmish = [p for p in parts if re.search(r"wealth|capital|advis|financial|partners|management|planning|investment|group|llc|inc", p, re.I)]
    pick = firmish[0] if firmish else min(parts, key=len)
    return pick[:80]


_JS_SHELL = re.compile(
    r"<div[^>]+id=[\"'](?:root|app|__next|__nuxt|svelte)[\"'][^>]*>\s*</div>|__NEXT_DATA__|window\.__NUXT__|"
    r"enable javascript|requires javascript|javascript is (?:required|disabled)|ng-version=|data-reactroot|"
    r"static\.wixstatic|webflow|framerusercontent|squarespace|gatsby",
    re.I,
)

# ---------------------------------------------------------------------------------- fetch


async def default_fetch_factory():
    """Unguarded fetch for local use and tests: the API always passes its own SSRF-guarded fetch
    (review_adapter.guarded_fetch_factory). Same headers, robots.txt handling and retry."""
    import httpx

    from .fetcher import make_fetch

    client = httpx.AsyncClient(follow_redirects=True, timeout=httpx.Timeout(TIMEOUT, connect=10.0), max_redirects=6)
    return client, make_fetch(client, max_bytes=MAX_BYTES, result_cls=FetchResult)


# ---------------------------------------------------------------------------------- scan


async def scan_site(
    url: str,
    max_pages: int = 8,
    *,
    fetch: Fetch | None = None,
    use_llm: bool | None = None,
    concurrency: int = 4,
) -> ScanResult:
    """Crawl up to max_pages same-site HTML pages starting at url and review them."""
    start = normalize_start_url(url)
    scanned_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    result = ScanResult(url=start, scanned_at=scanned_at)
    client = None
    if fetch is None:
        client, fetch = await default_fetch_factory()
    try:
        await _crawl(start, max(1, max_pages), fetch, result, concurrency)
    finally:
        if client is not None:
            await client.aclose()
    if use_llm is None:
        use_llm = bool(os.environ.get("ANTHROPIC_API_KEY"))
    if use_llm and result.findings is not None and getattr(result, "_texts", None):
        from . import llm

        result.findings = await llm.review_site(result._texts, result.findings)  # type: ignore[attr-defined]
        result.llm_used = True
    if hasattr(result, "_texts"):
        del result._texts  # type: ignore[attr-defined]
    return result


async def _crawl(start: str, max_pages: int, fetch: Fetch, result: ScanResult, concurrency: int) -> None:
    site = registrable_domain(urlparse(start).hostname or "")
    seen: set[str] = set()
    pages: list[tuple[str, Extracted]] = []
    all_links: list[tuple[str, str, str]] = []  # (href, text, page)
    candidates: dict[str, tuple[int, str]] = {}  # url -> (score, link text)
    sem = asyncio.Semaphore(max(1, concurrency))

    def norm(u: str) -> str:
        u = urldefrag(u)[0]
        p = urlparse(u)
        path = p.path or "/"
        if path != "/" and path.endswith("/"):
            path = path[:-1]
        host = (p.hostname or "").lower()
        if host.startswith("www."):
            host = host[4:]
        return f"{host}{path}?{p.query}" if p.query else f"{host}{path}"

    async def get(u: str) -> tuple[str, FetchResult | None, str | None]:
        async with sem:
            try:
                return u, await fetch(u), None
            except Exception as e:  # network errors are reported per page
                return u, None, f"{type(e).__name__}: {e}"[:200]

    # homepage first (follow its redirect to learn the canonical host)
    _, home, err = await get(start)
    seen.add(norm(start))
    if home is None or home.status >= 400 or "html" not in (home.content_type or "html").lower():
        result.pages.append({"url": start, "title": "", "status": home.status if home else 0})
        if err and err.startswith("RobotsDisallowed"):
            result.error = ROBOTS_ERROR
        elif home is not None and home.status in (403, 429, 503) and re.search(r"just a moment|cf-chl|captcha|attention required|challenge-platform|access denied|request blocked", home.text[:20000], re.I):
            result.error = f"blocked by bot protection (HTTP {home.status})"
        elif home is not None and home.status in (403, 429):
            result.error = f"the site refused automated readers (HTTP {home.status})"
        else:
            result.error = err or (f"HTTP {home.status}" if home else "fetch failed")
        return
    if re.search(r"/(?:login|log-in|signin|sign-in|usersecurity|auth)\b", urlparse(home.url).path, re.I):
        result.pages.append({"url": home.url, "title": "", "status": home.status})
        result.error = "the address leads to a login page, not a public website"
        return
    final_site = registrable_domain(urlparse(home.url).hostname or "")
    allowed = {site, final_site}
    seen.add(norm(home.url))

    def ingest(fr: FetchResult) -> Extracted:
        ex = extract(fr.text, fr.url)
        pages.append((fr.url, ex))
        result.pages.append({"url": fr.url, "title": ex.title, "status": fr.status})
        for ln in ex.links:
            all_links.append((ln.href, ln.text, fr.url))
            p = urlparse(ln.href)
            if p.scheme not in ("http", "https") or registrable_domain(p.hostname or "") not in allowed:
                continue
            if _NOT_PAGES.search(ln.href):
                continue
            n = norm(ln.href)
            if n in seen:
                continue
            sc = _score(ln.href, ln.text)
            if n not in candidates or candidates[n][0] < sc:
                candidates[n] = (sc, ln.href)
        return ex

    home_ex = ingest(home)
    result.js_rendered = len(home_ex.text) < THIN_TEXT_CHARS and bool(_JS_SHELL.search(home.text[:200_000]))
    # breadth: fetch the best candidates from the homepage, then refill from new pages
    while len(pages) < max_pages and candidates:
        ranked = sorted(candidates.items(), key=lambda kv: (-kv[1][0], len(kv[1][1])))
        batch = []
        for n, (sc, href) in ranked:
            if len(pages) + len(batch) >= max_pages:
                break
            batch.append(href)
            seen.add(n)
            del candidates[n]
        if not batch:
            break
        for u, fr, err in await asyncio.gather(*(get(u) for u in batch)):
            if fr is None and err and err.startswith("RobotsDisallowed"):
                result.robots_skipped += 1  # the site asked us not to read this page: not a failure
                continue
            if fr is None:
                result.pages.append({"url": u, "title": "", "status": 0})
                continue
            if fr.status >= 400 or "html" not in (fr.content_type or "html").lower():
                result.pages.append({"url": fr.url, "title": "", "status": fr.status})
                continue
            if norm(fr.url) in {norm(p[0]) for p in pages}:
                continue
            seen.add(norm(fr.url))
            ingest(fr)

    _analyse(pages, all_links, home_ex, result)


def _analyse(pages: list[tuple[str, Extracted]], all_links, home_ex: Extracted, result: ScanResult) -> None:
    total_chars = sum(len(ex.text) for _, ex in pages)
    result.thin_content = total_chars < THIN_TEXT_CHARS
    result.text_chars = total_chars
    result.firm_name_guess = _clean_title_firm(home_ex.title, home_ex.og_site_name)

    # text of the other pages, so a disclosure on a separate page counts as "elsewhere"
    findings: list[Finding] = []
    texts: list[tuple[str, str]] = []
    for url, ex in pages:
        if not ex.text:
            continue
        texts.append((url, ex.text))
        own = set(ex.text.split("\n"))
        offsite = "\n".join(ln for u2, ex2 in pages if u2 != url for ln in ex2.text.split("\n") if ln not in own)
        legal = bool(_LEGAL_PATH.search(urlparse(url).path))
        findings += review_text(
            ex.text, "website",
            {"location": url, "offsite_text": offsite, "widgets": ex.widgets, "legal_page": legal},
            use_llm=False,
        )

    # merge across pages: same rule + same excerpt (footer badges repeat on every page) -> keep the
    # worst one and remember the other pages it appeared on
    rank = {"high": 0, "medium": 1, "low": 2}
    merged: dict[tuple[str, str], Finding] = {}
    for f in findings:
        k = (f.rule_id, (f.excerpt or "").lower()[:160])
        if k not in merged:
            merged[k] = f
            continue
        keep, other = (f, merged[k]) if rank[f.severity] < rank[merged[k].severity] else (merged[k], f)
        for loc in [other.location] + list(other.also_at):
            if loc and loc != keep.location and loc not in keep.also_at:
                keep.also_at.append(loc)
        merged[k] = keep
    # cap per rule so one noisy page cannot flood the stored result; the report folds the rest
    # of a rule's hits into one item with several places (rules/report.py)
    per_rule: dict[str, int] = {}
    final: list[Finding] = []
    for f in sort_findings(list(merged.values())):
        per_rule[f.rule_id] = per_rule.get(f.rule_id, 0) + 1
        if per_rule[f.rule_id] <= MAX_PER_RULE:
            final.append(f)

    # site-level links
    site_domains = {registrable_domain(urlparse(u).hostname or "") for u, _ in pages} or None
    crs = next((h for h, t, _ in all_links if _is_crs_link(h, t, site_domains)), None)
    adv = next((h for h, t, _ in all_links if _is_adv_link(h, t, site_domains)), None)
    result.form_crs_link = crs
    result.adv_link = adv
    result.firm_crds, result.text_crds = firm_crds(all_links, "\n".join(ex.text for _, ex in pages))
    home_url = pages[0][0] if pages else result.url
    # a disclosures/compliance page we could not read might hold the CRS link: then stay silent
    unread_disclosure_page = any(
        p.get("status") != 200 and re.search(r"disclos|legal|complian|crs|adv|regulatory", p.get("url", ""), re.I)
        for p in result.pages
    ) or any(
        len(ex.text) < 200 and re.search(r"disclos|legal|complian|crs|adv|regulatory", u, re.I) for u, ex in pages
    )
    if not result.thin_content and not unread_disclosure_page:
        if not crs:
            mentions = re.search(r"form crs|client relationship summary|relationship summary", "\n".join(ex.text for _, ex in pages), re.I)
            note = "The text mentions Form CRS but we found no link to the document itself." if mentions else None
            final.append(make_finding("RD-1", None, home_url, note=note))
        if not adv:
            final.append(make_finding("RD-2", None, home_url))

    # contacts
    emails: list[str] = []
    for _, ex in pages:
        emails += ex.mailtos
        emails += _EMAIL.findall(ex.text)
    seen_e: set[str] = set()
    site_dom = registrable_domain(urlparse(home_url).hostname or "")
    clean = []
    for e in emails:
        e = e.strip().strip(".").lower()
        if not e or e in seen_e or _BAD_EMAIL.search(e) or len(e) > 80:
            continue
        seen_e.add(e)
        clean.append(e)
    # "nfo@x.com" next to "info@x.com" is an extraction artefact: drop strict suffixes of another address
    clean = [e for e in clean if not any(o != e and o.endswith(e) and o[-len(e) - 1].isalnum() for o in clean)]
    clean.sort(key=lambda e: (0 if e.split("@")[-1].endswith(site_dom) else 1))
    result.emails_found = clean[:10]
    for _, ex in pages:
        m = _OWNER.search(ex.text)
        if m:
            result.owner_name_guess = m.group(1)
            break

    result.findings = sort_findings(final)
    result.registration_hint = registration_hint("\n".join(t for _, t in texts))
    result._texts = texts  # type: ignore[attr-defined]  # consumed by the optional LLM pass
