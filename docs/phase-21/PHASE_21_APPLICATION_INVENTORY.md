# PHASE 21 — STAGE 1: COMPLETE APPLICATION INVENTORY

**Project:** AccessGuard AI  
**Inspection Date:** 2026-12-02  
**Branch:** `main` (working tree includes verified deployment-hardening edits)  
**Scope:** Complete inventory of all frontend routes, pages, navigation items, modals, forms, tables, visualizations, backend API endpoints, background tasks, and integrations.

---

## 1. Frontend Routes, Pages & Navigation Inventory

### Public & Fallback Routes

| Route | Page Component | Auth | Purpose | Main Components & Controls | API Endpoints | States Handled |
|---|---|---|---|---|---|---|
| `/` | `LandingPage` | Public (adapts CTA if authenticated) | Marketing entry, lifecycle overview, security guarantees, honest compliance disclaimer | Sticky header, `ThemeToggle`, `Sign In` / `Get Started` (or `Go to Dashboard` / `Launch Dashboard` / `View Active Scans`), 5-step workflow cards, security callout, footer | None | Static render + auth-aware CTA toggle |
| `/login` | `LoginPage` | Public | User authentication via email & password | Brand header, Zod/RHF form (`email`, `password`), `Sign In` submit button, `Create Account` link, security footer | `POST /api/v1/auth/login` | Validation error (`role="alert"`), submitting spinner, API error banner |
| `/register` | `RegisterPage` | Public | Account creation + automatic login | Brand header, Zod/RHF form (`display_name`, `email`, `password`, `confirm_password`), `Create Account` button, `Sign In` link | `POST /api/v1/auth/register`, `POST /api/v1/auth/login` | Validation errors, hint text, submitting spinner, API error banner |
| `*` | `NotFoundPage` | Public | Graceful 404 recovery | Alert icon, `Page Not Found` heading, `Return to Overview` CTA link | None | Static fallback |

### Protected Application Routes (`/app` via `ProtectedRoute` + `AppLayout`)

**Shell Navigation (`AppLayout`):**
- Desktop fixed left sidebar (`w-64`), mobile sticky top header + slide-over drawer, top telemetry bar (`axe-core 4.14.0 Engine Active`, `Real-Time SSE`, `ThemeToggle`), user profile footer with `Sign out` button, accessible `Skip to main content` link.
- 8 Nav Items: `Overview` (`/app/overview`), `Projects` (`/app/projects`), `Scans` (`/app/scans`), `Findings` (`/app/findings`), `AI Remediation` (`/app/remediations`), `Reports` (`/app/reports`), `Knowledge Base` (`/app/knowledge`), `Settings` (`/app/settings`).

