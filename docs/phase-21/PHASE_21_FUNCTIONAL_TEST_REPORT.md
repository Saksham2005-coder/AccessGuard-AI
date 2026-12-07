# AccessGuard AI — Phase 21 Real-Browser Functional Test Report

**Runner:** Playwright headless Chromium (`scratch/phase21_browser_qa.py`)  
**Stack Under Test:** FastAPI + Uvicorn (`127.0.0.1:8001`, `RATE_LIMIT_AUTH_PER_MINUTE=30`, Alembic head `0012`, `LLM_PROVIDER=mock`, `TEST_ALLOW_LOOPBACK=true`), Vite React (`127.0.0.1:5174`), Controlled Target Site (`127.0.0.1:8765`, intentional `image-alt`, `heading-order`, and `color-contrast` WCAG failures).  
**Pass 2 Artifact:** `scratch/phase21_qa_results_pass2.json` | Screenshots: `docs/screenshots/phase-21/before/` & `docs/screenshots/phase-21/after/`.

---

## 1. End-to-End Functional Matrix (Pass 1 vs Pass 2)

| Workflow Category | Test Case | Pass 1 Result | Pass 2 Result | Evidence / Notes |
| :--- | :--- | :---: | :---: | :--- |
| **Public & Routing** | Landing page renders cleanly & links work | PASS | **PASS** | `after/01_landing_desktop.png` |
| **Public & Routing** | Unknown route renders `404` page | PASS | **PASS** | `Page Not Found` verified |
| **Public & Routing** | Protected `/app/overview` redirects unauthenticated users | PASS | **PASS** | Redirected to `/login` |
| **Authentication** | Empty form field validation | PASS | **PASS** | Inline email/password alerts |
| **Authentication** | Invalid credentials error parsing | PARTIAL | **PASS** | Now displays backend `"Invalid email or password."` via `extractApiErrorMessage` |
| **Authentication** | Register + auto-login -> `/app/overview` | PASS | **PASS** | Session cookie + Bearer token issued |
| **Authentication** | Session persistence across reload | PASS | **PASS** | Single deduplicated `/auth/refresh` |
| **Authentication** | Logout revokes cookie & redirects to `/login` | PASS | **PASS** | Tested cleanly via mobile drawer `Sign out` |
| **Modal A11y** | `Dialog` initial focus placement | FAIL | **PASS** | `dialog_focus_on_open: true` |
| **Modal A11y** | `Dialog` Tab / Shift+Tab focus trap | FAIL | **PASS** | `dialog_tab_trap: true` |
| **Modal A11y** | Nested dialog layered `Escape` dismissal | FAIL | **PASS** | `nested_dialog_escape_layered: true` |
| **Projects & DNS** | Create project & open Domain Verification modal | PASS | **PASS** | DNS TXT token rendered |
| **Projects & DNS** | Project cards action buttons layout | FAIL | **PASS** | `scrollWidth === clientWidth` (`358px`), `after/05_projects_desktop.png` |
| **GitHub PRs** | Connect repo + Test PR Review + PR preview modal | PASS | **PASS** | Webhook secret & summary Markdown rendered (`after/06_github_modal.png`) |
| **Website Scanning** | Launch scan & poll real Chromium/axe crawl to completion | PASS | **PASS** | `2/2` pages crawled, `3` violations found (`after/07_scan_detail_telemetry.png`) |
| **Visual Heatmap** | Load authenticated screenshot (`useAuthorizedImage`) + bounding boxes + Table view | FAIL | **PASS** | `naturalWidth: 1365`, `after/08_heatmap_canvas.png` |
| **Screen Reader** | Sequential reading order, speech preview, landmarks & headings | FAIL | **PASS** | Extracted 6 reading-order nodes (`after/09_screen_reader_sim.png`) |
| **Keyboard Test** | Deterministic headless Tab traversal & Focus Stops report | FAIL | **PASS** | Rendered `Focus Stops`, ring checks & trap detection (`after/10_keyboard_navigator.png`) |
| **AI Investigation** | Launch autonomous investigation agents & view matrix | PASS | **PASS** | Contrast, Screen Reader, Semantic HTML, WCAG Mapping executed (`11_autonomous_agents.png`) |
| **AI Assistant** | Open Assistant modal & submit contextual query | PASS | **PASS** | Grounded response with WCAG citation (`13_ai_assistant_modal.png`) |
| **Regressions** | Open Regression Monitoring & inspect Scheduled Audits | PASS | **PASS** | Baseline delta & persistent violation diff (`14_regression_modal.png`) |
| **Responsive Matrix** | Open Multi-Viewport Accessibility Matrix modal | **FAIL (P0 Crash)** | **PASS** | Fixed contract mismatch; Desktop/Tablet/Mobile cards rendered (`after/15_responsive_matrix_modal.png`) |
| **Findings -> Remediation** | Inspect finding -> `"Generate AI Remediation"` creates proposal | FAIL | **PASS** | `finding_to_remediation_created_proposal: true` |
| **Live Comparison** | Isolated sandbox before/after screenshot retrieval | PASS | **PASS** | Both `blob:` images loaded (`naturalWidth: 1024`) |
| **Patch Approval** | `Approve Patch` modal & state transition | **FAIL (Button hidden)** | **PASS** | Fixed `status === "pending"` check (`after/18_remediations_desktop.png`) |
| **Reports & Passport** | Health score, principles breakdown & SHA-256 Compliance Passport | PASS | **PASS** | Score `48`, checksum verified (`after/20_passport_modal.png`) |
| **Knowledge Base** | Official W3C `source_url` links | FAIL (`[null*4]`) | **PASS** | All 4 `https://www.w3.org/...` links verified |
| **Knowledge Base** | Hybrid RAG search (`"contrast"`) without event-loop stall | **FAIL (P0 Deadlock)** | **PASS** | Returned `WCAG 1.4.3` in ~`59ms` (`after/21_knowledge_desktop.png`) |
| **Overview Populated** | KPI cards & Recharts severity bar chart render immediately | PARTIAL | **PASS** | `after/22_overview_populated_desktop.png` |
| **Settings** | Update Display Name & Change Password + re-login with new password | PASS | **PASS** | Updated profile & verified new password login |

---

## 2. Features Conditionally Scoped / Blocked by Local Environment
- **Public DNS TXT Ownership Lookup (`VERIFY_DNS`):** Live external DNS resolution for arbitrary domains (`example.com`) fails without external DNS record setup (verified expected error surfacing cleanly in UI); real scan execution used a seeded `127.0.0.1` verification record with `TEST_ALLOW_LOOPBACK=true`.
- **External GitHub API / Real LLM Providers:** Tested with AccessGuard's deterministic `mock` provider (`LLM_PROVIDER=mock`) and local PR review simulation (`Test PR Review`), as live GitHub App tokens and `GEMINI_API_KEY` credentials were not supplied in this QA phase.
- **Celery + Redis Queue Worker:** Executed via FastAPI's in-process `BackgroundTasks` fallback (`REDIS_URL=disabled`); staging deployment to Render + Upstash Redis must verify distributed worker dispatch separately.
