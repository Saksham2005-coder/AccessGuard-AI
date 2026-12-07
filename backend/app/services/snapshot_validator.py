"""Isolated DOM snapshot validation service running local axe-core audits before and after patching."""

import time
from typing import Any

from app.core.logging import get_logger
from app.scanner.axe_runner import execute_axe_audit, get_axe_version
from app.scanner.browser import BrowserManager
from app.services.snapshot_service import (
    apply_dom_patch,
    compute_patch_hash,
    compute_snapshot_hash,
    sanitize_dom_snapshot,
)

logger = get_logger("snapshot_validator")

# Global singleton browser manager for isolated snapshot validation runs
_snapshot_browser_manager: BrowserManager | None = None


def get_snapshot_browser_manager() -> BrowserManager:
    """Return shared BrowserManager for headless snapshot validations."""
    global _snapshot_browser_manager
    if _snapshot_browser_manager is None:
        _snapshot_browser_manager = BrowserManager()
    return _snapshot_browser_manager


def _wrap_isolated_document(snapshot_html: str) -> str:
    """Wrap fragment HTML in minimal valid HTML5 structure when needed."""
    effective_html = snapshot_html.strip()
    if "<html" in effective_html.lower():
        return effective_html
    return (
        '<!DOCTYPE html>\n<html lang="en">\n<head>\n'
        '  <meta charset="utf-8">\n'
        "  <title>Isolated Accessibility Snapshot</title>\n"
        "</head>\n<body>\n"
        "  <main>\n"
        "    <h1>Isolated Accessibility Snapshot</h1>\n"
        f"    {effective_html}\n"
        "  </main>\n"
        "</body>\n</html>"
    )


