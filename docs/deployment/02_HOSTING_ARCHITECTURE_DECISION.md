# Stage 2 — Hosting Architecture Decision

**Project:** AccessGuard AI  
**Decision Date:** 2026-12-02  
**Status:** Recommendation Ready (Pending User Hosting Account & Budget Approval)

---

## 1. Workload Constraints Driving Hosting Selection

From Stage 1 inspection of the actual codebase, AccessGuard AI is **not** a lightweight stateless CRUD app. Any viable hosting platform **must** support:

1. **7 Coordinated Runtime Processes:** `frontend` (Nginx/TLS), `api` (FastAPI), `worker` (Celery + Playwright Chromium), `beat` (Celery Beat scheduler), `postgres` (PostgreSQL 16), `redis` (Redis 7), and `qdrant` (Qdrant vector DB).
2. **Heavy Memory Footprint (~4.0 GB min staging / ~6.5–8.0 GB recommended production):**
   - Headless Chromium + `axe-core` + multi-viewport screenshots (`worker`).
   - `sentence-transformers/all-MiniLM-L6-v2` + PyTorch embeddings (`api`).
   - PostgreSQL 16, Redis 7, and Qdrant vector index.
3. **Shared Persistent Artifact Storage (`/app/storage`):**
   - Currently, `worker` writes page screenshots (`screenshots/{scan_id}/{page_id}.png`) and `api` writes remediation comparison screenshots (`remediations/{rem_id}/{before|after}.png`) and serves them from local filesystem `ARTIFACT_STORAGE_DIR` (`storage_service.py`).
   - Both `api` and `worker` must read/write the **same** persistent storage volume (unless refactored to S3/R2 object storage).
4. **Always-On Background Execution & Long-Lived SSE:**
   - Scans run up to 300s (`SCAN_TOTAL_TIMEOUT_SECONDS`), SSE streams progress events, and Celery Beat must run 24/7 without free-tier sleep/spin-down.

---

## 2. Hosting Provider Evaluation Matrix

