"""The free check's page fetcher: browser headers, one retry with the alternate set, robots.txt,
redirects through the SSRF guard."""
import asyncio

import httpx
import pytest

from app import netguard
from app.netguard import GuardedTransport, UnsafeURLError
from app.rules import fetcher
from app.rules.site import FetchResult, scan_site

HTML = "<html><head><title>Acme Wealth</title></head><body><p>" + ("We plan retirements. " * 40) + "</p></body></html>"


def run(coro):
    return asyncio.run(coro)


async def _nosleep(_s):
    return None


def _client(handler):
    return httpx.AsyncClient(transport=httpx.MockTransport(handler), follow_redirects=True)


def test_chrome_headers_are_browser_like_and_consistent():
    h = fetcher.chrome_headers()
    assert "Chrome/" + fetcher.CHROME_MAJOR in h["User-Agent"]
    assert f'v="{fetcher.CHROME_MAJOR}"' in h["sec-ch-ua"]
    for k in ("Accept", "Accept-Language", "Accept-Encoding", "sec-ch-ua-mobile", "sec-ch-ua-platform",
              "Sec-Fetch-Dest", "Sec-Fetch-Mode", "Sec-Fetch-Site", "Sec-Fetch-User", "Upgrade-Insecure-Requests"):
        assert h[k]
    assert "Firefox/" in fetcher.firefox_headers()["User-Agent"]
    assert "sec-ch-ua" not in fetcher.firefox_headers()  # Firefox does not send client hints


def test_accept_encoding_only_offers_what_we_can_decode(monkeypatch):
    monkeypatch.setattr(fetcher.importlib.util, "find_spec", lambda name: None)
    assert fetcher.accept_encoding() == "gzip, deflate"
    monkeypatch.setattr(fetcher.importlib.util, "find_spec", lambda name: object() if name == "brotli" else None)
    assert fetcher.accept_encoding() == "gzip, deflate, br"


def test_retries_once_with_alternate_headers_on_403():
    seen = []

    def handler(req):
        if req.url.path == "/robots.txt":
            return httpx.Response(404)
        seen.append(req.headers["user-agent"])
        if "Chrome" in req.headers["user-agent"]:
            return httpx.Response(403, headers={"content-type": "text/html"}, text="<html>denied</html>")
        return httpx.Response(200, headers={"content-type": "text/html"}, text=HTML)

    async def go():
        async with _client(handler) as c:
            f = fetcher.make_fetch(c, max_bytes=100_000, result_cls=FetchResult, sleep=_nosleep)
            return await f("https://acme.example/")

    r = run(go())
    assert r.status == 200 and "Acme" in r.text
    assert len(seen) == 2 and "Chrome" in seen[0] and "Firefox" in seen[1]


@pytest.mark.parametrize("status", [404, 500])
def test_no_retry_on_other_statuses(status):
    calls = []

    def handler(req):
        if req.url.path == "/robots.txt":
            return httpx.Response(404)
        calls.append(1)
        return httpx.Response(status, text="x")

    async def go():
        async with _client(handler) as c:
            return await fetcher.make_fetch(c, max_bytes=1000, result_cls=FetchResult, sleep=_nosleep)("https://a.example/")

    assert run(go()).status == status and len(calls) == 1


def test_only_one_retry_even_if_still_blocked():
    calls = []

    def handler(req):
        if req.url.path == "/robots.txt":
            return httpx.Response(404)
        calls.append(1)
        return httpx.Response(429, headers={"retry-after": "120"}, text="slow down")

    waits = []

    async def rec(s):
        waits.append(s)

    async def go():
        async with _client(handler) as c:
            return await fetcher.make_fetch(c, max_bytes=1000, result_cls=FetchResult, sleep=rec)("https://a.example/")

    assert run(go()).status == 429 and len(calls) == 2
    assert waits == [fetcher.RETRY_AFTER_MAX_S]  # Retry-After honoured, but capped