def _inconclusive_result(
    *,
    reason_code: str,
    reason_summary: str,
    snapshot_hash: str,
    patch_hash: str,
    axe_ver: str,
    before_html: str | None = None,
    after_html: str | None = None,
    extra_details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Construct an explicit INCONCLUSIVE validation result (never misrepresented as pass)."""
    details = {
        "label": f"Snapshot validation inconclusive: {reason_summary}",
        "axe_version": axe_ver,
        "snapshot_hash": snapshot_hash,
        "patch_hash": patch_hash,
        "inconclusive_reason": reason_code,
        **(extra_details or {}),
    }
    return {
        "validation_mode": "dom_snapshot",
        "outcome": "INCONCLUSIVE",
        "inconclusive_reason": reason_code,
        "reason_summary": reason_summary,
        "targeted_rule_status": "inconclusive",
        "passed": False,
        "original_rule_resolved": False,
        "new_violations": [],
        "before_html": before_html,
        "after_html": after_html,
        "patch_version": patch_hash[:12],
        "environment_details": {
            "mode": "isolated_dom_snapshot",
            "network_egress": "aborted",
            "axe_version": axe_ver,
            "scope_notice": (
                "Evaluated within an isolated offline DOM snapshot; does not certify production site accessibility."
            ),
        },
        "details": details,
    }


class SnapshotValidator:
    """Orchestrates isolated before/after DOM snapshot audits, patch safety checks, and outcome classification."""

    def __init__(self, browser_manager: BrowserManager | None = None) -> None:
        self.browser_manager = browser_manager or get_snapshot_browser_manager()

    async def validate_snapshot(
        self,
        snapshot_html: str,
        original_rule_id: str,
        patch_operations: list[dict[str, Any]],
        finding_id: str | None = None,
    ) -> dict[str, Any]:
        """Validate an approved accessibility patch against an isolated before/after DOM snapshot.

        Outcomes:
        - PASSED: Targeted violation was verified present (or target matched), resolved after patch,
                  and zero new violations were introduced in tested scope.
        - FAILED: Targeted violation still reproduces, or new accessibility violations were introduced.
        - INCONCLUSIVE: Validation could not reliably establish outcome (missing snapshot, unsupported patch,
                        unreliable target matching, or browser execution error).
        """
        start_time = time.monotonic()
        axe_ver = get_axe_version()
        patch_hash = compute_patch_hash(patch_operations or [])

        if not snapshot_html or not snapshot_html.strip():
            return _inconclusive_result(
                reason_code="missing_evidence",
                reason_summary="No HTML snapshot or element evidence was available to reconstruct the isolated fixture.",
                snapshot_hash=compute_snapshot_hash(""),
                patch_hash=patch_hash,
                axe_ver=axe_ver,
            )

        snapshot_hash = compute_snapshot_hash(snapshot_html)

        if not patch_operations:
            return _inconclusive_result(
                reason_code="unsupported_patch",
                reason_summary="Remediation proposal contains no structured DOM patch operations to verify automatically.",
                snapshot_hash=snapshot_hash,
                patch_hash=patch_hash,
                axe_ver=axe_ver,
                before_html=snapshot_html,
            )

        # 1. Sanitize DOM snapshot to purge remote scripts and trackers
        wrapped_before = _wrap_isolated_document(snapshot_html)
        sanitized_before = sanitize_dom_snapshot(wrapped_before)

        # 2. Apply strictly allowlisted DOM operations
        try:
            patched_html, applied_logs = apply_dom_patch(sanitized_before, patch_operations)
        except Exception as patch_err:
            logger.warning(
                "DOM patch application failed safety policy",
                error=str(patch_err),
                finding_id=finding_id,
            )
            return _inconclusive_result(
                reason_code="unsupported_patch",
                reason_summary=f"Patch operations violated safe allowlist or failed syntax parsing: {patch_err}",
                snapshot_hash=snapshot_hash,
                patch_hash=patch_hash,
                axe_ver=axe_ver,
                before_html=sanitized_before,
                extra_details={"error": str(patch_err), "policy_violation": True},
            )

        applied_count = sum(1 for log in applied_logs if log.get("status") == "applied")

        # 3. Launch isolated Playwright context with external network aborted
        try:
            browser = await self.browser_manager.get_browser()
            context = await browser.new_context(
                bypass_csp=False,
                java_script_enabled=True,
            )
            page = await context.new_page()
        except Exception as browser_err:
            logger.error("Isolated browser launch failed during validation", error=str(browser_err))
            return _inconclusive_result(
                reason_code="browser_error",
                reason_summary=f"Headless browser environment failed to start cleanly: {browser_err}",
                snapshot_hash=snapshot_hash,
                patch_hash=patch_hash,
                axe_ver=axe_ver,
                before_html=sanitized_before,
                after_html=patched_html,
                extra_details={"error": str(browser_err)},
            )

        try:
            await page.route("**/*", lambda route: route.abort())

            # 4A. Baseline audit on BEFORE snapshot
            await page.set_content(sanitized_before, wait_until="domcontentloaded")
            before_audit = await execute_axe_audit(page)
            before_violations = before_audit.violations
            before_rule_failing = any(v.rule_id == original_rule_id for v in before_violations)
            before_other_rules = {
                v.rule_id: len(v.nodes)
                for v in before_violations
                if v.rule_id != original_rule_id
            }

            # 4B. Re-audit on patched AFTER snapshot
            await page.set_content(patched_html, wait_until="domcontentloaded")
            after_audit = await execute_axe_audit(page)
            after_violations = after_audit.violations

            original_rule_still_failing = any(
                v.rule_id == original_rule_id for v in after_violations
            )

            # Determine newly introduced or worsened non-target violations compared to baseline
            new_violations: list[dict[str, Any]] = []
            for v in after_violations:
                if v.rule_id == original_rule_id:
                    continue
                prior_node_count = before_other_rules.get(v.rule_id, 0)
                if len(v.nodes) > prior_node_count or prior_node_count == 0:
                    new_violations.append(
                        {
                            "rule_id": v.rule_id,
                            "impact": v.impact,
                            "description": v.description,
                            "primary_selector": v.primary_selector,
                            "nodes_count": len(v.nodes),
                        }
                    )

            duration_ms = int((time.monotonic() - start_time) * 1000)

            # 5. Outcome Classification: PASSED vs FAILED vs INCONCLUSIVE
            # Guard against false positives: if selector matched nothing AND original violation wasn't reproduced before patching,
            # or if nothing changed at all without confirming failure baseline, return INCONCLUSIVE.
            if original_rule_still_failing:
                outcome = "FAILED"
                passed = False
                original_rule_resolved = False
                targeted_status = "persists"
                inconclusive_reason = None
                reason_summary = (
                    f"Targeted rule '{original_rule_id}' still reproduces after applying the approved patch."
                )
                label = (
                    "Snapshot validation failed: Targeted rule not resolved or new accessibility violations introduced."
                )
            elif len(new_violations) > 0:
                outcome = "FAILED"
                passed = False
                original_rule_resolved = True
                targeted_status = "resolved"
                inconclusive_reason = None
                reason_summary = (
                    f"Targeted rule '{original_rule_id}' cleared, but {len(new_violations)} regression violation(s) remain or appeared."
                )
                label = (
                    "Snapshot validation failed: Rule resolved, but new or remaining accessibility violations were detected."
                )
            elif applied_count == 0:
                return _inconclusive_result(
                    reason_code="unreliable_matching",
                    reason_summary=(
                        "Patch selectors matched zero elements in the reconstructed fixture; cannot reliably claim the violation was fixed."
                    ),
                    snapshot_hash=snapshot_hash,
                    patch_hash=patch_hash,
                    axe_ver=axe_ver,
                    before_html=sanitized_before,
                    after_html=patched_html,
                    extra_details={
                        "applied_operations_count": len(applied_logs),
                        "applied_count": applied_count,
                        "before_rule_reproduced": before_rule_failing,
                        "duration_ms": duration_ms,
                    },
                )
            elif not before_rule_failing:
                return _inconclusive_result(
                    reason_code="unreliable_matching",
                    reason_summary=(
                        f"Baseline rule '{original_rule_id}' could not be reproduced inside the isolated fixture before patching; result is inconclusive."
                    ),
                    snapshot_hash=snapshot_hash,
                    patch_hash=patch_hash,
                    axe_ver=axe_ver,
                    before_html=sanitized_before,
                    after_html=patched_html,
                    extra_details={
                        "applied_operations_count": len(applied_logs),
                        "applied_count": applied_count,
                        "before_rule_reproduced": False,
                        "duration_ms": duration_ms,
                    },
                )
            else:
                outcome = "PASSED"
                passed = True
                original_rule_resolved = True
                targeted_status = "resolved"
                inconclusive_reason = None
                reason_summary = (
                    f"Targeted rule '{original_rule_id}' reproduced before patching, was resolved after applying {applied_count} allowlisted patch operation(s), and introduced zero new violations."
                )
                label = (
                    "Snapshot validation passed: Applicable automated rule resolved in isolated snapshot without introducing new violations."
                )

            env_details = {
                "mode": "isolated_dom_snapshot",
                "network_egress": "aborted",
                "axe_version": axe_ver,
                "duration_ms": duration_ms,
                "scope_notice": (
                    "Evaluated within an isolated offline DOM snapshot; does not certify production site accessibility."
                ),
            }

            logger.info(
                "Completed before/after snapshot validation",
                outcome=outcome,
                passed=passed,
                original_rule_resolved=original_rule_resolved,
                new_violations_count=len(new_violations),
                duration_ms=duration_ms,
            )

            return {
                "validation_mode": "dom_snapshot",
                "outcome": outcome,
                "inconclusive_reason": inconclusive_reason,
                "reason_summary": reason_summary,
                "targeted_rule_status": targeted_status,
                "passed": passed,
                "original_rule_resolved": original_rule_resolved,
                "new_violations": new_violations,
                "before_html": sanitized_before,
                "after_html": patched_html,
                "patch_version": patch_hash[:12],
                "environment_details": env_details,
                "details": {
                    "label": label,
                    "axe_version": axe_ver,
                    "snapshot_hash": snapshot_hash,
                    "patch_hash": patch_hash,
                    "duration_ms": duration_ms,
                    "applied_operations_count": len(applied_logs),
                    "applied_count": applied_count,
                    "applied_operations": applied_logs,
                    "before_rule_reproduced": before_rule_failing,
                    "before_violations": [
                        {
                            "rule_id": v.rule_id,
                            "impact": v.impact,
                            "description": v.description,
                            "primary_selector": v.primary_selector,
                            "nodes_count": len(v.nodes),
                        }
                        for v in before_violations
                    ],
                    "after_violations": [
                        {
                            "rule_id": v.rule_id,
                            "impact": v.impact,
                            "description": v.description,
                            "primary_selector": v.primary_selector,
                            "nodes_count": len(v.nodes),
                        }
                        for v in after_violations
                    ],
                    "passes_count": after_audit.passes_count,
                    "incomplete_count": len(after_audit.incomplete),
                },
            }
        except Exception as exc:
            logger.error("Unexpected browser execution failure in snapshot validation", error=str(exc))
            return _inconclusive_result(
                reason_code="browser_error",
                reason_summary=f"Browser execution error interrupted snapshot re-audit: {exc}",
                snapshot_hash=snapshot_hash,
                patch_hash=patch_hash,
                axe_ver=axe_ver,
                before_html=sanitized_before,
                after_html=patched_html,
                extra_details={"error": str(exc)},
            )
        finally:
            await page.close()
            await context.close()
