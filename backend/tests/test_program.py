"""Exam readiness: policies and procedures, annual review, Form CRS log, team seats, binder PDF."""
import csv
import io
import re
import zipfile
from datetime import date, timedelta

import pypdf
from sqlalchemy import text

from app import policies as pol
from tests.conftest import activate, signup

TODAY = date.today()


def _answers(**kw):
    a = {"cco_name": "Dana Whitfield", "staff_count": 2, "services": ["portfolio_management", "financial_planning"],
         "channels": ["website", "social"], "custody": "fee_deduction", "testimonials": True,
         "vendors": ["Orion", "Wealthbox"]}
    a.update(kw)
    return {"answers": a}


def _pdf_text(data: bytes) -> str:
    assert data.startswith(b"%PDF-")
    r = pypdf.PdfReader(io.BytesIO(data))
    return " ".join(" ".join(p.extract_text() for p in r.pages).split())


# --- generator ------------------------------------------------------------------------------


def test_generator_is_deterministic_and_tailored():
    a = pol.normalise(_answers()["answers"])
    one = pol.generate_manual("Acme LLC", a, date(2026, 11, 6))
    assert one == pol.generate_manual("Acme LLC", a, date(2026, 11, 6))
    assert "DRAFT for the Chief Compliance Officer" in one and "not legal advice" in one
    assert "Dana Whitfield" in one
    assert "Rule 206(4)-7" in one and "Rule 204A-1" in one and "Rule 206(4)-1" in one
    assert "fee deduction" in one.lower() and "surprise examination" in one  # fee-deduction custody variant
    assert "written agreement" in one and "### Social media" in one
    assert "- Orion" in one and "- Wealthbox" in one
    assert "Form CRS (relationship summary, Rule 204-5)" in one  # SEC + retail
    # Copy rule: no em dashes or spaced hyphens anywhere in the generated text.
    assert "—" not in one and " - " not in one.replace("\n- ", "\n")

    state = pol.generate_manual("Acme LLC", pol.normalise(_answers(registration="state", state_name="Ohio",
                                                                    custody="none", testimonials=False)["answers"]),
                                date(2026, 11, 6))
    assert "Ohio securities regulator" in state and "FTC Safeguards Rule" in state
    assert "Form CRS (relationship summary" not in state
    assert "does not have custody" in state and "does not use testimonials" in state

    solo = pol.generate_manual("Solo", pol.normalise({"sole_access_person": True}), date(2026, 11, 6))
    assert "Rule 204A-1(d)" in solo and "succession" in solo
    assert "[name of the Chief Compliance Officer]" in solo


# --- policies API ---------------------------------------------------------------------------


def test_policy_lifecycle_and_chain(client, paid, db):
    r = client.get("/api/policies")
    assert r.status_code == 200 and r.json()["versions"] == [] and r.json()["defaults"]["registration"] == "sec"

    draft = client.post("/api/policies/generate", json=_answers(cco_name="")).json()
    assert draft["version"] == 1 and draft["status"] == "draft" and draft["sections"][0].startswith("1.")
    # A placeholder name blocks adoption.
    adopt = {"signed_name": "Dana Whitfield", "effective_date": TODAY.isoformat(), "confirm": True}
    assert client.post(f"/api/policies/{draft['id']}/adopt", json=adopt).status_code == 422

    # Regenerating replaces the open draft rather than opening another.
    draft = client.post("/api/policies/generate", json=_answers()).json()
    assert draft["version"] == 1
    edited = client.patch(f"/api/policies/{draft['id']}", json={"content": draft["content"] + "\nOur own addition.\n"}).json()
    assert edited["content_sha256"] != draft["content_sha256"] and edited["generator"] == "template+edited"

    assert client.post(f"/api/policies/{draft['id']}/adopt", json={**adopt, "confirm": False}).status_code == 422
    adopted = client.post(f"/api/policies/{draft['id']}/adopt", json=adopt).json()
    assert adopted["status"] == "adopted" and adopted["signed_name"] == "Dana Whitfield"
    assert adopted["effective_date"] == TODAY.isoformat()

    # Frozen once adopted.
    assert client.patch(f"/api/policies/{draft['id']}", json={"content": "changed"}).status_code == 409
    assert client.post(f"/api/policies/{draft['id']}/adopt", json=adopt).status_code == 409

    v2 = client.post(f"/api/policies/{draft['id']}/revise").json()
    assert v2["version"] == 2 and v2["status"] == "draft" and v2["supersedes_id"] == draft["id"]
    assert client.post(f"/api/policies/{draft['id']}/revise").status_code == 409  # one draft at a time
    listing = client.get("/api/policies").json()
    assert listing["current_id"] == draft["id"] and listing["draft_id"] == v2["id"]
    assert listing["defaults"]["cco_name"] == "Dana Whitfield"  # prefilled from the last answers

    kinds = [e["kind"] for e in client.get("/api/evidence?order=asc&limit=500").json()["items"]]
    assert {"policy.drafted", "policy.regenerated", "policy.edited", "policy.adopted"} <= set(kinds)
    assert client.get("/api/evidence/verify").json()["ok"] is True

    pdf = client.get(f"/api/policies/{draft['id']}/pdf")
    assert pdf.status_code == 200 and pdf.headers["content-type"] == "application/pdf"
    t = _pdf_text(pdf.content)
    assert "Policies and procedures v1" in t and "Adopted. Version 1" in t and "DRAFT for" not in t

    # Editing adopted text behind Plumb's back is caught by verification.
    db.execute(text("UPDATE policy_manuals SET content = content || 'x' WHERE id = :i"), {"i": draft["id"]})
    db.commit()
    v = client.get("/api/evidence/verify").json()
    assert v["ok"] is False and {"record": "policy", "id": draft["id"], "field": "adopted text or sign-off"} in v["mismatches"]


