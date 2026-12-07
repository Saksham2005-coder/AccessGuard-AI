# AccessGuard AI — Phase 21 Accessibility Audit

**Automated Scanner:** `axe-core` (local bundle `tools/axe/node_modules/axe-core/axe.min.js`) injected into live Chromium pages via Playwright across **13 distinct routes and populated states**.  
**Manual / Interactive Checks:** Keyboard Tab/Shift+Tab traversal, Dialog focus entry and trapping, nested modal `Escape` layering, ARIA landmarks/labels, and error alert roles.

---

## 1. Automated `axe-core` Summary (Pass 1 vs Pass 2)

| Route / State | Pass 1 Violations | Pass 2 Violations |
| :--- | :--- | :---: |
| `/` (Landing) | 0 | **0** |
| `/404` (Not Found) | 0 | **0** |
| `/login` | 0 | **0** |
| `/register` | 0 | **0** |
| `/app/overview` (empty) | `color-contrast` (serious, 3), `heading-order` (moderate, 1) | **0** |
| `/app/projects` | `color-contrast` (serious, 2), `heading-order` (moderate, 1) | **0** |
| `/app/scans` | `color-contrast` (serious, 2) | **0** |
| `/app/findings` | `color-contrast` (serious, 2) | **0** |
| `/app/remediations` | `color-contrast` (serious, 5), `heading-order` (moderate, 1) | **0** |
| `/app/reports` | `color-contrast` (serious, 4) | **0** |
| `/app/knowledge` | `color-contrast` (serious, 2) | **0** |
| `/app/overview` (populated) | `color-contrast` (serious, 2), `heading-order` (moderate, 1) | **0** |
| `/app/settings` | `color-contrast` (serious, 5), `heading-order` (moderate, 1) | **0** |
| **Total Failing Pages** | **9 / 13** | **0 / 13** |

---

## 2. Specific Accessibility Defects Found & Remediated

### A11y-1: Insufficient Color Contrast (WCAG 1.4.3 — Serious)
- **Measured Failures in Pass 1:**
  - `#6B7280` text on `#171A1F` (`3.6:1`), `#171C23` (`3.54:1`), `#1D2229` (`3.3:1`), and `#111315` (`3.85:1`) across `AppLayout`, `OverviewPage`, `ProjectsPage`, `FindingsPage`, `RemediationsPage`, `ReportsPage`, and `SettingsPage` (`--text-muted`).
  - `#FFFFFF` text on `bg-sky-600` (`#0084D1`, `4.02:1`) on `ReportsPage` (`Compliance Passport`), `CompliancePassportModal` (`Generate New Version`), and `ResponsiveMatrixModal` (`Re-evaluate Matrix`).
- **Fix:** Updated `--text-muted` in `index.css` to `#9CA3AF` (dark theme, >6.1:1 on card/sidebar surfaces) and `#475569` (light theme), replaced inline `#6B7280` text tokens with `#9CA3AF`, and switched primary action buttons from `bg-sky-600 text-white` to Graphite & Electric Blue `bg-[#38BDF8] text-[#111315]`.

### A11y-2: Skipped Heading Hierarchy (`heading-order`, WCAG 1.3.1 / Best Practice — Moderate)
- **Measured Failures in Pass 1:** `<CardTitle>` (`Card.tsx`) rendered `<h3>` directly beneath page `<h1>` headers (skipping `<h2>`) on Overview, Remediations, and Settings; `ProjectsPage` used `<h3>` for project cards; `OverviewPage` Scope Notice used `<h4>`; `RemediationsPage` used `<h3>` for proposal headings.
- **Fix:** Changed `CardTitle` (`Card.tsx`) and those section headings (`ProjectsPage`, `RemediationsPage`, `OverviewPage`) to `<h2>`.

### A11y-3: Modal Focus Management, Focus Trap & Layered `Escape` (`Dialog.tsx` — WCAG 2.1.2 / 2.4.3)
- **Pass 1 Behavior:** `dialog_focus_on_open: false`; pressing `Tab` moved focus behind the backdrop into background navigation; nested `Dialog` inside `GitHubIntegrationModal` closed both parent and child dialogs on a single `Escape`; static `"dialog-title"` IDs collided when two dialogs mounted concurrently.
- **Fix:** `Dialog.tsx` now uses `useId()` for unique `aria-labelledby`/`aria-describedby`, moves initial focus into the dialog container/first focusable control (`dialog_focus_on_open: true`), traps `Tab` and `Shift+Tab` inside the active modal (`dialog_tab_trap: true`), restores focus to the trigger element on unmount, and maintains `openDialogStack` so `Escape` closes only the top-most dialog (`nested_dialog_escape_layered: true`).

---

## 3. Assistive Technology Boundaries Observed
- **Skip Link:** `AppLayout` provides a keyboard-accessible skip-to-content link targeting `#main-content`.
- **Form Errors:** Invalid login/register and modal validation errors render within `role="alert"` banners and associate field hints via `aria-invalid` and inline messages.
- **Non-Certification Notice:** Platform accessibility self-testing (`axe-core` + DOM focus checks) complements, rather than replaces, testing with real screen readers (NVDA, VoiceOver, JAWS).
