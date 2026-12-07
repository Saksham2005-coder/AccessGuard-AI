"""Activity auditing and admin analytics service."""

import uuid
from collections import Counter, defaultdict
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AuthorizationError, NotFoundError
from app.core.logging import get_logger
from app.db.models.activity_log import UserActivityLog
from app.db.models.finding import Finding
from app.db.models.project import Project
from app.db.models.scan import Scan
from app.db.models.user import User
from app.schemas.admin import (
    AdminActionCount,
    AdminActivityItem,
    AdminActivityListResponse,
    AdminDailyMetric,
    AdminOverviewResponse,
    AdminUserSummary,
)

logger = get_logger("activity_service")


async def record_activity(
    db: AsyncSession,
    *,
    user: User | None = None,
    user_id: uuid.UUID | None = None,
    user_email: str | None = None,
    action_type: str,
    summary: str,
    resource_type: str | None = None,
    resource_id: str | None = None,
    search_query: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> None:
    """Persist an immutable user activity / search event without disrupting core flows."""
    try:
        resolved_uid = user.id if user is not None else user_id
        resolved_email = user.email if user is not None else (user_email or "system@accessguard.local")
        entry = UserActivityLog(
            user_id=resolved_uid,
            user_email=resolved_email,
            action_type=action_type,
            resource_type=resource_type,
            resource_id=str(resource_id) if resource_id is not None else None,
            search_query=search_query[:500] if search_query else None,
            summary=summary[:500],
            metadata_json=metadata,
        )
        db.add(entry)
        await db.flush()
    except Exception as exc:  # pragma: no cover - defensive telemetry safeguard
        logger.warning("Failed to record user activity log", action_type=action_type, error=str(exc))


async def get_admin_overview(db: AsyncSession) -> AdminOverviewResponse:
    """Compute cross-tenant platform telemetry for the Admin Console."""
    total_users = (await db.execute(select(func.count(User.id)))).scalar() or 0
    active_users = (
        await db.execute(select(func.count(User.id)).where(User.is_active.is_(True)))
    ).scalar() or 0
    total_projects = (
        await db.execute(select(func.count(Project.id)).where(Project.archived_at.is_(None)))
    ).scalar() or 0
    total_scans = (await db.execute(select(func.count(Scan.id)))).scalar() or 0
    total_findings = (await db.execute(select(func.count(Finding.id)))).scalar() or 0

    logs_res = await db.execute(select(UserActivityLog).order_by(desc(UserActivityLog.created_at)))
    logs = list(logs_res.scalars().all())

    action_counts: Counter[str] = Counter()
    query_counts: Counter[str] = Counter()
    daily_buckets: dict[str, dict[str, int]] = defaultdict(
        lambda: {"searches": 0, "scans": 0, "assistant_queries": 0, "total_actions": 0}
    )

    now = datetime.now(UTC)
    for offset in range(13, -1, -1):
        day_str = (now - timedelta(days=offset)).strftime("%Y-%m-%d")
        _ = daily_buckets[day_str]

    total_searches = 0
    total_assistant_queries = 0

    for log in logs:
        action_counts[log.action_type] += 1
        if log.action_type == "knowledge_search":
            total_searches += 1
            if log.search_query:
                query_counts[log.search_query.strip().lower()] += 1
        elif log.action_type == "assistant_query":
            total_assistant_queries += 1
            if log.search_query:
                query_counts[log.search_query.strip().lower()] += 1

        if log.created_at:
            day_key = log.created_at.strftime("%Y-%m-%d")
            if day_key in daily_buckets:
                daily_buckets[day_key]["total_actions"] += 1
                if log.action_type == "knowledge_search":
                    daily_buckets[day_key]["searches"] += 1
                elif log.action_type == "scan_started":
                    daily_buckets[day_key]["scans"] += 1
                elif log.action_type == "assistant_query":
                    daily_buckets[day_key]["assistant_queries"] += 1

    actions_list = [
        AdminActionCount(action_type=k, count=v)
        for k, v in action_counts.most_common()
    ]

    daily_list = [
        AdminDailyMetric(
            date=day,
            searches=vals["searches"],
            scans=vals["scans"],
            assistant_queries=vals["assistant_queries"],
            total_actions=vals["total_actions"],
        )
        for day, vals in sorted(daily_buckets.items())
    ]

    top_queries = [
        {"query": q, "count": cnt}
        for q, cnt in query_counts.most_common(8)
    ]

    return AdminOverviewResponse(
        total_users=total_users,
        active_users=active_users,
        total_projects=total_projects,
        total_scans=total_scans,
        total_findings=total_findings,
        total_searches=total_searches,
        total_assistant_queries=total_assistant_queries,
        total_activities=len(logs),
        actions_by_type=actions_list,
        daily_activity=daily_list,
        top_search_queries=top_queries,
    )


async def list_admin_users(db: AsyncSession) -> list[AdminUserSummary]:
    """List every user account along with their projects, scans, and search counts."""
    users_res = await db.execute(select(User).order_by(desc(User.created_at)))
    users = list(users_res.scalars().all())

    proj_counts_res = await db.execute(
        select(Project.owner_id, func.count(Project.id))
        .where(Project.archived_at.is_(None))
        .group_by(Project.owner_id)
    )
    proj_map = dict(proj_counts_res.all())

    scan_counts_res = await db.execute(
        select(Project.owner_id, func.count(Scan.id))
        .join(Scan, Scan.project_id == Project.id)
        .group_by(Project.owner_id)
    )
    scan_map = dict(scan_counts_res.all())

    logs_res = await db.execute(
        select(UserActivityLog).order_by(desc(UserActivityLog.created_at))
    )
    logs = list(logs_res.scalars().all())

    search_map: Counter[uuid.UUID] = Counter()
    asst_map: Counter[uuid.UUID] = Counter()
    total_map: Counter[uuid.UUID] = Counter()
    last_active_map: dict[uuid.UUID, datetime] = {}

    for log in logs:
        if log.user_id is None:
            continue
        total_map[log.user_id] += 1
        if log.action_type == "knowledge_search":
            search_map[log.user_id] += 1
        elif log.action_type == "assistant_query":
            asst_map[log.user_id] += 1
        if log.user_id not in last_active_map and log.created_at is not None:
            last_active_map[log.user_id] = log.created_at

    summaries: list[AdminUserSummary] = []
    for u in users:
        summaries.append(
            AdminUserSummary(
                id=u.id,
                email=u.email,
                display_name=u.display_name,
                role=getattr(u, "role", "user"),
                is_active=u.is_active,
                created_at=u.created_at,
                projects_count=proj_map.get(u.id, 0),
                scans_count=scan_map.get(u.id, 0),
                searches_count=search_map.get(u.id, 0),
                assistant_queries_count=asst_map.get(u.id, 0),
                total_actions=total_map.get(u.id, 0),
                last_active_at=last_active_map.get(u.id),
            )
        )
    return summaries


async def list_admin_activities(
    db: AsyncSession,
    *,
    user_id: uuid.UUID | None = None,
    action_type: str | None = None,
    search: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> AdminActivityListResponse:
    """Fetch filterable cross-user audit records for admin visibility."""
    filters = []
    if user_id is not None:
        filters.append(UserActivityLog.user_id == user_id)
    if action_type:
        filters.append(UserActivityLog.action_type == action_type)
    if search and search.strip():
        q = f"%{search.strip()}%"
        filters.append(
            (UserActivityLog.search_query.ilike(q))
            | (UserActivityLog.summary.ilike(q))
            | (UserActivityLog.user_email.ilike(q))
        )

    count_q = select(func.count(UserActivityLog.id))
    data_q = select(UserActivityLog)
    for f in filters:
        count_q = count_q.where(f)
        data_q = data_q.where(f)

    total = (await db.execute(count_q)).scalar() or 0
    rows_res = await db.execute(
        data_q.order_by(desc(UserActivityLog.created_at)).limit(limit).offset(offset)
    )
    rows = [AdminActivityItem.model_validate(r) for r in rows_res.scalars().all()]

    return AdminActivityListResponse(items=rows, total=total, limit=limit, offset=offset)


async def update_user_active_status(
    db: AsyncSession,
    *,
    admin_user: User,
    target_user_id: uuid.UUID,
    is_active: bool,
) -> AdminUserSummary:
    """Allow an administrator to suspend or reactivate another user account."""
    if admin_user.id == target_user_id:
        raise AuthorizationError("Administrators cannot deactivate their own active account.")

    res = await db.execute(select(User).where(User.id == target_user_id))
    target = res.scalar_one_or_none()
    if target is None:
        raise NotFoundError("Target user not found.")

    target.is_active = is_active
    await db.flush()
    await db.refresh(target)

    await record_activity(
        db,
        user=admin_user,
        action_type="admin_user_status_changed",
        resource_type="user",
        resource_id=str(target.id),
        summary=f"Admin {'activated' if is_active else 'suspended'} user {target.email}",
    )

    users = await list_admin_users(db)
    for u in users:
        if u.id == target.id:
            return u
    return AdminUserSummary.model_validate(target)
