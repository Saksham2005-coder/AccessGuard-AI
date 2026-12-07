# AccessGuard AI — Phase 21 Bug Fix Log

**Verification Environment:** Real Chromium (Playwright) against FastAPI (`127.0.0.1:8001`) + Vite React (`127.0.0.1:5174`) + controlled local target (`127.0.0.1:8765`) + Alembic SQLite QA database (`scratch/phase21_qa.db`)  
**Pass 1 Baseline -> Pass 2 Final Verification:**
- **Page JS Exceptions:** `1` -> `0`
- **Observed Workflow Defects:** `11+ confirmed` -> `0`
- **Responsive Horizontal Overflows (62 viewport checks):** `10` -> `0`
- **Axe-Core Accessibility Violations (13 tested routes/states):** `9 pages` -> `0 pages`
- **Unexpected Console Errors:** `71` -> `9` (all `9` are intentional negative auth `401` or empty-resource `404` probes; zero anonymous `/auth/refresh` 401 spam, zero 5xx errors)

---

## Defect & Fix Registry

### BUG-01 (P0): `FRONTEND_ORIGINS` `pydantic-settings` JSON Decode Crash on Boot
- **Symptom:** FastAPI crashed on startup with `pydantic_settings.exceptions.SettingsError` (`JSONDecodeError`) whenever `FRONTEND_ORIGINS` was passed as a comma-separated string (`http://127.0.0.1:5174,http://localhost:5174`).
- **Root Cause:** `backend/app/config.py` declared `FRONTEND_ORIGINS: list[str]` without `NoDecode`, causing `pydantic-settings` to attempt JSON decoding before `@field_validator(..., mode="before")`.
- **Fix:** Updated `FRONTEND_ORIGINS` annotation to `Annotated[list[str], NoDecode]` in `backend/app/config.py`.
- **Verification:** Uvicorn booted cleanly across all QA passes with comma-separated `FRONTEND_ORIGINS`.

### BUG-02 (P0): Scans Stuck in `Running` Due to `scan_events.id` SQLite `NOT NULL` Failure
- **Symptom:** Launching a real scan left status stuck in `Running` (`0 / 2 pages`), emitting `sqlite3.IntegrityError: NOT NULL constraint failed: scan_events.id` on `INSERT INTO scan_events`.
- **Root Cause:** `backend/alembic/versions/20261031_0004_add_scan_events.py` used `sa.BigInteger()` instead of `sa.Integer().with_variant(sa.BigInteger(), "postgresql")`, creating a `BIGINT PRIMARY KEY` in SQLite (which does not map to ROWID autoincrement), even though the ORM model `ScanEvent` already used `Integer().with_variant(BigInteger, "postgresql")`.
- **Fix:** Updated migration `0004_add_scan_events.py` to use `sa.Integer().with_variant(sa.BigInteger(), "postgresql")` (preserving `BIGINT` on PostgreSQL while enabling autoincrement on SQLite).
- **Verification:** Scans crawl and audit `http://127.0.0.1:8765/` (`2 / 2 pages`, `3` findings detected) to `completed` cleanly (`docs/screenshots/phase-21/after/07_scan_detail_telemetry.png`).

### BUG-03 (P0): `ResponsiveMatrixModal` Crashes React App to Blank Screen
- **Symptom:** Clicking `Viewports` on `ScansPage` threw `TypeError: Cannot read properties of undefined (reading 'map')` (`page_errors: 1`) and crashed the React UI to a blank dark screen (`docs/screenshots/phase-21/before/15_responsive_matrix_modal.png`).
- **Root Cause:** Frontend/backend API contract mismatch: backend `ViewportFindingDiff` returns `viewports_detected` and `ViewportRunSummary` returns `total_violations` (omitting `total_unique_rules`, `total_cross_viewport_violations`, `device_scale_factor`), whereas `frontend/src/api/responsive.ts` and `ResponsiveMatrixModal.tsx` accessed `.viewports_affected.map(...)` and `.violations_count`, and `runResponsiveMatrix` sent `{ profiles, force_recompute }` instead of `{ viewports }`.
- **Fix:** Added `normalizeResponsiveMatrix()` and backward-compatible schema fields in `frontend/src/api/responsive.ts`, null-safe access (`getFindingViewports`) and `extractApiErrorMessage` in `frontend/src/components/responsive/ResponsiveMatrixModal.tsx`, and added a Vitest regression test for the exact backend payload shape in `frontend/src/test/responsive.test.tsx`.
- **Verification:** `ResponsiveMatrixModal` renders Desktop (`1440x900`), Tablet (`768x1024`), and Mobile (`390x844`) cards plus Shared/Specific findings tabs cleanly (`docs/screenshots/phase-21/after/15_responsive_matrix_modal.png`); `src/test/responsive.test.tsx` (5 tests) passed.

