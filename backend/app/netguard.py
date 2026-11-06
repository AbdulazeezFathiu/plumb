"""SSRF guard for any URL the server fetches on a user's behalf.

check_url() normalises the URL, rejects non-http(s) schemes, credentials in the URL, unusual
ports, and any hostname that resolves (even partly) to a non-public address: loopback, private
RFC 1918, link-local (incl. cloud metadata 169.254.169.254), CGNAT, multicast, reserved,
unspecified, and IPv6 equivalents including IPv4-mapped forms.

Note: DNS can change between this check and the actual connection (rebinding). Fetchers should
call check_url() again on every redirect hop; GuardedTransport below re-checks at connect time.
"""
from __future__ import annotations

import ipaddress
import socket
from urllib.parse import urlsplit, urlunsplit

import httpx

ALLOWED_SCHEMES = {"http", "https"}
ALLOWED_PORTS = {None, 80, 443}


class UnsafeURLError(ValueError):
    pass


def _test_allowed(host: str, port: int | None) -> bool:
    """Test-only escape hatch: NETGUARD_ALLOW_HOSTS (comma list of `host` or `host:port`) lets the
    end-to-end suite scan a fixture site on loopback. Ignored entirely when ENV=production."""
    from .config import get_settings

    s = get_settings()
    if s.is_production or not s.NETGUARD_ALLOW_HOSTS.strip():
        return False
    allowed = {h.strip().lower() for h in s.NETGUARD_ALLOW_HOSTS.split(",") if h.strip()}
    return host in allowed or (port is not None and f"{host}:{port}" in allowed)


def is_public_ip(ip: str) -> bool:
    try:
        addr = ipaddress.ip_address(ip.split("%", 1)[0])
    except ValueError:
        return False
    if isinstance(addr, ipaddress.IPv6Address):
        if addr.ipv4_mapped is not None:
            return is_public_ip(str(addr.ipv4_mapped))
        if addr.sixtofour is not None:
            return is_public_ip(str(addr.sixtofour))
        if addr.teredo is not None:
            return False
        # NAT64 well-known prefix can smuggle IPv4 targets
        if addr in ipaddress.ip_network("64:ff9b::/96"):
            return False
    if (
        addr.is_private
        or addr.is_loopback
        or addr.is_link_local
        or addr.is_multicast
        or addr.is_reserved
        or addr.is_unspecified
        or not addr.is_global
    ):
        return False
    return True


def normalize_url(raw: str) -> str:
    raw = (raw or "").strip()
    if not raw:
        raise UnsafeURLError("URL is empty")
    if len(raw) > 2048:
        raise UnsafeURLError("URL is too long")
    if "://" not in raw:
        raw = "https://" + raw
    parts = urlsplit(raw)
    scheme = parts.scheme.lower()
    if scheme not in ALLOWED_SCHEMES:
        raise UnsafeURLError("only http and https URLs are allowed")
    if parts.username or parts.password:
        raise UnsafeURLError("URLs with credentials are not allowed")
    host = (parts.hostname or "").rstrip(".").lower()
    if not host:
        raise UnsafeURLError("URL has no host")
    try:
        port = parts.port
    except ValueError as e:
        raise UnsafeURLError("invalid port") from e
    if port not in ALLOWED_PORTS and not _test_allowed(host, port):
        raise UnsafeURLError("only standard web ports (80, 443) are allowed")
    netloc = host if port is None else f"{host}:{port}"
    if ":" in host and not host.startswith("["):  # IPv6 literal
        netloc = f"[{host}]" if port is None else f"[{host}]:{port}"
    return urlunsplit((scheme, netloc, parts.path or "/", parts.query, ""))


def resolve(host: str) -> list[str]:
    try:
        infos = socket.getaddrinfo(host, None, proto=socket.IPPROTO_TCP)
    except (OSError, UnicodeError) as e:
        # gaierror is an OSError; on Vercel a name with no address can also surface as a plain
        # OSError (seen: [Errno 16] Device or resource busy), which must not become a 500.
        raise UnsafeURLError("hostname does not resolve") from e
    return sorted({info[4][0] for info in infos})


def check_url(raw: str) -> str:
    """Return the normalised URL if it is safe to fetch, else raise UnsafeURLError."""
    url = normalize_url(raw)
    parts = urlsplit(url)
    host = parts.hostname or ""
    if _test_allowed(host, parts.port):
        return url
    if host in ("localhost",) or host.endswith(".localhost") or host.endswith(".local") or host.endswith(".internal"):
        raise UnsafeURLError("internal hostnames are not allowed")
    ips = resolve(host)
    if not ips:
        raise UnsafeURLError("hostname does not resolve")
    for ip in ips:
        if not is_public_ip(ip):
            raise UnsafeURLError("URL resolves to a private or reserved address")
    return url


class GuardedTransport(httpx.AsyncHTTPTransport):
    """httpx transport that re-validates the destination host for every request (incl. each
    redirect hop) immediately before connecting."""

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        check_url(str(request.url))
        return await super().handle_async_request(request)


async def safe_get(url: str, timeout: float = 15.0, max_bytes: int = 3_000_000) -> httpx.Response:
    """Fetch a URL with SSRF checks on every hop and a body size cap."""
    url = check_url(url)
    headers = {"User-Agent": "PlumbBot/0.1 (+https://plumb.app)"}
    async with httpx.AsyncClient(
        transport=GuardedTransport(), follow_redirects=True, max_redirects=5, timeout=timeout, headers=headers
    ) as client:
        async with client.stream("GET", url) as resp:
            chunks: list[bytes] = []
            size = 0
            async for chunk in resp.aiter_bytes():
                size += len(chunk)
                if size > max_bytes:
                    raise UnsafeURLError("page is too large")
                chunks.append(chunk)
            body = b"".join(chunks)
            return httpx.Response(resp.status_code, headers=resp.headers, content=body, request=resp.request)
