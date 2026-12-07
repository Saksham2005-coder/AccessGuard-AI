"""Comprehensive tests for Feature Three: Advanced AI Remediation Verification Engine."""

import uuid
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.factory import set_cached_provider
from app.ai.mock_provider import MockLLMProvider
from app.core.errors import ConflictError
from app.core.security import get_password_hash
from app.db.models.finding import Finding
from app.db.models.project import Project
from app.db.models.remediation import Remediation
from app.db.models.scan import Scan
from app.db.models.scan_page import ScanPage
from app.db.models.user import User
from app.services.remediation_service import run_remediation_snapshot_validation
from app.services.snapshot_validator import SnapshotValidator


@pytest.fixture(autouse=True)
def _mock_llm():
    set_cached_provider(MockLLMProvider())
    yield
    set_cached_provider(None)


async def _setup_finding_and_user(
    db: AsyncSession,
    *,
    snippet: str = '<img src="/hero.jpg" class="hero">',
    rule_id: str = "image-alt",
) -> tuple[User, Finding]:
    user = User(
        email=f"val_{uuid.uuid4().hex[:6]}@example.com",
        password_hash=get_password_hash("StrongPass123!"),
        display_name="Validator User",
        is_active=True,
    )
    db.add(user)
    await db.flush()

    proj = Project(owner_id=user.id, name="Validation App", base_domain="val.example.com")
    db.add(proj)
    await db.flush()

    scan = Scan(
        project_id=proj.id,
        requested_by=user.id,
        target_url="https://val.example.com/",
        status="completed",
    )
    db.add(scan)
    await db.flush()

    page = ScanPage(
        scan_id=scan.id,
        url="https://val.example.com/",
        normalized_url="https://val.example.com/",
        audit_status="completed",
    )
    db.add(page)
    await db.flush()

    finding = Finding(
        scan_page_id=page.id,
        axe_rule_id=rule_id,
        impact="critical",
        description="Images must have alternate text",
        selector="img.hero",
        html_snippet=snippet,
        fingerprint=f"fp_{uuid.uuid4().hex}",
    )
    db.add(finding)
    await db.commit()
    return user, finding


