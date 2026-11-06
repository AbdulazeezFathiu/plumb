"""Outbound mail: Resend over HTTPS when RESEND_API_KEY is set, otherwise logged."""
from __future__ import annotations

import base64
import logging
from dataclasses import dataclass

import httpx

from .config import get_settings

log = logging.getLogger("plumb.mail")


@dataclass
class Attachment:
    """A file sent with the message. Resend takes the bytes base64 encoded in `content`."""

    filename: str
    content: bytes
    content_type: str = "application/octet-stream"

    def to_resend(self) -> dict:
        return {"filename": self.filename, "content": base64.b64encode(self.content).decode("ascii"),
                "content_type": self.content_type}


def send_mail(to: str, subject: str, text: str, reply_to: str | None = None,
              attachments: list[Attachment] | None = None,
              headers: dict[str, str] | None = None) -> bool:
    s = get_settings()
    if not s.RESEND_API_KEY:
        names = ", ".join(a.filename for a in attachments or [])
        log.info("MAIL (not sent, RESEND_API_KEY unset) to=%s subject=%s%s\n%s", to, subject,
                 f" attachments={names}" if names else "", text)
        return False
    payload: dict = {"from": s.MAIL_FROM, "to": [to], "subject": subject, "text": text}
    if reply_to:
        payload["reply_to"] = reply_to
    if attachments:
        payload["attachments"] = [a.to_resend() for a in attachments]
    if headers:
        payload["headers"] = headers
    try:
        r = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {s.RESEND_API_KEY}"},
            json=payload,
            timeout=10,
        )
        if r.status_code >= 300:
            log.error("Resend rejected mail to %s: %s %s", to, r.status_code, r.text[:300])
            return False
        return True
    except httpx.HTTPError as e:
        log.error("Resend request failed for %s: %s", to, e)
        return False