### BUG-04 (P0): Hybrid Knowledge Search Blocks FastAPI Event Loop Synchronously
- **Symptom:** Clicking `Search RAG` in `Hybrid` mode (`POST /api/v1/knowledge/search`) hung the FastAPI server indefinitely on `Knowledge search requested`, freezing concurrent Overview KPIs, Settings updates, and Logout.
- **Root Cause:** `backend/app/rag/retriever.py` (`retrieve_dense`) called synchronous `self.embedding_service.embed_query(query)` and `self.vector_store.search(...)` directly on the asyncio event loop, and `backend/app/rag/embeddings.py` (`get_embedding_service`) only enabled deterministic mock vectors when `APP_ENV == "test"`, triggering synchronous HuggingFace/SentenceTransformer initialization inside HTTP requests in development/mock runs.
- **Fix:** Wrapped `embed_query` and `vector_store.search` in `await asyncio.wait_for(asyncio.to_thread(...), timeout=10.0)` inside `backend/app/rag/retriever.py`, and enabled deterministic vectors when `LLM_PROVIDER == "mock"` in `test`/`development` environments inside `backend/app/rag/embeddings.py`.
- **Verification:** `Hybrid` search for `"contrast"` returns `"WCAG 1.4.3"` in ~`59ms` without stalling concurrent endpoints (`PASS` in Pass 2).

### BUG-05 (P1): `ScanDetailModal` Never Re-Fetches `/pages` After Scan Completion (Heatmap, Screen Reader, Keyboard Test Broken)
- **Symptom:** Opening `ScanDetailModal` on a newly launched scan while `running` loaded `pages = []` once on mount and never reloaded pages after completion, causing `Visual Heatmap` to show `"Heatmap Data Unavailable"` and `Screen Reader Preview` and `Keyboard Test` to spin indefinitely (`before/08`, `before/09`, `before/10`).
- **Root Cause:** `ScanDetailModal.tsx` `useEffect` depended only on `[isOpen, scanId, selectedPageId]` (ignoring `scan?.status` and `activeTab`), while `ScreenReaderSimulator.tsx` and `KeyboardNavigator.tsx` kept `loading = true` when no page ID was selected yet.
- **Fix:** Updated `ScanDetailModal.tsx` to refresh `listScanPagesApi(scanId)` whenever `scan?.status` or `activeTab` updates and resolve `selectedPageId`; updated `ScreenReaderSimulator.tsx` and `KeyboardNavigator.tsx` to sync page selection cleanly and avoid infinite spinners when no pages exist yet.
- **Verification:** Pass 2 confirmed authenticated heatmap screenshot loaded (`naturalWidth: 1365`, `after/08_heatmap_canvas.png`), Screen Reader Simulator loaded `Sequential Reading Order` (`after/09_screen_reader_sim.png`), and Keyboard Navigation Test loaded `Focus Stops` (`after/10_keyboard_navigator.png`).

