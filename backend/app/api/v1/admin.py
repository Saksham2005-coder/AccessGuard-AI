"""Administrator endpoints for cross-user analytics, search logs, and user governance."""

import uuid

from fastapi import APIRouter, Query, status

from app.api.deps import AdminUserDep, DbDep
from app.schemas.admin import (
    AdminActivityListResponse,
    AdminOverviewResponse,
    AdminUserStatusUpdateRequest,
    AdminUserSummary,
)
from app.services.activity_service import (
    get_admin_overview,
    list_admin_activities,
    list_admin_users,
    update_user_active_status,
)

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/overview", response_model=AdminOverviewResponse, status_code=status.HTTP_200_OK)
async def admin_overview(_admin: AdminUserDep, db: DbDep) -> AdminOverviewResponse:
    """Return platform-wide user, search, scan, and daily activity telemetry."""
    return await get_admin_overview(db)


@router.get("/users", response_model=list[AdminUserSummary], status_code=status.HTTP_200_OK)
async def admin_users(_admin: AdminUserDep, db: DbDep) -> list[AdminUserSummary]:
    """List all registered users with their scan and search counts."""
    return await list_admin_users(db)


@router.get(
    "/activities",
    response_model=AdminActivityListResponse,
    status_code=status.HTTP_200_OK,
)
async def admin_activities(
    _admin: AdminUserDep,
    db: DbDep,
    user_id: uuid.UUID | None = Query(default=None),
    action_type: str | None = Query(default=None),
    search: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> AdminActivityListResponse:
    """Return filterable audit trail of all user searches, scans, AI prompts, and actions."""
    return await list_admin_activities(
        db,
        user_id=user_id,
        action_type=action_type,
        search=search,
        limit=limit,
        offset=offset,
    )


@router.patch(
    "/users/{user_id}/status",
    response_model=AdminUserSummary,
    status_code=status.HTTP_200_OK,
)
async def admin_set_user_status(
    user_id: uuid.UUID,
    payload: AdminUserStatusUpdateRequest,
    admin_user: AdminUserDep,
    db: DbDep,
) -> AdminUserSummary:
    """Activate or suspend a user account."""
    return await update_user_active_status(
        db,
        admin_user=admin_user,
        target_user_id=user_id,
        is_active=payload.is_active,
    )
