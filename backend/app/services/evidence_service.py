"""Service for compiling tenant-isolated Visual Accessibility Evidence packages."""

import math
import re
import uuid
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.errors import NotFoundError
from app.db.models.finding import Finding
from app.db.models.knowledge import KnowledgeChunk
from app.db.models.project import Project
from app.db.models.scan import Scan
from app.db.models.scan_page import ScanPage
from app.schemas.finding import (
    FindingEvidenceNode,
    FindingEvidenceResponse,
    FindingEvidenceViewport,
    FindingWcagReference,
)
from app.services.storage_service import resolve_artifact_path

WCAG_TAG_PATTERN = re.compile(r"^wcag(\d)(\d)(\d+)$", re.IGNORECASE)
RULE_CRITERION_FALLBACKS: dict[str, list[str]] = {
    "image-alt": ["1.1.1"],
    "color-contrast": ["1.4.3"],
    "label": ["1.3.1", "4.1.2"],
    "button-name": ["4.1.2"],
    "link-name": ["2.4.4", "4.1.2"],
    "html-has-lang": ["3.1.1"],
    "document-title": ["2.4.2"],
    "heading-order": ["1.3.1", "2.4.6"],
    "bypass": ["2.4.1"],
    "tabindex": ["2.4.3"],
    "focus-visible": ["2.4.7"],
    "aria-allowed-attr": ["4.1.2"],
    "aria-valid-attr": ["4.1.2"],
    "aria-required-attr": ["4.1.2"],
}


def extract_html_attributes(html_snippet: str | None) -> dict[str, str]:
    """Safely parse element attributes from a captured HTML snippet without executing code."""
    if not html_snippet or not html_snippet.strip():
        return {}
    soup = BeautifulSoup(html_snippet, "html.parser")
    element = soup.find(True)
    if element is None:
        return {}
    attrs: dict[str, str] = {}
    for key, value in element.attrs.items():
        if isinstance(value, list):
            attrs[str(key)] = " ".join(str(v) for v in value)[:300]
        elif value is True:
            attrs[str(key)] = "true"
        else:
            attrs[str(key)] = str(value)[:300]
    return attrs


def normalize_bounding_box(raw_box: dict[str, Any] | None) -> dict[str, float] | None:
    """Validate finite, positive screenshot coordinates without inventing geometry."""
    if not isinstance(raw_box, dict):
        return None
    try:
        x = float(raw_box.get("x"))  # type: ignore[arg-type]
        y = float(raw_box.get("y"))  # type: ignore[arg-type]
        width = float(raw_box.get("width"))  # type: ignore[arg-type]
        height = float(raw_box.get("height"))  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None

    if not all(math.isfinite(val) for val in (x, y, width, height)):
        return None
    if width <= 0 or height <= 0:
        return None
    return {"x": x, "y": y, "width": width, "height": height}


def extract_criterion_ids(wcag_tags: list[str], axe_rule_id: str) -> list[str]:
    """Map axe-core WCAG tags (e.g. wcag143 -> 1.4.3) and rule hints to criterion IDs."""
    ids: list[str] = []
    for tag in wcag_tags:
        m = WCAG_TAG_PATTERN.match(tag.strip())
        if m:
            crit = f"{m.group(1)}.{m.group(2)}.{m.group(3)}"
            if crit not in ids:
                ids.append(crit)

    for fallback in RULE_CRITERION_FALLBACKS.get(axe_rule_id.lower(), []):
        if fallback not in ids:
            ids.append(fallback)
    return ids


async def _fetch_authorized_finding_bundle(
    db: AsyncSession,
    finding_id: uuid.UUID,
    user_id: uuid.UUID,
) -> tuple[Finding, ScanPage, Scan, Project]:
    """Load finding with parent scan_page, scan, and project scoped strictly to tenant owner."""
    stmt = (
        select(Finding, ScanPage, Scan, Project)
        .options(selectinload(Finding.nodes))
        .join(ScanPage, Finding.scan_page_id == ScanPage.id)
        .join(Scan, ScanPage.scan_id == Scan.id)
        .join(Project, Scan.project_id == Project.id)
        .where(Finding.id == finding_id, Project.owner_id == user_id)
    )
    res = await db.execute(stmt)
    row = res.first()
    if not row:
        raise NotFoundError("Finding not found or access unauthorized.")
    finding, scan_page, scan, project = row
    return finding, scan_page, scan, project


