"""Text extraction for review uploads (PDF, DOCX, PNG/JPEG) and fetched web pages."""
from __future__ import annotations

import base64
import io
import re
from html.parser import HTMLParser

import httpx

from .config import get_settings


class ExtractionError(ValueError):
    pass


PDF_MAGIC = b"%PDF-"
ZIP_MAGIC = b"PK\x03\x04"
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
JPEG_MAGIC = b"\xff\xd8\xff"


def sniff(data: bytes, filename: str) -> str:
    name = (filename or "").lower()
    if data.startswith(PDF_MAGIC):
        return "pdf"
    if data.startswith(ZIP_MAGIC) and name.endswith(".docx"):
        return "docx"
    if data.startswith(PNG_MAGIC):
        return "png"
    if data.startswith(JPEG_MAGIC):
        return "jpeg"
    if name.endswith((".txt", ".md")):
        return "text"
    raise ExtractionError("Plumb cannot read that kind of file. Upload a PDF, Word (.docx), PNG, JPEG or plain text file")


def _clean(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n").replace("\x00", "")
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_pdf(data: bytes) -> str:
    from pypdf import PdfReader

    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            try:
                reader.decrypt("")
            except Exception as e:  # noqa: BLE001
                raise ExtractionError("That PDF is password protected. Save a copy without the password, or paste the text") from e
        pages = [(p.extract_text() or "") for p in reader.pages]
    except ExtractionError:
        raise
    except Exception as e:  # noqa: BLE001 - pypdf raises many types on malformed input
        raise ExtractionError("That PDF could not be read. Try exporting it again, or paste the text") from e
    return _clean("\n\n".join(pages))


def extract_docx(data: bytes) -> str:
    import docx

    try:
        d = docx.Document(io.BytesIO(data))
    except Exception as e:  # noqa: BLE001
        raise ExtractionError("That Word file could not be read. Save it again as .docx, or paste the text") from e
    parts = [p.text for p in d.paragraphs]
    for table in d.tables:
        for row in table.rows:
            parts.append(" | ".join(cell.text for cell in row.cells))
    return _clean("\n".join(parts))


AI_OFF_FOR_IMAGES = ("Screenshots are read by Anthropic's AI, which is off for your firm. Turn on AI processing in "
                     "Settings, upload a PDF or Word file, or paste the text")


def extract_image(data: bytes, media_type: str) -> str:
    """Transcribe an image with Claude (only when ANTHROPIC_API_KEY is set and the firm has AI
    processing on). The image is sent to Anthropic's API; nothing else is."""
    s = get_settings()
    if not s.ANTHROPIC_API_KEY:
        raise ExtractionError("Plumb cannot read text from images on this account yet. Paste the text, or upload a PDF or Word file")
    try:
        r = httpx.post(
            "https://api.anthropic.com/v1/messages",
            headers={"x-api-key": s.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01"},
            json={
                "model": s.OCR_MODEL,
                "max_tokens": 4096,
                "messages": [{"role": "user", "content": [
                    {"type": "image", "source": {"type": "base64", "media_type": media_type,
                                                 "data": base64.b64encode(data).decode()}},
                    {"type": "text", "text": "Transcribe all text in this image verbatim, in reading order. "
                                             "Output only the transcribed text, nothing else."},
                ]}],
            },
            timeout=60,
        )
        r.raise_for_status()
        blocks = r.json().get("content", [])
        return _clean("".join(b.get("text", "") for b in blocks if b.get("type") == "text"))
    except httpx.HTTPError as e:
        raise ExtractionError("The text in that image could not be read. Paste the text instead") from e


def extract(data: bytes, filename: str, allow_ai: bool = True) -> tuple[str, str]:
    """Return (kind, text). `allow_ai=False` (the firm's AI processing switch is off) refuses
    images rather than sending them to the AI provider."""
    kind = sniff(data, filename)
    if kind in ("png", "jpeg") and not allow_ai:
        raise ExtractionError(AI_OFF_FOR_IMAGES)
    if kind == "pdf":
        text = extract_pdf(data)
    elif kind == "docx":
        text = extract_docx(data)
    elif kind in ("png", "jpeg"):
        text = extract_image(data, f"image/{kind}")
    else:
        try:
            text = _clean(data.decode("utf-8"))
        except UnicodeDecodeError as e:
            raise ExtractionError("That text file uses an encoding Plumb cannot read. Paste the text instead") from e
    if not text:
        raise ExtractionError("No text found in that file. If it is a scanned PDF, paste the text instead")
    return kind, text


class _TextParser(HTMLParser):
    SKIP = {"script", "style", "noscript", "template", "svg", "head"}
    BLOCK = {"p", "div", "section", "article", "li", "br", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "footer",
             "header", "nav", "blockquote", "table", "ul", "ol"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self.skip = 0
        self.title = ""
        self._in_title = False

    def handle_starttag(self, tag, attrs):
        if tag == "title":
            self._in_title = True
        if tag in self.SKIP:
            self.skip += 1
        elif tag in self.BLOCK:
            self.parts.append("\n")
        if tag == "img":
            alt = dict(attrs).get("alt")
            if alt and not self.skip:
                self.parts.append(f" [image: {alt}] ")

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        if tag in self.SKIP and self.skip:
            self.skip -= 1
        elif tag in self.BLOCK:
            self.parts.append("\n")

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        if not self.skip:
            self.parts.append(data)


def html_to_text(html: str) -> tuple[str, str]:
    """Return (title, visible text)."""
    p = _TextParser()
    try:
        p.feed(html)
        p.close()
    except Exception:  # noqa: BLE001 - HTMLParser is lenient but be safe
        pass
    lines = [" ".join(line.split()) for line in "".join(p.parts).split("\n")]
    return " ".join(p.title.split()), _clean("\n".join(lines))
