# Stage 1 — Repository Deployment Audit

**Project:** AccessGuard AI  
**Audit Date:** 2026-12-02  
**Branch:** `main` (HEAD `ba62f35`, 1 commit ahead of `origin/main`, clean working tree)  
**Audit Scope:** Full read-only inspection of frontend, backend, database, workers, browser automation, AI/RAG, integrations, CI/CD, and container configuration.

---

## 1. Git Status & Historical Secret Scan

- **Current Branch:** `main`
- **Tracking Status:** Ahead of `origin/main` by 1 commit (`ba62f35 Ignore temporary local scratch directory`).
- **Working Tree:** Clean (no uncommitted changes).
- **Local `.env` Check:** No `.env` file exists in the repository root; only `.env.example` is present.
- **Git History Secret Check:** Inspected commits touching `.env*`, `*.pem`, `*.key` (`39ebd44`, `bdbdb8e`). Only `.env.example` was ever committed; no `.env`, private keys, or credentials were found in Git history.

---

## 2. Actual Application Architecture

AccessGuard AI is a multi-service monorepo consisting of 6 active runtime services (plus 1 missing scheduler service):

| Component | Technology & Version | Location | Actual Runtime Role |
|---|---|---|---|
| **Frontend SPA** | React `19.3.1`, Vite `8.3.5`, TypeScript `5.9.3`, Tailwind CSS `4.3.3`, Axios, TanStack Query | `frontend/` | Serves UI and proxies `/api/` in Nginx (`nginx:1.27-alpine`). Uses `/api/v1` relative base URL (`frontend/src/api/client.ts`). |
| **Backend API** | FastAPI `>=0.115`, Python `3.12`, Uvicorn, Pydantic Settings, SQLAlchemy 2.0 Async, `psycopg[binary]` | `backend/app/` | REST API (`/api/v1/*`), SSE scan stream (`/api/v1/scans/{id}/events`), health probes (`/health/live`, `/health/ready`), GitHub webhook receiver, artifact streaming (`FileResponse`). |
| **PostgreSQL** | PostgreSQL 16 (`postgres:16-alpine`), Alembic (12 migrations: `0001`–`0012`) | `backend/alembic/` | Primary relational store (16+ models: users, refresh sessions, projects, domain verifications, scans, pages, findings, events, knowledge, remediations, agent runs, baselines, schedules, notifications, GitHub, assistant, viewports, passports). |
| **Redis** | Redis 7 (`redis:7-alpine`) | `docker-compose.yml` | Celery message broker & result backend (`REDIS_URL`). |
| **Celery Worker** | Celery `>=5.4.0`, Playwright `>=1.47.0`, Chromium, `axe-core 4.14.0` | `backend/app/workers/` | Executes `run_scan_task` (`execute_scan_pipeline`) with headless Chromium crawling, axe-core auditing, screenshot capture, and bounding-box extraction. |
| **Qdrant** | Qdrant `v1.11.3` | `docker-compose.yml` | Vector store (`wcag_knowledge` collection, 384-dim cosine) for hybrid RAG search, autonomous investigations, and conversational assistant. Falls back to `:memory:` if unreachable. |
| **Scheduler (Missing)** | Celery Beat (not yet configured) | `backend/app/db/models/regression.py` | `ScanSchedule` model and CRUD endpoints exist, but no Celery Beat schedule or periodic dispatch task is wired to trigger due recurring scans. |

---

## 3. Existing Infrastructure Inventory

1. **Docker & Compose:**
   - `docker-compose.yml`: Defines `postgres`, `redis`, `qdrant`, `api`, `worker`, `frontend` on bridge network `accessguard-network` with named volumes `postgres_data`, `redis_data`, `qdrant_data`.
   - `backend/Dockerfile`: `python:3.12-slim-bookworm`, installs `uv 0.6.5`, runs `uv sync --frozen --no-dev --no-install-project`, installs Playwright Chromium + OS deps (`uv run playwright install --with-deps chromium`), copies `tools/axe/node_modules/axe-core/`, runs as non-root `accessguard` (`UID 10001`).
   - `frontend/Dockerfile`: Multi-stage `node:22-alpine` build (`npm run build`) -> `nginx:1.27-alpine` runner with `frontend/nginx.conf`.
   - `frontend/nginx.conf`: Gzip, security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), `/api/` proxy to `http://api:8000/api/`, unbuffered SSE `/api/v1/scans/events/`, 1-year immutable `/assets/` cache, SPA fallback.
   - `infrastructure/scripts/init-stack.sh` & `infrastructure/deployment/DEPLOYMENT_GUIDE.md`.
