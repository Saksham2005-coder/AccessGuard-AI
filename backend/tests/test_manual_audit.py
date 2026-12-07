"""Tests for Feature Two: Guided Manual Accessibility Audit."""

import uuid

from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_password_hash
from app.db.models.finding import Finding
from app.db.models.project import Project
from app.db.models.scan import Scan
from app.db.models.scan_page import ScanPage
from app.db.models.user import User


async def _login_headers(client: AsyncClient, email: str, password: str) -> dict[str, str]:
    res = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_manual_audit_checklist_history_incomplete_linking_and_evidence(
    async_client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    """Checklist persists reviews, preserves revision history, enforces evidence rules, and keeps incomplete automated checks un-passed."""
    owner = User(
        email=f"ma_owner_{uuid.uuid4().hex[:6]}@example.com",
        password_hash=get_password_hash("StrongPass123!"),
        display_name="Manual Reviewer",
        is_active=True,
    )
    intruder = User(
        email=f"ma_intruder_{uuid.uuid4().hex[:6]}@example.com",
        password_hash=get_password_hash("StrongPass123!"),
        display_name="Intruder",
        is_active=True,
    )
    db_session.add_all([owner, intruder])
    await db_session.flush()

    project = Project(owner_id=owner.id, name="Audit Portal", base_domain="audit.example.com")
    db_session.add(project)
    await db_session.flush()

    scan = Scan(
        project_id=project.id,
        requested_by=owner.id,
        target_url="https://audit.example.com/",
        status="completed",
    )
    db_session.add(scan)
    await db_session.flush()

    scan_page = ScanPage(
        scan_id=scan.id,
        url="https://audit.example.com/",
        normalized_url="https://audit.example.com/",
        audit_status="completed",
    )
    db_session.add(scan_page)
    await db_session.flush()

    incomplete_finding = Finding(
        scan_page_id=scan_page.id,
        axe_rule_id="color-contrast",
        impact="serious",
        description="Gradient background contrast needs human confirmation",
        selector="button.hero-cta",
        fingerprint=f"fp_{uuid.uuid4().hex}",
        is_incomplete=True,
    )
    db_session.add(incomplete_finding)
    await db_session.commit()

    owner_headers = await _login_headers(async_client, owner.email, "StrongPass123!")
    intruder_headers = await _login_headers(async_client, intruder.email, "StrongPass123!")

    # 1. Load initial checklist (links incomplete color-contrast check -> needs_review, NEVER passed)
    res = await async_client.get(
        f"/api/v1/projects/{project.id}/manual-audit",
        headers=owner_headers,
        params={"scan_id": str(scan.id)},
    )
    assert res.status_code == 200
    data = res.json()
    assert len(data["items"]) == 20
    assert data["automated_incomplete_count"] == 1
    assert len(data["category_summaries"]) == 3

    linked_item = next(
        item for item in data["items"] if item["check_key"] == "cc_not_color_only"
    )
    assert linked_item["status"] == "needs_review"
    assert len(linked_item["linked_incomplete_findings"]) == 1

    # 2. Unauthorized intruder cannot view or submit reviews on owner's project
    assert (
        await async_client.get(
            f"/api/v1/projects/{project.id}/manual-audit", headers=intruder_headers
        )
    ).status_code == 404

    assert (
        await async_client.post(
            f"/api/v1/projects/{project.id}/manual-audit/items/{linked_item['id']}/review",
            headers=intruder_headers,
            json={"status": "passed", "notes": "Unauthorized attempt"},
        )
    ).status_code == 404

    # 3. Submit two successive reviews and confirm complete revision history stays intact
    rev1 = await async_client.post(
        f"/api/v1/projects/{project.id}/manual-audit/items/{linked_item['id']}/review",
        headers=owner_headers,
        json={"status": "failed", "notes": "Status indicator uses green/red dot only."},
    )
    assert rev1.status_code == 200
    assert rev1.json()["status"] == "failed"

    rev2 = await async_client.post(
        f"/api/v1/projects/{project.id}/manual-audit/items/{linked_item['id']}/review",
        headers=owner_headers,
        json={"status": "passed", "notes": "Added text label beside icon in re-test."},
    )
    assert rev2.status_code == 200
    body2 = rev2.json()
    assert body2["status"] == "passed"
    assert len(body2["revisions"]) == 2
    assert {r["new_status"] for r in body2["revisions"]} == {"failed", "passed"}

    # 4. Upload invalid evidence rejected cleanly; valid PNG accepted & tenant-scoped
    bad_upload = await async_client.post(
        f"/api/v1/projects/{project.id}/manual-audit/items/{linked_item['id']}/evidence",
        headers=owner_headers,
        files={"file": ("malware.exe", b"MZ...", "application/x-msdownload")},
    )
    assert bad_upload.status_code == 400

    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01"
    good_upload = await async_client.post(
        f"/api/v1/projects/{project.id}/manual-audit/items/{linked_item['id']}/evidence",
        headers=owner_headers,
        files={"file": ("focus-ring.png", png_bytes, "image/png")},
    )
    assert good_upload.status_code == 201
    ev_url = good_upload.json()["download_url"]

    assert (await async_client.get(ev_url, headers=intruder_headers)).status_code == 404
    dl_ok = await async_client.get(ev_url, headers=owner_headers)
    assert dl_ok.status_code == 200
    assert dl_ok.content == png_bytes

    # 5. Filtering incomplete_or_failed excludes 'passed' items
    filtered = await async_client.get(
        f"/api/v1/projects/{project.id}/manual-audit",
        headers=owner_headers,
        params={"status_filter": "incomplete_or_failed"},
    )
    assert filtered.status_code == 200
    assert all(i["id"] != linked_item["id"] for i in filtered.json()["items"])