def test_policy_writes_need_plan_and_firm_scope(client):
    signup(client)
    assert client.post("/api/policies/generate", json=_answers()).status_code == 402
    assert client.get("/api/policies").status_code == 200  # reads always allowed
    assert client.get("/api/policies/999").status_code == 404


# --- annual review --------------------------------------------------------------------------


def _all_ok(items, **override):
    return {i["key"]: {"answer": override.get(i["key"], "ok"), "note": ""} for i in items}


def test_annual_review_lifecycle(client, paid, db):
    client.post("/api/reviews", json={"title": "Homepage", "content_text": "Guaranteed returns"})
    client.post("/api/promoters", json={"name": "Jane", "kind": "endorsement", "compensated": True,
                                        "compensation_12m_usd": 5000})
    client.post("/api/vendors", json={"name": "Orion", "notice_72h_evidence": "none"})

    info = client.get("/api/annual-reviews").json()
    assert info["reviews"] == [] and len(info["items"]) >= 15
    start = TODAY - timedelta(days=364)
    assert client.post("/api/annual-reviews", json={"period_start": TODAY.isoformat(),
                                                    "period_end": start.isoformat()}).status_code == 422
    r = client.post("/api/annual-reviews", json={"period_start": start.isoformat(), "period_end": TODAY.isoformat()}).json()
    assert r["status"] == "draft"
    facts = r["facts"]
    assert "1 marketing review opened" in facts["marketing"][0]
    assert any("no written agreement: Jane" in f for f in facts["promoters"])
    assert any("72-hour breach notice: Orion" in f for f in facts["privacy"])
    assert "No policies and procedures adopted" in facts["policies"][0]
    assert client.post("/api/annual-reviews", json={"period_start": start.isoformat(),
                                                    "period_end": TODAY.isoformat()}).status_code == 409

    sign = {"signed_name": "Dana Whitfield", "confirm": True}
    assert client.post(f"/api/annual-reviews/{r['id']}/complete", json=sign).status_code == 422  # nothing answered

    answers = _all_ok(r["items"], promoters="issue")
    saved = client.patch(f"/api/annual-reviews/{r['id']}", json={"answers": answers, "summary": "Reviewed the year."}).json()
    assert saved["answers"]["promoters"]["answer"] == "issue"
    bad = client.post(f"/api/annual-reviews/{r['id']}/complete", json=sign)
    assert bad.status_code == 422 and "Testimonials" in bad.json()["detail"]  # an issue needs a note

    client.patch(f"/api/annual-reviews/{r['id']}", json={"answers": {"promoters": {
        "answer": "issue", "note": "Jane's agreement missing; signed copy requested."}}, "actions": "Get the agreement."})
    # Areas whose records show an exception (no adopted policies, Orion with no 72-hour notice evidence, the
    # homepage review still open) cannot be passed as fine without a note.
    bad = client.post(f"/api/annual-reviews/{r['id']}/complete", json=sign)
    assert bad.status_code == 422 and "exception" in bad.json()["detail"]
    client.patch(f"/api/annual-reviews/{r['id']}", json={"answers": {
        "privacy": {"answer": "issue", "note": "Orion: asked for a breach notice attestation."},
        "policies": {"answer": "ok", "note": "Manual adopted on paper; uploading to Plumb this month."},
        "marketing": {"answer": "ok", "note": "Homepage review is a draft not yet in use."}}})
    done = client.post(f"/api/annual-reviews/{r['id']}/complete", json=sign).json()
    assert done["status"] == "completed" and len(done["report_sha256"]) == 64
    assert done["facts"]["promoters"] == facts["promoters"]  # frozen snapshot

    assert client.patch(f"/api/annual-reviews/{r['id']}", json={"summary": "edited"}).status_code == 409
    assert client.post(f"/api/annual-reviews/{r['id']}/complete", json=sign).status_code == 409

    ev = client.get("/api/evidence?order=asc&limit=500").json()["items"]
    completed = [e for e in ev if e["kind"] == "annual_review.completed"]
    assert completed and completed[0]["payload"]["report_sha256"] == done["report_sha256"]
    assert completed[0]["payload"]["issues"] == ["privacy", "promoters"]
    assert completed[0]["payload"]["flagged"] == ["marketing", "policies"]  # judged fine, with a note
    assert client.get("/api/evidence/verify").json()["ok"] is True

    t = _pdf_text(client.get(f"/api/annual-reviews/{r['id']}/pdf").content)
    assert "Annual compliance review" in t and "ISSUE FOUND" in t and "Dana Whitfield" in t

    db.execute(text("UPDATE annual_reviews SET summary = 'rewritten later' WHERE id = :i"), {"i": r["id"]})
    db.commit()
    v = client.get("/api/evidence/verify").json()
    assert v["ok"] is False and {"record": "annual_review", "id": r["id"], "field": "signed report"} in v["mismatches"]