| Route | Page Component | Purpose | Modals / Drawers / Visualizations | Required API Endpoints | Expected Interactions | States Handled |
|---|---|---|---|---|---|---|
| `/app` | `Navigate` | Redirects to `/app/overview` | — | — | Automatic redirect | — |
| `/app/overview` | `OverviewPage` | Platform KPI dashboard, severity chart, recent scans | 4 KPI cards, Recharts `BarChart` (`Findings Severity Distribution`), `Audit Engine Status` card, `Recent Audit Scans` table, `Observability Scope Notice` banner, `Launch Scan` / `Explore All Findings` / `View All Scans` links | `GET /api/v1/projects`, `GET /api/v1/projects/{id}/scans`, `GET /api/v1/findings`, `GET /api/v1/remediations` | View metrics, hover chart tooltip, navigate to scans/findings | `Skeleton` loaders, empty chart/table notices, populated telemetry |
| `/app/projects` | `ProjectsPage` | Project portfolio, DNS ownership verification, GitHub PR config, Compliance Passports | `CreateProjectModal`, `DomainVerificationModal`, `GitHubIntegrationModal`, `CompliancePassportModal`; Project cards with `Verify Domain`/`DNS Details`, `Scans`, `GitHub PRs`, `Passport`, `Delete` | `GET /api/v1/projects`, `POST /api/v1/projects`, `DELETE /api/v1/projects/{id}`, `POST .../domain-verification`, `POST .../domain-verification/check`, `.../github/*`, `.../passports/*` | Create project, copy DNS TXT record, verify domain, open GitHub integration, open Compliance Passport, delete project | `Skeleton` grid, error banner + `Retry Query`, `EmptyState`, card grid |
| `/app/scans` | `ScansPage` | Scan orchestration, project filter, live polling, Phase 19 intelligence launchers | `CreateScanModal`, `ScanDetailModal` (Telemetry, Heatmap, Screen Reader, Keyboard, Investigations), `AssistantChatModal`, `RegressionMonitoringModal`, `ResponsiveMatrixModal`; Scans table | `GET /api/v1/projects`, `GET /api/v1/projects/{id}/scans`, `POST /api/v1/projects/{id}/scans`, `GET /api/v1/scans/{id}`, `POST /api/v1/scans/{id}/cancel`, `.../pages`, `.../heatmap`, `.../screenshot`, `.../investigations`, `.../screen-reader-simulation`, `.../keyboard-test`, `.../regression/compare`, `.../assistant/chat`, `.../responsive-matrix` | Filter by project, launch scan, view live status, cancel scan, open Heatmap / AI Agents / Screen Reader / Keyboard / AI Assistant / Regressions / Viewports | Domain verification warning banner, `Skeleton`, error + `Retry`, `EmptyState`, auto-polling every 3s while active |
| `/app/findings` | `FindingsPage` | Cross-project accessibility barrier explorer | Filter bar (search input, impact dropdown, project dropdown), Findings table, `FindingDetailDrawer` | `GET /api/v1/projects`, `GET /api/v1/findings`, `GET /api/v1/findings/{id}` | Search by rule/description/selector, filter by severity/project, click row/`Inspect`, copy selector, route to remediation | `Skeleton`, `EmptyState`, interactive table, detail modal |
| `/app/remediations` | `RemediationsPage` | AI remediation diff review, human approval/rejection, isolated Chromium snapshot validation, live comparison | Status filter dropdown, Safe Patch Policy banner, Remediation cards with Before/After DOM diff, Approve/Reject `Dialog`, `LiveComparisonModal` | `GET /api/v1/remediations`, `POST /api/v1/remediations/{id}/approve`, `POST /api/v1/remediations/{id}/reject`, `POST /api/v1/remediations/{id}/validate`, `GET/POST /api/v1/remediations/{id}/comparison`, `GET /api/v1/remediations/{id}/screenshots/{variant}` | Filter by status, open `Live Comparison`, approve/reject with reviewer notes, trigger isolated snapshot validation | `Skeleton`, `EmptyState`, validation pass/fail banners |
| `/app/reports` | `ReportsPage` | Compliance summary, health score, JSON/CSV/Print exports, Compliance Passport launcher | Project selector, `CompliancePassportModal`, 4 KPI cards, `Export JSON`, `Export CSV`, `Print / Save PDF`, `Compliance Passport` button, Severity Breakdown bars | `GET /api/v1/projects`, `GET /api/v1/projects/{id}/scans`, `GET /api/v1/findings`, `.../passports/*` | Select project, export sanitized CSV / JSON / print, generate/view versioned Compliance Passport | Loading message, `EmptyState`, truthful `Not Assessed` vs numeric score |
| `/app/knowledge` | `KnowledgePage` | Official W3C WCAG 2.2 / APG hybrid RAG search & criterion explorer | 4 Official Source cards, search form + `hybrid`/`dense`/`lexical` mode pills, result list, `EvidenceItem` detail drawer | `GET /api/v1/knowledge/sources`, `POST /api/v1/knowledge/search`, `GET /api/v1/knowledge/criteria/{id}` | Search WCAG topics, switch retrieval mode, inspect full criterion excerpt & citation | `Skeleton`, source error + `Retry`, abstention notice, empty prompt hints |
| `/app/settings` | `SettingsPage` | User profile editing, Argon2id password change, security/engine observability | Profile view/edit form, `Change Account Password` form, `Crawler Security Policy` card, `Audit Engine Configuration` card | `PATCH /api/v1/auth/me`, `POST /api/v1/auth/change-password` | Edit display name, change password with client+server validation | Inline success/error banners, loading states |

