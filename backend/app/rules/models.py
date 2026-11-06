"""Result types for the rules engine. Plain dataclasses, JSON-safe via dataclasses.asdict."""
from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any


@dataclass
class Finding:
    rule_id: str  # e.g. "TR-1"
    severity: str  # "high" | "medium" | "low"
    title: str  # short plain-English headline
    detail: str  # what is wrong and what to add, 1-3 sentences
    citation: str  # e.g. "Rule 206(4)-1(c)(2)(i); Risk Alert 16 Dec 2025"
    excerpt: str | None = None  # the offending text, <= 300 chars
    location: str | None = None  # URL or "paragraph 3"
    # Extensions (defaults keep the SPEC shape intact):
    match: str | None = None  # the exact trigger text; always a substring of excerpt (for highlighting)
    fix: str | None = None  # "what to add", plain English
    source: str = "deterministic"  # "deterministic" | "llm"
    llm_disputed: bool = False  # an LLM pass thinks this deterministic finding is a false positive
    llm_note: str | None = None  # the LLM's one-line reason, when it commented
    also_at: list[str] = field(default_factory=list)  # other pages where the same excerpt raised the same rule
    short_fix: str | None = None  # the fix in one line, for compact (phone) views

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class ScanResult:
    url: str
    pages: list[dict] = field(default_factory=list)  # [{url, title, status}]
    findings: list[Finding] = field(default_factory=list)
    firm_name_guess: str | None = None
    emails_found: list[str] = field(default_factory=list)
    form_crs_link: str | None = None
    scanned_at: str = ""  # ISO 8601 UTC
    # Extensions:
    adv_link: str | None = None
    owner_name_guess: str | None = None
    error: str | None = None  # set when the site could not be fetched at all
    thin_content: bool = False  # True when pages had too little text to judge (JS-only sites)
    llm_used: bool = False
    # What the site's own text says about registration: "sec", "state" or None (unclear).
    registration_hint: str | None = None
    # How much the check could actually read (so a near-empty read is never shown as a clean report):
    text_chars: int = 0  # readable characters across all pages read
    js_rendered: bool = False  # the homepage looks like a JavaScript-built page with little server-side text
    # CRD numbers seen on the site: from links to the firm's SEC record, and "CRD #" in the text
    # (the latter may be a person's). Used to settle SEC vs state registration against the roster.
    firm_crds: list[str] = field(default_factory=list)
    text_crds: list[str] = field(default_factory=list)
    robots_skipped: int = 0  # pages the site's robots.txt asked us not to read (we did not)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)