### BUG-06 (P1): `RemediationsPage` Hid `Approve Patch` & `Reject` Buttons (`pending_approval` vs `pending`)
- **Symptom:** Generated remediation proposals displayed `"Pending Review"` badge yet rendered only `Live Comparison` with no `Approve Patch` or `Reject` controls (`before/18_remediations_desktop.png`), and the status filter sent `proposed` instead of `pending`.
- **Root Cause:** `backend/app/services/remediation_service.py` persists `status = "pending"`, while `frontend/src/pages/RemediationsPage.tsx` checked `r.status === "pending_approval"` and `<option value="proposed">`.
- **Fix:** Updated `isPending` in `RemediationsPage.tsx` to match `"pending"`, `"pending_approval"`, `"pending_review"`, and `"proposed"`, and updated `<option value="pending">`.
- **Verification:** `Reject` and `Approve Patch` render cleanly (`after/18_remediations_desktop.png`), and approval workflow succeeded in Pass 2 (`remediation_approve: PASS`).

### BUG-07 (P1): `FindingDetailDrawer` `"Generate AI Remediation"` Navigated Without Creating a Proposal
- **Symptom:** Clicking `"Generate AI Remediation"` in `FindingDetailDrawer` redirected to `/app/remediations?finding_id=...` showing `"No Remediation Proposals"` (`finding_to_remediation_created_proposal: false`). Also navigating from `ScansPage` to `/app/findings?finding_id=...` did not auto-open the finding drawer.
- **Root Cause:** `FindingDetailDrawer.tsx` fell back to `navigate(...)` without calling `POST /api/v1/findings/{id}/remediations` when `onRequestRemediation` was omitted (`FindingsPage.tsx`), and `FindingsPage.tsx` / `RemediationsPage.tsx` did not read `?finding_id=` query parameters.
- **Fix:** Wired `FindingDetailDrawer.tsx` to invoke `generateRemediationApi(finding.id)` with loading/error feedback before navigating; updated `FindingsPage.tsx` and `RemediationsPage.tsx` to read `finding_id` from `useSearchParams()`.
- **Verification:** Pass 2 verified `finding_to_remediation_created_proposal: true`.

### BUG-08 (P1): `KnowledgePage` W3C Spec Links Missing `href` (`canonical_url` vs `source_url`)
- **Symptom:** All 4 official W3C/WAI source external links on `/app/knowledge` rendered with `href={null}` (`[null, null, null, null]`).
- **Root Cause:** Backend `KnowledgeSourceResponse` returns `source_url`, while `frontend/src/api/knowledge.ts` and `KnowledgePage.tsx` referenced `canonical_url`.
- **Fix:** Added `source_url` to `KnowledgeSource` interface (`frontend/src/api/knowledge.ts`) and rendered `href={src.source_url || src.canonical_url}` plus accessible `aria-label` in `KnowledgePage.tsx`; also improved lexical score formatting so raw BM25 scores no longer render as `718%`.
- **Verification:** Pass 2 verified all 4 valid `https://www.w3.org/...` links (`knowledge_source_hrefs`).

### BUG-09 (P1): Auth Refresh Concurrency Race, Anonymous 401 Console Spam & Rate-Limit Contention
- **Symptom:** Every public route load (`/`, `/login`, `/register`, `/*`) fired 5–6 redundant `401` `/auth/refresh` + `/auth/me` requests; React StrictMode double-mounts could fire concurrent `/auth/refresh` requests racing token rotation; and `/auth/refresh` shared the strict `RATE_LIMIT_AUTH_PER_MINUTE=30` brute-force bucket.
- **Root Cause:** `authStore.checkAuth()` probed `/auth/refresh` and `/auth/me` unconditionally even with no session cookie or token, had no shared in-flight promise lock with `apiClient`'s 401 interceptor (`frontend/src/api/client.ts`), and `backend/app/main.py` applied the same `auth` rate limit bucket to `/auth/refresh` and `/auth/login`.
- **Fix:** Added `ag_session_hint` tracking (`hasSessionHint` / `setSessionHint`) and single-flight `refreshSessionCookie()` deduplication across `client.ts`, `auth.ts`, and `authStore.ts`; separated `/api/v1/auth/refresh` into an `auth_refresh` bucket (`max(RATE_LIMIT_AUTH_PER_MINUTE * 4, 120)`) in `backend/app/main.py`.
- **Verification:** Console errors dropped `71 -> 9`; all 62 multi-viewport authenticated reloads stayed signed in with `RATE_LIMIT_AUTH_PER_MINUTE=30`.

