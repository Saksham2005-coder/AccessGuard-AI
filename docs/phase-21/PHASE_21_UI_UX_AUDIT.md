# AccessGuard AI — Phase 21 UI/UX & Visual Consistency Audit

**Scope:** Desktop (`1440x900`) and Mobile (`390x844`) inspection across all 12 frontend routes, empty/loading/error states, and all Phase 19–20 feature modals (`docs/screenshots/phase-21/before/` and `after/`).

---

## 1. Visual Design System Adherence
- **Graphite & Electric Blue Identity Preserved:** Surface hierarchy (`#111315` app, `#171A1F` sidebar, `#1D2229` cards, `#252C35` elevated, `#303741` borders) and Electric Blue accent (`#38BDF8` / hover `#0EA5E9`) remained intact across all pages and components.
- **Primary Button Standardization:** Replaced off-palette `bg-sky-600 text-white` buttons in `ReportsPage`, `CompliancePassportModal`, and `ResponsiveMatrixModal` with `#38BDF8` / `#111315` dark text buttons, unifying brand consistency while fixing WCAG AA contrast (`4.02:1` -> `>9:1`).

## 2. Usability & State Polish Findings (Before vs After)

| Area | Before (Pass 1 Visual/UX Finding) | After (Pass 2 Verified State) |
| :--- | :--- | :--- |
| **Projects Cards** | Action buttons (`DNS Details`, `Scans`, `GitHub PRs`, `Passport`, delete icon) overflowed right card border on `1440px` and `390px` (`before/05_projects_desktop.png`). | Wraps neatly inside card boundaries (`after/05_projects_desktop.png`, `after/mobile_390_app_projects.png`). |
| **Project -> Scans Link** | Clicking `Scans` inside a project card ignored which project was clicked. | Passes `?project_id=...` and preselects that project on `ScansPage` and in `CreateScanModal`. |
| **Findings -> Remediation Handoff** | `"Generate AI Remediation"` landed on an empty `"No Remediation Proposals"` page without creating anything. | Creates remediation via API with spinner/error feedback and lands directly on the generated proposal (`finding_to_remediation_created_proposal: true`). |
| **Remediation Actions** | Pending proposals showed `"Pending Review"` badge without `Approve Patch` or `Reject` buttons (`before/18_remediations_desktop.png`). | `Approve Patch` and `Reject` buttons render clearly; filter dropdown matches `"pending"` (`after/18_remediations_desktop.png`). |
| **Overview Bar Chart** | Recharts entry animation caused empty axes when navigating immediately after load (`before/22_overview_populated_desktop.png`). | Disabled entry animation delay (`isAnimationActive={false}`) so `Critical` / `Serious` / `Moderate` bars appear cleanly (`after/22_overview_populated_desktop.png`). |
| **Knowledge Base Score & Links** | Raw BM25 lexical scores rendered as `718%`, and W3C spec links lacked `href`. | Formatted scores cleanly (`<=1` as `%`, BM25 as decimal) and bound `source_url` (`after/21_knowledge_desktop.png`). |
| **Reports Export Toolbar** | Buttons overflowed viewport on `1024px`, `768px`, `390px`, `360px` (`before/mobile_390_app_reports.png`). | Wraps cleanly across 2 rows on mobile (`after/mobile_390_app_reports.png`). |
| **Error Feedback** | Forms showed fallback messages instead of backend `ErrorResponse` reasons. | All auth and CRUD forms surface exact server validation/error strings cleanly. |

## 3. Residual Low-Severity UI/UX Notes (P3 Backlog)
- **Markdown formatting inside Assistant Chat (`after/13_ai_assistant_modal.png`):** Assistant prose renders inline markdown markers literally (`**Immediate Attention Required:**`) rather than styled `<strong>` spans (cosmetic only; all structured evidence cards, WCAG citations, and action hints render cleanly).
- **ThemeToggle Light Mode Coverage:** Both dark/light CSS variables were updated (`index.css`), though automated Playwright `axe-core` ran across dark mode (default) and would benefit from a future dedicated light-mode visual pass.