def test_completing_review_ticks_the_calendar(client, paid):
    from app import db as dbmod
    from app.models import Firm

    with dbmod.SessionLocal() as s:
        f = s.get(Firm, paid["firm"]["id"])
        fid = f.id
    client.patch("/api/firm", json={"annual_review_date": (TODAY + timedelta(days=20)).isoformat()})
    item = next(c for c in client.get("/api/calendar").json() if c["key"].startswith("annual-review:"))
    assert not item["completed"]
    r = client.post("/api/annual-reviews", json={"period_start": (TODAY - timedelta(days=300)).isoformat(),
                                                 "period_end": TODAY.isoformat()}).json()
    answers = _all_ok(r["items"])
    answers["policies"]["note"] = "Manual kept outside Plumb; adopted on paper in March."  # flagged: none in Plumb
    client.patch(f"/api/annual-reviews/{r['id']}", json={"answers": answers, "summary": "Reviewed each area."})
    done = client.post(f"/api/annual-reviews/{r['id']}/complete", json={"signed_name": "Dana W", "confirm": True})
    assert done.status_code == 200, done.text
    cal = client.get("/api/calendar").json()
    item = next(c for c in cal if c["id"] == item["id"])
    assert item["completed"] and "Annual review report recorded in Plumb" in item["completion_note"]
    # The next annual review is due 12 months after this one was completed, not on the old anchor.
    from app.calendar import add_months
    nxt = add_months(TODAY, 12).isoformat()
    open_reviews = [c for c in cal if c["key"].startswith("annual-review:") and not c["completed"]]
    assert [c["due_date"] for c in open_reviews] == [nxt]
    assert client.get("/api/firm").json()["annual_review_date"] == nxt
    ev = client.get("/api/evidence?order=asc&limit=500").json()["items"]
    assert next(e for e in ev if e["kind"] == "annual_review.completed")["payload"]["next_review_due"] == nxt
    assert fid


# --- Form CRS -------------------------------------------------------------------------------


def test_crs_delivery_log(client, paid):
    body = {"delivered_on": TODAY.isoformat(), "occasion": "new_client", "method": "email", "recipients": 2,
            "reference": "HH-104", "crs_version_date": "2026-03-01"}
    c = client.post("/api/crs-deliveries", json=body)
    assert c.status_code == 201 and c.json()["recipients"] == 2
    assert client.post("/api/crs-deliveries", json={**body, "delivered_on": (TODAY + timedelta(days=5)).isoformat()}).status_code == 422
    assert client.post("/api/crs-deliveries", json={**body, "occasion": "whenever"}).status_code == 422
    lst = client.get("/api/crs-deliveries").json()
    assert len(lst["items"]) == 1 and "new_client" in lst["occasions"]
    assert "crs.delivered" in [e["kind"] for e in client.get("/api/evidence").json()["items"]]