2. **CI/CD Workflows:**
   - `.github/workflows/ci.yml`: Runs `ruff check`, `ruff format --check`, `pytest` (SQLite in-memory), frontend `eslint`, `vitest`, `npm run build`, `docker compose config`, and `docker compose build`.
   - `.github/workflows/live-smoke.yml`: Weekly/manual workflow for live Gemini smoke tests when `GEMINI_API_KEY` secret is set.
3. **Security Controls Verified in Code:**
   - `Settings.validate_runtime_security()` blocks `APP_ENV=production` with default `change-me` DB URL, default `JWT_SECRET_KEY`, `TEST_ALLOW_LOOPBACK=true`, or `COOKIE_SECURE=false`.
   - `app/scanner/target_policy.py`: DNS resolution + IPv4/IPv6 private, loopback, link-local, multicast, and cloud IMDS (`169.254.169.254`, `100.100.100.200`, `fd00:ec2::254`) blocking + port restrictions (`80`, `443`).
   - `app/scanner/browser.py`: Per-scan isolated `BrowserContext`, outbound route interception, popup closure.
   - `app/services/github_service.py`: Constant-time HMAC-SHA256 signature verification (`secrets`/`hmac.compare_digest`) + `delivery_id` idempotency.
   - `app/core/logging.py`: Structlog JSON logging in production with sensitive key and API key pattern redaction.
   - `app/core/errors.py`: Masks unhandled exceptions in HTTP responses while returning `request_id`.

---

## 4. Missing Infrastructure & Verified Deployment Blockers

Inspection of the actual codebase against `docker-compose.yml`, Dockerfiles, and production requirements uncovered **16 concrete blockers and gaps**:

### Critical Deployment Blockers (Will Fail at Runtime)

1. **`DATABASE_URL` Driver Mismatch (`docker-compose.yml`)**:
   - `docker-compose.yml` defaults `api` and `worker` `DATABASE_URL` to `postgresql+asyncpg://...`, but `backend/pyproject.toml` only includes `psycopg[binary]>=3.2.0` (`postgresql+psycopg://...`). `asyncpg` is not installed; containers crash on DB connection unless overridden.
2. **CORS Environment Variable Name Mismatch (`docker-compose.yml`)**:
   - `docker-compose.yml` sets `ALLOWED_ORIGINS`, whereas `backend/app/config.py` reads `FRONTEND_ORIGINS` (`extra="ignore"`). `ALLOWED_ORIGINS` is silently ignored, leaving `FRONTEND_ORIGINS` stuck at `http://localhost:5173`.
3. **Self-Contained Docker Build Failure (`backend/Dockerfile`)**:
   - `backend/Dockerfile` executes `COPY tools/axe/node_modules/axe-core/ ...`, which is in `.gitignore`. Any clean clone or cloud builder (CI, Railway, Render, VPS) that has not manually run `cd tools/axe && npm ci` fails to build `api` and `worker`.
4. **Missing Shared Persistent Artifact Volume (`/app/storage`)**:
   - `storage_service.py` writes screenshots (`screenshots/{scan_id}/{page_id}.png`) and remediation comparison images (`remediations/{rem_id}/{before|after}.png`) to `ARTIFACT_STORAGE_DIR` (`/app/storage`). Neither `backend/Dockerfile` creates `/app/storage` with `accessguard` ownership nor does `docker-compose.yml` mount a shared volume between `api` and `worker`. Screenshots captured by `worker` cannot be read by `api` (404) and do not survive container restarts.
5. **Browser `<img>` Auth Failure on Protected Screenshot Endpoints**:
   - `VisualHeatmapViewer.tsx` and `LiveComparisonModal.tsx` load screenshots directly via `<img src="/api/v1/scans/.../screenshot" />` and `<img src="/api/v1/remediations/.../screenshots/{variant}" />`.
   - Those endpoints require `Authorization: Bearer <token>` via `CurrentUserDep`, while access tokens live only in JS memory (`inMemoryToken`). Standard `<img>` tags omit the `Authorization` header, causing 401 errors in live browsers.
