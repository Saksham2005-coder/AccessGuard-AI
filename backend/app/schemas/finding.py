"""Pydantic schemas for accessibility findings, audited node targets, and visual evidence."""

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class FindingNodeResponse(BaseModel):
    """Specific DOM element node associated with an accessibility finding."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    target: list[str] = Field(default_factory=list)
    html_snippet: str | None = None
    failure_summary: str | None = None
    bounding_box: dict[str, Any] | None = None
    geometry_status: str | None = None
    screenshot_reference: str | None = None


class FindingResponse(BaseModel):
    """Normalized finding item detected during an accessibility scan."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    scan_page_id: uuid.UUID
    axe_rule_id: str
    impact: str | None = None
    description: str
    help: str | None = None
    help_url: str | None = None
    wcag_tags: list[str] = Field(default_factory=list)
    selector: str | None = None
    html_snippet: str | None = None
    failure_summary: str | None = None
    fingerprint: str
    is_incomplete: bool = False
    created_at: datetime
    updated_at: datetime


class FindingDetailResponse(FindingResponse):
    """Detailed finding response with associated element nodes."""

    nodes: list[FindingNodeResponse] = Field(default_factory=list)


class FindingListResponse(BaseModel):
    """Paginated collection of accessibility findings."""

    items: list[FindingResponse]
    total: int


class FindingEvidenceViewport(BaseModel):
    """Viewport dimensions of the captured page screenshot."""

    width: int = 1280
    height: int = 800
    device_pixel_ratio: float = 1.0


class FindingEvidenceNode(BaseModel):
    """Normalized affected DOM element node with optional screenshot bounding box."""

    id: uuid.UUID
    node_index: int
    selector: str | None = None
    target: list[str] = Field(default_factory=list)
    html_snippet: str | None = None
    attributes: dict[str, str] = Field(default_factory=dict)
    failure_summary: str | None = None
    bounding_box: dict[str, float] | None = None
    geometry_status: str = "not_located"


class FindingWcagReference(BaseModel):
    """Stored official WCAG standard reference linked to the finding."""

    criterion_id: str | None = None
    criterion_level: str | None = None
    title: str
    source_title: str
    source_url: str
    excerpt: str


class FindingEvidenceResponse(BaseModel):
    """Comprehensive developer visual and DOM evidence package for a finding."""

    finding_id: uuid.UUID
    scan_id: uuid.UUID
    project_id: uuid.UUID
    scan_page_id: uuid.UUID
    page_url: str
    page_title: str | None = None
    capture_timestamp: datetime | None = None
    axe_rule_id: str
    impact: str | None = None
    description: str
    help: str | None = None
    help_url: str | None = None
    failure_summary: str | None = None
    wcag_tags: list[str] = Field(default_factory=list)
    is_incomplete: bool = False
    selector: str | None = None
    html_snippet: str | None = None
    element_attributes: dict[str, str] = Field(default_factory=dict)
    screenshot_available: bool = False
    screenshot_url: str | None = None
    viewport: FindingEvidenceViewport
    geometry_status: str = "not_located"
    located_nodes_count: int = 0
    unlocated_nodes_count: int = 0
    nodes: list[FindingEvidenceNode] = Field(default_factory=list)
    wcag_references: list[FindingWcagReference] = Field(default_factory=list)