# --- team -----------------------------------------------------------------------------------


def test_team_invite_accept_and_roles(client, paid, settings_env):
    from fastapi.testclient import TestClient

    from app.main import app

    inv = client.post("/api/team/invites", json={"email": "Consultant@Example.com", "role": "viewer"})
    assert inv.status_code == 201
    link = inv.json()["link"]
    token = re.search(r"token=([^&]+)", link).group(1)
    assert inv.json()["state"] == "pending" and inv.json()["emailed"] is False

    with TestClient(app, headers={"X-Requested-With": "plumb"}) as other:
        info = other.get(f"/api/invites/{token}").json()
        assert info["firm_name"] == "Acme Advisers LLC" and info["role"] == "viewer"
        assert other.post(f"/api/invites/{token}/accept", json={"password": "short"}).status_code == 422
        me = other.post(f"/api/invites/{token}/accept", json={"password": "a long enough password"})
        assert me.status_code == 201 and me.json()["user"]["role"] == "viewer"
        assert me.json()["firm"]["id"] == paid["firm"]["id"]
        # Read-only: reads and export work, writes are refused with a plain reason.
        assert other.get("/api/reviews").status_code == 200
        assert other.get("/api/export").status_code == 200
        w = other.post("/api/reviews", json={"title": "x", "content_text": "y"})
        assert w.status_code == 403 and "read-only" in w.json()["detail"]
        assert other.post("/api/team/invites", json={"email": "z@example.com"}).status_code == 403
        # The link is single use.
        assert other.post(f"/api/invites/{token}/accept", json={"password": "a long enough password"}).status_code == 404

    team = client.get("/api/team").json()
    assert [m["role"] for m in team["members"]] == ["owner", "viewer"]
    # The consultant's read-only seat does not use one of the firm's seats.
    assert team["seats_used"] == 1 and team["read_only_seats_used"] == 1
    assert client.post("/api/team/invites", json={"email": "cco@example.com"}).status_code == 409  # existing account

    # Member role can record but not manage seats.
    tok2 = re.search(r"token=([^&]+)", client.post("/api/team/invites", json={"email": "ops@example.com"}).json()["link"]).group(1)
    with TestClient(app, headers={"X-Requested-With": "plumb"}) as ops:
        ops.post(f"/api/invites/{tok2}/accept", json={"password": "a long enough password"})
        assert ops.post("/api/reviews", json={"title": "x", "content_text": "Plain words"}).status_code == 201
        assert ops.post("/api/team/invites", json={"email": "q@example.com"}).status_code == 403

    # Seat limit counts members and pending invites that can record (owner, ops, then one invite = 3).
    settings_env(SEATS_PER_FIRM=3)
    assert client.post("/api/team/invites", json={"email": "four@example.com"}).status_code == 201
    full = client.post("/api/team/invites", json={"email": "five@example.com"})
    assert full.status_code == 409 and "seats" in full.json()["detail"]
    # ... while a read-only consultant seat is still free.
    assert client.post("/api/team/invites", json={"email": "auditor@example.com", "role": "viewer"}).status_code == 201

    ops_id = next(m["user_id"] for m in client.get("/api/team").json()["members"] if m["role"] == "member")
    assert client.delete(f"/api/team/members/{ops_id}").status_code == 200
    viewer_id = next(m["user_id"] for m in client.get("/api/team").json()["members"] if m["role"] == "viewer")
    assert client.delete(f"/api/team/members/{viewer_id}").status_code == 200
    owner_id = next(m["user_id"] for m in client.get("/api/team").json()["members"] if m["role"] == "owner")
    assert client.delete(f"/api/team/members/{owner_id}").status_code == 409
    kinds = {e["kind"] for e in client.get("/api/evidence?limit=500").json()["items"]}
    assert {"team.invited", "team.joined", "team.removed", "consultant.exported", "consultant.access_revoked"} <= kinds
    assert client.get("/api/evidence/verify").json()["ok"] is True


