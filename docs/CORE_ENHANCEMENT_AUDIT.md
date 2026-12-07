# AccessGuard AI — Core Accessibility Intelligence Enhancement Audit

**Audit Date:** 2026-12-08  
**Branch:** `main`  
**Recorded HEAD Commit:** `ba62f35` (`Ignore temporary local scratch directory`)  

---

## 1. Repository & Git Baseline Assessment

Before modifying source files for this enhancement task, `git status --short` showed pre-existing local workspace modifications outside HEAD `ba62f35` (previous deployment hardening, Phase 21 QA documentation/screenshots, UI theme updates, and admin telemetry additions). Those pre-existing modifications must be preserved and separated from this task's commit scope.

### Existing Platform Architecture Preserved
- **Backend:** Modular FastAPI monolith (`backend/app/`) with async SQLAlchemy 2.x, Alembic migrations, Celery + Redis task queue (with in-process asyncio fallback), Playwright + pinned `axe-core` scanner, local `sentence-transformers/all-MiniLM-L6-v2` + BM25 hybrid RAG, LangGraph remediation workflows, and Gemini/Groq provider abstraction.
- **Frontend:** React + TypeScript + Vite SPA (`frontend/src/`) with Tailwind CSS 4 (Swiss Editorial Studio theme: Warm Stone Light / Obsidian Dark + Forest Green & Antique Amber accents), TanStack Query, React Router, Lucide icons, Recharts, and accessible UI primitives (`Dialog`, `Button`, `Card`, `Badge`, `Skeleton`, `EmptyState`).

---

## 2. Feature Duplication & Gap Audit

### Feature One — Visual Accessibility Evidence Inspector

#### Existing Implementation & Reusable Assets
- `backend/app/db/models/finding.py`: `Finding` and `FindingNode` already persist `selector`, `html_snippet`, `failure_summary`, `wcag_tags`, `help_url`, `bounding_box`, `geometry_status`, `is_incomplete`, and `screenshot_reference`.
- `backend/app/db/models/scan_page.py`: `ScanPage` already persists `url`, `page_title`, `screenshot_storage_key`, `viewport_width`, `viewport_height`, `device_pixel_ratio`, and `scanned_at`.
- `backend/app/services/heatmap_service.py` & `backend/app/api/v1/scans.py`: Existing `/scans/{scan_id}/pages/{page_id}/screenshot` endpoint already serves tenant-authorized PNG screenshots using `resolve_artifact_path`.
- `frontend/src/components/heatmap/VisualHeatmapViewer.tsx` & `frontend/src/hooks/useAuthorizedImage.ts`: Already render authorized scan screenshots and bounding-box markers on the Scans modal.

#### Missing Functionality
1. **No finding-centric Visual Evidence API or Inspector:** `GET /api/v1/findings/{finding_id}` returns raw finding fields without parent context (`project_id`, `scan_id`, `page_url`, `page_title`, viewport metadata, capture timestamp), without node bounding-box coordinates (`FindingNodeResponse` omits `bounding_box` and `geometry_status`), without parsed DOM attributes, and without matched official WCAG `KnowledgeChunk` citations.
2. **Finding Detail Drawer lacks visual & tabbed evidence workflow:** `frontend/src/components/findings/FindingDetailDrawer.tsx` only shows flat text pills, selector, and HTML snippet — no rendered page screenshot, no numbered multi-element markers or zoom modal, no unlocated-coordinate honest state, no parsed attribute table, and no 4-tab switcher (`Visual Screenshot`, `DOM Evidence`, `Finding Explanation`, `WCAG Reference`).
3. **No finding-scoped authenticated screenshot retrieval route** validating finding ownership & artifact identifier cleanly.

#### Required Changes
- **Backend:**
  - Add `FindingEvidenceResponse`, `FindingEvidenceNode`, `FindingWcagReference`, and `FindingEvidenceViewport` in `backend/app/schemas/finding.py`.
  - Add `backend/app/services/evidence_service.py` to assemble finding evidence (parent scan/page/project metadata, sanitized HTML attribute extraction via BeautifulSoup, per-node bounding-box geometry, honest unlocated reason when missing, and RAG/knowledge lookup against `KnowledgeChunk` without inventing citations) strictly scoped by `Project.owner_id == user_id`.
  - Add `GET /api/v1/findings/{finding_id}/evidence` and `GET /api/v1/findings/{finding_id}/evidence/screenshot` in `backend/app/api/v1/findings.py` reusing `storage_service.resolve_artifact_path`.
- **Frontend:**
  - Extend `frontend/src/api/findings.ts` with `getFindingEvidenceApi`.
  - Build `frontend/src/components/findings/VisualEvidenceInspector.tsx` (4-tab evidence switcher, screenshot viewer with accurate coordinate overlays & numbered multi-node markers, zoom lightbox, interactive selector inspection, honest unlocated/missing-screenshot state, escaped HTML & extracted attributes table, WCAG guidance citations) and embed it inside `FindingDetailDrawer.tsx`.
