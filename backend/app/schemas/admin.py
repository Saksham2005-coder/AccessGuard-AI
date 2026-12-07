"""Pydantic response schemas for platform administrator console and audit logs."""

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class AdminActionCount(BaseModel):
    """Action distribution slice for charting platform behavior."""

    action_type: str
    count: int


class AdminDailyMetric(BaseModel):
    """Daily aggregated activity metrics across all users."""

    date: str
    searches: int
    scans: int
    assistant_queries: int
    total_actions: int


class AdminOverviewResponse(BaseModel):
    """Platform-wide telemetry summary for admin analytics charts."""

    total_users: int
    active_users: int
    total_projects: int
    total_scans: int
    total_findings: int
    total_searches: int
    total_assistant_queries: int
    total_activities: int
    actions_by_type: list[AdminActionCount]
    daily_activity: list[AdminDailyMetric]
    top_search_queries: list[dict[str, Any]]


class AdminUserSummary(BaseModel):
    """Aggregated user summary visible exclusively to administrators."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    display_name: str | None = None
    role: str
    is_active: bool
    created_at: datetime
    projects_count: int = 0
    scans_count: int = 0
    searches_count: int = 0
    assistant_queries_count: int = 0
    total_actions: int = 0
    last_active_at: datetime | None = None


class AdminActivityItem(BaseModel):
    """Single cross-user search or operational activity record."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID | None = None
    user_email: str
    action_type: str
    resource_type: str | None = None
    resource_id: str | None = None
    search_query: str | None = None
    summary: str
    metadata_json: dict[str, Any] | None = None
    created_at: datetime


class AdminActivityListResponse(BaseModel):
    """Paginated activity audit feed."""

    items: list[AdminActivityItem]
    total: int
    limit: int
    offset: int


class AdminUserStatusUpdateRequest(BaseModel):
    """Request to activate or suspend a non-admin user account."""

    is_active: bool
