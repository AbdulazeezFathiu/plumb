"""Minimal Vercel Blob client over its REST API (the same calls the official SDKs make).

Auth is the store's read-write token (BLOB_READ_WRITE_TOKEN, injected when a Blob store is
connected to the project). Used for the encrypted nightly backup only; the store is private.
"""
from __future__ import annotations

from urllib.parse import urlencode

import httpx

from .config import get_settings

API = "https://vercel.com/api/blob"
API_VERSION = "13"  # matches @vercel/blob 2.8


class BlobError(RuntimeError):
    pass


def _token(token: str | None) -> str:
    t = token or get_settings().BLOB_READ_WRITE_TOKEN
    if not t:
        raise BlobError("BLOB_READ_WRITE_TOKEN is not set")
    return t


def _store_id(token: str) -> str:
    # vercel_blob_rw_<storeId>_<secret>
    parts = token.split("_")
    return parts[3] if len(parts) > 3 else ""


def _headers(token: str, **extra: str) -> dict[str, str]:
    return {"authorization": f"Bearer {token}", "x-api-version": API_VERSION,
            "x-vercel-blob-store-id": _store_id(token), **extra}


def _check(r: httpx.Response, what: str) -> dict:
    if r.status_code >= 300:
        raise BlobError(f"blob {what} failed: HTTP {r.status_code} {r.text[:300]}")
    return r.json() if r.content else {}


def put(pathname: str, data: bytes, *, token: str | None = None, access: str = "private",
        content_type: str = "application/octet-stream", timeout: float = 120) -> dict:
    t = _token(token)
    r = httpx.put(f"{API}/?{urlencode({'pathname': pathname})}", content=data, timeout=timeout,
                  headers=_headers(t, **{"x-vercel-blob-access": access, "x-add-random-suffix": "0",
                                         "x-allow-overwrite": "1", "x-content-type": content_type}))
    return _check(r, "put")


def list_blobs(prefix: str, *, token: str | None = None) -> list[dict]:
    t = _token(token)
    out: list[dict] = []
    cursor = None
    while True:
        q = {"prefix": prefix, "limit": "1000", **({"cursor": cursor} if cursor else {})}
        d = _check(httpx.get(f"{API}/?{urlencode(q)}", headers=_headers(t), timeout=30), "list")
        out.extend(d.get("blobs", []))
        cursor = d.get("cursor")
        if not d.get("hasMore") or not cursor:
            return out


def delete(urls: list[str], *, token: str | None = None) -> None:
    if not urls:
        return
    t = _token(token)
    _check(httpx.post(f"{API}/delete", json={"urls": urls}, headers=_headers(t, **{"content-type": "application/json"}),
                      timeout=30), "delete")


def get(url: str, *, token: str | None = None, timeout: float = 120) -> bytes:
    """Download a blob (private blobs need the token)."""
    t = _token(token)
    r = httpx.get(url, headers={"authorization": f"Bearer {t}"}, timeout=timeout, follow_redirects=True)
    if r.status_code >= 300:
        raise BlobError(f"blob get failed: HTTP {r.status_code}")
    return r.content