async def test_unapproved_and_rejected_proposals_cannot_be_validated(
    async_client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    """AI suggestions require human approval; unapproved, rejected, or in-progress items return 409."""
    user, finding = await _setup_finding_and_user(db_session)
    login_res = await async_client.post(
        "/api/v1/auth/login", json={"email": user.email, "password": "StrongPass123!"}
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    # Generate proposal -> status='proposed'
    gen = await async_client.post(f"/api/v1/findings/{finding.id}/remediations", headers=headers)
    assert gen.status_code == 201
    rem_id = gen.json()["id"]
    assert gen.json()["status"] == "proposed"

    # Attempt validation directly before approval -> must fail 409 Conflict
    premature = await async_client.post(f"/api/v1/remediations/{rem_id}/validate", headers=headers)
    assert premature.status_code == 409

    # Reject proposal -> attempting validation afterwards must also fail 409
    rej = await async_client.post(
        f"/api/v1/remediations/{rem_id}/reject",
        headers=headers,
        json={"decision": "rejected", "comments": "Unsafe wording"},
    )
    assert rej.status_code == 200
    after_reject = await async_client.post(f"/api/v1/remediations/{rem_id}/validate", headers=headers)
    assert after_reject.status_code == 409


async def test_duplicate_validating_lock_prevents_concurrent_runs(
    db_session: AsyncSession,
) -> None:
    """Duplicate validation attempt while already validating raises ConflictError."""
    user, finding = await _setup_finding_and_user(db_session)
    rem = Remediation(
        finding_id=finding.id,
        status="validating",
        root_cause="Missing alt",
        recommendation="Add alt",
        patch_format="dom_operations",
        patch_payload={"patch_operations": []},
    )
    db_session.add(rem)
    await db_session.commit()

    with pytest.raises(ConflictError):
        await run_remediation_snapshot_validation(db_session, rem.id, user.id)


async def test_snapshot_validator_outcomes_passed_failed_and_inconclusive() -> None:
    """Verify PASSED, FAILED (persistence & regressions), and all INCONCLUSIVE outcome classifications."""
    validator = SnapshotValidator()

    # 1. INCONCLUSIVE: Missing evidence
    res_missing = await validator.validate_snapshot(
        snapshot_html="",
        original_rule_id="image-alt",
        patch_operations=[
            {"operation": "set_attribute", "selector": "img", "attribute": "alt", "value": "Logo"}
        ],
    )
    assert res_missing["outcome"] == "INCONCLUSIVE"
    assert res_missing["inconclusive_reason"] == "missing_evidence"
    assert res_missing["passed"] is False

    # 2. INCONCLUSIVE: Unsupported / policy-violating patch
    res_unsafe = await validator.validate_snapshot(
        snapshot_html='<img src="/a.png" class="hero">',
        original_rule_id="image-alt",
        patch_operations=[
            {"operation": "set_attribute", "selector": "img.hero", "attribute": "onclick", "value": "x()"}
        ],
    )
    assert res_unsafe["outcome"] == "INCONCLUSIVE"
    assert res_unsafe["inconclusive_reason"] == "unsupported_patch"
    assert res_unsafe["passed"] is False

    # 3. INCONCLUSIVE: Unreliable matching (selector absent AND rule did not fail in baseline fixture)
    res_unreliable = await validator.validate_snapshot(
        snapshot_html='<img src="/a.png" alt="Already valid">',
        original_rule_id="image-alt",
        patch_operations=[
            {"operation": "set_attribute", "selector": "img.nonexistent", "attribute": "alt", "value": "Fix"}
        ],
    )
    assert res_unreliable["outcome"] == "INCONCLUSIVE"
    assert res_unreliable["inconclusive_reason"] == "unreliable_matching"
    assert res_unreliable["passed"] is False

    # 4. FAILED: Patch fixes image-alt but introduces a brand-new button-name violation
    res_regression = await validator.validate_snapshot(
        snapshot_html='<img src="/a.png" class="hero"><button class="submit-btn">Save</button>',
        original_rule_id="image-alt",
        patch_operations=[
            {"operation": "set_attribute", "selector": "img.hero", "attribute": "alt", "value": "Hero"},
            {"operation": "replace_text", "selector": "button.submit-btn", "value": ""},
        ],
    )
    assert res_regression["outcome"] == "FAILED"
    assert res_regression["original_rule_resolved"] is True
    assert any(v["rule_id"] == "button-name" for v in res_regression["new_violations"])

    # 5. PASSED: Baseline violated image-alt, patch resolves it cleanly with zero regressions
    res_passed = await validator.validate_snapshot(
        snapshot_html='<img src="/a.png" class="hero">',
        original_rule_id="image-alt",
        patch_operations=[
            {"operation": "set_attribute", "selector": "img.hero", "attribute": "alt", "value": "Hero Banner"}
        ],
    )
    assert res_passed["outcome"] == "PASSED"
    assert res_passed["passed"] is True
    assert res_passed["targeted_rule_status"] == "resolved"
    assert res_passed["new_violations"] == []
    assert 'alt="Hero Banner"' in (res_passed["after_html"] or "")
    assert res_passed["environment_details"]["network_egress"] == "aborted"


async def test_validation_preserves_multi_attempt_history_and_inconclusive_on_error(
    async_client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    """Multiple validation runs append history chronologically without overwriting earlier outcomes."""
    user, finding = await _setup_finding_and_user(db_session)
    rem = Remediation(
        finding_id=finding.id,
        status="approved",
        root_cause="Image missing alt",
        recommendation="Add descriptive alt attribute",
        patch_format="dom_operations",
        patch_payload={
            "patch_operations": [
                {
                    "operation": "set_attribute",
                    "selector": "img.hero",
                    "attribute": "alt",
                    "value": "Hero illustration",
                }
            ]
        },
        before_snippet='<img src="/hero.jpg" class="hero">',
        after_snippet='<img src="/hero.jpg" class="hero" alt="Hero illustration">',
    )
    db_session.add(rem)
    await db_session.commit()

    class FailingBrowserValidator:
        async def validate_snapshot(self, **_kwargs: Any) -> dict[str, Any]:
            raise RuntimeError("Chromium process crashed")

    # Attempt 1: Technical crash -> must record INCONCLUSIVE (never PASSED)
    after_crash = await run_remediation_snapshot_validation(
        db_session, rem.id, user.id, validator=FailingBrowserValidator()
    )
    assert after_crash.status == "validation_inconclusive"
    assert len(after_crash.validation_results) == 1
    assert after_crash.validation_results[0].outcome == "INCONCLUSIVE"
    assert after_crash.validation_results[0].passed is False

    # Attempt 2: Re-validate with working real SnapshotValidator via HTTP endpoint
    login_res = await async_client.post(
        "/api/v1/auth/login", json={"email": user.email, "password": "StrongPass123!"}
    )
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    reval_res = await async_client.post(
        f"/api/v1/remediations/{rem.id}/validate", headers=headers
    )
    assert reval_res.status_code == 200
    body = reval_res.json()
    assert body["status"] == "validated"
    assert len(body["validation_results"]) == 2
    outcomes = {vr["outcome"] for vr in body["validation_results"]}
    assert outcomes == {"PASSED", "INCONCLUSIVE"}