- **Database:** Reuses `Finding`, `FindingNode`, `ScanPage`, `Scan`, `Project`, `KnowledgeChunk`, and `KnowledgeSource` — **no new DB tables required** for Feature One.
- **Security:** Strict tenant isolation (`Project.owner_id == user_id`), HTML rendered strictly as escaped text (never `dangerouslySetInnerHTML`), path-traversal guarded artifact resolution, no local filesystem path disclosure.

---

### Feature Two — Guided Manual Accessibility Audit

#### Existing Implementation & Reusable Assets
- Automated heuristics (`keyboard_service.py`, `screen_reader_service.py`) and `Finding.is_incomplete` already identify potential checks needing human verification.
- Official WCAG sources & `KnowledgeChunk` tables exist for criterion grounding.

#### Missing Functionality
1. **No Manual Audit Database Model:** There is no persistent store for checklist items, manual review statuses (`not_started`, `needs_review`, `passed`, `failed`, `not_applicable`), immutable review history revisions, reviewer notes, or access-controlled uploaded evidence attachments.
2. **No Guided Review Categories & Workflow:** Keyboard (8 checks), Screen Reader (7 checks), and Content/Context (5 checks) human-review prompts are absent.
3. **No Automated Incomplete Integration:** `Finding.is_incomplete` findings are not mapped to matching manual review items while keeping Automated Violations, Automated Incomplete Checks, Manual Review Items, and Human-Verified Results distinct.
4. **No Manual Review Frontend Workspace:** No page to select a project/scan, filter incomplete/failed checks, inspect WCAG instructions, upload supporting evidence, submit conclusions, and inspect chronological review history.

#### Required Changes
- **Database:**
  - Create `backend/app/db/models/manual_audit.py` with:
    - `ManualAuditItem`: `project_id`, optional `scan_id`, optional `linked_finding_id`, `category` (`keyboard`, `screen_reader`, `content_context`), `criterion_id`, `wcag_reference`, `title`, `description`, `instructions`, `status` (`not_started`, `needs_review`, `passed`, `failed`, `not_applicable`), `latest_notes`, `last_reviewed_by`, `last_reviewed_at`, `evidence_count`, timestamps.
    - `ManualAuditRevision` (append-only immutable decision history): `audit_item_id`, `reviewer_id`, `reviewer_email`, `previous_status`, `new_status`, `notes`, `evidence_references`, `created_at`.
    - `ManualAuditEvidence` (uploaded evidence metadata scoped via item -> project): `audit_item_id`, `uploaded_by`, `filename`, `content_type`, `byte_size`, `storage_key`, `created_at`.
  - Add Alembic migration `backend/alembic/versions/20261208_0014_add_manual_audit_and_validation_outcomes.py`.
- **Backend:**
  - Create `backend/app/schemas/manual_audit.py`, `backend/app/services/manual_audit_service.py`, and `backend/app/api/v1/manual_audits.py`.
  - Provide checklist seeding (idempotent per project), category completion count summaries (explicitly **no fabricated compliance percentage**), link suggestions for `Finding.is_incomplete` items, append-only revision recording, evidence upload validation (`.png`, `.jpg`, `.jpeg`, `.webp`, `.txt`, `.json`, max 5 MB), and authenticated evidence download.
- **Frontend:**
  - Create `frontend/src/api/manualAudits.ts` and `frontend/src/pages/ManualAuditPage.tsx` at route `/app/manual-audit` (added to `App.tsx`, `AppLayout.tsx`, and linked from `FindingsPage` for incomplete findings).
- **Security:** Project-owner authorization on every read/write/upload/download, strict extension + MIME + magic/size validation, path-confined storage under `artifacts` storage root.

---

### Feature Three — Advanced AI Remediation Verification Engine

#### Existing Implementation & Reusable Assets
- `backend/app/db/models/remediation.py`: `Remediation`, `RemediationApproval`, `ValidationResult` models.
- `backend/app/ai/workflow/graph.py`: LangGraph proposal + human-approval checkpoint + validation graph.
- `backend/app/services/snapshot_service.py` & `snapshot_validator.py`: Sanitized DOM patch application using `SAFE_ATTRIBUTES` allowlist + isolated Playwright rendering (`route("**/*", abort)`).
- `backend/app/services/comparison_service.py` & `LiveComparisonModal.tsx`: Unified HTML diff and side-by-side preview.

