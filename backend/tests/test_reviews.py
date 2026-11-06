import io

import pytest
from sqlalchemy import select

from app.models import ImmutableRecordError, Review
from app.security import sha256_text

AD = "Our strategy delivers guaranteed returns. Named Five Star Wealth Manager."


def make_review(client, **kw):
    body = {"title": "Homepage hero", "channel": "website", "content_text": AD} | kw
    r = client.post("/api/reviews", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def test_create_review_runs_rules_and_stores_hash(client, paid, rules):
    rv = make_review(client)
    assert rv["status"] == "open" and rv["decision"] is None
    assert rv["content_sha256"] == sha256_text(AD)
    assert {f["rule_id"] for f in rv["findings"]} == {"GP-1", "TR-1"}
    assert rv["high_count"] == 2
    assert rules.review_calls[0]["use_llm"] is False  # no ANTHROPIC_API_KEY
    listed = client.get("/api/reviews").json()
    assert listed[0]["id"] == rv["id"] and "content_text" not in listed[0]
    assert client.get(f"/api/reviews/{rv['id']}").json()["content_text"] == AD


def test_decision_then_immutable(client, paid):
    rv = make_review(client)
    r = client.post(f"/api/reviews/{rv['id']}/decision", json={"decision": "approved_with_changes",
                                                                "notes": "Removed 'guaranteed'."})
    assert r.status_code == 200
    d = r.json()
    assert d["status"] == "decided" and d["decision"] == "approved_with_changes"
    assert d["decided_by"] == "cco@example.com" and d["decided_at"].endswith("Z")
    again = client.post(f"/api/reviews/{rv['id']}/decision", json={"decision": "rejected", "notes": "no"})
    assert again.status_code == 409
    up = client.post(f"/api/reviews/{rv['id']}/upload", files={"file": ("a.txt", b"new text", "text/plain")})
    assert up.status_code == 409
    assert client.get(f"/api/reviews/{rv['id']}").json()["decision"] == "approved_with_changes"


def test_notes_required_for_reject(client, paid):
    rv = make_review(client)
    r = client.post(f"/api/reviews/{rv['id']}/decision", json={"decision": "rejected"})
    assert r.status_code == 422
    assert client.post(f"/api/reviews/{rv['id']}/decision", json={"decision": "approved"}).status_code == 200


def test_bad_decision_value(client, paid):
    rv = make_review(client)
    assert client.post(f"/api/reviews/{rv['id']}/decision", json={"decision": "maybe", "notes": "x"}).status_code == 422


def test_orm_refuses_to_modify_decided_review(client, paid, db):
    rv = make_review(client)
    client.post(f"/api/reviews/{rv['id']}/decision", json={"decision": "approved"})
    r = db.get(Review, rv["id"])
    r.content_text = "rewritten history"
    with pytest.raises(ImmutableRecordError):
        db.commit()
    db.rollback()
    with pytest.raises(ImmutableRecordError):
        db.delete(db.get(Review, rv["id"]))
        db.commit()


def test_new_version_supersedes(client, paid):
    rv = make_review(client)
    client.post(f"/api/reviews/{rv['id']}/decision", json={"decision": "rejected", "notes": "fix claims"})
    v2 = make_review(client, content_text="Our strategy seeks growth. Past performance is no guarantee.",
                     supersedes_id=rv["id"])
    assert v2["supersedes_id"] == rv["id"] and v2["findings"] == []
    assert client.get(f"/api/reviews/{rv['id']}").json()["superseded_by"] == [v2["id"]]
    assert client.post("/api/reviews", json={"title": "x", "content_text": "y", "supersedes_id": 99999}).status_code == 404


def test_cannot_decide_empty_review_then_upload(client, paid, rules):
    rv = make_review(client, content_text=None)
    assert rv["content_text"] == "" and rv["content_sha256"] == sha256_text("")
    assert client.post(f"/api/reviews/{rv['id']}/decision", json={"decision": "approved"}).status_code == 422
    r = client.post(f"/api/reviews/{rv['id']}/upload",
                    files={"file": ("deck.txt", b"Guaranteed returns for all!", "text/plain")})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["content_text"] == "Guaranteed returns for all!" and d["attachment_name"] == "deck.txt"
    assert d["findings"][0]["rule_id"] == "GP-1"
    assert client.post(f"/api/reviews/{rv['id']}/decision", json={"decision": "approved"}).status_code == 200


def _docx_bytes(text: str) -> bytes:
    import docx

    d = docx.Document()
    d.add_paragraph(text)
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def _pdf_bytes(text: str) -> bytes:
    # Minimal hand-built single-page PDF with one text line.
    stream = f"BT /F1 12 Tf 72 720 Td ({text}) Tj ET".encode()
    objs = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R "
        b"/Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = io.BytesIO()
    out.write(b"%PDF-1.4\n")
    offsets = []
    for i, o in enumerate(objs, 1):
        offsets.append(out.tell())
        out.write(f"{i} 0 obj\n".encode() + o + b"\nendobj\n")
    xref = out.tell()
    out.write(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode())
    for off in offsets:
        out.write(f"{off:010d} 00000 n \n".encode())
    out.write(f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return out.getvalue()


@pytest.mark.parametrize("name,maker", [("ad.docx", _docx_bytes), ("ad.pdf", _pdf_bytes)])
def test_upload_extracts_docx_and_pdf(client, paid, name, maker):
    rv = make_review(client, content_text=None)
    r = client.post(f"/api/reviews/{rv['id']}/upload",
                    files={"file": (name, maker("Five Star Wealth Manager 2026"), "application/octet-stream")})
    assert r.status_code == 200, r.text
    assert "Five Star Wealth Manager" in r.json()["content_text"]
    assert r.json()["findings"][0]["rule_id"] == "TR-1"


def test_upload_rejects_unknown_and_image_without_key(client, paid):
    rv = make_review(client, content_text=None)
    r = client.post(f"/api/reviews/{rv['id']}/upload", files={"file": ("x.exe", b"MZ\x90\x00", "application/x")})
    assert r.status_code == 422
    png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 20
    # AI processing is off for a new firm: the screenshot is refused, never sent to the AI provider.
    r = client.post(f"/api/reviews/{rv['id']}/upload", files={"file": ("x.png", png, "image/png")})
    detail = r.json()["detail"]
    assert r.status_code == 422 and "off for your firm" in detail and "Turn on AI processing" in detail
    # AI on but no key configured on the server: a plain message, no env var names.
    client.patch("/api/firm", json={"ai_prereview": True})
    r = client.post(f"/api/reviews/{rv['id']}/upload", files={"file": ("x.png", png, "image/png")})
    detail = r.json()["detail"]
    assert r.status_code == 422 and "cannot read text from images" in detail and "ANTHROPIC" not in detail


def test_screenshot_not_sent_to_ai_when_switch_off(client, paid, settings_env, monkeypatch):
    import httpx

    settings_env(ANTHROPIC_API_KEY="sk-test")
    calls = []
    monkeypatch.setattr(httpx, "post", lambda *a, **k: calls.append(a) or (_ for _ in ()).throw(AssertionError("sent")))
    rv = make_review(client, content_text=None)
    png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 20
    r = client.post(f"/api/reviews/{rv['id']}/upload", files={"file": ("x.png", png, "image/png")})
    assert r.status_code == 422 and "off for your firm" in r.json()["detail"]
    assert calls == []


def test_review_from_file_in_one_step(client, paid, rules):
    from app.evidence import verify_chain  # noqa: F401  (chain checked through the API below)

    r = client.post("/api/reviews/file", data={"title": "Deck", "channel": "pitch_deck"},
                    files={"file": ("deck.txt", b"Guaranteed returns for all!", "text/plain")})
    assert r.status_code == 201, r.text
    d = r.json()
    assert d["channel"] == "pitch_deck" and d["attachment_name"] == "deck.txt" and d["attachment_sha256"]
    assert d["content_text"] == "Guaranteed returns for all!" and d["findings"][0]["rule_id"] == "GP-1"
    assert client.get("/api/evidence/verify").json()["ok"] is True
    # a file that cannot be read leaves nothing behind
    before = len(client.get("/api/reviews").json())
    png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 20
    bad = client.post("/api/reviews/file", data={"title": "Graphic"}, files={"file": ("x.png", png, "image/png")})
    assert bad.status_code == 422
    assert len(client.get("/api/reviews").json()) == before
    # revision of a decided review, by file
    client.post(f"/api/reviews/{d['id']}/decision", json={"decision": "rejected", "notes": "no guarantees"})
    rev = client.post("/api/reviews/file", data={"title": "Deck v2", "supersedes_id": str(d["id"])},
                      files={"file": ("deck2.txt", b"Investing involves risk.", "text/plain")})
    assert rev.status_code == 201 and rev.json()["supersedes_id"] == d["id"]


def test_review_by_url_uses_netguard(client, paid, rules, monkeypatch):
    r = client.post("/api/reviews", json={"title": "Site", "url": "http://127.0.0.1/admin"})
    assert r.status_code == 422
    assert rules.scan_calls == []


def test_review_by_url_fetches_and_scans(client, paid, rules, monkeypatch):
    from app.routers import records

    html = ("<html><head><title>T</title></head><body><p>We are #1.</p>"
            "<script>x=1</script></body></html>")

    async def fake_scan(url, max_pages=8, use_llm=False, capture=None):
        capture.append((url, 200, html))
        return {"url": url, "findings": [{"rule_id": "RD-1", "severity": "high"}]}

    monkeypatch.setattr(records, "check_url", lambda u: u)
    monkeypatch.setattr(records.review_adapter, "scan_site", fake_scan)
    r = client.post("/api/reviews", json={"title": "Site", "url": "https://adviser.example/"})
    assert r.status_code == 201, r.text
    d = r.json()
    assert d["content_text"] == "We are #1." and d["findings"][0]["rule_id"] == "RD-1"
    assert d["content_sha256"] == sha256_text("We are #1.")


def test_llm_monthly_cap(client, paid, rules, settings_env, db):
    settings_env(ANTHROPIC_API_KEY="sk-test", LLM_REVIEWS_PER_FIRM_MONTH=2)
    client.patch("/api/firm", json={"ai_prereview": True})
    for _ in range(3):
        make_review(client, content_text="hello")
    assert [c["use_llm"] for c in rules.review_calls] == [True, True, False]
    flags = db.execute(select(Review.llm_used).order_by(Review.id)).scalars().all()
    assert flags == [True, True, False]


def test_ai_prereview_switch(client, paid, rules, settings_env):
    settings_env(ANTHROPIC_API_KEY="sk-test")
    assert client.get("/api/firm").json()["ai_prereview"] is False  # off by default for new firms
    make_review(client, content_text="hello")
    assert rules.review_calls[-1]["use_llm"] is False
    r = client.patch("/api/firm", json={"ai_prereview": True})
    assert r.status_code == 200 and r.json()["ai_prereview"] is True
    make_review(client, content_text="on now")
    assert rules.review_calls[-1]["use_llm"] is True
    r = client.patch("/api/firm", json={"ai_prereview": False})
    assert r.status_code == 200 and r.json()["ai_prereview"] is False
    make_review(client, content_text="hello")
    assert rules.review_calls[-1]["use_llm"] is False
    client.patch("/api/firm", json={"ai_prereview": True})
    make_review(client, content_text="hello again")
    assert rules.review_calls[-1]["use_llm"] is True


def test_only_owner_switches_ai_processing(client, paid):
    import re

    from fastapi.testclient import TestClient

    from app.main import app

    inv = client.post("/api/team/invites", json={"email": "member@example.com", "role": "member"})
    token = re.search(r"token=([^&]+)", inv.json()["link"]).group(1)
    with TestClient(app, headers={"X-Requested-With": "plumb"}) as other:
        assert other.post(f"/api/invites/{token}/accept", json={"password": "a long enough password"}).status_code == 201
        r = other.patch("/api/firm", json={"ai_prereview": True})
        assert r.status_code == 403 and "owner" in r.json()["detail"]
        # Saving the profile with the switch unchanged is fine.
        assert other.patch("/api/firm", json={"ai_prereview": False, "website": "example.com"}).status_code == 200
    assert client.patch("/api/firm", json={"ai_prereview": True}).json()["ai_prereview"] is True


def test_engine_unavailable_is_503(client, paid, monkeypatch):
    from app import review_adapter

    def boom():
        raise review_adapter.ReviewEngineUnavailable("x")

    monkeypatch.setattr(review_adapter, "_engine", boom)
    assert client.post("/api/reviews", json={"title": "a", "content_text": "b"}).status_code == 503
    assert client.get("/api/reviews").json() == []