6. **Celery Async Event Loop & Global SQLAlchemy Engine Lifecycle (`tasks.py` / `session.py`)**:
   - `run_scan_task` calls `asyncio.run(execute_scan_pipeline(...))` per task, while `app/db/session.py` caches a process-global `_engine` with a connection pool. Subsequent tasks in the same Celery worker process reuse a pool bound to a closed event loop, risking `Event loop is closed` errors.
7. **Unawaited Coroutine Bug on Failed Crawl Page (`backend/app/workers/tasks.py:240`)**:
   - When `crawled_page.error` is set, `persist_page_audit_results(..., audit_result=execute_axe_audit(browser_page))` calls `async def execute_axe_audit` without `await`, passing a coroutine object that breaks persistence.
8. **Cross-Container Scan Cancellation Broken (`tasks.py` / `scans.py`)**:
   - `request_scan_cancellation()` writes to an in-process Python `set` (`_active_cancellations`) inside the `api` container, which the separate `worker` container cannot see.

### Functional & Operational Gaps

9. **Missing Celery Beat Scheduler for `ScanSchedule`**:
   - Recurring regression schedules can be created in PostgreSQL (`scan_schedules`), but no Celery Beat service or periodic dispatch task exists to trigger due scans or evaluate regression notifications automatically.
10. **No `.dockerignore` Files**:
    - Docker build context includes `backend/.venv`, `frontend/node_modules`, `.git`, and `artifacts/`, dramatically slowing builds and risking accidental context bloat.
11. **Missing HTTP Rate-Limiting Middleware**:
    - `RateLimitError` is defined in `errors.py`, but no rate-limiting middleware protects `/api/v1/auth/*`, `/scans`, or `/github/webhook`.
12. **Split-Origin Deployment Limitations (`nginx.conf`, `client.ts`, `auth.py`)**:
    - `frontend/nginx.conf` hardcodes `proxy_pass http://api:8000/api/` (Docker-internal DNS only) and `SSE` location `/api/v1/scans/events/` does not match `/api/v1/scans/{id}/events`.
    - `frontend/src/api/client.ts` hardcodes `baseURL: "/api/v1"` without `VITE_API_BASE_URL` support.
    - `auth.py` refresh cookie uses `samesite="lax"` and `path="/api/v1/auth"` with no configurable `COOKIE_DOMAIN` or `COOKIE_SAMESITE`.
13. **Knowledge Base (`wcag_knowledge`) & HuggingFace Embedding Cold Start**:
    - `Qdrant` starts with an empty collection until `backend/scripts/ingest_knowledge.py` runs. `EmbeddingService` downloads `sentence-transformers/all-MiniLM-L6-v2` at first use unless pre-cached or ingested ahead of time.
14. **Container & Host Security Exposure in `docker-compose.yml`**:
    - Ports `5432` (PostgreSQL), `6379` (Redis), and `6333` (Qdrant) are bound to `0.0.0.0` by default, Redis has no authentication password configured, and `worker` lacks a Docker healthcheck.
15. **CI/CD Gaps (`.github/workflows/ci.yml`)**:
    - `mypy` is missing from `ci.yml`, Docker compose runtime health + real Chromium scan verification is not tested in CI, and no staging/production release workflow exists.
16. **Domain Verification & GitHub Secret Encryption Notes**:
    - Real scans require DNS TXT verification (`_accessguard-verification.<domain>`) on a public domain (cannot scan unverified domains unless `TEST_ALLOW_LOOPBACK=true` in non-production with verified/seeded DB records).
    - `GitHubIntegration.access_token` and `webhook_secret` are stored plaintext in PostgreSQL (no token encryption key is currently implemented in `Settings`).

---

## 5. External Service Dependencies

