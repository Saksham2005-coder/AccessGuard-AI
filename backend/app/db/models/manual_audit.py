"""Guided Manual Accessibility Audit checklist, immutable revisions, and evidence models."""

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import JSON

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.db.models.finding import Finding
    from app.db.models.project import Project
    from app.db.models.scan import Scan
    from app.db.models.user import User


class ManualAuditItem(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Project-scoped manual accessibility checklist item requiring human evaluation."""

    __tablename__ = "manual_audit_items"

    project_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("projects.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    scan_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("scans.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    linked_finding_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("findings.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    check_key: Mapped[str] = mapped_column(
        String(80),
        index=True,
        nullable=False,
    )
    category: Mapped[str] = mapped_column(
        String(40),
        index=True,
        nullable=False,
    )  # keyboard, screen_reader, content_context
    wcag_criterion: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
    )
    wcag_title: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
    )
    title: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )
    description: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )
    instructions: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        String(32),
        default="not_started",
        index=True,
        nullable=False,
    )  # not_started, needs_review, passed, failed, not_applicable
    reviewer_notes: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )
    evidence_references: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"),
        default=list,
        nullable=False,
    )
    reviewer_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    reviewer_email: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )
    last_reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    project: Mapped["Project"] = relationship("Project")
    scan: Mapped["Scan | None"] = relationship("Scan")
    linked_finding: Mapped["Finding | None"] = relationship("Finding")
    reviewer: Mapped["User | None"] = relationship("User")
    revisions: Mapped[list["ManualAuditRevision"]] = relationship(
        "ManualAuditRevision",
        back_populates="audit_item",
        cascade="all, delete-orphan",
        order_by="ManualAuditRevision.created_at.desc()",
    )
    evidence_files: Mapped[list["ManualAuditEvidence"]] = relationship(
        "ManualAuditEvidence",
        back_populates="audit_item",
        cascade="all, delete-orphan",
        order_by="ManualAuditEvidence.created_at.desc()",
    )


class ManualAuditRevision(Base, UUIDPrimaryKeyMixin):
    """Immutable append-only history record for every manual review decision."""

    __tablename__ = "manual_audit_revisions"

    audit_item_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("manual_audit_items.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    scan_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("scans.id", ondelete="SET NULL"),
        nullable=True,
    )
    reviewer_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    reviewer_email: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )
    previous_status: Mapped[str | None] = mapped_column(
        String(32),
        nullable=True,
    )
    new_status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
    )
    notes: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )
    evidence_references: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"),
        default=list,
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )

    audit_item: Mapped["ManualAuditItem"] = relationship(
        "ManualAuditItem", back_populates="revisions"
    )


class ManualAuditEvidence(Base, UUIDPrimaryKeyMixin):
    """Access-controlled uploaded evidence artifact attached to a manual audit review."""

    __tablename__ = "manual_audit_evidence"

    audit_item_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("manual_audit_items.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    uploaded_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    filename: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )
    content_type: Mapped[str] = mapped_column(
        String(120),
        nullable=False,
    )
    byte_size: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )
    storage_key: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    audit_item: Mapped["ManualAuditItem"] = relationship(
        "ManualAuditItem", back_populates="evidence_files"
    )
