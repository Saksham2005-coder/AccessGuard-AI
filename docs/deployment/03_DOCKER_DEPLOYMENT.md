# Stage 3 — Docker & Containerization Report

**Status:** Configurations Implemented & Validated (`docker compose config`, `frontend` image built); **Live Local Runtime Blocked by Host Disk Space / Docker Desktop Engine Error**

---

## 1. Container Architecture Implemented

| Service | Container | Image / Build | Port(s) | Key Hardening & Configuration |
|---|---|---|---|---|
| `postgres` | `accessguard-postgres` | `postgres:16-alpine` | `127.0.0.1:5432` (`none` in prod) | `postgres_data` volume, `pg_isready` healthcheck, log rotation (`20m` x `5`). |
| `redis` | `accessguard-redis` | `redis:7-alpine` | `127.0.0.1:6379` (`none` in prod) | `--appendonly yes`, `--maxmemory-policy noeviction` (safe for Celery broker), `requirepass` in `docker-compose.prod.yml`. |
| `qdrant` | `accessguard-qdrant` | `qdrant/qdrant:v1.11.3` | `127.0.0.1:6333` (`none` in prod) | `qdrant_data` volume, TCP 6333 healthcheck. |
| `api` | `accessguard-api` | `backend/Dockerfile` (`python:3.12-slim-bookworm`) | `127.0.0.1:8000` (`none` in prod) | Non-root `accessguard` (`UID 10001`), CPU-only PyTorch, bundled `axe-core 4.14.0`, Playwright Chromium + OS deps, shared `artifact_storage:/app/storage`, `huggingface_cache`, `shm_size: 512mb`, `stop_grace_period: 30s`, `/health/live` healthcheck. |
| `worker` | `accessguard-worker` | `backend/Dockerfile` | None | Celery `--concurrency=2`, Chromium + `axe-core`, shared `artifact_storage:/app/storage`, `shm_size: 1gb`, `celery inspect ping` healthcheck, `stop_grace_period: 30s`. |
| `beat` | `accessguard-beat` | `backend/Dockerfile` | None | Celery Beat scheduler polling `ScanSchedule` every 60s (`dispatch_due_scheduled_scans`). |
| `frontend` | `accessguard-frontend` | `frontend/Dockerfile` (`node:22-alpine` -> `nginx:1.27-alpine`) | `3000:80` (`none` in prod) | Security headers, SPA fallback, unbuffered SSE proxy (`^/api/v1/scans/[^/]+/events$`), `/api/` & `/health/` proxies. |
| `caddy` (prod) | `accessguard-caddy` | `caddy:2.8-alpine` | `80`, `443` | Automatic Let's Encrypt TLS, HTTP->HTTPS redirect, HSTS, unbuffered SSE proxy (`infrastructure/caddy/Caddyfile`). |

---

## 2. Key Container & Runtime Fixes Applied

1. **`.dockerignore` created:** Excludes `.git`, `**/.venv`, `**/node_modules`, `artifacts/`, `docs/`, `scratch/`, and local DB files from build contexts.
2. **`backend/Dockerfile` made self-contained & CPU-optimized:**
   - Added `node:22-alpine` stage to `npm ci` pinned `axe-core 4.14.0` from `tools/axe/package*.json` so builds never fail on missing gitignored `node_modules`.
   - Installed locked CPU-only PyTorch wheel (`https://download.pytorch.org/whl/cpu`) alongside remaining `uv.lock` packages, avoiding ~2.5 GB of unused NVIDIA CUDA GPU packages.
   - Created `/app/storage` and `/home/accessguard/.cache/huggingface` owned by `accessguard:accessguard`.
3. **`docker-compose.yml` & `docker-compose.prod.yml`:**
   - Fixed `DATABASE_URL` driver default (`postgresql+asyncpg://` -> `postgresql+psycopg://`).
   - Fixed CORS variable name (`ALLOWED_ORIGINS` -> `FRONTEND_ORIGINS`).
   - Added shared `artifact_storage` volume between `api` and `worker`.
   - Added `beat` service for scheduled regression scans.
   - Bound local infra ports to `127.0.0.1` and stripped all internal host ports in `docker-compose.prod.yml`.

---

## 3. Verification Results & Local Blocker

| Check | Result | Notes |
|---|---|---|
| `docker compose config -q` | **PASS** | Validated both base `docker-compose.yml` and `docker-compose.prod.yml`. |
| `frontend` Docker image build | **PASS** | Built `accessguard-frontend:local` cleanly. |
| `backend` Docker image build & `docker compose up -d` | **BLOCKED (Host Disk / Docker Engine)** | Initial build before CPU-only PyTorch optimization exhausted free space on `C:` (`3.53 GB` free; `docker_data.vhdx` grew to `50.62 GB`), causing `dockerDesktopLinuxEngine` to return `500 Internal Server Error`. |

### Recovery Commands (Run After Restarting Docker Desktop & Pruning Old Build Cache)

```powershell
# 1. Restart Docker Desktop (or quit & reopen), then prune stalled build cache:
docker builder prune -af

# 2. Build and start the full stack with the optimized CPU-only Dockerfile:
docker compose build api frontend
docker compose up -d postgres redis qdrant
docker compose run --rm --no-deps api alembic upgrade head
docker compose up -d
docker compose ps
```