async def get_finding_evidence(
    db: AsyncSession,
    *,
    finding_id: uuid.UUID,
    user_id: uuid.UUID,
) -> FindingEvidenceResponse:
    """Compile complete visual, DOM, and WCAG evidence package for a finding."""
    finding, scan_page, scan, project = await _fetch_authorized_finding_bundle(
        db, finding_id=finding_id, user_id=user_id
    )

    screenshot_path = (
        resolve_artifact_path(scan_page.screenshot_storage_key)
        if scan_page.screenshot_storage_key
        else None
    )
    screenshot_available = bool(screenshot_path and screenshot_path.is_file())
    screenshot_url = (
        f"/api/v1/findings/{finding.id}/evidence/screenshot" if screenshot_available else None
    )

    viewport = FindingEvidenceViewport(
        width=scan_page.viewport_width or 1280,
        height=scan_page.viewport_height or 800,
        device_pixel_ratio=float(scan_page.device_pixel_ratio or 1.0),
    )

    evidence_nodes: list[FindingEvidenceNode] = []
    if finding.nodes:
        for idx, node in enumerate(finding.nodes, start=1):
            box = normalize_bounding_box(node.bounding_box)
            node_status = "located" if box is not None else (node.geometry_status or "not_located")
            if box is None and node_status == "located":
                node_status = "not_located"
            selector_str = (
                " ".join(node.target) if node.target else finding.selector
            )
            evidence_nodes.append(
                FindingEvidenceNode(
                    id=node.id,
                    node_index=idx,
                    selector=selector_str,
                    target=list(node.target or []),
                    html_snippet=node.html_snippet or finding.html_snippet,
                    attributes=extract_html_attributes(node.html_snippet or finding.html_snippet),
                    failure_summary=node.failure_summary or finding.failure_summary,
                    bounding_box=box,
                    geometry_status=node_status,
                )
            )
    else:
        box = normalize_bounding_box(finding.bounding_box)
        node_status = "located" if box is not None else (finding.geometry_status or "not_located")
        if box is None and node_status == "located":
            node_status = "not_located"
        evidence_nodes.append(
            FindingEvidenceNode(
                id=finding.id,
                node_index=1,
                selector=finding.selector,
                target=[finding.selector] if finding.selector else [],
                html_snippet=finding.html_snippet,
                attributes=extract_html_attributes(finding.html_snippet),
                failure_summary=finding.failure_summary,
                bounding_box=box,
                geometry_status=node_status,
            )
        )

    located_count = sum(1 for n in evidence_nodes if n.bounding_box is not None)
    unlocated_count = len(evidence_nodes) - located_count

    overall_geom_status = finding.geometry_status or "not_located"
    if located_count > 0:
        overall_geom_status = "located"
    elif overall_geom_status == "located":
        overall_geom_status = "not_located"

    # Lookup grounded WCAG knowledge citations from stored official chunks
    criterion_ids = extract_criterion_ids(list(finding.wcag_tags or []), finding.axe_rule_id)
    wcag_refs: list[FindingWcagReference] = []
    if criterion_ids:
        k_stmt = (
            select(KnowledgeChunk)
            .options(selectinload(KnowledgeChunk.source))
            .where(KnowledgeChunk.criterion_id.in_(criterion_ids))
            .limit(6)
        )
        k_res = await db.execute(k_stmt)
        seen_keys: set[tuple[str | None, str]] = set()
        for chunk in k_res.scalars().all():
            title = chunk.section_title or f"WCAG {chunk.criterion_id}"
            dedup_key = (chunk.criterion_id, title)
            if dedup_key in seen_keys:
                continue
            seen_keys.add(dedup_key)
            wcag_refs.append(
                FindingWcagReference(
                    criterion_id=chunk.criterion_id,
                    criterion_level=chunk.criterion_level,
                    title=title,
                    source_title=(
                        chunk.source.title if chunk.source else "W3C WCAG 2.2 Specification"
                    ),
                    source_url=chunk.source_url,
                    excerpt=chunk.content[:420] + ("..." if len(chunk.content) > 420 else ""),
                )
            )

    return FindingEvidenceResponse(
        finding_id=finding.id,
        scan_id=scan.id,
        project_id=project.id,
        scan_page_id=scan_page.id,
        page_url=scan_page.url,
        page_title=scan_page.page_title,
        capture_timestamp=scan_page.scanned_at or finding.created_at,
        axe_rule_id=finding.axe_rule_id,
        impact=finding.impact,
        description=finding.description,
        help=finding.help,
        help_url=finding.help_url,
        failure_summary=finding.failure_summary,
        wcag_tags=list(finding.wcag_tags or []),
        is_incomplete=finding.is_incomplete,
        selector=finding.selector,
        html_snippet=finding.html_snippet,
        element_attributes=extract_html_attributes(finding.html_snippet),
        screenshot_available=screenshot_available,
        screenshot_url=screenshot_url,
        viewport=viewport,
        geometry_status=overall_geom_status,
        located_nodes_count=located_count,
        unlocated_nodes_count=unlocated_count,
        nodes=evidence_nodes,
        wcag_references=wcag_refs,
    )


async def get_finding_screenshot_artifact(
    db: AsyncSession,
    *,
    finding_id: uuid.UUID,
    user_id: uuid.UUID,
) -> Path:
    """Resolve and validate authenticated screenshot file path without leaking storage paths."""
    _finding, scan_page, _scan, _project = await _fetch_authorized_finding_bundle(
        db, finding_id=finding_id, user_id=user_id
    )
    resolved = (
        resolve_artifact_path(scan_page.screenshot_storage_key)
        if scan_page.screenshot_storage_key
        else None
    )
    if not resolved or not resolved.is_file():
        raise NotFoundError("Screenshot evidence is not available for this finding.")
    return resolved
