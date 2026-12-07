# AccessGuard AI — Phase 21 Performance & Reliability Audit

**Environment:** Local Windows development host (`uvicorn` 1 worker on `127.0.0.1:8001`, SQLite + Qdrant `:memory:`, Vite dev/prod build inspection).

---

## 1. Frontend Build & Bundle Inspection (`npm run build`)
From observed `tsc -b && vite build` output (`4.37s`):
- **Core Entry Shell (`index-*.js`):** `262.22 kB` (`80.53 kB` gzip)
- **Shared React Vendor (`vendor-react-*.js`):** `249.65 kB` (`79.27 kB` gzip)
- **Icons (`vendor-icons-*.js`):** `31.73 kB` (`11.08 kB` gzip)
- **TanStack Query (`vendor-query-*.js`):** `28.64 kB` (`8.89 kB` gzip)
- **Lazy-Loaded Route Chunks:**
  - `OverviewPage` (includes Recharts): `360.59 kB` (`103.88 kB` gzip)
  - `ScansPage`: `120.56 kB` (`25.15 kB` gzip)
  - `ProjectsPage`: `29.04 kB` (`7.34 kB` gzip)
  - `RemediationsPage`: `25.47 kB` (`5.86 kB` gzip)
  - `CompliancePassportModal`: `16.34 kB` (`3.91 kB` gzip)
  - `KnowledgePage`: `13.15 kB` (`3.58 kB` gzip)
  - `SettingsPage`: `11.53 kB` (`2.53 kB` gzip)
  - `FindingsPage`: `11.37 kB` (`3.28 kB` gzip)
  - `ReportsPage`: `10.64 kB` (`3.26 kB` gzip)
- **Initial CSS (`index-*.css`):** `87.06 kB` (`14.24 kB` gzip)

Route-level code splitting via React `lazy`/`Suspense` isolates heavier modules (`OverviewPage` Recharts and `ScansPage` feature modals) cleanly from initial landing/login bundles.

---

## 2. Runtime Latency & Bottlenecks Identified

### Critical Bottleneck Resolved (P0): Sync ML Model Init on Event Loop
- **Before:** `POST /api/v1/knowledge/search` (`Hybrid` mode) executed `SentenceTransformer` / `embed_query` synchronously on the ASGI event loop (`backend/app/rag/retriever.py`), stalling all concurrent API requests indefinitely in Pass 1.
- **After:** Offloaded `embed_query` and Qdrant vector search via `await asyncio.wait_for(asyncio.to_thread(...), timeout=10.0)`, and ensured `mock` provider mode uses fast deterministic vectors cleanly without blocking HTTP workers.
- **Observed Latency:** `POST /api/v1/knowledge/search` completed in **`59.32 ms`** (`43.24 ms` on repeat).

### Observed Interactive Timings (Pass 2)
- **Landing Route Cold Load (Vite Dev):** `1363.1 ms` (`performance.landing_load_ms`).
- **Standard Authenticated API Reads (`/projects`, `/findings`, `/remediations`, `/knowledge/sources`):** Typically `9 ms` – `65 ms` against SQLite.
- **Playwright Live Operations:**
  - Scan Launch + Chromium 2-page crawl & axe-core audit: ~`5`–`10 s`.
  - Keyboard Navigation Simulator (`GET /keyboard-test` uncached Chromium Tab trace): ~`6`–`9.4 s` initial run (`1.7 s` cached).
  - Isolated Snapshot Comparison (`GET /comparison` headless sandbox re-audit): ~`2.8`–`3.7 s`.

---

## 3. Reliability & Auth Session Stability
- **Deduplicated Token Refresh:** Consolidating concurrent `/auth/refresh` calls into `refreshSessionCookie()` prevented React StrictMode double-mounts from racing single-use refresh token rotation.
- **Rate-Limit Bucket Separation:** Separating `POST /api/v1/auth/refresh` into `auth_refresh` (`max(RATE_LIMIT_AUTH_PER_MINUTE * 4, 120)`) ensures legitimate multi-tab / reload refreshes do not exhaust the `30/min` brute-force limit protecting `/auth/login` and `/auth/register`.
- **Residual Production Note:** Because live Playwright crawls, keyboard tests, and snapshot re-audits each consume significant browser memory (`~150–300 MB` Chromium process per run) and take `3–10 s`, production deployment on Render should dispatch scans via Celery + Redis (`REDIS_URL` enabled) or size web/worker RAM (`>= 1 GB` recommended) rather than relying solely on FastAPI `BackgroundTasks` under high concurrency.
