"""Thin adapter over the rules engine package (app.rules), built separately.

The engine exposes (see SPEC.md):
    review_text(text, channel="website", context=None) -> list[Finding]
    async scan_site(url, max_pages=8) -> ScanResult

It is imported lazily so the API boots (and its tests run) before the package lands. Results are
converted to plain JSON-safe dicts here, so nothing else in the API depends on the engine's types.

LLM cost control: callers say whether the LLM may be used. It is passed to the engine as a
`use_llm` keyword when the engine's function accepts one, and always as context["use_llm"] for
review_text. If the engine cannot be told (no such parameter) and the LLM is not allowed while an
ANTHROPIC_API_KEY is configured, we log a warning, because the engine might then call the LLM.
"""
from __future__ import annotations

import dataclasses
import importlib
import inspect
import logging
from datetime import date, datetime
from typing import Any

log = logging.getLogger("plumb.review_adapter")


class ReviewEngineUnavailable(RuntimeError):
    pass


def _engine():
    try:
        return importlib.import_module("app.rules")
    except ImportError as e:  # pragma: no cover - depends on the parallel package
        raise ReviewEngineUnavailable("review engine is not installed") from e


def to_jsonable(obj: Any) -> Any:
    if dataclasses.is_dataclass(obj) and not isinstance(obj, type):
        return {f.name: to_jsonable(getattr(obj, f.name)) for f in dataclasses.fields(obj)}
    if hasattr(obj, "model_dump"):
        return to_jsonable(obj.model_dump())
    if isinstance(obj, dict):
        return {str(k): to_jsonable(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple, set)):
        return [to_jsonable(v) for v in obj]
    if isinstance(obj, datetime):
        return obj.isoformat()
    if isinstance(obj, date):
        return obj.isoformat()
    return obj


def _accepts(fn, name: str) -> bool:
    try:
        params = inspect.signature(fn).parameters
    except (TypeError, ValueError):
        return False
    return name in params or any(p.kind is p.VAR_KEYWORD for p in params.values())


def _warn_if_uncontrolled(fn_name: str, use_llm: bool) -> None:
    import os

    if not use_llm and os.environ.get("ANTHROPIC_API_KEY"):
        log.warning("rules.%s has no use_llm parameter; cannot forbid LLM use for this call", fn_name)


def review_text(text: str, channel: str = "website", context: dict | None = None, use_llm: bool = False) -> list[dict]:
    fn = _engine().review_text
    ctx = dict(context or {})
    ctx["use_llm"] = use_llm
    kwargs: dict[str, Any] = {}
    if _accepts(fn, "use_llm"):
        kwargs["use_llm"] = use_llm
    findings = fn(text, channel, ctx, **kwargs)
    return [to_jsonable(f) for f in findings]


def guarded_fetch_factory(capture: list | None = None):
    """A `fetch` for the engine's crawler that re-runs the SSRF guard on every request, including
    each redirect hop and every crawled page (the engine itself only validates the scheme).
    If `capture` is given, every fetched page is appended to it as (final_url, status, html)."""
    import httpx

    from .netguard import GuardedTransport

    eng = _engine()
    site = getattr(eng, "site", None)
    ua = getattr(site, "UA", "PlumbBot/0.1")
    timeout = getattr(site, "TIMEOUT", 15.0)
    max_bytes = getattr(site, "MAX_BYTES", 2_000_000)
    FetchResult = eng.FetchResult
    client = httpx.AsyncClient(
        transport=GuardedTransport(), follow_redirects=True, max_redirects=6,
        timeout=httpx.Timeout(timeout, connect=10.0),
        headers={"User-Agent": ua, "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5"},
    )

    async def fetch(url: str):
        async with client.stream("GET", url) as r:
            ctype = r.headers.get("content-type", "")
            buf = bytearray()
            if "html" in ctype.lower() or not ctype:
                async for chunk in r.aiter_bytes():
                    buf.extend(chunk)
                    if len(buf) >= max_bytes:
                        break
            try:
                text = bytes(buf[:max_bytes]).decode(r.encoding or "utf-8", errors="replace")
            except LookupError:
                text = bytes(buf[:max_bytes]).decode("utf-8", errors="replace")
            if capture is not None:
                capture.append((str(r.url), r.status_code, text))
            return FetchResult(str(r.url), r.status_code, ctype, text)

    return client, fetch


async def scan_site(url: str, max_pages: int = 8, use_llm: bool = False, capture: list | None = None) -> dict:
    """Run the engine's site scan. The URL must already have passed netguard.check_url()."""
    eng = _engine()
    fn = eng.scan_site
    kwargs: dict[str, Any] = {}
    if _accepts(fn, "use_llm"):
        kwargs["use_llm"] = use_llm
    else:
        _warn_if_uncontrolled("scan_site", use_llm)
    client = None
    if _accepts(fn, "fetch") and hasattr(eng, "FetchResult"):
        client, kwargs["fetch"] = guarded_fetch_factory(capture)
    else:
        log.warning("rules.scan_site does not accept fetch=; crawled pages are not SSRF-guarded per hop")
    try:
        result = await fn(url, max_pages=max_pages, **kwargs)
    finally:
        if client is not None:
            await client.aclose()
    return to_jsonable(result)
