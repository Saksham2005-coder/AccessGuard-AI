# AccessGuard AI — Phase 21 Responsive Verification Audit

**Tooling:** Headless Chromium via Playwright inspecting computed `scrollWidth > innerWidth`, image completion (`naturalWidth > 0`), and visual layout screenshots (`before/` vs `after/`).  
**Viewports Tested (7):** `1920x1080`, `1440x900`, `1280x800`, `1024x768`, `768x1024` (tablet), `390x844` (mobile), `360x800` (compact mobile).  
**Total Viewport × Route Checks per Pass:** `62` (`8` authenticated routes × `7` viewports = `56`, plus `3` public/auth routes × `2` mobile viewports = `6`).

---

## 1. Executive Comparison (Pass 1 vs Pass 2)

| Metric | Pass 1 Baseline | Pass 2 Post-Fix |
| :--- | :---: | :---: |
| Total Checks | 62 | 62 |
| Checks with Horizontal Overflow (`scrollWidth > innerWidth`) | **10** | **0** |
| Broken Images Across All Viewports | 0 | 0 |
| Desktop Card Button Overflow (`ProjectsPage`) | 2 cards (`476px`/`487px` in `358px`) | 0 cards (`358px === 358px`) |

---

## 2. Pass 1 Confirmed Overflows (Resolved in Pass 2)

| Viewport | Route | `innerWidth` | Pass 1 `scrollWidth` | Pass 2 `scrollWidth` | Root Cause & Fix |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `1024x768` | `/app/reports` | 1024 px | `1201 px` | `1024 px` | Toolbar buttons (`CSV`, `JSON`, `Print`, `Passport`) lacked `flex-wrap` |
| `768x1024` | `/app/projects` | 768 px | `1010 px` | `768 px` | Project card action button bar lacked `flex-wrap` |
| `768x1024` | `/app/scans` | 768 px | `801 px` | `768 px` | Project filter + `New Scan` bar and `<main>` lacked `flex-wrap`/`min-w-0` |
| `768x1024` | `/app/reports` | 768 px | `1201 px` | `768 px` | Toolbar overflowed tablet content column (`flex-wrap` + `max-w-full`) |
| `390x844` | `/app/projects` | 390 px | `512 px` | `390 px` | Card action buttons clipped right of viewport (`after/mobile_390_app_projects.png`) |
| `390x844` | `/app/reports` | 390 px | `837 px` | `390 px` | Export toolbar forced `837px` document width (`after/mobile_390_app_reports.png`) |
| `360x800` | `/app/projects` | 360 px | `512 px` | `360 px` | Card action row overflowed |
| `360x800` | `/app/scans` | 360 px | `390 px` | `360 px` | Project `<select>` + `New Scan` row exceeded `360px` |
| `360x800` | `/app/reports` | 360 px | `837 px` | `360 px` | Export toolbar forced horizontal overflow |
| `360x800` | `/` | 360 px | `390 px` | `360 px` | `LandingPage` navbar items (`Brand` + `Toggle` + `Sign In` + `Get Started`) overflowed `360px` |

---

## 3. Additional Visual & Layout Observations

1. **Modal Vertical Fit (`Dialog.tsx`):** Added `max-h-[90vh] overflow-y-auto` and responsive padding (`p-5 sm:p-6`) so complex modals (Telemetry/Heatmap, Regression, Responsive Matrix, Compliance Passport, GitHub Integration) scroll internally on compact mobile viewports rather than clipping headers or close buttons.
2. **Mobile Navigation Drawer (`390x844`):** Hamburger trigger (`Open navigation menu`), slide-over drawer (`mobile_390_drawer.png`), backdrop dismissal, and `Sign out` worked cleanly with no clipping.
3. **Dense Tables on Mobile (`/app/scans`, `/app/findings`, `Overview` Recent Scans):** Tables wrap cleanly inside `overflow-x-auto` card containers without distorting document width; added horizontal cell padding (`pr-4`) to `OverviewPage` `Recent Audit Scans` headers so `Pages` and `Violations` columns remain legible at `390px`.
4. **Badge Text Wrapping (`OverviewPage`, `ReportsPage`):** Added `whitespace-nowrap shrink-0` to `axe-core 4.14.0` status badges so pills do not wrap onto multiple vertical lines on narrow mobile screens.
