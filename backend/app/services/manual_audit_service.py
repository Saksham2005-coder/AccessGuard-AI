"""Service implementing Guided Manual Accessibility Audit checklists, incomplete linking, and immutable review history."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.errors import NotFoundError, ValidationError
from app.db.models.finding import Finding
from app.db.models.knowledge import KnowledgeChunk
from app.db.models.manual_audit import (
    ManualAuditEvidence,
    ManualAuditItem,
    ManualAuditRevision,
)
from app.db.models.project import Project
from app.db.models.scan import Scan
from app.db.models.scan_page import ScanPage
from app.db.models.user import User
from app.schemas.manual_audit import (
    CategoryCompletionSummary,
    LinkedIncompleteFindingSummary,
    ManualAuditChecklistResponse,
    ManualAuditEvidenceResponse,
    ManualAuditItemResponse,
    ManualAuditReviewSubmitRequest,
    ManualAuditRevisionResponse,
    ManualWcagGuidanceItem,
)
from app.services.storage_service import resolve_artifact_path, save_manual_evidence_file

MAX_EVIDENCE_BYTES = 5 * 1024 * 1024  # 5 MB strict ceiling
ALLOWED_EVIDENCE_TYPES: dict[str, set[str]] = {
    ".png": {"image/png"},
    ".jpg": {"image/jpeg"},
    ".jpeg": {"image/jpeg"},
    ".webp": {"image/webp"},
    ".txt": {"text/plain"},
    ".json": {"application/json", "text/plain"},
}


@dataclass(frozen=True)
class ChecklistTemplate:
    check_key: str
    category: str
    wcag_criterion: str
    wcag_title: str
    title: str
    description: str
    instructions: str
    rule_hints: tuple[str, ...] = ()


CATEGORY_LABELS: dict[str, str] = {
    "keyboard": "Keyboard Accessibility",
    "screen_reader": "Screen-Reader Review Guidance",
    "content_context": "Content & Context Review",
}

GUIDED_CHECKLIST_TEMPLATES: tuple[ChecklistTemplate, ...] = (
    # Keyboard Accessibility (8 items)
    ChecklistTemplate(
        check_key="kb_all_controls_reachable",
        category="keyboard",
        wcag_criterion="2.1.1",
        wcag_title="Keyboard (Level A)",
        title="All interactive controls reachable via keyboard",
        description="Verify buttons, links, form controls, custom widgets, and toggles operate without mouse interaction.",
        instructions="Press Tab across the primary user flows and activate each interactive element with Enter or Space.",
        rule_hints=("scrollable-region-focusable", "nested-interactive", "button-name"),
    ),
    ChecklistTemplate(
        check_key="kb_meaningful_tab_order",
        category="keyboard",
        wcag_criterion="2.4.3",
        wcag_title="Focus Order (Level A)",
        title="Tab navigation follows a meaningful sequence",
        description="Confirm sequential focus moves in a logical reading order matching visual layout.",
        instructions="Step forward with Tab from top to bottom and note any unexpected jumps, positive tabindex side effects, or off-screen detours.",
        rule_hints=("tabindex", "focus-order-semantics"),
    ),
    ChecklistTemplate(
        check_key="kb_shift_tab_reverse",
        category="keyboard",
        wcag_criterion="2.1.1",
        wcag_title="Keyboard (Level A)",
        title="Shift+Tab navigates backwards cleanly",
        description="Confirm reverse navigation returns cleanly through every previously visited interactive element.",
        instructions="Press Shift+Tab repeatedly after reaching the page footer to ensure focus reverses without getting stuck.",
    ),
    ChecklistTemplate(
        check_key="kb_focus_visible",
        category="keyboard",
        wcag_criterion="2.4.7",
        wcag_title="Focus Visible (Level AA)",
        title="Keyboard focus indicator is clearly visible",
        description="Ensure active focus outlines are visible with clear contrast on all links, buttons, and inputs.",
        instructions="Observe every control while tabbing; confirm focus rings are not suppressed by outline: none without replacement.",
        rule_hints=("focus-visible",),
    ),
    ChecklistTemplate(
        check_key="kb_no_focus_traps",
        category="keyboard",
        wcag_criterion="2.1.2",
        wcag_title="No Keyboard Trap (Level A)",
        title="No keyboard traps lock focus inside a component",
        description="Verify focus can always move out of embedded widgets, carousels, editors, and menus using standard keys.",
        instructions="Enter every widget or menu with Tab/Arrow keys and confirm you can exit cleanly back to the page flow.",
    ),
    ChecklistTemplate(
        check_key="kb_escape_closes_overlays",
        category="keyboard",
        wcag_criterion="2.1.2",
        wcag_title="No Keyboard Trap (Level A)",
        title="Dialogs and menus dismiss cleanly with Escape",
        description="Check modal dialogs, dropdown menus, and popovers close cleanly on pressing Escape.",
        instructions="Open modal dialogs and menus using Enter/Space, press Escape, and confirm immediate closure.",
    ),
    ChecklistTemplate(
        check_key="kb_dialog_focus_return",
        category="keyboard",
        wcag_criterion="2.4.3",
        wcag_title="Focus Order (Level A)",
        title="Dialog opening moves focus in and restores trigger focus on close",
        description="Ensure opening a modal moves focus into the dialog and closing returns focus to the triggering button.",
        instructions="Activate a modal trigger with Enter, tab inside the dialog, close it with Escape, and observe focus location.",
    ),
    ChecklistTemplate(
        check_key="kb_skip_link_bypass",
        category="keyboard",
        wcag_criterion="2.4.1",
        wcag_title="Bypass Blocks (Level A)",
        title="Skip link allows bypassing repeated navigation blocks",
        description="Confirm a visible-on-focus skip link moves keyboard focus directly to the main content region.",
        instructions="Press Tab once from page load; verify a 'Skip to main content' control appears and moves focus past navigation.",
        rule_hints=("bypass", "skip-link"),
    ),
    # Screen-Reader Review Guidance (7 items)
    ChecklistTemplate(
        check_key="sr_title_and_lang",
        category="screen_reader",
        wcag_criterion="2.4.2",
        wcag_title="Page Titled & Language (Level A)",
        title="Page title is descriptive and document language is accurate",
        description="Verify the browser tab title describes page purpose and <html lang> matches primary page language.",
        instructions="Inspect document title announcement and confirm screen reader pronunciation matches the content language.",
        rule_hints=("document-title", "html-has-lang", "valid-lang"),
    ),
    ChecklistTemplate(
        check_key="sr_heading_hierarchy",
        category="screen_reader",
        wcag_criterion="1.3.1",
        wcag_title="Info and Relationships (Level A)",
        title="Heading hierarchy follows logical outline levels",
        description="Confirm headings represent visual sections cleanly without skipped or misleading heading levels.",
        instructions="Review screen reader headings list (H1-H6) to verify one clear topic progression matching visual hierarchy.",
        rule_hints=("heading-order", "page-has-heading-one", "empty-heading"),
    ),
    ChecklistTemplate(
        check_key="sr_landmark_structure",
        category="screen_reader",
        wcag_criterion="1.3.1",
        wcag_title="Info and Relationships (Level A)",
        title="Landmark regions expose header, nav, main, and footer structure",
        description="Ensure landmarks allow screen reader users to jump cleanly between major page sections.",
        instructions="Open landmarks navigation in NVDA/VoiceOver and confirm unique names where multiple nav regions exist.",
        rule_hints=("landmark-one-main", "region", "landmark-unique"),
    ),
    ChecklistTemplate(
        check_key="sr_control_accessible_names",
        category="screen_reader",
        wcag_criterion="4.1.2",
        wcag_title="Name, Role, Value (Level A)",
        title="All important interactive controls expose meaningful accessible names",
        description="Confirm icon buttons, toggles, and links announce clear action labels instead of unlabelled glyphs.",
        instructions="Navigate interactive controls with a screen reader and confirm each announces both role and unambiguous purpose.",
        rule_hints=("button-name", "link-name", "aria-allowed-attr"),
    ),
    ChecklistTemplate(
        check_key="sr_form_labels_errors",
        category="screen_reader",
        wcag_criterion="3.3.1",
        wcag_title="Error Identification & Labels (Level A)",
        title="Form inputs are labeled and validation errors are announced",
        description="Verify form controls bind explicit labels and programmatically associate error messages.",
        instructions="Submit invalid form inputs and confirm screen reader announces specific field error guidance automatically.",
        rule_hints=("label", "aria-required-attr"),
    ),
    ChecklistTemplate(
        check_key="sr_dynamic_status_messages",
        category="screen_reader",
        wcag_criterion="4.1.3",
        wcag_title="Status Messages (Level AA)",
        title="Dynamic status updates and notifications are announced cleanly",
        description="Confirm toast notifications, search result counts, and progress states use aria-live or status roles.",
        instructions="Trigger asynchronous form saves, filter changes, or scan progress updates and listen for polite announcements.",
        rule_hints=("aria-live",),
    ),
    ChecklistTemplate(
        check_key="sr_dialog_names_and_focus",
        category="screen_reader",
        wcag_criterion="4.1.2",
        wcag_title="Name, Role, Value (Level A)",
        title="Dialogs announce role, accessible title, and contain virtual cursor",
        description="Confirm modal overlays use role='dialog', aria-modal='true', aria-labelledby, and constrain background reading.",
        instructions="Open a dialog with screen reader active and verify dialog title and isolated background behavior.",
    ),
    # Content & Context Review (5 items)
    ChecklistTemplate(
        check_key="cc_meaningful_alt_text",
        category="content_context",
        wcag_criterion="1.1.1",
        wcag_title="Non-text Content (Level A)",
        title="Informative images have meaningful alternative text; decorative images are hidden",
        description="Human judgment is required to verify alt text conveys equivalent intent rather than filenames or filler words.",
        instructions="Compare rendered images against alt text values; verify decorative assets use empty alt='' cleanly.",
        rule_hints=("image-alt", "image-redundant-alt"),
    ),
    ChecklistTemplate(
        check_key="cc_understandable_instructions",
        category="content_context",
        wcag_criterion="3.3.2",
        wcag_title="Labels or Instructions (Level A)",
        title="User instructions, required fields, and input formats are understandable",
        description="Verify instructions do not rely solely on visual shape, position, or ambiguous formatting hints.",
        instructions="Read task prompts and form instructions to confirm date/password/format constraints are stated clearly upfront.",
    ),
    ChecklistTemplate(
        check_key="cc_clear_link_purpose",
        category="content_context",
        wcag_criterion="2.4.4",
        wcag_title="Link Purpose (In Context) (Level A)",
        title="Link text clearly explains destination or action in context",
        description="Ensure links do not rely on vague labels like 'Click here' or 'Read more' without context.",
        instructions="Inspect link list out of context and confirm destination or action remains unambiguous.",
        rule_hints=("link-in-text-block", "link-name"),
    ),
    ChecklistTemplate(
        check_key="cc_not_color_only",
        category="content_context",
        wcag_criterion="1.4.1",
        wcag_title="Use of Color (Level A)",
        title="Critical information and statuses do not rely on color alone",
        description="Confirm required fields, chart categories, validation errors, and links combine text, icons, or patterns with color.",
        instructions="Inspect error states, charts, and links in grayscale; verify meaning stays unambiguous without color.",
        rule_hints=("color-contrast", "link-in-text-block"),
    ),
    ChecklistTemplate(
        check_key="cc_visual_info_text_alt",
        category="content_context",
        wcag_criterion="1.1.1",
        wcag_title="Non-text Content (Level A)",
        title="Charts, diagrams, and visual content have accurate text summaries",
        description="Verify complex visual graphics, SVG charts, and status badges provide accessible labels or data summaries.",
        instructions="Check charts and visual diagrams for adjacent summary tables, data labels, or aria-label descriptions.",
        rule_hints=("svg-img-alt",),
    ),
)

TEMPLATE_BY_KEY: dict[str, ChecklistTemplate] = {t.check_key: t for t in GUIDED_CHECKLIST_TEMPLATES}


async def _verify_project_owner(
    db: AsyncSession,
    project_id: uuid.UUID,
    user_id: uuid.UUID,
) -> Project:
    stmt = select(Project).where(
        Project.id == project_id,
        Project.owner_id == user_id,
        Project.archived_at.is_(None),
    )
    res = await db.execute(stmt)
    project = res.scalar_one_or_none()
    if not project:
        raise NotFoundError("Project not found or unauthorized.")
    return project


async def _ensure_project_checklist(
    db: AsyncSession,
    project_id: uuid.UUID,
    scan_id: uuid.UUID | None = None,
) -> list[ManualAuditItem]:
    """Ensure curated guided manual audit items exist for the project without overwriting completed reviews."""
    existing_res = await db.execute(
        select(ManualAuditItem)
        .options(
            selectinload(ManualAuditItem.revisions),
            selectinload(ManualAuditItem.evidence_files),
        )
        .where(ManualAuditItem.project_id == project_id)
        .order_by(ManualAuditItem.created_at.asc())
    )
    existing = list(existing_res.scalars().all())
    existing_keys = {item.check_key for item in existing}

    created_any = False
    for tmpl in GUIDED_CHECKLIST_TEMPLATES:
        if tmpl.check_key in existing_keys:
            continue
        item = ManualAuditItem(
            project_id=project_id,
            scan_id=scan_id,
            check_key=tmpl.check_key,
            category=tmpl.category,
            wcag_criterion=tmpl.wcag_criterion,
            wcag_title=tmpl.wcag_title,
            title=tmpl.title,
            description=tmpl.description,
            instructions=tmpl.instructions,
            status="not_started",
            evidence_references=[],
        )
        db.add(item)
        created_any = True

    if created_any:
        await db.flush()
        existing_res = await db.execute(
            select(ManualAuditItem)
            .options(
                selectinload(ManualAuditItem.revisions),
                selectinload(ManualAuditItem.evidence_files),
            )
            .where(ManualAuditItem.project_id == project_id)
            .order_by(ManualAuditItem.created_at.asc())
        )
        existing = list(existing_res.scalars().all())

    return existing


def _map_incomplete_findings_to_items(
    incomplete_findings: list[Finding],
    items: list[ManualAuditItem],
) -> dict[uuid.UUID, list[LinkedIncompleteFindingSummary]]:
    """Map automated axe incomplete checks to related manual checklist items without ever auto-passing."""
    mapping: dict[uuid.UUID, list[LinkedIncompleteFindingSummary]] = {i.id: [] for i in items}
    for f in incomplete_findings:
        rule_l = f.axe_rule_id.lower()
        matched_any = False
        for item in items:
            tmpl = TEMPLATE_BY_KEY.get(item.check_key)
            if not tmpl:
                continue
            if any(hint in rule_l for hint in tmpl.rule_hints):
                mapping[item.id].append(
                    LinkedIncompleteFindingSummary(
                        finding_id=f.id,
                        axe_rule_id=f.axe_rule_id,
                        description=f.description,
                        selector=f.selector,
                        impact=f.impact,
                        is_incomplete=True,
                    )
                )
                matched_any = True
        if not matched_any and items:
            # Attach fallback context prompt under color/content human review item if rule is custom/unmapped
            fallback_item = next(
                (i for i in items if i.check_key == "cc_not_color_only"),
                items[0],
            )
            mapping[fallback_item.id].append(
                LinkedIncompleteFindingSummary(
                    finding_id=f.id,
                    axe_rule_id=f.axe_rule_id,
                    description=f.description,
                    selector=f.selector,
                    impact=f.impact,
                    is_incomplete=True,
                )
            )
    return mapping


async def _load_wcag_guidance_map(
    db: AsyncSession, criteria: set[str]
) -> dict[str, list[ManualWcagGuidanceItem]]:
    """Fetch official WCAG citations grounded in KnowledgeChunk rows."""
    guidance_map: dict[str, list[ManualWcagGuidanceItem]] = {}
    if not criteria:
        return guidance_map

    res = await db.execute(
        select(KnowledgeChunk)
        .options(selectinload(KnowledgeChunk.source))
        .where(KnowledgeChunk.criterion_id.in_(list(criteria)))
        .limit(40)
    )
    seen: set[tuple[str | None, str | None]] = set()
    for chunk in res.scalars().all():
        cid = chunk.criterion_id
        if not cid:
            continue
        key = (cid, chunk.section_title)
        if key in seen:
            continue
        seen.add(key)
        guidance_map.setdefault(cid, []).append(
            ManualWcagGuidanceItem(
                criterion_id=cid,
                title=chunk.section_title or f"WCAG {cid}",
                source_title=(
                    chunk.source.title if chunk.source else "W3C WCAG 2.2 Recommendation"
                ),
                source_url=chunk.source_url,
                excerpt=chunk.content[:320] + ("..." if len(chunk.content) > 320 else ""),
            )
        )
    return guidance_map


def _build_item_response(
    item: ManualAuditItem,
    linked_map: dict[uuid.UUID, list[LinkedIncompleteFindingSummary]],
    guidance_map: dict[str, list[ManualWcagGuidanceItem]],
) -> ManualAuditItemResponse:
    evidence_dtos = [
        ManualAuditEvidenceResponse(
            id=ev.id,
            audit_item_id=ev.audit_item_id,
            uploaded_by=ev.uploaded_by,
            filename=ev.filename,
            content_type=ev.content_type,
            byte_size=ev.byte_size,
            download_url=f"/api/v1/manual-audit/evidence/{ev.id}",
            created_at=ev.created_at,
        )
        for ev in (item.evidence_files or [])
    ]
    return ManualAuditItemResponse(
        id=item.id,
        project_id=item.project_id,
        scan_id=item.scan_id,
        linked_finding_id=item.linked_finding_id,
        check_key=item.check_key,
        category=item.category,
        wcag_criterion=item.wcag_criterion,
        wcag_title=item.wcag_title,
        title=item.title,
        description=item.description,
        instructions=item.instructions,
        status=item.status,
        reviewer_notes=item.reviewer_notes,
        evidence_references=list(item.evidence_references or []),
        reviewer_id=item.reviewer_id,
        reviewer_email=item.reviewer_email,
        last_reviewed_at=item.last_reviewed_at,
        created_at=item.created_at,
        updated_at=item.updated_at,
        revisions=[ManualAuditRevisionResponse.model_validate(r) for r in (item.revisions or [])],
        evidence_files=evidence_dtos,
        linked_incomplete_findings=linked_map.get(item.id, []),
        wcag_guidance=guidance_map.get(item.wcag_criterion, []),
    )


async def get_project_manual_checklist(
    db: AsyncSession,
    *,
    project_id: uuid.UUID,
    user_id: uuid.UUID,
    scan_id: uuid.UUID | None = None,
    category: str | None = None,
    status_filter: str | None = None,
) -> ManualAuditChecklistResponse:
    """Load persisted guided manual checklist items, category completion counts, and linked incomplete findings."""
    await _verify_project_owner(db, project_id, user_id)

    if scan_id is not None:
        s_res = await db.execute(
            select(Scan).where(Scan.id == scan_id, Scan.project_id == project_id)
        )
        if not s_res.scalar_one_or_none():
            raise NotFoundError("Associated scan not found for this project.")

    items = await _ensure_project_checklist(db, project_id=project_id, scan_id=scan_id)

    # Fetch automated incomplete findings for this project / scan (kept completely separate from manual status)
    f_stmt = (
        select(Finding)
        .join(ScanPage, Finding.scan_page_id == ScanPage.id)
        .join(Scan, ScanPage.scan_id == Scan.id)
        .where(Scan.project_id == project_id, Finding.is_incomplete.is_(True))
    )
    if scan_id is not None:
        f_stmt = f_stmt.where(Scan.id == scan_id)
    f_res = await db.execute(f_stmt.limit(40))
    incomplete_findings = list(f_res.scalars().all())

    linked_map = _map_incomplete_findings_to_items(incomplete_findings, items)
    # Mark unreviewed ('not_started') items that have linked automated incomplete checks as 'needs_review'
    # NEVER auto-mark as 'passed'.
    updated_needs_review = False
    for item in items:
        linked = linked_map.get(item.id, [])
        if linked and item.status == "not_started":
            item.status = "needs_review"
            if item.linked_finding_id is None:
                item.linked_finding_id = linked[0].finding_id
            updated_needs_review = True
    if updated_needs_review:
        await db.flush()

    criteria = {item.wcag_criterion for item in items}
    guidance_map = await _load_wcag_guidance_map(db, criteria)

    # Compute exact category completion counts from ALL project items before filtering
    category_summaries: list[CategoryCompletionSummary] = []
    for cat_key, cat_label in CATEGORY_LABELS.items():
        cat_items = [i for i in items if i.category == cat_key]
        not_started = sum(1 for i in cat_items if i.status == "not_started")
        needs_review = sum(1 for i in cat_items if i.status == "needs_review")
        passed = sum(1 for i in cat_items if i.status == "passed")
        failed = sum(1 for i in cat_items if i.status == "failed")
        not_applicable = sum(1 for i in cat_items if i.status == "not_applicable")
        category_summaries.append(
            CategoryCompletionSummary(
                category=cat_key,
                label=cat_label,
                total=len(cat_items),
                not_started=not_started,
                needs_review=needs_review,
                passed=passed,
                failed=failed,
                not_applicable=not_applicable,
                reviewed_count=passed + failed + not_applicable,
            )
        )

    filtered = items
    if category:
        filtered = [i for i in filtered if i.category == category]
    if status_filter:
        if status_filter == "incomplete_or_failed":
            filtered = [i for i in filtered if i.status in ("not_started", "needs_review", "failed")]
        else:
            filtered = [i for i in filtered if i.status == status_filter]

    item_responses = [_build_item_response(i, linked_map, guidance_map) for i in filtered]

    return ManualAuditChecklistResponse(
        project_id=project_id,
        scan_id=scan_id,
        items=item_responses,
        category_summaries=category_summaries,
        automated_incomplete_count=len(incomplete_findings),
    )


async def submit_manual_review_decision(
    db: AsyncSession,
    *,
    project_id: uuid.UUID,
    item_id: uuid.UUID,
    reviewer: User,
    req: ManualAuditReviewSubmitRequest,
) -> ManualAuditItemResponse:
    """Persist human review decision and append immutable audit revision without erasing prior history."""
    await _verify_project_owner(db, project_id, reviewer.id)

    res = await db.execute(
        select(ManualAuditItem)
        .options(
            selectinload(ManualAuditItem.revisions),
            selectinload(ManualAuditItem.evidence_files),
        )
        .where(ManualAuditItem.id == item_id, ManualAuditItem.project_id == project_id)
    )
    item = res.scalar_one_or_none()
    if not item:
        raise NotFoundError("Manual audit checklist item not found.")

    if req.scan_id is not None:
        s_res = await db.execute(
            select(Scan).where(Scan.id == req.scan_id, Scan.project_id == project_id)
        )
        if not s_res.scalar_one_or_none():
            raise NotFoundError("Scan not found for this project.")

    previous_status = item.status
    now = datetime.now(UTC)

    revision = ManualAuditRevision(
        audit_item_id=item.id,
        scan_id=req.scan_id or item.scan_id,
        reviewer_id=reviewer.id,
        reviewer_email=reviewer.email,
        previous_status=previous_status,
        new_status=req.status,
        notes=req.notes.strip() if req.notes else None,
        evidence_references=req.evidence_references,
    )
    db.add(revision)

    item.status = req.status
    item.reviewer_notes = req.notes.strip() if req.notes else None
    item.evidence_references = req.evidence_references
    item.reviewer_id = reviewer.id
    item.reviewer_email = reviewer.email
    item.last_reviewed_at = now
    if req.scan_id is not None:
        item.scan_id = req.scan_id

    await db.flush()
    await db.refresh(item, ["revisions", "evidence_files"])

    guidance_map = await _load_wcag_guidance_map(db, {item.wcag_criterion})
    return _build_item_response(item, {item.id: []}, guidance_map)


async def upload_manual_audit_evidence(
    db: AsyncSession,
    *,
    project_id: uuid.UUID,
    item_id: uuid.UUID,
    uploader: User,
    filename: str,
    content_type: str,
    file_bytes: bytes,
) -> ManualAuditEvidenceResponse:
    """Validate file type/size and persist access-controlled manual audit evidence artifact."""
    await _verify_project_owner(db, project_id, uploader.id)

    res = await db.execute(
        select(ManualAuditItem).where(
            ManualAuditItem.id == item_id,
            ManualAuditItem.project_id == project_id,
        )
    )
    item = res.scalar_one_or_none()
    if not item:
        raise NotFoundError("Manual audit checklist item not found.")

    clean_name = Path(filename or "evidence.txt").name[:180]
    ext = Path(clean_name).suffix.lower()
    allowed_mimes = ALLOWED_EVIDENCE_TYPES.get(ext)
    normalized_ct = (content_type or "application/octet-stream").split(";")[0].strip().lower()

    if not allowed_mimes or normalized_ct not in allowed_mimes:
        raise ValidationError(
            f"Unsupported evidence file type '{ext or 'unknown'}' ({normalized_ct}). "
            "Allowed types: PNG, JPEG, WEBP, TXT, JSON."
        )

    if len(file_bytes) == 0:
        raise ValidationError("Uploaded evidence file is empty.")
    if len(file_bytes) > MAX_EVIDENCE_BYTES:
        raise ValidationError("Evidence file exceeds maximum allowed size of 5 MB.")

    evidence_id = uuid.uuid4()
    storage_key = save_manual_evidence_file(
        project_id=project_id,
        item_id=item.id,
        evidence_id=evidence_id,
        extension=ext,
        file_bytes=file_bytes,
    )

    ev = ManualAuditEvidence(
        id=evidence_id,
        audit_item_id=item.id,
        uploaded_by=uploader.id,
        filename=clean_name,
        content_type=normalized_ct,
        byte_size=len(file_bytes),
        storage_key=storage_key,
    )
    db.add(ev)
    await db.flush()
    await db.refresh(ev)

    return ManualAuditEvidenceResponse(
        id=ev.id,
        audit_item_id=ev.audit_item_id,
        uploaded_by=ev.uploaded_by,
        filename=ev.filename,
        content_type=ev.content_type,
        byte_size=ev.byte_size,
        download_url=f"/api/v1/manual-audit/evidence/{ev.id}",
        created_at=ev.created_at,
    )


async def get_manual_audit_evidence_artifact(
    db: AsyncSession,
    *,
    evidence_id: uuid.UUID,
    user_id: uuid.UUID,
) -> tuple[Path, str, str]:
    """Verify tenant ownership and resolve safe storage path for a manual evidence upload."""
    stmt = (
        select(ManualAuditEvidence)
        .join(ManualAuditItem, ManualAuditEvidence.audit_item_id == ManualAuditItem.id)
        .join(Project, ManualAuditItem.project_id == Project.id)
        .where(ManualAuditEvidence.id == evidence_id, Project.owner_id == user_id)
    )
    res = await db.execute(stmt)
    ev = res.scalar_one_or_none()
    if not ev:
        raise NotFoundError("Manual audit evidence artifact not found or unauthorized.")

    resolved = resolve_artifact_path(ev.storage_key)
    if not resolved:
        raise NotFoundError("Evidence artifact file is no longer available in storage.")

    return resolved, ev.content_type, ev.filename