---

## 2. Modal & Complex Sub-Component Inventory

| Component | Host Page(s) | Key Interactive Controls |
|---|---|---|
| `CreateProjectModal` | `ProjectsPage` | `name` input, `base_domain` input, Cancel & Create submit |
| `DomainVerificationModal` | `ProjectsPage` | Copy TXT record name/value, `Verify DNS Record Now`, `Rotate Token` |
| `GitHubIntegrationModal` | `ProjectsPage` | Connect form (`repo_owner`, `repo_name`, `access_token`, `target_branch`, `auto_review_prs`), Copy webhook URL/secret, `Run Test PR Review`, Disconnect, view review markdown |
| `CompliancePassportModal` | `ProjectsPage`, `ReportsPage` | Passport version selector, `Generate New Version`, Copy SHA-256 hash, `Overview` / `Multi-Engine Telemetry` / `WCAG Mapping` / `Auditor Checklist` tabs, `Export JSON`, `View Markdown` |
| `CreateScanModal` | `ScansPage` | Project selector, `target_url`, `max_pages`, `max_depth`, domain verification warning, `Launch Scan` |
| `ScanDetailModal` | `ScansPage` | `Cancel Scan`, 5 tabs: `Telemetry`, `Visual Heatmap` (`VisualHeatmapViewer`), `Screen Reader` (`ScreenReaderSimulator`), `Keyboard Nav` (`KeyboardNavigator`), `AI Agents` (`AutonomousInvestigationPanel`) |
| `VisualHeatmapViewer` | `ScanDetailModal` | Audited page selector, severity filter pills (`all`, `critical`, `serious`, `moderate`, `minor`), `Density` & `Markers` toggles, `Canvas` / `Accessible Table` view switch, marker click -> detail card + `Inspect` |
| `LiveComparisonModal` | `RemediationsPage` | View mode tabs (`Side-by-Side`, `Wipe Slider`, `DOM Diff`, `Re-Audit Details`), wipe percentage buttons & range slider, `Re-Audit Patch`, `Approve Patch` / `Reject` |
| `AutonomousInvestigationPanel` | `ScanDetailModal` | Run 4 specialized agents (`Contrast`, `Keyboard`, `ARIA/Semantics`, `Structure`), inspect per-agent observations, root causes, WCAG citations, caveats |
| `ScreenReaderSimulator` | `ScanDetailModal` | Page selector, step-through (`Prev`/`Next`/`Reset`), Landmark & Heading outline tabs, element reading announcement preview |
| `KeyboardNavigator` | `ScanDetailModal` | Page selector, `Run Keyboard Audit`, Tab sequence list, focus indicator status, keyboard trap alerts |
| `RegressionMonitoringModal` | `ScansPage` | `Regression Analysis` / `Scheduled Audits` tabs, baseline selector, `Pin Baseline`, filter (`all`, `new`, `resolved`, `persistent`, `changed`, `inconclusive`), create/toggle/delete `ScanSchedule` |
| `AssistantChatModal` | `ScansPage` | Quick prompt pills, message input + send, `Observed Facts` vs `Guidance Notes`, clickable finding chips, verified WCAG citation links, delete/reset conversation |
| `ResponsiveMatrixModal` | `ScansPage` | `Re-run Matrix`, viewport filter (`all`, `desktop`, `tablet`, `mobile`), category tabs (`All`, `Omni-Viewport`, `Viewport-Specific`), WCAG 2.5.8 / 1.4.10 tags |
| `FindingDetailDrawer` | `FindingsPage` | Impact badge, axe rule guidance link, WCAG tags, copy CSS selector, HTML snippet, `Generate AI Remediation` |

---

## 3. Complete Backend API Inventory (77 Operations)