#### Critical Defects & Missing Functionality Discovered
1. **Approval Bypass Vulnerability:** `run_remediation_snapshot_validation` in `remediation_service.py` currently allows validating `proposed`, `pending`, or even `rejected` remediations directly via `POST /remediations/{id}/validate`! Must strictly enforce that only `approved`, `validated`, `validation_failed`, or `validation_inconclusive` (re-validation of previously approved suggestions) may enter validation, rejecting `proposed`/`pending`/`rejected` with HTTP 409/403.
2. **False-Success Fallback Bug:** Lines 308–325 of `remediation_service.py` catch LangGraph resume exceptions and silently mark the remediation `validated` with `passed=True`! Technical failures must NEVER become `PASSED`.
3. **Missing Three-State Outcome Model (`PASSED | FAILED | INCONCLUSIVE`):** `ValidationResult` only has `passed: bool`. It cannot classify `INCONCLUSIVE` outcomes caused by fixture failure, missing evidence, browser error, unsupported patch, unreliable selector/node matching, or incomplete validation output.
4. **Fragile Targeted-Violation Matching:** `SnapshotValidator` only checks `any(v.rule_id == original_rule_id for v in violations)` and treats selector disappearance or unpatched DOM as resolved. Must validate selector/patch application explicitly, track element context + rule ID before and after patching, classify unreliable matches as `INCONCLUSIVE`, and capture newly introduced violations.
5. **Incomplete Validation Persistence & History UX:** `ValidationResult` needs structured persistence columns (`outcome`, `inconclusive_reason`, `before_html`, `after_html`, `environment_details`, `targeted_rule_status`, `patch_version`) while preserving **every** historical validation attempt without overwriting prior rows, plus a rich **Validation Report & History Modal/Drawer** on `RemediationsPage.tsx` distinguishing AI Suggestion vs Human Approval vs Snapshot Validation vs Tested-Scope Result.

#### Required Changes
- **Database:** Extend `validation_results` in `remediation.py` + Alembic migration `0014` (nullable/defaulted backward-compatible columns so all existing rows remain intact).
- **Backend:** Harden `remediation_service.py` (strict approval gate, concurrency lock checking `status == "validating"`, remove false-success fallback), upgrade `snapshot_validator.py` (before-and-after baseline audit + patch verification + context-aware target matching + strict 3-state `PASSED` / `FAILED` / `INCONCLUSIVE`), update `schemas/remediation.py`.
- **Frontend:** Update `frontend/src/api/remediations.ts`, upgrade `RemediationsPage.tsx` and create `frontend/src/components/remediations/ValidationReportModal.tsx` showing full before/after validation evidence, environment details, inconclusive reasons, reviewer approval record, tested-scope disclaimer, and complete chronological validation history.

---

## 3. Baseline Test Status

Before editing features in Phases B–D, prior session runs confirmed baseline infrastructure compiles cleanly:
- Backend `ruff`, `mypy`, `pytest` environment active under `backend/.venv`
- Frontend `eslint`, `vitest` (18 files, 65 tests), and `vite build` active under `frontend/`.

---

## 4. Implementation & Final Verification Status

All three core enhancements were implemented across database migrations, services, API schemas/routes, and React UI components:

- **Feature One — Visual Accessibility Evidence Inspector:** `backend/app/services/evidence_service.py`, `backend/app/schemas/finding.py`, `backend/app/api/v1/findings.py` (`/findings/{id}/evidence`, `/findings/{id}/evidence/screenshot`), `frontend/src/api/findings.ts`, `frontend/src/components/findings/VisualEvidenceInspector.tsx`, and `frontend/src/components/findings/FindingDetailDrawer.tsx`.
- **Feature Two — Guided Manual Accessibility Audit:** `backend/app/db/models/manual_audit.py`, `backend/app/schemas/manual_audit.py`, `backend/app/services/manual_audit_service.py`, `backend/app/services/storage_service.py`, `backend/app/api/v1/manual_audits.py`, `backend/alembic/versions/20261208_0014_add_manual_audit_and_validation_outcomes.py`, `frontend/src/api/manualAudits.ts`, `frontend/src/pages/ManualAuditPage.tsx`, `frontend/src/App.tsx`, and `frontend/src/components/layout/AppLayout.tsx`.
- **Feature Three — Advanced AI Remediation Verification Engine:** `backend/app/db/models/remediation.py`, `backend/app/schemas/remediation.py`, `backend/app/services/snapshot_validator.py`, `backend/app/services/remediation_service.py`, `backend/app/ai/workflow/nodes.py`, `backend/app/main.py`, `frontend/src/api/remediations.ts`, `frontend/src/components/remediations/ValidationReportModal.tsx`, and `frontend/src/pages/RemediationsPage.tsx`.

### Verified Test Suites (Post-Implementation)
- **Backend Static Checks:** `uv run ruff check app tests/test_visual_evidence.py tests/test_manual_audit.py tests/test_validation_engine_advanced.py` passed; `uv run mypy app` reported zero issues across 131 source files.
- **Backend Test Suite:** `uv run pytest` -> **304 passed** (`0 failed`).
- **Frontend Static & Test Suite:** Re-verified via `npm run lint` (`0` errors/warnings), `npm test -- --run` (**21 files, 69 tests passed**), and `npm run build` (`tsc -b && vite build`).
