""""Fix my post": a suggested corrected version of pasted copy, built from the findings alone.

Deterministic, no language model. It never rewrites the adviser's own words beyond marking the
claims that have to go or be qualified; everything it adds that only the adviser can know is a
[bracketed placeholder]. The result is a starting point: the CCO decides what goes out.

suggest(text, findings) -> {"text": str, "changes": [str], "note": str} | None
"""
from __future__ import annotations

NOTE = (
    "A starting point built from the findings above, not an approved post. Fill in or delete every "
    "[bracketed] item, check each statement is true, and the CCO decides whether it goes out."
)

# claims that cannot be fixed by adding a disclosure: mark them in place
_MARK = {
    "GP-1": "remove, or keep proof on file",
    "GP-3": "remove",
    "PF-3": "remove from public posts",
    "PF-5": "remove",
}


def _ids(findings: list[dict]) -> set[str]:
    return {f.get("rule_id") for f in findings if isinstance(f, dict)}


def _first(findings: list[dict], *rids: str) -> dict | None:
    return next((f for f in findings if isinstance(f, dict) and f.get("rule_id") in rids), None)


def _insert_after(text: str, needle: str, addition: str) -> tuple[str, bool]:
    i = text.find(needle) if needle else -1
    if i < 0:
        return text, False
    j = i + len(needle)
    return text[:j] + addition + text[j:], True


def suggest(text: str, findings: list[dict] | None) -> dict | None:
    fs = [f for f in (findings or []) if isinstance(f, dict)]
    if not fs or not (text or "").strip():
        return None
    ids = _ids(fs)
    out = text.strip()
    changes: list[str] = []

    # 1. claims marked in place
    marked: set[str] = set()
    for f in fs:
        rid, m = f.get("rule_id"), (f.get("match") or "").strip()
        if rid in _MARK and m and m not in marked and m in out:
            out = out.replace(m, f"[{_MARK[rid]}: “{m}”]", 1)
            marked.add(m)
            changes.append(f"Marked “{m}”: {_MARK[rid]}.")

    # 2. the performance figure: say what it is next to it
    pf = _first(fs, "PF-1", "PF-2")
    if pf and pf.get("match"):
        bits = []
        if "PF-1" in ids:
            bits.append("net of fees")
        pf2 = _first(fs, "PF-2")
        if pf2 and "year-to-date" in (pf2.get("title") or "").lower():
            bits.append("year-to-date through [MM/DD/YYYY]")
        elif pf2:
            bits.append("for [period]")
        if bits:
            out, ok = _insert_after(out, pf["match"], " [" + ", ".join(bits) + "]")
            if ok:
                changes.append(f"Labelled the {pf['match']} figure: {', '.join(bits)}.")

    # 3. disclosures added under the post
    lines: list[str] = []
    if "TE-1" in ids:
        lines.append("[Name] is a current client of [Firm name].")
    if "TE-2" in ids or "TE-5" in ids:
        lines.append("[No compensation was provided for this review. If anything was given, say what.]")
    if "TE-3" in ids or "TE-5" in ids:
        lines.append("[Conflicts of interest: none. Or name any, for example a referral arrangement or a family tie.]")
    if "TE-6" in ids:
        lines.append("This is one client's experience. Results vary and are not guaranteed, and investing involves "
                     "risk, including possible loss of principal.")
    if "TR-5" in ids:
        lines.append("[Platform] rating as of [date], based on reviews from [start date] to [end date]. "
                     "[No fee was paid to the platform or to reviewers. If anything was paid, say what.]")
    if ids & {"TR-1", "TR-2", "TR-3", "TR-4"}:
        lines.append("[Award name], given by [organization] on [date], based on [the period it covers]. "
                     "[A fee was / was not paid to be considered for or to use this award.]")
    if ids & {"PF-1", "PF-2"}:
        lines.append("[Portfolio name] returns, net of fees, through [last calendar year-end]: 1 year [__]%, "
                     "5 years [__]%, 10 years [__]% (or since inception on [date] for a younger portfolio). "
                     "Past performance does not guarantee future results.")
    if "PF-4" in ids:
        lines.append("[These results were achieved at [prior firm], not at [Firm name].]")
    if "PF-6" in ids:
        lines.append("Hypothetical illustration: assumes [rate]% a year. Actual results will differ.")
    if "GP-2" in ids or ("PF-1" in ids and "TE-6" not in ids):
        lines.append("Investing involves risk, including possible loss of principal.")
    if "GP-5" in ids:
        lines.append("[Say whether any media placement shown was paid or sponsored.]")
    if lines:
        out = out + "\n\n" + "\n".join(lines)
        changes.append(f"Added {len(lines)} disclosure line{'s' if len(lines) != 1 else ''} under the post.")
    if ids & {"PF-1", "PF-2"}:
        changes.append("Or remove the performance figure: on a social post that is often the simpler fix.")
    if not changes:
        return None
    return {"text": out, "changes": changes, "note": NOTE}