- **Health (`/health/live`, `/health/ready`, `/api/v1/health/*`):** Liveness & PostgreSQL/Redis/Qdrant readiness probes (Public).
- **Auth (`/api/v1/auth/*`):** `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`, `PATCH /me`, `POST /change-password` (Bearer JWT + `HttpOnly` refresh cookie).
- **Projects & Verification (`/api/v1/projects/*`):** `POST/GET /projects`, `GET/PATCH/DELETE /projects/{project_id}`, `POST .../domain-verification`, `POST .../domain-verification/check` (Owner-scoped).
- **Scans & Telemetry (`/api/v1/scans/*`):** `POST/GET /projects/{project_id}/scans`, `GET /scans/{scan_id}`, `POST /scans/{scan_id}/cancel`, `GET /scans/{scan_id}/events` (SSE), `GET /scans/{scan_id}/pages`, `GET .../heatmap`, `GET .../screenshot` (Bearer + Owner-scoped).
- **Findings (`/api/v1/findings/*`):** `GET /findings`, `GET /scans/{scan_id}/findings`, `GET /findings/{finding_id}` (Owner-scoped).
- **Remediations & Comparison (`/api/v1/remediations/*`):** `GET /remediations`, `POST /findings/{finding_id}/remediations`, `GET /remediations/{id}`, `POST .../approve`, `POST .../reject`, `POST .../validate`, `GET .../validation`, `POST .../compare`, `GET .../comparison`, `GET .../screenshots/{variant}` (Owner-scoped).
- **Knowledge RAG (`/api/v1/knowledge/*`):** `GET /sources`, `POST /search` (Auth), `GET /criteria/{criterion_id}`.
- **Autonomous Investigations (`/api/v1/scans/{scan_id}/investigations*`):** `POST`, `GET` list, `GET /latest`, `GET /{investigation_id}` (Owner-scoped).
- **Simulators & Responsive (`/api/v1/scans/{scan_id}/*`):** `GET .../screen-reader-simulation`, `GET/POST .../keyboard-test[/run]`, `GET/POST .../responsive-matrix[/run]` (Owner-scoped).
- **Regression & Notifications (`/api/v1/projects/{id}/*`, `/api/v1/notifications*`):** `GET .../regression/compare`, `GET/POST .../baseline`, `GET/POST .../schedules`, `PATCH/DELETE .../schedules/{schedule_id}`, `GET /notifications`, `PATCH /notifications/{id}/read` (Owner-scoped).
- **GitHub Integration (`/api/v1/github/webhook`, `/api/v1/projects/{id}/github/*`):** Public HMAC-SHA256 `POST /github/webhook`; owner-scoped `GET/POST/PATCH/DELETE .../integration`, `GET .../reviews`, `POST .../test-review`.
- **Conversational Assistant (`/api/v1/assistant/*`, `/api/v1/projects/{id}/assistant/*`):** `POST /assistant/chat`, `GET/DELETE /assistant/conversations/{id}`, `GET /projects/{id}/assistant/conversations` (Owner-scoped).
- **Compliance Passports (`/api/v1/projects/{id}/passports*`):** `GET`, `POST /generate`, `GET /{passport_id}`, `GET /{passport_id}/export`, `GET /{passport_id}/download` (Owner-scoped).

---

## 4. Background Tasks & Integrations

- **Celery Worker (`app.workers.tasks.run_scan_task`):** Runs `execute_scan_pipeline` (validating -> crawling -> axe auditing -> screenshot & bounding-box capture -> DB persistence -> scheduled regression notification). Falls back to FastAPI `BackgroundTasks` (`execute_scan_pipeline`) when Celery/Redis broker is offline in local non-Docker dev mode.
- **Celery Beat (`app.workers.tasks.dispatch_due_scheduled_scans`):** Polls active due `ScanSchedule` records every 60s.
- **AI Providers:** `mock` (offline deterministic), `gemini` (`GEMINI_API_KEY`), `groq` (`GROQ_API_KEY`).
- **GitHub PR Integration:** HMAC-SHA256 verified webhooks + optional REST comment posting via `httpx`.
