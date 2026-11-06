"""Two-step sign-in: TOTP (RFC 6238, the codes authenticator apps show) and one-time recovery codes.

- The TOTP secret is stored encrypted with AES-256-GCM under a key derived from SESSION_SECRET,
  so a copy of the database alone does not yield working secrets. (Rotating SESSION_SECRET
  already signs everyone out; it also means users re-enrol two-step sign-in.)
- Each 30-second code is accepted once (users.mfa_last_step), with one step of clock drift.
- Recovery codes are random, shown once, and stored as a keyed hash; each works once.
- Between the password and the code, the browser holds a short-lived signed challenge cookie;
  no session exists until the second step succeeds.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
import struct
import time
from urllib.parse import quote, urlencode

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from .config import get_settings
from .security import token_hash

STEP_SECONDS = 30
DIGITS = 6
DRIFT_STEPS = 1
RECOVERY_CODES = 10
CHALLENGE_COOKIE = "plumb_mfa"
CHALLENGE_SECONDS = 300
_RECOVERY_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"  # no 0/o, 1/l/i


# --- secret storage ------------------------------------------------------------------------


def _key() -> bytes:
    return hmac.new(get_settings().session_secret.encode(), b"plumb:mfa-secret-key:v1", hashlib.sha256).digest()


def encrypt_secret(secret: str) -> str:
    nonce = os.urandom(12)
    ct = AESGCM(_key()).encrypt(nonce, secret.encode(), b"plumb-mfa")
    return "v1:" + base64.urlsafe_b64encode(nonce + ct).decode()


def decrypt_secret(stored: str | None) -> str | None:
    if not stored or not stored.startswith("v1:"):
        return None
    try:
        raw = base64.urlsafe_b64decode(stored[3:].encode())
        return AESGCM(_key()).decrypt(raw[:12], raw[12:], b"plumb-mfa").decode()
    except Exception:  # noqa: BLE001 - wrong key (rotated SESSION_SECRET) or corrupt value
        return None


# --- TOTP ----------------------------------------------------------------------------------


def new_secret() -> str:
    """160-bit base32 secret (RFC 4226 recommends at least 128 bits)."""
    return base64.b32encode(secrets.token_bytes(20)).decode().rstrip("=")


def _b32decode(secret: str) -> bytes:
    s = secret.upper().replace(" ", "")
    return base64.b32decode(s + "=" * (-len(s) % 8))


def totp_at(secret: str, step: int) -> str:
    digest = hmac.new(_b32decode(secret), struct.pack(">Q", step), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code = (struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7FFFFFFF) % (10 ** DIGITS)
    return str(code).zfill(DIGITS)


def current_step(now: float | None = None) -> int:
    return int((time.time() if now is None else now) // STEP_SECONDS)


def match_totp(secret: str, code: str, last_step: int | None, now: float | None = None) -> int | None:
    """The step the code belongs to (within one step of drift), or None. A step at or before
    `last_step` is refused, so a code that was already used cannot be replayed."""
    code = "".join(ch for ch in code if ch.isdigit())
    if len(code) != DIGITS:
        return None
    step = current_step(now)
    for s in range(step - DRIFT_STEPS, step + DRIFT_STEPS + 1):
        if hmac.compare_digest(totp_at(secret, s), code):
            if last_step is not None and s <= last_step:
                return None
            return s
    return None


def otpauth_uri(email: str, secret: str) -> str:
    issuer = get_settings().MFA_ISSUER
    label = quote(f"{issuer}:{email}", safe=":@")
    params = urlencode({"secret": secret, "issuer": issuer, "algorithm": "SHA1", "digits": DIGITS,
                        "period": STEP_SECONDS})
    return f"otpauth://totp/{label}?{params}"


def qr_svg(data: str) -> str:
    """An inline SVG QR code (no external service sees the secret)."""
    import segno

    return segno.make(data, error="m").svg_inline(scale=5, border=2, dark="#121213", light="#ffffff")


# --- recovery codes ------------------------------------------------------------------------


def normalize_recovery(code: str) -> str:
    return "".join(ch for ch in code.lower() if ch.isalnum())


def new_recovery_codes(n: int = RECOVERY_CODES) -> list[str]:
    out = []
    for _ in range(n):
        raw = "".join(secrets.choice(_RECOVERY_ALPHABET) for _ in range(10))
        out.append(f"{raw[:5]}-{raw[5:]}")
    return out


def recovery_hash(code: str) -> str:
    return token_hash("mfa-recovery:" + normalize_recovery(code))


def looks_like_totp(code: str) -> bool:
    digits = "".join(ch for ch in code if not ch.isspace())
    return digits.isdigit() and len(digits) == DIGITS


# --- the challenge between password and code -----------------------------------------------


def _challenge_sig(user_id: int, exp: int, nonce: str, password_hash: str) -> str:
    msg = f"mfa-challenge:{user_id}:{exp}:{nonce}:{hashlib.sha256(password_hash.encode()).hexdigest()[:16]}"
    return hmac.new(get_settings().session_secret.encode(), msg.encode(), hashlib.sha256).hexdigest()


def make_challenge(user_id: int, password_hash: str) -> str:
    exp = int(time.time()) + CHALLENGE_SECONDS
    nonce = secrets.token_urlsafe(9)
    return f"{user_id}.{exp}.{nonce}.{_challenge_sig(user_id, exp, nonce, password_hash)}"


def challenge_user_id(value: str | None) -> int | None:
    """The user id a challenge names, if it is well formed and unexpired (signature checked by
    check_challenge once the user's password hash is loaded)."""
    if not value:
        return None
    parts = value.split(".")
    if len(parts) != 4 or not parts[0].isdigit() or not parts[1].isdigit():
        return None
    if int(parts[1]) < time.time():
        return None
    return int(parts[0])


def check_challenge(value: str, user_id: int, password_hash: str) -> bool:
    try:
        uid, exp, nonce, sig = value.split(".")
        return int(uid) == user_id and hmac.compare_digest(sig, _challenge_sig(user_id, int(exp), nonce, password_hash))
    except ValueError:
        return False