### BUG-10 (P1): Frontend Masked Structured Backend `ErrorResponse` Messages
- **Symptom:** Login, Register, Project Create, Domain Verification, Scan Create, and Scan Cancel forms fell back to generic strings instead of backend `{"error": {"message": ...}}` responses.
- **Root Cause:** Error handlers checked `err.response.data.detail`, whereas `backend/app/core/errors.py` returns `err.response.data.error.message`.
- **Fix:** Added shared `extractApiErrorMessage(err, fallback)` in `frontend/src/api/client.ts` and replaced duplicated checks across `authStore.ts`, `LoginPage.tsx`, `RegisterPage.tsx`, `CreateProjectModal.tsx`, `DomainVerificationModal.tsx`, `CreateScanModal.tsx`, `ScanDetailModal.tsx`, and `ResponsiveMatrixModal.tsx`.
- **Verification:** Pass 2 confirmed invalid login renders backend's exact message `"Invalid email or password."`.

### BUG-11 (P1/P2): Responsive Horizontal Overflows Across 4 Pages (`10` Fail -> `0` Fail)
- **Symptom:** Horizontal scroll overflows occurred on `/app/projects` (`1440px` card buttons, `768px`, `390px`, `360px`), `/app/reports` (`1024px`, `768px`, `390px`, `360px`), `/app/scans` (`768px`, `360px`), and `/` (`360px`).
- **Root Cause:** Unwrapped button groups (`ProjectsPage.tsx`, `ReportsPage.tsx`), non-wrapping `<select>` + button row (`ScansPage.tsx`), wide header links (`LandingPage.tsx`), and missing `min-w-0` on `<main>` (`AppLayout.tsx`).
- **Fix:** Added `flex-wrap`, `min-w-0`, `max-w-full`, responsive spacing/typography, and `?project_id=` linking from `ProjectsPage` -> `ScansPage` (`CreateScanModal` also updated to sync with `preselectedProjectId`).
- **Verification:** `0` horizontal overflows across all `62` viewport checks in Pass 2.

### BUG-12 (P2): `Dialog` Accessibility (Focus Trap, Restore, Layered Escape, Mobile Scroll) & Platform `axe-core` Contrast / Heading Hierarchy (`9` Pages -> `0` Pages)
- **Symptom:** `Dialog.tsx` did not move initial focus into `[role="dialog"]`, allowed `Tab` to leave modals, could dismiss parent+child nested dialogs on a single `Escape`, and lacked vertical scrolling on mobile. `axe-core` flagged `color-contrast` (`#6B7280` on `#171A1F`/`#1D2229` at 3.3–3.6:1; `bg-sky-600` + white at 4.02:1) and `heading-order` (`<h3>`/`<h4>` without `<h2>`) across 9 pages.
- **Root Cause:** Missing focus management & stack tracking in `Dialog.tsx`; `#6B7280` `--text-muted` token and low-contrast utility classes; `<CardTitle>` rendering `<h3>` and subheadings using `<h3>`/`<h4>`.
- **Fix:** Implemented `openDialogStack`, initial focus, `Tab`/`Shift+Tab` trap, focus restore, unique `useId()` ARIA IDs, and `max-h-[90vh] overflow-y-auto` in `Dialog.tsx`; updated `--text-muted` in `index.css` and replaced `#6B7280` with `#9CA3AF`; replaced `bg-sky-600 text-white` with `bg-[#38BDF8] text-[#111315]`; updated `CardTitle` (`Card.tsx`), `ProjectsPage`, `RemediationsPage`, and `OverviewPage` headings to `<h2>`. Also disabled Recharts entry animation lag (`isAnimationActive={false}`) in `OverviewPage.tsx`.
- **Verification:** `dialog_focus_on_open: true`, `dialog_tab_trap: true`, `nested_dialog_escape_layered: true`, and **`0` `axe-core` violations across all 13 tested routes/states** in Pass 2.
