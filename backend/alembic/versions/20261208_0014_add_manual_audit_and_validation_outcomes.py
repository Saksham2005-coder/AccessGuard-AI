"""Add guided manual audit tables and structured validation outcome columns.

Revision ID: 0014_manual_audit_and_validation
Revises: 0013_add_admin_and_activity_logs
Create Date: 2026-12-08 02:10:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0014_manual_audit_and_validation"
down_revision: str | None = "0013_add_admin_and_activity_logs"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "manual_audit_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "project_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("projects.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column(
            "scan_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("scans.id", ondelete="SET NULL"),
            nullable=True,
            index=True,
        ),
        sa.Column(
            "linked_finding_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("findings.id", ondelete="SET NULL"),
            nullable=True,
            index=True,
        ),
        sa.Column("check_key", sa.String(length=80), nullable=False, index=True),
        sa.Column("category", sa.String(length=40), nullable=False, index=True),
        sa.Column("wcag_criterion", sa.String(length=32), nullable=False),
        sa.Column("wcag_title", sa.String(length=200), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("instructions", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="not_started", index=True),
        sa.Column("reviewer_notes", sa.Text(), nullable=True),
        sa.Column(
            "evidence_references",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "reviewer_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("reviewer_email", sa.String(length=255), nullable=True),
        sa.Column("last_reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        "manual_audit_revisions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "audit_item_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("manual_audit_items.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column(
            "scan_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("scans.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "reviewer_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("reviewer_email", sa.String(length=255), nullable=False),
        sa.Column("previous_status", sa.String(length=32), nullable=True),
        sa.Column("new_status", sa.String(length=32), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "evidence_references",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
            index=True,
        ),
    )

    op.create_table(
        "manual_audit_evidence",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "audit_item_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("manual_audit_items.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column(
            "uploaded_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("filename", sa.String(length=255), nullable=False),
        sa.Column("content_type", sa.String(length=120), nullable=False),
        sa.Column("byte_size", sa.Integer(), nullable=False),
        sa.Column("storage_key", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.add_column(
        "validation_results",
        sa.Column("outcome", sa.String(length=32), nullable=False, server_default="FAILED"),
    )
    op.add_column(
        "validation_results",
        sa.Column("inconclusive_reason", sa.String(length=80), nullable=True),
    )
    op.add_column(
        "validation_results",
        sa.Column("reason_summary", sa.Text(), nullable=True),
    )
    op.add_column(
        "validation_results",
        sa.Column("targeted_rule_status", sa.String(length=40), nullable=True),
    )
    op.add_column("validation_results", sa.Column("before_html", sa.Text(), nullable=True))
    op.add_column("validation_results", sa.Column("after_html", sa.Text(), nullable=True))
    op.add_column(
        "validation_results",
        sa.Column("environment_details", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "validation_results",
        sa.Column("patch_version", sa.String(length=64), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("validation_results", "patch_version")
    op.drop_column("validation_results", "environment_details")
    op.drop_column("validation_results", "after_html")
    op.drop_column("validation_results", "before_html")
    op.drop_column("validation_results", "targeted_rule_status")
    op.drop_column("validation_results", "reason_summary")
    op.drop_column("validation_results", "inconclusive_reason")
    op.drop_column("validation_results", "outcome")
    op.drop_table("manual_audit_evidence")
    op.drop_table("manual_audit_revisions")
    op.drop_table("manual_audit_items")
