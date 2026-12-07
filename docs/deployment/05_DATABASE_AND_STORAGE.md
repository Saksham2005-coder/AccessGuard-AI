# Stage 5 — Database & Persistent Storage Runbook

**Database Engine:** PostgreSQL 16 (`postgres:16-alpine`), SQLAlchemy 2.0 Async (`psycopg[binary]`), Alembic (`0001`–`0012`)  
**Vector Store:** Qdrant `v1.11.3` (`wcag_knowledge` collection)  
**Artifact Storage:** Local filesystem root `ARTIFACT_STORAGE_DIR=/app/storage` shared via `artifact_storage` Docker volume

---

## 1. Migration Chain Verification (Code Inspection)

Inspected `backend/alembic/env.py` and all 12 files in `backend/alembic/versions/`:
- Chain is strictly linear from `0001_initial_auth` (`down_revision = None`) through `0012_add_compliance_passports` (`down_revision = "0011_add_scan_viewport_runs"`).
- `alembic/env.py` uses `settings.DATABASE_URL` (`postgresql+psycopg://...`) with `pool.NullPool` during migrations.
- **Deployment Rule:** Always execute `alembic upgrade head` as a single release hook **before** rolling `api`, `worker`, and `beat`:
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm --no-deps api alembic upgrade head
  ```

---

## 2. Persistent Storage Inventory

| Volume | Mount Path | Services | Contents | Survival Requirement |
|---|---|---|---|---|
| `postgres_data` | `/var/lib/postgresql/data` | `postgres` | Users, projects, verifications, scans, findings, remediations, schedules, passports | **Critical (Must Persist)** |
| `redis_data` | `/data` | `redis` | Celery AOF persistence (`--appendonly yes`) | Recommended |
| `qdrant_data` | `/qdrant/storage` | `qdrant` | `wcag_knowledge` embeddings | **Critical (or re-ingestable via `scripts/ingest_knowledge.py`)** |
| `artifact_storage` | `/app/storage` | `api`, `worker` | Page screenshots (`screenshots/{scan_id}/{page_id}.png`), remediation comparisons (`remediations/{id}/{before\|after}.png`), cached screen-reader/keyboard JSON | **Critical (Must Persist & Be Shared Between `api` and `worker`)** |
| `huggingface_cache` | `/home/accessguard/.cache/huggingface` | `api`, `worker` | Cached `sentence-transformers/all-MiniLM-L6-v2` weights | Performance cache |
| `caddy_data` | `/data` | `caddy` (prod) | Let's Encrypt TLS certificates | **Critical (Prod)** |

All artifact downloads (`GET /api/v1/scans/{scan_id}/pages/{page_id}/screenshot`, `GET /api/v1/remediations/{remediation_id}/screenshots/{variant}`) enforce tenant ownership (`owner_id == current_user.id`), path traversal protection (`resolve_artifact_path`), and Bearer JWT authentication (`useAuthorizedImage` hook in frontend).

---

## 3. Backup & Restoration Procedures

### PostgreSQL Backup & Restore
```bash
# Create compressed logical backup
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U "${POSTGRES_USER:-accessguard}" "${POSTGRES_DB:-accessguard}" \
  | gzip > "/opt/accessguard/backups/pg-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"

# Restore into a fresh target database (test/DR verification)
gunzip -c /opt/accessguard/backups/pg-YYYYMMDDTHHMMSSZ.sql.gz | \
  docker compose exec -T postgres psql -U "${POSTGRES_USER:-accessguard}" -d accessguard_restore_test
```

### Artifact & Qdrant Backups
```bash
# Archive shared /app/storage volume
docker run --rm -v accessguard-ai_artifact_storage:/source:ro -v /opt/accessguard/backups:/backup alpine \
  tar czf /backup/artifacts-$(date -u +%Y%m%dT%H%M%SZ).tar.gz -C /source .

# Trigger Qdrant snapshot
docker compose exec -T api curl -fsS -X POST "http://qdrant:6333/collections/wcag_knowledge/snapshots"
```

### Targets & Retention (Recommended)
- **RPO:** 24 hours (daily automated backup; optionally hourly WAL or 6h `pg_dump` once active users grow).
- **RTO:** < 30 minutes (provision VPS, restore `pg_dump` + `artifact_storage` tarball, deploy immutable SHA images).
- **Retention:** 7 daily backups + 4 weekly backups + pre-release backups before every production migration, synced encrypted to Cloudflare R2 (`10 GB` free tier).

---

## 4. Verification Status

- **SQLite Migration & Schema Suite:** Verified via `pytest` (`295 passed`).
- **Live Docker PostgreSQL Clean Migration, Restart Persistence & Backup/Restore Rehearsal:** **PENDING** (blocked locally by Docker Desktop `500 Internal Server Error` / `C:` `3.53 GB` free space; must be executed once Docker Desktop is restarted or on the Staging VPS before Production launch).
