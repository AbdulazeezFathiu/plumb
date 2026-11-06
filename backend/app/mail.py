"""Outbound mail: Resend over HTTPS when RESEND_API_KEY is set, otherwise logged."""
from __future__ import annotations

import logging

import httpx

from .config import get_settings

log = logging.getLogger("plumb.mail")


def send_mail(to: str, subject: str, text: str, reply_to: str | None = None,
              headers: dict[str, str] | None = None) -> bool:
    s = get_settings()
    if not s.RESEND_API_KEY:
        log.info("MAIL (not sent, RESEND_API_KEY unset) to=%s subject=%s\n%s", to, subject, text)
        return False
    try:
        r = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {s.RESEND_API_KEY}"},
            json={"from": s.MAIL_FROM, "to": [to], "subject": subject, "text": text,
                  **({"reply_to": reply_to} if reply_to else {}),
                  **({"headers": headers} if headers else {})},
            timeout=10,
        )
        if r.status_code >= 300:
            log.error("Resend rejected mail to %s: %s %s", to, r.status_code, r.text[:300])
            return False
        return True
    except httpx.HTTPError as e:
        log.error("Resend request failed for %s: %s", to, e)
        return False