def _join_as_consultant(client, app, email: str):
    from fastapi.testclient import TestClient

    inv = client.post("/api/team/invites", json={"email": email, "role": "viewer"})
    assert inv.status_code == 201, inv.text
    token = re.search(r"token=([^&]+)", inv.json()["link"]).group(1)
    other = TestClient(app, headers={"X-Requested-With": "plumb"})
    other.__enter__()
    assert other.post(f"/api/invites/{token}/accept", json={"password": "a long enough password"}).status_code == 201
    return other


def test_consultant_seats_are_free_and_separately_capped(client, paid, settings_env):
    from app.main import app

    settings_env(SEATS_PER_FIRM=1, READ_ONLY_SEATS_PER_FIRM=2)
    # The owner fills the one recording seat, yet consultants can still be invited...
    assert client.post("/api/team/invites", json={"email": "member@example.com"}).status_code == 409
    c1 = _join_as_consultant(client, app, "c1@example.com")
    c1.__exit__(None, None, None)
    assert client.post("/api/team/invites", json={"email": "c2@example.com", "role": "viewer"}).status_code == 201
    # ... up to their own sanity cap (pending invites count).
    over = client.post("/api/team/invites", json={"email": "c3@example.com", "role": "viewer"})
    assert over.status_code == 409 and "read-only" in over.json()["detail"]
    team = client.get("/api/team").json()
    assert team["seats_used"] == 1 and team["read_only_seats"] == 2 and team["read_only_seats_used"] == 2


def test_consultant_access_is_logged_for_the_owner(client, paid):
    from fastapi.testclient import TestClient

    from app.main import app

    c = _join_as_consultant(client, app, "consultant@example.com")
    try:
        # Signing in again, exporting the ZIP and the binder PDF are each logged.
        c.post("/api/auth/logout")
        assert c.post("/api/auth/login", json={"email": "consultant@example.com",
                                               "password": "a long enough password"}).status_code == 200
        assert c.get("/api/export").status_code == 200
        assert c.get("/api/export/pdf").status_code == 200
        # A consultant cannot see the owner's access log, nor revoke anyone.
        assert c.get("/api/team").json()["consultant_activity"] == []
        me_id = next(m["user_id"] for m in c.get("/api/team").json()["members"] if m["you"])
        assert c.delete(f"/api/team/members/{me_id}").status_code == 403
    finally:
        c.__exit__(None, None, None)

    # The owner's own exports are not consultant events.
    assert client.get("/api/export").status_code == 200
    events = client.get("/api/evidence?limit=500").json()["items"]
    consultant = [e for e in events if e["kind"].startswith("consultant.")]
    kinds = [e["kind"] for e in consultant]
    assert kinds.count("consultant.signed_in") == 1 and kinds.count("consultant.exported") == 2
    whats = sorted(e["payload"]["what"] for e in consultant if e["kind"] == "consultant.exported")
    assert whats == ["binder_pdf", "export_zip"]
    assert all(e["payload"]["actor"] == "consultant@example.com" for e in consultant)

    activity = client.get("/api/team").json()["consultant_activity"]
    assert [a["kind"] for a in activity][:3] == ["consultant.exported", "consultant.exported", "consultant.signed_in"]
    assert activity[-1]["kind"] == "team.joined"

    # Revocation by the owner works even without an active plan, ends the session and is logged.
    with TestClient(app, headers={"X-Requested-With": "plumb"}) as again:
        assert again.post("/api/auth/login", json={"email": "consultant@example.com",
                                                   "password": "a long enough password"}).status_code == 200
        activate(paid["firm"]["id"], status="canceled")
        assert client.post("/api/team/invites", json={"email": "x@example.com", "role": "viewer"}).status_code == 402
        cid = next(m["user_id"] for m in client.get("/api/team").json()["members"] if m["role"] == "viewer")
        assert client.delete(f"/api/team/members/{cid}").status_code == 200
        assert again.get("/api/reviews").status_code == 401
    last = client.get("/api/evidence?limit=500").json()["items"]
    revoked = [e for e in last if e["kind"] == "consultant.access_revoked"]
    assert len(revoked) == 1 and revoked[0]["payload"]["user_email"] == "consultant@example.com"
    assert client.get("/api/team").json()["consultant_activity"][0]["kind"] == "consultant.access_revoked"
    assert client.get("/api/evidence/verify").json()["ok"] is True


