import pytest

from app import netguard
from app.netguard import UnsafeURLError, check_url, is_public_ip, normalize_url


@pytest.mark.parametrize("ip", ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254",
                                "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "fe80::1", "fc00::1",
                                "::ffff:127.0.0.1", "::ffff:10.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::",
                                "255.255.255.255", "198.18.0.1", "not-an-ip"])
def test_non_public_ips(ip):
    assert not is_public_ip(ip)


@pytest.mark.parametrize("ip", ["93.184.216.34", "8.8.8.8", "2606:4700:4700::1111"])
def test_public_ips(ip):
    assert is_public_ip(ip)


@pytest.mark.parametrize("url", ["file:///etc/passwd", "gopher://x.com", "ftp://example.com", "javascript:alert(1)",
                                 "http://user:pass@example.com/", "http://example.com:22/", "http://example.com:6379",
                                 "http://localhost/", "http://foo.localhost/", "http://printer.local/",
                                 "http://metadata.google.internal/", "", "   "])
def test_rejected_urls(url):
    with pytest.raises(UnsafeURLError):
        check_url(url)


@pytest.mark.parametrize("url", ["http://127.0.0.1/", "http://[::1]/", "http://169.254.169.254/latest/meta-data/",
                                 "http://10.0.0.5", "http://2130706433/", "http://0x7f000001/", "http://0/"])
def test_rejected_ip_literals(url):
    with pytest.raises(UnsafeURLError):
        check_url(url)


def test_hostname_resolving_to_private_rejected(monkeypatch):
    monkeypatch.setattr(netguard, "resolve", lambda host: ["93.184.216.34", "10.0.0.1"])
    with pytest.raises(UnsafeURLError):
        check_url("https://rebind.example.com/")


def test_public_hostname_allowed_and_normalised(monkeypatch):
    monkeypatch.setattr(netguard, "resolve", lambda host: ["93.184.216.34"])
    assert check_url("Adviser.Example.com") == "https://adviser.example.com/"
    assert check_url("http://adviser.example.com:443/page?x=1#frag") == "http://adviser.example.com:443/page?x=1"


def test_normalize_keeps_path():
    assert normalize_url("https://a.com/x/y") == "https://a.com/x/y"


def test_guarded_transport_blocks_redirect_to_private(monkeypatch):
    import asyncio

    import httpx

    def resolver(host):
        return ["10.0.0.1"] if host == "internal.example" else ["93.184.216.34"]

    monkeypatch.setattr(netguard, "resolve", resolver)

    async def run():
        transport = netguard.GuardedTransport()
        req = httpx.Request("GET", "http://internal.example/")
        await transport.handle_async_request(req)

    with pytest.raises(UnsafeURLError):
        asyncio.run(run())


def test_test_allow_hosts_only_outside_production(settings_env):
    # Default: loopback with an odd port is refused.
    with pytest.raises(UnsafeURLError):
        check_url("http://127.0.0.1:8765/")
    settings_env(NETGUARD_ALLOW_HOSTS="127.0.0.1:8765")
    assert check_url("http://127.0.0.1:8765/") == "http://127.0.0.1:8765/"
    with pytest.raises(UnsafeURLError):  # other ports on the same host stay blocked
        check_url("http://127.0.0.1:8766/")
    settings_env(NETGUARD_ALLOW_HOSTS="127.0.0.1:8765", ENV="production", SESSION_SECRET="x" * 40)
    with pytest.raises(UnsafeURLError):
        check_url("http://127.0.0.1:8765/")


def test_resolve_turns_any_oserror_into_unsafe_url(monkeypatch):
    """On Vercel, getaddrinfo for a name with no address raised OSError(16), not gaierror."""
    import socket as _socket

    from app import netguard

    def boom(*_a, **_k):
        raise OSError(16, "Device or resource busy")

    monkeypatch.setattr(_socket, "getaddrinfo", boom)
    import pytest as _pytest

    with _pytest.raises(netguard.UnsafeURLError, match="does not resolve"):
        netguard.check_url("https://acm-wealth.com/")
