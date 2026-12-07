"""Integration tests for deployment-hardening fixes (rate limiter, scheduler, crawl error handling)."""

import uuid
from datetime import timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.rate_limit import SlidingWindowRateLimiter
from app.db.base import ensure_utc, utc_now
from app.db.models.domain_verification import ProjectDomainVerification
from app.db.models.project import Project
from app.db.models.regression import ScanSchedule
from app.db.models.scan import Scan
from app.db.models.user import User
from app.workers.tasks import process_due_scan_schedules


@pytest.mark.asyncio
async def test_rate_limiter_enforces_bucket_limit_in_memory() -> None:
    """Verify sliding window rate limiter blocks requests exceeding configured per-minute limit."""
    limiter = SlidingWindowRateLimiter(redis_url=":memory:")
    for _ in range(3):
        allowed, retry_after = await limiter.is_allowed("auth:127.0.0.1", limit=3, window_seconds=60)
        assert allowed is True
        assert retry_after == 0

    allowed, retry_after = await limiter.is_allowed("auth:127.0.0.1", limit=3, window_seconds=60)
    assert allowed is False
    assert retry_after >= 1


@pytest.mark.asyncio
async def test_process_due_scan_schedules_enqueues_once_and_advances_next_run(
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verify due ScanSchedule creates one scan, updates timestamps, and prevents duplicate triggers."""
    enqueued: list[str] = []
    monkeypatch.setattr(
        "app.workers.tasks.run_scan_task.delay",
        lambda scan_id: enqueued.append(scan_id),
    )

    user = User(
        email=f"sched-{uuid.uuid4().hex[:8]}@example.com",
        password_hash="hash",
        display_name="Scheduler User",
    )
    db_session.add(user)
    await db_session.flush()

    project = Project(owner_id=user.id, name="Scheduled Site", base_domain="example.com")
    db_session.add(project)
    await db_session.flush()

    verification = ProjectDomainVerification(
        project_id=project.id,
        domain="example.com",
        verification_token="tok",
        status="verified",
        verified_at=utc_now(),
        expires_at=utc_now() + timedelta(days=3),
    )
    db_session.add(verification)

    schedule = ScanSchedule(
        project_id=project.id,
        owner_id=user.id,
        cadence="daily",
        target_url="https://example.com/",
        is_active=True,
        next_run_at=utc_now() - timedelta(minutes=5),
        notify_on_regression=True,
    )
    db_session.add(schedule)
    await db_session.commit()

    # First run dispatches 1 scan
    dispatched = await process_due_scan_schedules(db=db_session)
    assert dispatched == 1
    assert len(enqueued) == 1

    await db_session.refresh(schedule)
    assert schedule.last_run_at is not None
    assert schedule.last_scan_id is not None
    assert schedule.next_run_at is not None
    assert ensure_utc(schedule.next_run_at) > utc_now()

    scan_res = await db_session.execute(select(Scan).where(Scan.id == schedule.last_scan_id))
    scan = scan_res.scalar_one()
    assert scan.config.get("schedule_id") == str(schedule.id)
    assert scan.config.get("notify_on_regression") is True

    # Immediate second run must be idempotent (0 scans dispatched)
    dispatched_again = await process_due_scan_schedules(db=db_session)
    assert dispatched_again == 0
    assert len(enqueued) == 1


@pytest.mark.asyncio
async def test_health_probes_return_expected_payload(async_client: AsyncClient) -> None:
    """Verify /health/live responds 200 OK."""
    resp = await async_client.get("/health/live")
    assert resp.status_code == 200
    assert resp.json()["status"] == "alive"
