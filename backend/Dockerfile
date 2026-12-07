# Stage 1: Install pinned axe-core bundle cleanly regardless of host node_modules
FROM node:22-alpine AS axe-deps

WORKDIR /axe
COPY tools/axe/package.json tools/axe/package-lock.json ./
RUN npm ci --omit=dev

# Stage 2: Production container for AccessGuard AI Backend, Worker, and Beat
FROM python:3.12-slim-bookworm AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_LINK_MODE=copy \
    UV_COMPILE_BYTECODE=1 \
    UV_PYTHON_DOWNLOADS=never \
    PATH="/app/.venv/bin:$PATH" \
    PLAYWRIGHT_BROWSERS_PATH=/home/accessguard/.cache/ms-playwright \
    HF_HOME=/home/accessguard/.cache/huggingface \
    AXE_BUNDLE_PATH=/app/tools/axe/node_modules/axe-core/axe.min.js

# Install minimal system dependencies and curl for health checks
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Install uv binary from official distribution
COPY --from=ghcr.io/astral-sh/uv:0.6.5 /uv /uvx /bin/

# Create non-root user and group
RUN groupadd -g 10001 accessguard && \
    useradd -u 10001 -g accessguard -m -s /bin/bash accessguard

WORKDIR /app

# Copy dependency definition files first for optimal layer caching
COPY backend/pyproject.toml backend/uv.lock ./

# Install locked application dependencies (CPU-only PyTorch to avoid ~2.5GB CUDA GPU bloat)
RUN uv venv /app/.venv && \
    uv export --frozen --no-dev --no-hashes --no-emit-project > /tmp/requirements.txt && \
    TORCH_SPEC=$(grep -E '^torch==' /tmp/requirements.txt | head -n1 | cut -d';' -f1 | tr -d ' ') && \
    grep -vE '^(nvidia-|triton==|cuda-|torch==)' /tmp/requirements.txt > /tmp/requirements-nocuda.txt && \
    uv pip install --python /app/.venv/bin/python --no-cache --index-url https://download.pytorch.org/whl/cpu "${TORCH_SPEC}" && \
    uv pip install --python /app/.venv/bin/python --no-cache --no-deps -r /tmp/requirements-nocuda.txt && \
    rm -f /tmp/requirements.txt /tmp/requirements-nocuda.txt

# Install Playwright Chromium browser and its Linux OS shared libraries
RUN uv run --no-sync playwright install --with-deps chromium

# Copy pinned axe-core library bundle from builder stage
COPY --from=axe-deps /axe/node_modules/axe-core/ /app/tools/axe/node_modules/axe-core/

# Copy backend application source, migrations, scripts, and knowledge source registry
COPY backend/alembic.ini ./
COPY backend/alembic ./alembic
COPY backend/app ./app
COPY backend/scripts ./scripts
COPY knowledge_base/sources.yaml ./knowledge_base/sources.yaml

# Prepare runtime directories and set non-root ownership
RUN mkdir -p /app/storage /app/data/storage /app/logs /home/accessguard/.cache/huggingface && \
    chown -R accessguard:accessguard /app /home/accessguard

USER accessguard

EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -fsS http://localhost:8000/health/live || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
