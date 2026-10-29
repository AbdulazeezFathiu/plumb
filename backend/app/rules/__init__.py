"""Plumb rules engine: SEC Marketing Rule checks for adviser marketing content and websites.

    review_text(text, channel="website", context=None, use_llm=None) -> list[Finding]
    await scan_site(url, max_pages=8, *, fetch=None, use_llm=None) -> ScanResult

Deterministic first; an optional Anthropic pass runs only when ANTHROPIC_API_KEY is set (or
use_llm=True) and never removes deterministic findings.
"""
from .catalog import RULES, Rule, make_finding
from .models import Finding, ScanResult
from .site import FetchResult, scan_site
from .text import review_text

__all__ = ["review_text", "scan_site", "Finding", "ScanResult", "RULES", "Rule", "make_finding", "FetchResult"]
