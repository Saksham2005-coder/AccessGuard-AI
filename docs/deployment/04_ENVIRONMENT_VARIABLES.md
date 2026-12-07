# Stage 4 — Environment Variables & Secret Management

**Project:** AccessGuard AI  
**Verified Against:** `backend/app/config.py`, `backend/app/scanner/axe_runner.py`, `frontend/src/api/client.ts`, `docker-compose.yml`, `docker-compose.prod.yml`

---

## 1. Complete Environment Variable Reference

| Name | Required | Purpose | Example Format | Secret | Used By | Production Notes |
|---|---|---|---|---|---|---|
| `APP_ENV` | Yes | Runtime environment mode (`development`, `test`, `production`) | `production` | No | Backend, Worker, Beat | Enables JSON logs, disables `/docs` & `/redoc`, enforces `validate_runtime_security()`. |
| `APP_NAME` | No | Service display name | `AccessGuard AI` | No | Backend | Returned in OpenAPI/health metadata. |
| `APP_VERSION` | No | Application release version | `1.0.0` | No | Backend | Returned by `/health/ready`. |
| `API_V1_PREFIX` | No | Base path prefix for v1 routes | `/api/v1` | No | Backend | Must match frontend `VITE_API_BASE_URL`. |
| `LOG_LEVEL` | No | Python logging verbosity | `INFO` | No | Backend, Worker, Beat | Use `INFO` or `WARNING` in production. |
| `FRONTEND_ORIGINS` | Yes | Allowed CORS origins (comma-separated or JSON array) | `https://app.example.com` | No | Backend | Must match exact scheme + host + port of browser origin. |
| `VITE_API_BASE_URL` | No | Frontend API base URL baked at Vite build time | `/api/v1` | No | Frontend (Build) | Use `/api/v1` behind Caddy/Nginx proxy; use full `https://api...` only for split-origin hosting. Never put secrets in `VITE_*`. |
| `APP_DOMAIN` | Yes (Prod) | Public hostname for Caddy TLS certificate issuance | `app.example.com` | No | Caddy | Used by `docker-compose.prod.yml` (`Caddyfile`). |
| `POSTGRES_USER` | Yes | PostgreSQL superuser/app username | `accessguard` | No | Postgres container | Used during initial DB cluster creation. |
| `POSTGRES_PASSWORD` | Yes | PostgreSQL password | `<32-char-random>` | **Yes** | Postgres container | Must NOT be `change-me` in production. |
| `POSTGRES_DB` | Yes | PostgreSQL database name | `accessguard` | No | Postgres container | Created at init time. |
| `DATABASE_URL` | Yes | Async SQLAlchemy + `psycopg` DSN | `postgresql+psycopg://user:pass@postgres:5432/accessguard` | **Yes** | Backend, Worker, Beat, Alembic | Uses `postgresql+psycopg://` (`psycopg3`). Rejected at startup if `change-me` appears in production. |
| `DB_POOL_SIZE` | No | SQLAlchemy async pool base size | `5` | No | Backend, Worker | Keep conservative (`5`–`10`) across API + Worker containers. |
| `DB_MAX_OVERFLOW` | No | SQLAlchemy async pool max overflow | `10` | No | Backend, Worker | Total max connections = `(DB_POOL_SIZE + DB_MAX_OVERFLOW) * replicas`. |
| `REDIS_PASSWORD` | Yes (Prod) | Redis `requirepass` password | `<32-char-random>` | **Yes** | Redis (`prod`), Backend, Worker, Beat | Enforced in `docker-compose.prod.yml`. |
| `REDIS_URL` | Yes | Celery broker/backend & rate-limiter Redis URI | `redis://:pass@redis:6379/0` | **Yes** | Backend, Worker, Beat | Embeds `REDIS_PASSWORD` when auth is enabled. |
| `QDRANT_URL` | Yes | Qdrant HTTP endpoint | `http://qdrant:6333` | No | Backend, Worker | Internal Docker network URL; never exposed publicly. |
| `QDRANT_COLLECTION` | No | Vector collection name for WCAG chunks | `wcag_knowledge` | No | Backend | Must match ingestion script target. |
| `JWT_SECRET_KEY` | Yes | HS256 JWT signing secret | `<64-char-hex>` | **Yes** | Backend | Production requires >=32 chars and rejects default `local-dev-secret`. |
| `JWT_ALGORITHM` | No | JWT signing algorithm | `HS256` | No | Backend | Keep `HS256`. |
| `JWT_ACCESS_TOKEN_MINUTES` | No | Access token TTL in minutes | `30` | No | Backend | Short-lived; kept in JS memory only. |
| `JWT_REFRESH_TOKEN_DAYS` | No | Refresh token TTL in days | `7` | No | Backend | Stored hashed (SHA-256) in `refresh_sessions` + HttpOnly cookie. |
| `COOKIE_SECURE` | Yes | Sets `Secure` attribute on refresh cookie | `true` | No | Backend | **Must be `true` in production** (`validate_runtime_security()` enforces this). |
| `COOKIE_DOMAIN` | No | Optional cookie `Domain` attribute | `.example.com` | No | Backend | Leave empty for same-origin proxy; set `.domain.com` only for `app.` + `api.` subdomain split. |
| `COOKIE_SAMESITE` | No | Cookie `SameSite` policy (`lax`, `strict`, `none`) | `lax` | No | Backend | Keep `lax` with same-origin proxy. `none` requires `COOKIE_SECURE=true`. |
| `RATE_LIMIT_ENABLED` | No | Enable HTTP rate-limiting middleware | `true` | No | Backend | Keep `true` in staging and production. |
| `RATE_LIMIT_AUTH_PER_MINUTE` | No | Max POST auth requests/min/IP | `30` | No | Backend | Protects login, register, refresh. |
| `RATE_LIMIT_SCAN_PER_MINUTE` | No | Max POST scan creations/min/IP | `20` | No | Backend | Prevents scan queue flooding. |
| `RATE_LIMIT_WEBHOOK_PER_MINUTE` | No | Max GitHub webhook deliveries/min/IP | `120` | No | Backend | Protects webhook endpoint. |
| `LLM_PROVIDER` | Yes | Active AI adapter (`mock`, `gemini`, `groq`) | `gemini` | No | Backend, Worker | Use `gemini` or `groq` in staging/prod; `mock` only in offline tests. |
| `GEMINI_API_KEY` | Conditional | Google Gemini API key | `AIzaSy...` | **Yes** | Backend, Worker | Required if `LLM_PROVIDER=gemini`. Redacted automatically in logs. |
| `GEMINI_MODEL` | No | Override Gemini model ID | `gemini-3.5-flash` | No | Backend, Worker | Optional; defaults to `gemini-3.5-flash`. |
| `GROQ_API_KEY` | Conditional | Groq API key | `gsk_...` | **Yes** | Backend, Worker | Required if `LLM_PROVIDER=groq`. Redacted automatically in logs. |
| `GROQ_MODEL` | No | Override Groq model ID | `llama-3.3-70b-versatile` | No | Backend, Worker | Optional. |
| `EMBEDDING_MODEL` | No | HuggingFace SentenceTransformer model | `sentence-transformers/all-MiniLM-L6-v2` | No | Backend | Cached in `huggingface_cache` volume. |
| `RERANKER_ENABLED` | No | Enable cross-encoder reranking | `false` | No | Backend | Keep `false` on <=8 GB RAM nodes to save memory. |
| `RERANKER_MODEL` | No | Cross-encoder model if enabled | `cross-encoder/ms-marco-MiniLM-L-6-v2` | No | Backend | Only loaded if `RERANKER_ENABLED=true`. |
| `MAX_SCAN_PAGES` | No | Hard upper bound on pages per crawl | `20` | No | Backend, Worker | Bounded `[1, 100]`. |
| `MAX_CRAWL_DEPTH` | No | Hard upper bound on crawl BFS depth | `2` | No | Backend, Worker | Bounded `[0, 5]`. |
| `PAGE_TIMEOUT_SECONDS` | No | Per-page Playwright audit timeout | `25` | No | Worker | Bounded `[5, 120]`. |
| `SCAN_TOTAL_TIMEOUT_SECONDS` | No | Overall scan hard timeout | `300` | No | Worker | Celery soft limit = `N`, hard limit = `N + 30`. |
| `MAX_RESPONSE_BYTES` | No | Max HTTP document bytes per page | `5000000` | No | Worker | Prevents memory exhaustion on large pages. |
| `MAX_HTML_EVIDENCE_CHARS` | No | Max HTML characters persisted per snippet | `12000` | No | Worker | Bounds DB storage & prompt sizes. |
| `CELERY_WORKER_CONCURRENCY` | No | Worker process concurrency | `2` | No | Worker | Keep `2` on 2–4 vCPU nodes to prevent Chromium OOM. |
| `ARTIFACT_STORAGE_DIR` | Yes | Shared path for screenshots & simulations | `/app/storage` | No | Backend, Worker | Backed by shared Docker volume `artifact_storage`. |
| `AXE_BUNDLE_PATH` | Yes | Path to pinned `axe-core` `axe.min.js` | `/app/tools/axe/node_modules/axe-core/axe.min.js` | No | Backend, Worker | Bundled inside `backend/Dockerfile`. |
| `TEST_ALLOW_LOOPBACK` | Yes | Allow scanning `127.0.0.1` / `localhost` | `false` | No | Backend, Worker | **Must be `false` in production** (`validate_runtime_security()` & `target_policy.py` enforce this). |
| `BACKEND_IMAGE` | No | Backend/Worker/Beat Docker image ref | `ghcr.io/.../accessguard-backend:sha-...` | No | Compose / CD | Immutable SHA tag in staging/prod. |
| `FRONTEND_IMAGE` | No | Frontend Docker image ref | `ghcr.io/.../accessguard-frontend:sha-...` | No | Compose / CD | Immutable SHA tag in staging/prod. |

---

## 2. Secret Generation & Hygiene Rules

Generate cryptographically strong secrets before configuring Staging or Production:

```bash
# JWT signing key (64 hex chars / 256-bit+)
openssl rand -hex 32

# PostgreSQL password
openssl rand -base64 24 | tr -d '/+='

# Redis password
openssl rand -base64 24 | tr -d '/+='
```

### Verification Checklist
- `.gitignore` excludes `.env`, `.env.*`, `*.pem`, `*.key` (preserving only `!.env.example`).
- Git history scan confirmed zero `.env` files or credentials were ever committed (`39ebd44`, `bdbdb8e`).
- Structlog (`backend/app/core/logging.py`) redacts sensitive dictionary keys (`password`, `token`, `secret`, `api_key`, `gemini_api_key`, `groq_api_key`, `jwt_secret_key`) and raw API key regex patterns (`AIzaSy...`, `AQ....`, `gsk_...`).
- Server `.env` files on VPS must be owned by root/deploy user with `chmod 600 .env`.
- Note on per-project GitHub integrations: Webhook secrets (`whsec_...`) and optional PATs are created per project via the UI/API and stored in `github_integrations`. Use fine-grained PATs scoped strictly to pull request comments on the target repository.
