"""Optional LLM second opinion (Anthropic). Entirely optional: no key, no SDK, no call.

Contract:
- deterministic findings are never removed; the LLM can only label them (llm_disputed / llm_note);
- the LLM may add findings, labelled source="llm", and only when its excerpt is found verbatim
  (whitespace-insensitive) in the reviewed text, so it cannot invent evidence;
- any API error leaves the deterministic findings untouched.
"""
from __future__ import annotations

import json
import logging
import os
import re

from .catalog import RULES, make_finding, sort_findings
from .models import Finding

log = logging.getLogger("plumb.rules.llm")

SCAN_MODEL = os.environ.get("PLUMB_SCAN_MODEL", "claude-haiku-4-5-20251001")
REVIEW_MODEL = os.environ.get("PLUMB_REVIEW_MODEL", "claude-sonnet-5-5")
MAX_PAGE_CHARS = 24_000  # per page; longer pages are reviewed in their first part only (noted in the prompt)

_SYSTEM = (
    "You are a careful compliance reviewer for small US SEC-registered investment advisers. You "
    "check advertising text against SEC Marketing Rule 206(4)-1 and the Dec 2025 SEC risk alert. "
    "You are given website text and a list of findings produced by deterministic checks. For each "
    "existing finding, say whether the excerpt really shows the stated problem in context ('agree') "
    "or is a false positive ('dispute'), for example a disclaimer, an educational article, a negation, "
    "or a disclosure that is actually present next to the item. Then add only clear, material issues "
    "the checks missed, quoting the exact text. Be conservative: an unnecessary finding is worse than "
    "a missed one. Never say content is compliant."
)

_TOOL = {
    "name": "report_review",
    "description": "Report verdicts on the existing findings and any additional findings.",
    "input_schema": {
        "type": "object",
        "additionalProperties": False,
        "properties": {
            "verdicts": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "properties": {
                        "index": {"type": "integer"},
                        "verdict": {"type": "string", "enum": ["agree", "dispute"]},
                        "reason": {"type": "string"},
                    },
                    "required": ["index", "verdict", "reason"],
                },
            },
            "additional": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "properties": {
                        "rule_id": {"type": "string", "enum": sorted(RULES)},
                        "excerpt": {"type": "string"},
                        "explanation": {"type": "string"},
                    },
                    "required": ["rule_id", "excerpt", "explanation"],
                },
            },
        },
        "required": ["verdicts", "additional"],
    },
}


def available() -> bool:
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return False
    try:
        import anthropic  # noqa: F401
    except ImportError:
        return False
    return True


def _rules_text() -> str:
    return "\n".join(f"{r.id}: {r.title}. {r.detail}" for r in RULES.values())


def _prompt(pages: list[tuple[str, str]], findings: list[Finding]) -> str:
    parts = ["Rule checklist:\n" + _rules_text(), "\nWebsite text (one block per line):"]
    for url, text in pages:
        clipped = text[:MAX_PAGE_CHARS]
        note = " (truncated)" if len(text) > MAX_PAGE_CHARS else ""
        parts.append(f"\n<page url=\"{url}\"{note}>\n{clipped}\n</page>")
    parts.append("\nExisting findings:")
    for i, f in enumerate(findings):
        parts.append(json.dumps({"index": i, "rule_id": f.rule_id, "title": f.title, "excerpt": f.excerpt, "location": f.location}))
    parts.append("\nCall report_review once with a verdict for every existing finding index.")
    return "\n".join(parts)


def _squash(s: str) -> str:
    return re.sub(r"\W+", " ", s or "").strip().lower()


def _apply(data: dict, findings: list[Finding], pages: list[tuple[str, str]]) -> list[Finding]:
    for v in data.get("verdicts") or []:
        i = v.get("index")
        if isinstance(i, int) and 0 <= i < len(findings):
            f = findings[i]
            f.llm_note = (v.get("reason") or "")[:300] or None
            f.llm_disputed = v.get("verdict") == "dispute"
    added: list[Finding] = []
    for a in data.get("additional") or []:
        rid, ex = a.get("rule_id"), a.get("excerpt") or ""
        if rid not in RULES or len(_squash(ex)) < 12:
            continue
        loc = next((u for u, t in pages if _squash(ex) in _squash(t)), None)
        if loc is None:
            continue  # not verbatim in the text: drop, never invent evidence
        if any(f.rule_id == rid and _squash(ex)[:60] in _squash(f.excerpt or "") for f in findings):
            continue
        f = make_finding(rid, ex, loc, source="llm", note=(a.get("explanation") or "")[:300] or None)
        added.append(f)
    return sort_findings(findings + added[:5])


def _extract(msg) -> dict | None:
    if getattr(msg, "stop_reason", None) == "refusal":
        return None
    for block in msg.content:
        if getattr(block, "type", None) == "tool_use" and block.name == "report_review":
            inp = block.input
            return inp if isinstance(inp, dict) else json.loads(inp)
    return None


def _request(pages, findings, model):
    # Haiku 4.5 accepts a forced tool call. Sonnet 5.5 / Opus 5.5 reject forced tool_choice (400),
    # so for those use auto + strict schema and the prompt names the tool.
    if model.startswith("claude-haiku"):
        tools, choice = [_TOOL], {"type": "tool", "name": "report_review"}
    else:
        tools, choice = [{**_TOOL, "strict": True}], {"type": "auto"}
    return dict(
        model=model,
        max_tokens=4000,
        system=_SYSTEM,
        tools=tools,
        tool_choice=choice,
        messages=[{"role": "user", "content": _prompt(pages, findings)}],
    )


async def review_site(pages: list[tuple[str, str]], findings: list[Finding], model: str | None = None) -> list[Finding]:
    if not available() or not pages:
        return findings
    import anthropic

    try:
        async with anthropic.AsyncAnthropic(max_retries=2, timeout=60.0) as client:
            msg = await client.messages.create(**_request(pages, findings, model or SCAN_MODEL))
        data = _extract(msg)
    except (anthropic.APIConnectionError, anthropic.RateLimitError, anthropic.APIStatusError, json.JSONDecodeError) as e:
        log.warning("LLM pass skipped: %s", e)
        return findings
    return _apply(data, findings, pages) if data else findings


def review_sync(text: str, findings: list[Finding], channel: str = "website", location: str | None = None,
                model: str | None = None) -> list[Finding]:
    if not available() or not text.strip():
        return findings
    import anthropic

    pages = [(location or channel, text)]
    try:
        client = anthropic.Anthropic(max_retries=2, timeout=90.0)
        msg = client.messages.create(**_request(pages, findings, model or REVIEW_MODEL))
        data = _extract(msg)
    except (anthropic.APIConnectionError, anthropic.RateLimitError, anthropic.APIStatusError, json.JSONDecodeError) as e:
        log.warning("LLM pass skipped: %s", e)
        return findings
    if data:
        # location for added findings: keep the caller's label
        out = _apply(data, findings, pages)
        return out
    return findings
