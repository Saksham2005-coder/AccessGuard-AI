# Stage 6 — CI/CD & Automated Deployment Pipeline

**Workflows:**
- [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) — Continuous Integration (PRs & `main`)
- [`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml) — Staging & Production Release Pipeline
- [`.github/workflows/live-smoke.yml`](../../.github/workflows/live-smoke.yml) — Weekly / Manual Live Gemini Smoke Test

---

## 1. Continuous Integration (`ci.yml`)

Triggered on every push and pull request targeting `main`:

1. **`backend-checks`:**
   - Checks out repository, installs `uv 0.6.5`, Python `3.12`, and pinned `tools/axe` (`axe-core 4.14.0`).
   - Runs `uv sync --frozen` and `uv run playwright install --with-deps chromium`.
   - Enforces `uv run ruff check app/` and `uv run ruff format --check app/`.
   - Enforces `uv run mypy app/`.
   - Executes `uv run pytest tests/ -v` with `APP_ENV=test`, `LLM_PROVIDER=mock`, and SQLite in-memory DB.
2. **`frontend-checks`:**
   - Installs dependencies with `npm ci` (Node 22).
   - Runs `npm run lint` (ESLint), `npm run test -- --run` (Vitest), and `npm run build` (`tsc -b && vite build`).
3. **`container-checks`** (`needs: [backend-checks, frontend-checks]`):
   - Validates both `docker compose config -q` and production override (`docker-compose.prod.yml`).
   - Builds `api`, `worker`, `beat`, and `frontend` images.
   - Boots `postgres`, `redis`, `qdrant`, runs `alembic upgrade head`, boots `api`, `worker`, `beat`, `frontend`, and asserts `GET /health/ready` (`200`) and `GET http://127.0.0.1:3000/` (`200`) before tearing down.

---

## 2. Continuous Deployment (`deploy.yml`)

1. **`verify-and-publish`:**
   - Re-runs full backend (`ruff`, `mypy`, `pytest`) and frontend (`lint`, `test`, `build`) gates.
   - Tags images immutably using the commit SHA (`sha-<12chars>`) and pushes to GitHub Container Registry (`ghcr.io/<owner>/accessguard-backend:<tag>` and `accessguard-frontend:<tag>`).
2. **`deploy-staging`:**
   - Targets GitHub Environment `staging` when `target_environment == 'staging'`.
   - Pulls the exact immutable SHA images on the Staging VPS, runs `alembic upgrade head` as a single release step, and rolls containers with `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --remove-orphans`.
3. **`deploy-production`:**
   - Targets GitHub Environment `production`, which **must have Required Reviewers enabled** in GitHub Settings → Environments → `production`.
   - Takes a pre-release `pg_dump` backup before running `alembic upgrade head` and deploying the verified immutable SHA image tag.
   - Because `deploy-production` only runs on explicit manual dispatch + GitHub Environment approval, unverified commits never silently deploy to production.

---

## 3. Required GitHub Secrets & Environments

Configure in GitHub Repository → **Settings → Environments**:

| Environment | Protection Rule | Required Secrets |
|---|---|---|
| `staging` | Optional reviewers | `DEPLOY_SSH_HOST`, `DEPLOY_SSH_USER`, `DEPLOY_SSH_KEY` |
| `production` | **Required reviewers (Mandatory)** | `DEPLOY_SSH_HOST`, `DEPLOY_SSH_USER`, `DEPLOY_SSH_KEY` |
| Repository (optional) | — | `GEMINI_API_KEY` (for `live-smoke.yml`) |
