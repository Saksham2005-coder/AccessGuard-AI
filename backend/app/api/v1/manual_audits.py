"""API endpoints for Guided Manual Accessibility Audit checklists, review history, and evidence."""

import uuid

from fastapi import APIRouter, File, Query, UploadFile, status
from fastapi.responses import FileResponse

from app.api.deps import CurrentUserDep, DbDep
from app.schemas.manual_audit import (
    ManualAuditChecklistResponse,
    ManualAuditEvidenceResponse,
    ManualAuditItemResponse,
    ManualAuditReviewSubmitRequest,
)
from app.services.activity_service import record_activity
from app.services.manual_audit_service import (
    get_manual_audit_evidence_artifact,
    get_project_manual_checklist,
    submit_manual_review_decision,
    upload_manual_audit_evidence,
)

router = APIRouter(tags=["manual-audit"])


@router.get(
    "/projects/{project_id}/manual-audit",
    response_model=ManualAuditChecklistResponse,
    status_code=status.HTTP_200_OK,
)
async def get_manual_audit_checklist(
    project_id: uuid.UUID,
    current_user: CurrentUserDep,
    db: DbDep,
    scan_id: uuid.UUID | None = Query(default=None),
    category: str | None = Query(default=None),
    status_filter: str | None = Query(default=None),
) -> ManualAuditChecklistResponse:
    """Retrieve project manual audit checklist, category counts, and linked incomplete findings."""
    return await get_project_manual_checklist(
        db,
        project_id=project_id,
        user_id=current_user.id,
        scan_id=scan_id,
        category=category,
        status_filter=status_filter,
    )


@router.post(
    "/projects/{project_id}/manual-audit/items/{item_id}/review",
    response_model=ManualAuditItemResponse,
    status_code=status.HTTP_200_OK,
)
async def submit_manual_audit_review(
    project_id: uuid.UUID,
    item_id: uuid.UUID,
    payload: ManualAuditReviewSubmitRequest,
    current_user: CurrentUserDep,
    db: DbDep,
) -> ManualAuditItemResponse:
    """Record a human reviewer's conclusion while preserving all prior audit revisions."""
    updated = await submit_manual_review_decision(
        db,
        project_id=project_id,
        item_id=item_id,
        reviewer=current_user,
        req=payload,
    )
    await record_activity(
        db,
        user=current_user,
        action_type="manual_audit_reviewed",
        resource_type="manual_audit_item",
        resource_id=str(item_id),
        summary=f"Reviewed manual check '{updated.title}' as '{payload.status}'",
        metadata={"project_id": str(project_id), "status": payload.status},
    )
    return updated


@router.post(
    "/projects/{project_id}/manual-audit/items/{item_id}/evidence",
    response_model=ManualAuditEvidenceResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_manual_evidence(
    project_id: uuid.UUID,
    item_id: uuid.UUID,
    current_user: CurrentUserDep,
    db: DbDep,
    file: UploadFile = File(...),
) -> ManualAuditEvidenceResponse:
    """Upload validated manual audit evidence image/text artifact scoped to the project owner."""
    content = await file.read()
    return await upload_manual_audit_evidence(
        db,
        project_id=project_id,
        item_id=item_id,
        uploader=current_user,
        filename=file.filename or "evidence.txt",
        content_type=file.content_type or "application/octet-stream",
        file_bytes=content,
    )


@router.get(
    "/manual-audit/evidence/{evidence_id}",
    status_code=status.HTTP_200_OK,
)
async def download_manual_evidence(
    evidence_id: uuid.UUID,
    current_user: CurrentUserDep,
    db: DbDep,
) -> FileResponse:
    """Serve access-controlled manual audit evidence file for authorized owners."""
    resolved_path, media_type, filename = await get_manual_audit_evidence_artifact(
        db,
        evidence_id=evidence_id,
        user_id=current_user.id,
    )
    return FileResponse(
        path=str(resolved_path),
        media_type=media_type,
        filename=filename,
        headers={"Cache-Control": "private, max-age=300"},
    )