| Requirement | Importance | Railway | Render | AWS (ECS + RDS + EFS) | Docker Cloud VPS (Hetzner / DO + Caddy) |
|---|---|---|---|---|---|
| FastAPI support | Mandatory | Yes (Docker) | Yes (Docker) | Yes (ECS Fargate) | Yes (Docker Compose) |
| React frontend support | Mandatory | Yes (Nginx / Static) | Yes (Static Site free) | Yes (S3 + CloudFront / Nginx) | Yes (Nginx + Caddy) |
| PostgreSQL persistence | Mandatory | Yes (Managed / Volume) | Yes (Paid; free expires after 30 days) | Yes (RDS) | Yes (Container volume + off-site pg_dump) |
| Redis support | Mandatory | Yes | Yes (Paid; free 25 MB, no persistence) | Yes (ElastiCache) | Yes (Container volume + AOF) |
| Background workers | Mandatory | Yes | Yes (Paid worker service) | Yes (ECS Worker Task) | Yes (Docker Compose service) |
| Celery Beat scheduling | Mandatory | Yes (extra service) | Yes (extra worker service) | Yes (ECS Task) | Yes (Docker Compose service) |
| Playwright & Chromium | Mandatory | Yes (Custom Dockerfile) | Limited on starter RAM; needs >=2 GB plan | Yes (Fargate >=2 GB task) | Yes (Native container with `--ipc=host` / `/dev/shm`) |
| Shared persistent storage (`/app/storage`) | Required | **No** (Volumes attach to 1 service only; requires S3/R2 refactor or merged container) | **No** (Disks attach to 1 service only; requires S3/R2 refactor) | Yes (Amazon EFS shared across tasks) | **Yes** (Native shared Docker volume across `api` & `worker`) |
| HTTPS | Mandatory | Automatic | Automatic | ACM + ALB | Automatic (Let's Encrypt via Caddy) |
| Secrets & Logs | Mandatory | Built-in | Built-in | Secrets Manager + CloudWatch | `.env` with `0600` perms + JSON logs + optional free monitoring |
| Backups | Mandatory (Prod) | Volume snapshots (Pro) / pg_dump | Paid Postgres backups | Automated RDS snapshots | Automated `pg_dump` + off-site encrypted R2/B2 sync |
| Free tier viability | Info | **No** ($5 trial credit; insufficient for 4+ GB RAM 24/7) | **No** (Free web sleeps, free Redis 25 MB volatile, free PG expires 30d, no free workers) | **No** (Free tier 750h t2.micro 1 GB RAM cannot run stack) | **No** (Unless Oracle Cloud Always Free ARM 24 GB RAM, subject to capacity & ARM Chromium compatibility) |
| Paid starting / estimated monthly cost | High | **~$35–$65 / mo** (usage-based for ~4–6 GB RAM + 7 services) | **~$55–$90 / mo** (Web Standard $25 + Worker Standard $25 + PG Basic $7 + Key Value $10 + Disk + Qdrant) | **~$95–$160+ / mo** (RDS + ElastiCache + ALB + NAT + ECS Fargate + EFS) | **~$8–$18 / mo** (Hetzner 4 vCPU / 8 GB RAM) or **~$24–$48 / mo** (DigitalOcean) |
| Scaling | Important | Vertical + Horizontal (with S3 refactor) | Vertical + Horizontal (with S3 refactor) | Auto-scaling across AZs | Vertical up to 64+ GB RAM; easy split to Managed DB + S3 later |
| Rollback | Important | One-click deploy rollback | One-click deploy rollback | ECS task definition revision rollback | Immutable image tag (`SHA`) + `docker compose up -d` rollback |
| Deployment complexity | Important | Low–Medium | Low–Medium (blocked by shared disk) | High | Low–Medium (standard Docker Compose + Caddy) |

---

## 3. Why Free Tiers Cannot Run AccessGuard AI

- **Render Free / Fly Free / Railway Trial:** 256–512 MB RAM containers immediately OOM-kill when PyTorch loads `all-MiniLM-L6-v2` (~400–600 MB) alongside Playwright Chromium (~400–800 MB per context).
- **Render Free Web Services:** Spin down after 15 minutes of inactivity (killing SSE streams, GitHub webhooks, and Celery workers) and do not support background workers on free tier.
- **Render Free PostgreSQL:** Expires and deletes after 30 days.

---

## 4. Recommended Hosting Architecture

### Primary Recommendation: **Docker Cloud VPS (Hetzner Cloud or DigitalOcean) + Caddy Reverse Proxy + Off-Site Backups (Cloudflare R2)**

**Why this is the best fit for AccessGuard AI right now:**
1. **Runs the exact validated architecture without rewriting application storage:** Both `api` and `worker` share a persistent Docker volume (`artifact_storage:/app/storage`) out of the box.
2. **Lowest cost with genuine production headroom:**
   - **Staging VPS:** 2 vCPU / 4 GB RAM (e.g., Hetzner CX22 ~€4.35 / **~\$5/mo**, or DigitalOcean 4 GB **$24/mo**).
   - **Production VPS:** 4 vCPU / 8 GB RAM, 80–160 GB NVMe SSD (e.g., Hetzner CX32 ~€7.50 / **~\$8.50/mo** or CPX31 ~**\$15/mo**, or DigitalOcean 4 vCPU / 8 GB **$48/mo**).
   - **Off-Site Backups (Cloudflare R2):** 10 GB/month **Free tier** (encrypted `pg_dump`, Qdrant snapshots, and `/app/storage` archives).
   - **Domain Registration:** ~**\$10–\$15/year** (~**\$1/mo** amortized).
   - **LLM API (`Gemini` or `Groq`):** Free/low-cost developer tiers for early invited users; usage-capped.
   - **Estimated Total Monthly Cost (Hetzner Prod + Staging):** **~\$15–\$25/month** total for both environments, or **~\$10–\$15/month** for single production VPS (plus optional staging).
3. **Zero Cold Starts, Full Chromium Support, Private Networking:** PostgreSQL, Redis, and Qdrant remain strictly isolated inside the Docker bridge network (`127.0.0.1`/internal only), while Caddy provides automatic TLS 1.3 / Let's Encrypt HTTPS and HTTP→HTTPS redirects.

### Alternative Recommendation (If Managed PaaS Is Preferred): **Railway** (or **Cloudflare Pages + Railway/VPS**)
- If you prefer zero server OS maintenance and want PaaS deployments from GitHub:
  - Requires keeping `api` + `worker` sharing storage (or adding an S3/R2 adapter to `storage_service.py`), plus managed Postgres, Redis, Qdrant, Beat, and Frontend.
  - Estimated monthly cost: **~\$35–\$65/month** per environment.

---

## 5. Assumptions & Migration Path

- **Assumptions:**
  - Early launch serves invited users (low-to-moderate concurrent scans, `--concurrency=2`).
  - Users are comfortable managing a single Linux VPS (Ubuntu 24.04 LTS + Docker Engine + UFW firewall + unattended security upgrades).
- **Future Scale-Out Path (Zero Lock-In):**
  - Because everything is containerized and clean, scaling beyond one VPS later only requires pointing `DATABASE_URL` to Managed PostgreSQL, `REDIS_URL` to Managed Redis, `QDRANT_URL` to Qdrant Cloud, and adding an S3/R2 backend to `storage_service.py`.

---

## 6. Explicit Approval Required Before Provisioning

No cloud resources or domains have been provisioned or purchased. Once local Docker validation (Stages 3–6) passes, please confirm:
1. Preferred provider (**Hetzner Cloud**, **DigitalOcean**, **Railway**, or **AWS**) and monthly budget.
2. Whether you already have a VPS/cloud account and domain name for Staging & Production.