| Dependency | Purpose | Required for Core App? | Notes |
|---|---|---|---|
| **PostgreSQL 16** | Primary relational database | **Mandatory** | Must persist across deploys; Alembic `0001`–`0012`. |
| **Redis 7** | Celery broker, result backend, rate limiting / cancellation coordination | **Mandatory** | Must restrict public network access. |
| **Qdrant** | Dense vector search for WCAG RAG & Assistant | **Recommended (Mandatory for full RAG)** | Falls back to `:memory:` if unreachable, losing persistence. |
| **LLM API (`Gemini` or `Groq`)** | AI remediation proposals, autonomous investigations, conversational assistant | **Mandatory in real production** (`mock` allowed for dev/testing only) | `LLM_PROVIDER=gemini` (`GEMINI_API_KEY`) or `groq` (`GROQ_API_KEY`). |
| **Public DNS Resolver** | Domain ownership TXT verification & SSRF IP pre-resolution | **Mandatory** | Outbound UDP/TCP 53 from `api` and `worker`. |
| **Public HTTP/HTTPS Egress** | Playwright crawling target websites & W3C knowledge ingestion | **Mandatory** | Filtered by `target_policy.py` SSRF guards. |
| **GitHub API (Optional)** | Posting PR accessibility review comments | Optional | Uses per-project token when configured. |

---

## 6. Required Secrets & Sensitive Configuration

- `JWT_SECRET_KEY` (min 32 chars in production; must not contain `local-dev-secret`)
- `POSTGRES_PASSWORD` / `DATABASE_URL` (must not contain `change-me` in production)
- `REDIS_PASSWORD` / authenticated `REDIS_URL` (for production broker hardening)
- `GEMINI_API_KEY` and/or `GROQ_API_KEY` (based on `LLM_PROVIDER`)
- `QDRANT_API_KEY` (if using managed Qdrant Cloud instead of private-network Qdrant)
- Per-project GitHub webhook secrets & PATs (configured at runtime via UI/API; stored in DB)

---

## 7. Required Ports & Network Topology

| Service | Internal Port | Public Exposure (Production) | Notes |
|---|---|---|---|
| `frontend` (Nginx / Reverse Proxy) | `80` / `443` | **Yes** (`80` redirects to `443`) | Terminates TLS (or behind platform TLS proxy), serves SPA, proxies `/api/` to backend. |
| `api` (FastAPI) | `8000` | Only via HTTPS reverse proxy (or `api.<domain>`) | Must NOT be exposed unencrypted in production. |
| `worker` (Celery + Chromium) | None | **No** | Outbound HTTP/HTTPS/DNS only (SSRF-filtered). |
| `beat` (Celery Beat) | None | **No** | Connects to Redis + PostgreSQL only. |
| `postgres` | `5432` | **NEVER public** | Internal private network / VPC only. |
| `redis` | `6379` | **NEVER public** | Internal private network / VPC only. |
| `qdrant` | `6333` | **NEVER public** | Internal private network / VPC only. |

---

## 8. Estimated Resource Requirements

Running headless Chromium + Playwright + `sentence-transformers` (`all-MiniLM-L6-v2` PyTorch/ONNX) + PostgreSQL + Redis + Qdrant imposes concrete RAM minimums:

| Service | Minimum (Staging / Low Traffic) | Recommended (Production) | Key Driver |
|---|---|---|---|
| `api` | 1.0 GB RAM / 0.5–1 vCPU | 1.5–2.0 GB RAM / 1 vCPU | FastAPI + PyTorch/SentenceTransformers in memory (~400–600 MB) + SnapshotValidator Chromium if triggered. |
| `worker` | 1.5 GB RAM / 1 vCPU | 2.0–4.0 GB RAM / 2 vCPU | Headless Chromium (`--concurrency=2` max) + axe-core + screenshots + multi-viewport scans. |
| `beat` | 128–256 MB RAM / 0.1 vCPU | 256 MB RAM / 0.25 vCPU | Lightweight scheduler process. |
| `postgres` | 512 MB RAM / 0.5 vCPU | 1.0 GB RAM / 1 vCPU | 16+ tables, JSONB findings, WAL + backups. |
| `redis` | 128–256 MB RAM / 0.25 vCPU | 512 MB RAM / 0.5 vCPU | Celery queues + rate limit counters. |
| `qdrant` | 512 MB RAM / 0.5 vCPU | 1.0 GB RAM / 1 vCPU | WCAG 2.2 + APG vector index. |
| `frontend` | 128 MB RAM / 0.1 vCPU | 256 MB RAM / 0.25 vCPU | Nginx static serving + proxy. |
| **Total Stack** | **~4.0 GB RAM / 2–4 vCPU** | **~6.5–8.0 GB RAM / 4+ vCPU** | Exceeds typical 512 MB PaaS free tiers! |
