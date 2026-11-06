"""A small, dependency-free PDF writer for Plumb's printable records (exam binder, compliance
manual, annual review report).

Text only: the standard Helvetica / Courier faces (no embedding), WinAnsi encoding, US Letter.
Blocks are laid out top to bottom with word wrap; tables wrap per cell and repeat their header on
a new page. Anchors give section page numbers (for the index) and PDF bookmarks; index lines link
to their anchor. Kept deliberately simple so the serverless bundle stays small and the output is
deterministic for a given input and timestamp.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable

PAGE_W, PAGE_H = 612.0, 792.0
MARGIN_X, MARGIN_TOP, MARGIN_BOTTOM = 54.0, 60.0, 62.0
CONTENT_W = PAGE_W - 2 * MARGIN_X

INK = (0.07, 0.07, 0.075)
MUTED = (0.36, 0.35, 0.37)
RULE = (0.80, 0.79, 0.77)
ALARM = (0.72, 0.18, 0.16)
OK = (0.12, 0.42, 0.23)

# Adobe AFM advance widths (1/1000 em) for ASCII 32..126.
_HELV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556,
         556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778,
         722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
         278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
         556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584]
_HELV_B = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556,
           556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778,
           722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333,
           278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
           611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584]

FONTS = {"R": "Helvetica", "B": "Helvetica-Bold", "I": "Helvetica-Oblique", "M": "Courier"}
_FONT_KEY = {"R": "F1", "B": "F2", "I": "F3", "M": "F4"}

_REPLACE = {" — ": ", ", "—": "-", "–": "-", "‘": "'", "’": "'", "“": '"', "”": '"',
            "…": "...", "•": "-", " ": " ", "→": "->", "✓": "OK", "×": "x"}


def clean(text: str) -> str:
    s = str(text if text is not None else "")
    for a, b in _REPLACE.items():
        s = s.replace(a, b)
    s = s.replace("\t", "    ").replace("\r", "")
    return s.encode("cp1252", errors="replace").decode("cp1252")


def text_width(s: str, font: str, size: float) -> float:
    if font == "M":
        return len(s) * 600 * size / 1000
    table = _HELV_B if font == "B" else _HELV
    w = 0
    for ch in s:
        o = ord(ch)
        w += table[o - 32] if 32 <= o <= 126 else 556
    return w * size / 1000


def wrap(text: str, font: str, size: float, width: float) -> list[str]:
    out: list[str] = []
    for para in clean(text).split("\n"):
        words = para.split(" ")
        line = ""
        for w in words:
            cand = w if not line else line + " " + w
            if text_width(cand, font, size) <= width:
                line = cand
                continue
            if line:
                out.append(line)
            # A single word wider than the line (hashes, URLs): hard-break it.
            while text_width(w, font, size) > width and len(w) > 1:
                cut = len(w)
                while cut > 1 and text_width(w[:cut], font, size) > width:
                    cut -= 1
                out.append(w[:cut])
                w = w[cut:]
            line = w
        out.append(line)
    return out


def _esc(s: str) -> bytes:
    b = s.encode("cp1252", errors="replace")
    return b.replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")


@dataclass
class _Page:
    ops: list[bytes] = field(default_factory=list)
    links: list[tuple[tuple[float, float, float, float], str]] = field(default_factory=list)


class Doc:
    """Collects blocks; render() lays them out and returns PDF bytes."""

    def __init__(self, title: str, footer: str):
        self.title = clean(title)
        self.footer = clean(footer)
        self.blocks: list[tuple] = []

    # --- block builders -------------------------------------------------------------------
    def anchor(self, key: str, label: str | None = None, level: int = 0):
        self.blocks.append(("anchor", key, clean(label) if label else None, level))
        return self

    def eyebrow(self, text: str):
        self.blocks.append(("text", "[ " + text.upper() + " ]", "M", 8.5, MUTED, 6, 0))
        return self

    def h1(self, text: str, anchor: str | None = None):
        if anchor:
            self.anchor(anchor, text, 0)
        self.blocks.append(("rule_heading", text, 16))
        return self

    def h2(self, text: str, anchor: str | None = None):
        if anchor:
            self.anchor(anchor, text, 1)
        self.blocks.append(("text", text, "B", 12, INK, 6, 10))
        return self

    def h3(self, text: str):
        self.blocks.append(("text", text, "B", 10.5, INK, 4, 6))
        return self

    def title_block(self, text: str, size: float = 24):
        self.blocks.append(("text", text, "B", size, INK, 8, 0))
        return self

    def p(self, text: str, size: float = 10, color=INK, font: str = "R", after: float = 6):
        self.blocks.append(("text", text, font, size, color, after, 0))
        return self

    def muted(self, text: str, size: float = 9):
        return self.p(text, size=size, color=MUTED)

    def mono(self, text: str, size: float = 8.5, color=INK):
        return self.p(text, size=size, color=color, font="M", after=4)

    def bullets(self, items: list[str], size: float = 10):
        for it in items:
            self.blocks.append(("bullet", it, size))
        self.blocks.append(("space", 4))
        return self

    def kv(self, rows: list[tuple[str, str]], key_w: float = 0.3):
        return self.table(["", ""], [[k, v] for k, v in rows], [key_w, 1 - key_w], header=False, bold_first=True)

    def table(self, headers: list[str], rows: list[list], widths: list[float] | None = None, size: float = 8.5,
              empty: str = "None recorded.", header: bool = True, bold_first: bool = False,
              colors: list | None = None):
        if not rows:
            return self.muted(empty)
        n = len(headers)
        widths = widths or [1.0 / n] * n
        tot = sum(widths)
        widths = [w / tot for w in widths]
        self.blocks.append(("table", headers if header else None, [["" if c is None else str(c) for c in r] for r in rows],
                            widths, size, bold_first, colors))
        self.blocks.append(("space", 8))
        return self

    def toc_line(self, label: str, anchor: str, right: str = "", indent: float = 0):
        self.blocks.append(("toc", clean(label), anchor, clean(right), indent))
        return self

    def space(self, h: float = 8):
        self.blocks.append(("space", h))
        return self

    def page_break(self):
        self.blocks.append(("break",))
        return self

    def status(self, text: str, ok: bool):
        self.blocks.append(("status", text, ok))
        return self

    # --- layout ---------------------------------------------------------------------------
    def _layout(self, page_of: dict[str, int] | None, first_page: int):
        pages: list[_Page] = [_Page()]
        anchors: dict[str, tuple[int, float, str | None, int]] = {}
        y = PAGE_H - MARGIN_TOP

        def newpage():
            nonlocal y
            pages.append(_Page())
            y = PAGE_H - MARGIN_TOP

        def ensure(h):
            if y - h < MARGIN_BOTTOM and y < PAGE_H - MARGIN_TOP - 1:
                newpage()

        def draw_text(x, yy, s, font, size, color):
            pages[-1].ops.append(
                b"%.3f %.3f %.3f rg BT /%s %.2f Tf %.2f %.2f Td (" % (*color, _FONT_KEY[font].encode(), size, x, yy)
                + _esc(s) + b") Tj ET")

        def draw_line(x1, y1, x2, y2, color=RULE, w=0.6):
            pages[-1].ops.append(b"%.3f %.3f %.3f RG %.2f w %.2f %.2f m %.2f %.2f l S" % (*color, w, x1, y1, x2, y2))

        for blk in self.blocks:
            kind = blk[0]
            if kind == "anchor":
                _, key, label, level = blk
                anchors[key] = (len(pages) - 1, y, label, level)
            elif kind == "break":
                if pages[-1].ops:
                    newpage()
            elif kind == "space":
                y -= blk[1]
            elif kind == "text":
                _, text, font, size, color, after, before = blk
                lines = wrap(text, font, size, CONTENT_W)
                lead = size * 1.32
                y -= before
                if before:
                    ensure(lead * 2 + 70)  # keep a heading with what follows
                for i, ln in enumerate(lines):
                    ensure(lead)
                    y -= lead
                    draw_text(MARGIN_X, y + size * 0.28, ln, font, size, color)
                y -= after
            elif kind == "rule_heading":
                _, text, size = blk
                ensure(size * 1.4 + 110)
                # Re-pin the anchor that precedes this heading to the page the heading lands on.
                y -= 8
                draw_line(MARGIN_X, y, MARGIN_X + CONTENT_W, y, INK, 1.2)
                for key, (pi, ay, label, level) in list(anchors.items()):
                    if label == clean(text) and pi != len(pages) - 1:
                        anchors[key] = (len(pages) - 1, y, label, level)
                y -= 6
                for ln in wrap(text, "B", size, CONTENT_W):
                    y -= size * 1.3
                    draw_text(MARGIN_X, y + size * 0.25, ln, "B", size, INK)
                y -= 8
            elif kind == "bullet":
                _, text, size = blk
                lead = size * 1.32
                lines = wrap(text, "R", size, CONTENT_W - 14)
                for i, ln in enumerate(lines):
                    ensure(lead)
                    y -= lead
                    if i == 0:
                        draw_text(MARGIN_X + 2, y + size * 0.28, "-", "R", size, MUTED)
                    draw_text(MARGIN_X + 14, y + size * 0.28, ln, "R", size, INK)
                y -= 2
            elif kind == "status":
                _, text, ok = blk
                color = OK if ok else ALARM
                lines = wrap(text, "B", 10.5, CONTENT_W - 16)
                h = len(lines) * 14 + 12
                ensure(h)
                top = y
                for ln in lines:
                    y -= 14
                    draw_text(MARGIN_X + 12, y - 2, ln, "B", 10.5, color)
                y -= 10
                pages[-1].ops.append(b"%.3f %.3f %.3f RG 2.5 w %.2f %.2f m %.2f %.2f l S" % (
                    *color, MARGIN_X + 2, top, MARGIN_X + 2, y + 2))
                y -= 6
            elif kind == "toc":
                _, label, key, right, indent = blk
                size = 10
                ensure(16)
                y -= 15
                num = str(page_of.get(key, "")) if page_of else "000"
                rtext = (right + "   " if right else "") + num
                rw = text_width(rtext, "R", size)
                lab = wrap(label, "R", size, CONTENT_W - indent - rw - 20)[0]
                draw_text(MARGIN_X + indent, y + 3, lab, "R", size, INK)
                draw_text(MARGIN_X + CONTENT_W - rw, y + 3, rtext, "R", size, MUTED)
                lw = text_width(lab, "R", size)
                x1, x2 = MARGIN_X + indent + lw + 6, MARGIN_X + CONTENT_W - rw - 6
                if x2 > x1:
                    pages[-1].ops.append(b"%.3f %.3f %.3f RG 0.5 w [1 2.5] 0 d %.2f %.2f m %.2f %.2f l S [] 0 d" % (
                        *RULE, x1, y + 3, x2, y + 3))
                pages[-1].links.append(((MARGIN_X, y - 1, MARGIN_X + CONTENT_W, y + 12), key))
            elif kind == "table":
                _, headers, rows, widths, size, bold_first, colors = blk
                colw = [w * CONTENT_W for w in widths]
                lead = size * 1.3
                pad = 4

                def row_lines(cells, bold=False):
                    return [wrap(c, "B" if (bold or (bold_first and j == 0)) else "R", size, colw[j] - 2 * pad)
                            for j, c in enumerate(cells)]

                def draw_row(lines, bold=False, color_row=None):
                    nonlocal y
                    h = max(len(ls) for ls in lines) * lead + 2 * pad - 2
                    x = MARGIN_X
                    for j, ls in enumerate(lines):
                        font = "B" if (bold or (bold_first and j == 0)) else "R"
                        col = color_row[j] if color_row and j < len(color_row) and color_row[j] else INK
                        if bold:
                            col = MUTED
                        for k, ln in enumerate(ls):
                            draw_text(x + pad, y - pad - (k + 1) * lead + size * 0.32, ln, font, size, col)
                        x += colw[j]
                    y -= h
                    draw_line(MARGIN_X, y, MARGIN_X + CONTENT_W, y, INK if bold else RULE, 0.8 if bold else 0.5)

                hdr = row_lines(headers, True) if headers else None
                hdr_h = (max(len(ls) for ls in hdr) * lead + 2 * pad) if hdr else 0
                max_rows = int((PAGE_H - MARGIN_TOP - MARGIN_BOTTOM - hdr_h - 2 * pad) / lead) - 1
                ensure(hdr_h + lead * 2 + 2 * pad)
                if hdr:
                    draw_row(hdr, True)
                for ri, r in enumerate(rows):
                    ls = row_lines(r)
                    ls = [l[:max_rows] if len(l) > max_rows else l for l in ls]
                    h = max(len(l) for l in ls) * lead + 2 * pad
                    if y - h < MARGIN_BOTTOM:
                        newpage()
                        if hdr:
                            draw_row(hdr, True)
                    draw_row(ls, False, colors[ri] if colors and ri < len(colors) else None)
        return pages, anchors

    def render(self, front: Callable[[dict[str, int]], "Doc"] | None = None) -> bytes:
        """Lay out the body; if `front` is given, it builds the cover/index (given each anchor's
        final page number) and is placed before the body."""
        body_pages, body_anchors = self._layout(None, 1)
        front_pages: list[_Page] = []
        front_anchors: dict = {}
        offset = 0
        if front is not None:
            dummy = {k: 999 for k in body_anchors}
            probe_pages, _ = front(dummy)._layout(dummy, 1)
            offset = len(probe_pages)
            page_of = {k: v[0] + 1 + offset for k, v in body_anchors.items()}
            fdoc = front(page_of)
            front_pages, front_anchors = fdoc._layout(page_of, 1)
            if len(front_pages) != offset:  # rare: numbers changed a line break; redo once
                offset = len(front_pages)
                page_of = {k: v[0] + 1 + offset for k, v in body_anchors.items()}
                front_pages, front_anchors = front(page_of)._layout(page_of, 1)
        pages = front_pages + body_pages
        anchors = {k: (v[0], v[1], v[2], v[3]) for k, v in front_anchors.items()}
        anchors.update({k: (v[0] + offset, v[1], v[2], v[3]) for k, v in body_anchors.items()})
        return self._emit(pages, anchors)

    # --- serialisation --------------------------------------------------------------------
    def _emit(self, pages: list[_Page], anchors: dict) -> bytes:
        objs: list[bytes] = []

        def add(b: bytes) -> int:
            objs.append(b)
            return len(objs)

        catalog = add(b"")
        pages_id = add(b"")
        font_ids = {k: add(b"<< /Type /Font /Subtype /Type1 /BaseFont /%s /Encoding /WinAnsiEncoding >>"
                           % FONTS[k].encode()) for k in ("R", "B", "I", "M")}
        res = b"<< /Font << " + b" ".join(b"/%s %d 0 R" % (_FONT_KEY[k].encode(), i) for k, i in font_ids.items()) + b" >> >>"
        n = len(pages)
        page_ids: list[int] = []
        content_ids: list[int] = []
        for i, pg in enumerate(pages):
            footer = []
            fy = MARGIN_BOTTOM - 30
            footer.append(b"%.3f %.3f %.3f RG 0.5 w %.2f %.2f m %.2f %.2f l S" % (
                *RULE, MARGIN_X, fy + 12, MARGIN_X + CONTENT_W, fy + 12))
            left = clean(self.footer)[:110]
            right = f"Page {i + 1} of {n}"
            footer.append(b"%.3f %.3f %.3f rg BT /F1 7.5 Tf %.2f %.2f Td (" % (*MUTED, MARGIN_X, fy) + _esc(left) + b") Tj ET")
            footer.append(b"%.3f %.3f %.3f rg BT /F1 7.5 Tf %.2f %.2f Td (" % (
                *MUTED, MARGIN_X + CONTENT_W - text_width(right, "R", 7.5), fy) + _esc(right) + b") Tj ET")
            stream = b"\n".join(pg.ops + footer)
            content_ids.append(add(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream"))
            page_ids.append(add(b""))
        for i, pg in enumerate(pages):
            annots = []
            for (x1, y1, x2, y2), key in pg.links:
                if key in anchors:
                    pi, ay = anchors[key][0], anchors[key][1]
                    annots.append(add(b"<< /Type /Annot /Subtype /Link /Rect [%.2f %.2f %.2f %.2f] /Border [0 0 0] "
                                      b"/Dest [%d 0 R /XYZ 0 %.2f 0] >>" % (x1, y1, x2, y2, page_ids[pi], min(ay + 20, PAGE_H))))
            annot = (b" /Annots [" + b" ".join(b"%d 0 R" % a for a in annots) + b"]") if annots else b""
            objs[page_ids[i] - 1] = (b"<< /Type /Page /Parent %d 0 R /MediaBox [0 0 %d %d] /Resources %s /Contents %d 0 R%s >>"
                                     % (pages_id, PAGE_W, PAGE_H, res, content_ids[i], annot))
        objs[pages_id - 1] = b"<< /Type /Pages /Kids [" + b" ".join(b"%d 0 R" % p for p in page_ids) + b"] /Count %d >>" % n

        # Bookmarks: top-level anchors (level 0) with a label, in page order.
        marks = sorted(((v[0], -v[1], k, v[2]) for k, v in anchors.items() if v[2] and v[3] == 0))
        outlines = b""
        if marks:
            root = add(b"")
            ids = [add(b"") for _ in marks]
            for j, (pi, negy, _k, label) in enumerate(marks):
                parts = [b"/Title (" + _esc(label[:120]) + b")", b"/Parent %d 0 R" % root,
                         b"/Dest [%d 0 R /XYZ 0 %.2f 0]" % (page_ids[pi], min(-negy + 20, PAGE_H))]
                if j > 0:
                    parts.append(b"/Prev %d 0 R" % ids[j - 1])
                if j < len(ids) - 1:
                    parts.append(b"/Next %d 0 R" % ids[j + 1])
                objs[ids[j] - 1] = b"<< " + b" ".join(parts) + b" >>"
            objs[root - 1] = b"<< /Type /Outlines /First %d 0 R /Last %d 0 R /Count %d >>" % (ids[0], ids[-1], len(ids))
            outlines = b" /Outlines %d 0 R /PageMode /UseOutlines" % root
        objs[catalog - 1] = b"<< /Type /Catalog /Pages %d 0 R%s >>" % (pages_id, outlines)
        info = add(b"<< /Title (" + _esc(self.title) + b") /Producer (Plumb) >>")

        out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
        offsets = []
        for i, o in enumerate(objs):
            offsets.append(len(out))
            out += b"%d 0 obj\n" % (i + 1) + o + b"\nendobj\n"
        xref = len(out)
        out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1)
        for off in offsets:
            out += b"%010d 00000 n \n" % off
        out += b"trailer\n<< /Size %d /Root %d 0 R /Info %d 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (
            len(objs) + 1, catalog, info, xref)
        return bytes(out)


def render_markdown(doc: Doc, text: str, nested: bool = False) -> Doc:
    """Plumb's markdown-lite (manuals): '# ' title, '## ' section, '### ' subsection, '- ' bullet,
    '> ' note, blank line between paragraphs."""
    buf: list[str] = []
    bullets: list[str] = []

    def flush():
        nonlocal buf, bullets
        if buf:
            doc.p(" ".join(buf))
            buf = []
        if bullets:
            doc.bullets(bullets)
            bullets = []

    n = 0
    for raw in text.split("\n"):
        line = raw.rstrip()
        if not line.strip():
            flush()
            continue
        if line.startswith("# "):
            flush()
            doc.title_block(line[2:], 15 if nested else 20)
        elif line.startswith("## "):
            flush()
            n += 1
            doc.h2(line[3:]) if nested else doc.h1(line[3:], anchor=f"md-{n}")
        elif line.startswith("### "):
            flush()
            doc.h3(line[4:])
        elif line.startswith("- "):
            if buf:
                doc.p(" ".join(buf))
                buf = []
            bullets.append(line[2:])
        elif line.startswith("> "):
            flush()
            doc.p(line[2:], color=MUTED, font="I", size=9.5)
        else:
            if bullets:
                flush()
            buf.append(line.strip())
    flush()
    return doc