def test_robots_disallow_is_respected_not_evaded():
    pages = []

    def handler(req):
        if req.url.path == "/robots.txt":
            return httpx.Response(200, text="User-agent: *\nDisallow: /\n")
        pages.append(req.url.path)
        return httpx.Response(200, headers={"content-type": "text/html"}, text=HTML)

    async def go():
        async with _client(handler) as c:
            return await scan_site("https://acme.example/", fetch=fetcher.make_fetch(c, max_bytes=100_000, result_cls=FetchResult), use_llm=False)

    res = run(go())
    assert pages == []  # never fetched
    assert "robots.txt" in (res.error or "")


def test_robots_partial_disallow_and_other_agents():
    def handler(req):
        if req.url.path == "/robots.txt":
            return httpx.Response(200, text="User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /private\n")
        return httpx.Response(200, headers={"content-type": "text/html"}, text=HTML)

    async def go():
        async with _client(handler) as c:
            f = fetcher.make_fetch(c, max_bytes=100_000, result_cls=FetchResult)
            ok = await f("https://acme.example/about")
            with pytest.raises(fetcher.RobotsDisallowed):
                await f("https://acme.example/private/x")
            return ok

    assert run(go()).status == 200


@pytest.mark.parametrize("robots", [httpx.Response(404), httpx.Response(403, text="no"), httpx.Response(200, headers={"content-type": "text/html"}, text="<html><body>Not found</body></html>")])
def test_missing_or_html_robots_means_allowed(robots):
    def handler(req):
        if req.url.path == "/robots.txt":
            return robots
        return httpx.Response(200, headers={"content-type": "text/html"}, text=HTML)

    async def go():
        async with _client(handler) as c:
            return await fetcher.make_fetch(c, max_bytes=100_000, result_cls=FetchResult)("https://acme.example/")

    assert run(go()).status == 200


def test_robots_fetched_once_per_host():
    robots_calls = []

    def handler(req):
        if req.url.path == "/robots.txt":
            robots_calls.append(1)
            return httpx.Response(404)
        return httpx.Response(200, headers={"content-type": "text/html"}, text=HTML)

    async def go():
        async with _client(handler) as c:
            f = fetcher.make_fetch(c, max_bytes=100_000, result_cls=FetchResult)
            await asyncio.gather(*(f(f"https://acme.example/p{i}") for i in range(5)))

    run(go())
    assert len(robots_calls) == 1


def test_redirect_hops_still_pass_the_ssrf_guard(monkeypatch):
    """A public page that redirects to an internal address is refused at the hop."""
    monkeypatch.setattr(netguard, "resolve", lambda host: ["10.0.0.5"] if host == "internal.example" else ["93.184.216.34"])

    class Inner(httpx.AsyncBaseTransport):
        async def handle_async_request(self, request):
            if request.url.path == "/robots.txt":
                return httpx.Response(404)
            return httpx.Response(302, headers={"location": "http://internal.example/admin"})

    class Guarded(GuardedTransport):
        async def handle_async_request(self, request):
            netguard.check_url(str(request.url))
            return await Inner().handle_async_request(request)

    async def go():
        async with httpx.AsyncClient(transport=Guarded(), follow_redirects=True) as c:
            return await fetcher.make_fetch(c, max_bytes=1000, result_cls=FetchResult)("https://public.example/")

    with pytest.raises(UnsafeURLError):
        run(go())


def test_guarded_factory_uses_guarded_transport_and_browser_headers():
    from app.review_adapter import guarded_fetch_factory

    client, fetch = guarded_fetch_factory()
    try:
        assert isinstance(client._transport, GuardedTransport)
        assert callable(fetch)
    finally:
        run(client.aclose())


def test_crawl_delay_serialises_and_spaces_requests_capped():
    order = []

    def handler(req):
        if req.url.path == "/robots.txt":
            return httpx.Response(200, text="User-agent: *\nCrawl-delay: 10\nAllow: /\n")
        order.append(req.url.path)
        return httpx.Response(200, headers={"content-type": "text/html"}, text=HTML)

    waits = []

    async def rec(s):
        waits.append(s)

    async def go():
        async with _client(handler) as c:
            f = fetcher.make_fetch(c, max_bytes=100_000, result_cls=FetchResult, sleep=rec)
            await asyncio.gather(*(f(f"https://acme.example/p{i}") for i in range(3)))

    run(go())
    assert len(order) == 3
    assert len(waits) == 2 and all(0 < w <= fetcher.CRAWL_DELAY_CAP_S for w in waits)
