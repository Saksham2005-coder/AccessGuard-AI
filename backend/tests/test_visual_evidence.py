"""Tests for Feature One: Visual Accessibility Evidence Inspector."""

import uuid

from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_password_hash
from app.db.models.finding import Finding, FindingNode
from app.db.models.knowledge import KnowledgeChunk, KnowledgeSource
from app.db.models.project import Project
from app.db.models.scan import Scan
from app.db.models.scan_page import ScanPage
from app.db.models.user import User
from app.services.storage_service import save_page_screenshot


async def _login_headers(client: AsyncClient, email: str, password: str) -> dict[str, str]:
    res = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_visual_evidence_inspector_api_and_tenant_isolation(
    async_client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    """Authorized user receives full visual evidence; other users cannot access evidence or screenshots."""
    owner = User(
        email=f"ev_owner_{uuid.uuid4().hex[:6]}@example.com",
        password_hash=get_password_hash("StrongPass123!"),
        display_name="Owner",
        is_active=True,
    )
    intruder = User(
        email=f"ev_intruder_{uuid.uuid4().hex[:6]}@example.com",
        password_hash=get_password_hash("StrongPass123!"),
        display_name="Intruder",
        is_active=True,
    )
    db_session.add_all([owner, intruder])
    await db_session.flush()

    project = Project(
        owner_id=owner.id,
        name="Evidence Site",
        base_domain="evidence.example.com",
    )
    db_session.add(project)
    await db_session.flush()

    scan = Scan(
        project_id=project.id,
        requested_by=owner.id,
        target_url="https://evidence.example.com/",
        status="completed",
    )
    db_session.add(scan)
    await db_session.flush()

    page_id = uuid.uuid4()
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde"
    storage_key = save_page_screenshot(scan.id, page_id, png_bytes)

    scan_page = ScanPage(
        id=page_id,
        scan_id=scan.id,
        url="https://evidence.example.com/landing",
        normalized_url="https://evidence.example.com/landing",
        page_title="Landing Showcase",
        audit_status="completed",
        screenshot_storage_key=storage_key,
        viewport_width=1440,
        viewport_height=900,
        device_pixel_ratio=1.0,
    )
    db_session.add(scan_page)
    await db_session.flush()

    src = KnowledgeSource(
        source_key=f"wcag22-{uuid.uuid4().hex[:6]}",
        title="W3C WCAG 2.2 Recommendation",
        source_url="https://www.w3.org/TR/WCAG22/",
        publisher="W3C",
        standard_version="2.2",
        is_active=True,
    )
    db_session.add(src)
    await db_session.flush()

    chunk = KnowledgeChunk(
        source_id=src.id,
        chunk_key=f"wcag-1.1.1-{uuid.uuid4().hex[:6]}",
        section_title="Non-text Content (1.1.1)",
        criterion_id="1.1.1",
        criterion_level="A",
        content_type="understanding",
        content="All non-text content presented to the user has a text alternative that serves the equivalent purpose.",
        content_hash=uuid.uuid4().hex,
        embedding_model="sentence-transformers/all-MiniLM-L6-v2",
        source_url="https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html",
    )
    db_session.add(chunk)

    finding = Finding(
        scan_page_id=scan_page.id,
        axe_rule_id="image-alt",
        impact="critical",
        description="Images must have alternate text",
        help="Add descriptive alt attribute",
        help_url="https://dequeuniversity.com/rules/axe/4.14/image-alt",
        wcag_tags=["wcag2a", "wcag111"],
        selector="img.hero-banner",
        html_snippet='<img src="/hero.jpg" class="hero-banner" onclick="alert(1)">',
        failure_summary="Element does not have an alt attribute",
        fingerprint=f"fp_{uuid.uuid4().hex}",
        geometry_status="located",
    )
    db_session.add(finding)
    await db_session.flush()

    node1 = FindingNode(
        finding_id=finding.id,
        target=["img.hero-banner"],
        html_snippet='<img src="/hero.jpg" class="hero-banner">',
        failure_summary="Missing alt on hero image",
        bounding_box={"x": 120, "y": 240, "width": 400, "height": 180},
        geometry_status="located",
    )
    node2 = FindingNode(
        finding_id=finding.id,
        target=["img.promo-card"],
        html_snippet='<img src="/promo.jpg" class="promo-card">',
        failure_summary="Missing alt on promo image",
        bounding_box=None,
        geometry_status="not_located",
    )
    db_session.add_all([node1, node2])
    await db_session.commit()

    owner_headers = await _login_headers(async_client, owner.email, "StrongPass123!")
    intruder_headers = await _login_headers(async_client, intruder.email, "StrongPass123!")

    # Owner gets full visual evidence package
    ev_res = await async_client.get(f"/api/v1/findings/{finding.id}/evidence", headers=owner_headers)
    assert ev_res.status_code == 200
    ev = ev_res.json()
    assert ev["scan_id"] == str(scan.id)
    assert ev["project_id"] == str(project.id)
    assert ev["page_url"] == "https://evidence.example.com/landing"
    assert ev["page_title"] == "Landing Showcase"
    assert ev["screenshot_available"] is True
    assert ev["screenshot_url"] == f"/api/v1/findings/{finding.id}/evidence/screenshot"
    assert ev["viewport"] == {"width": 1440, "height": 900, "device_pixel_ratio": 1.0}
    assert ev["located_nodes_count"] == 1
    assert ev["unlocated_nodes_count"] == 1
    assert len(ev["nodes"]) == 2
    assert ev["nodes"][0]["node_index"] == 1
    assert ev["nodes"][0]["bounding_box"] == {"x": 120.0, "y": 240.0, "width": 400.0, "height": 180.0}
    assert ev["nodes"][0]["attributes"]["src"] == "/hero.jpg"
    assert any(ref["criterion_id"] == "1.1.1" for ref in ev["wcag_references"])
    # Ensure local filesystem path is never leaked in response payload
    assert storage_key not in str(ev)

    # Owner can fetch authenticated screenshot bytes
    img_res = await async_client.get(ev["screenshot_url"], headers=owner_headers)
    assert img_res.status_code == 200
    assert img_res.headers["content-type"] == "image/png"
    assert img_res.content == png_bytes

    # Cross-tenant intruder is blocked from evidence & screenshot
    assert (
        await async_client.get(f"/api/v1/findings/{finding.id}/evidence", headers=intruder_headers)
    ).status_code == 404
    assert (
        await async_client.get(
            f"/api/v1/findings/{finding.id}/evidence/screenshot", headers=intruder_headers
        )
    ).status_code == 404

    # Invalid artifact UUID is rejected cleanly
    assert (
        await async_client.get("/api/v1/findings/not-a-uuid/evidence", headers=owner_headers)
    ).status_code == 422


async def test_visual_evidence_missing_and_traversal_screenshot_handled_safely(
    async_client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    """Missing or path-traversal screenshot keys report screenshot_available=False without fabricating boxes."""
    owner = User(
        email=f"ev_miss_{uuid.uuid4().hex[:6]}@example.com",
        password_hash=get_password_hash("StrongPass123!"),
        display_name="Owner",
        is_active=True,
    )
    db_session.add(owner)
    await db_session.flush()

    project = Project(owner_id=owner.id, name="No Shot", base_domain="noshot.example.com")
    db_session.add(project)
    await db_session.flush()

    scan = Scan(
        project_id=project.id,
        requested_by=owner.id,
        target_url="https://noshot.example.com/",
        status="completed",
    )
    db_session.add(scan)
    await db_session.flush()

    scan_page = ScanPage(
        scan_id=scan.id,
        url="https://noshot.example.com/",
        normalized_url="https://noshot.example.com/",
        audit_status="completed",
        screenshot_storage_key="../../../etc/passwd",
    )
    db_session.add(scan_page)
    await db_session.flush()

    finding = Finding(
        scan_page_id=scan_page.id,
        axe_rule_id="color-contrast",
        impact="serious",
        description="Contrast ratio insufficient",
        wcag_tags=["wcag143"],
        selector=".muted-link",
        html_snippet='<a class="muted-link" href="/x">More</a>',
        fingerprint=f"fp_{uuid.uuid4().hex}",
    )
    db_session.add(finding)
    await db_session.commit()

    headers = await _login_headers(async_client, owner.email, "StrongPass123!")
    res = await async_client.get(f"/api/v1/findings/{finding.id}/evidence", headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert body["screenshot_available"] is False
    assert body["screenshot_url"] is None
    assert body["located_nodes_count"] == 0
    assert body["nodes"][0]["bounding_box"] is None

    shot_res = await async_client.get(
        f"/api/v1/findings/{finding.id}/evidence/screenshot", headers=headers
    )
    assert shot_res.status_code == 404
