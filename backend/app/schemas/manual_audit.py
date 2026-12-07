"""Pydantic schemas for Guided Manual Accessibility Audit checklists, history, and evidence."""

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

ManualAuditStatus = Literal[
    "not_started",
    "needs_review",
    "passed",
    "failed",
    "not_applicable",
]

ManualAuditCategory = Literal[
    "keyboard",
    "screen_reader",
    "content_context",
]


class ManualAuditRevisionResponse(BaseModel):
    """Immutable historical decision record for a manual audit checklist item."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    audit_item_id: uuid.UUID
    scan_id: uuid.UUID | None = None
    reviewer_id: uuid.UUID | None = None
    reviewer_email: str
    previous_status: str | None = None
    new_status: str
    notes: str | None = None
    evidence_references: list[dict[str, Any]] = Field(default_factory=list)
    created_at: datetime


class ManualAuditEvidenceResponse(BaseModel):
    """Access-controlled uploaded supporting evidence file attached to a manual review item."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    audit_item_id: uuid.UUID
    uploaded_by: uuid.UUID | None = None
    filename: str
    content_type: str
    byte_size: int
    download_url: str
    created_at: datetime


class LinkedIncompleteFindingSummary(BaseModel):
    """Automated incomplete check from axe-core mapped for human evaluation without auto-passing."""

    finding_id: uuid.UUID
    axe_rule_id: str
    description: str
    selector: str | None = None
    impact: str | None = None
    is_incomplete: bool = True


class ManualWcagGuidanceItem(BaseModel):
    """Official WCAG reference sourced from KnowledgeChunk storage."""

    criterion_id: str | None = None
    title: str
    source_title: str
    source_url: str
    excerpt: str


class ManualAuditItemResponse(BaseModel):
    """Full manual accessibility audit checklist item with history, evidence, and linked automated checks."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    project_id: uuid.UUID
    scan_id: uuid.UUID | None = None
    linked_finding_id: uuid.UUID | None = None
    check_key: str
    category: str
    wcag_criterion: str
    wcag_title: str
    title: str
    description: str
    instructions: str
    status: str
    reviewer_notes: str | None = None
    evidence_references: list[dict[str, Any]] = Field(default_factory=list)
    reviewer_id: uuid.UUID | None = None
    reviewer_email: str | None = None
    last_reviewed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    revisions: list[ManualAuditRevisionResponse] = Field(default_factory=list)
    evidence_files: list[ManualAuditEvidenceResponse] = Field(default_factory=list)
    linked_incomplete_findings: list[LinkedIncompleteFindingSummary] = Field(default_factory=list)
    wcag_guidance: list[ManualWcagGuidanceItem] = Field(default_factory=list)


class CategoryCompletionSummary(BaseModel):
    """Honest count-based manual audit completion metrics per review category."""

    category: str
    label: str
    total: int
    not_started: int
    needs_review: int
    passed: int
    failed: int
    not_applicable: int
    reviewed_count: int


class ManualAuditChecklistResponse(BaseModel):
    """Complete manual review board payload for a project and optional scan."""

    project_id: uuid.UUID
    scan_id: uuid.UUID | None = None
    items: list[ManualAuditItemResponse]
    category_summaries: list[CategoryCompletionSummary]
    automated_incomplete_count: int = 0


class ManualAuditReviewSubmitRequest(BaseModel):
    """Payload to record a human accessibility review decision without overwriting audit history."""

    status: ManualAuditStatus
    notes: str | None = Field(default=None, max_length=4000)
    scan_id: uuid.UUID | None = None
    evidence_references: list[dict[str, Any]] = Field(default_factory=list)