def test_revoked_invite_is_dead(client, paid):
    inv = client.post("/api/team/invites", json={"email": "x@example.com"}).json()
    token = re.search(r"token=([^&]+)", inv["link"]).group(1)
    assert client.delete(f"/api/team/invites/{inv['id']}").json()["state"] == "revoked"
    assert client.get(f"/api/invites/{token}").status_code == 404


# --- binder ---------------------------------------------------------------------------------


def test_binder_index_shows_gaps_then_fills(client, paid):
    t = _pdf_text(client.get("/api/export/pdf").content)
    assert "Acme Advisers LLC" in t and "Index: typical document request" in t
    assert "Missing in Plumb" in t and "Keep with your records" in t
    assert "Evidence chain verified" in t

    d = client.post("/api/policies/generate", json=_answers()).json()
    client.post(f"/api/policies/{d['id']}/adopt", json={"signed_name": "Dana Whitfield",
                                                        "effective_date": TODAY.isoformat(), "confirm": True})
    r = client.post("/api/annual-reviews", json={"period_start": (TODAY - timedelta(days=200)).isoformat(),
                                                 "period_end": TODAY.isoformat()}).json()
    client.patch(f"/api/annual-reviews/{r['id']}", json={"answers": _all_ok(r["items"]), "summary": "Fine."})
    client.post(f"/api/annual-reviews/{r['id']}/complete", json={"signed_name": "Dana Whitfield", "confirm": True})
    client.post("/api/reviews", json={"title": "Homepage", "content_text": "Plain"})
    client.post("/api/crs-deliveries", json={"delivered_on": TODAY.isoformat(), "occasion": "new_client", "method": "email"})

    z = zipfile.ZipFile(io.BytesIO(client.get("/api/export").content))
    names = set(z.namelist())
    assert {"binder.pdf", "document_request_index.csv", "crs_deliveries.csv", "policies/policies.csv",
            "policies/v1-adopted.md", "policies/v1-adopted.pdf", "annual_reviews/annual_reviews.csv"} <= names
    assert any(n.startswith("annual_reviews/") and n.endswith("-completed.pdf") for n in names)
    rows = {row["category"]: row for row in csv.DictReader(io.StringIO(z.read("document_request_index.csv").decode()))}
    assert rows["Written compliance policies and procedures"]["status"] == "In this binder"
    assert rows["Annual compliance review"]["status"] == "In this binder"
    assert rows["Form CRS delivery records"]["status"] == "In this binder"
    assert rows["Clients, agreements and fees"]["status"] == "Keep with your records"
    # Plumb keeps the text of each advertisement, not the original file, so it never claims "In this binder".
    assert rows["Advertising and marketing"]["status"] == "Partly: text of each piece; keep the original file"
    pdf_text = _pdf_text(z.read("binder.pdf"))
    assert "Version 1, effective" in pdf_text and "C. Written policies and procedures" in pdf_text
    assert "Most recent report" in pdf_text
    assert z.read("policies/v1-adopted.md").decode() == d["content"]
    html = z.read("index.html").decode()
    assert "Index: typical document request" in html and "binder.pdf" in html
    # Bookmarks make the PDF navigable.
    assert len(pypdf.PdfReader(io.BytesIO(z.read("binder.pdf"))).outline) >= 8


def test_readiness_endpoint(client, paid):
    r = client.get("/api/readiness").json()
    statuses = {i["title"]: i["status"] for i in r["items"]}
    assert statuses["Written compliance policies and procedures"] == "gap"
    assert statuses["Clients, agreements and fees"] == "keep"
    assert r["total"] == len(r["items"]) and r["gaps"] >= 3
    d = client.post("/api/policies/generate", json=_answers()).json()
    assert {i["title"]: i["status"] for i in client.get("/api/readiness").json()["items"]}[
        "Written compliance policies and procedures"] == "partial"
    client.post(f"/api/policies/{d['id']}/adopt", json={"signed_name": "Dana Whitfield",
                                                        "effective_date": TODAY.isoformat(), "confirm": True})
    assert {i["title"]: i["status"] for i in client.get("/api/readiness").json()["items"]}[
        "Written compliance policies and procedures"] == "held"


def test_state_firm_index_has_no_crs_row(client):
    me = signup(client)
    activate(me["firm"]["id"])
    client.patch("/api/firm", json={"registration": "state"})
    t = _pdf_text(client.get("/api/export/pdf").content)
    assert "Form CRS delivery records" not in t
