#!/usr/bin/env bash
set -euo pipefail

echo "=========================================================="
echo " AccessGuard AI — Stack Initialization & Health Bootstrap"
echo "=========================================================="

if ! command -v docker &> /dev/null; then
    echo "[ERROR] Docker is not installed or not in PATH."
    exit 1
fi

COMPOSE_FILES=(-f docker-compose.yml)
if [[ "${1:-}" == "--prod" ]]; then
    COMPOSE_FILES+=(-f docker-compose.prod.yml)
fi

echo "[1/4] Ensuring core data services are healthy..."
docker compose "${COMPOSE_FILES[@]}" up -d postgres redis qdrant

echo "Waiting for PostgreSQL..."
until docker compose "${COMPOSE_FILES[@]}" exec -T postgres pg_isready -U "${POSTGRES_USER:-accessguard}" -d "${POSTGRES_DB:-accessguard}" > /dev/null 2>&1; do
    sleep 2
done
echo "✓ PostgreSQL is ready."

echo "Waiting for Redis..."
until docker compose "${COMPOSE_FILES[@]}" exec -T redis redis-cli ping > /dev/null 2>&1 || \
      docker compose "${COMPOSE_FILES[@]}" exec -T redis sh -c 'redis-cli -a "$REDIS_PASSWORD" ping' > /dev/null 2>&1; do
    sleep 2
done
echo "✓ Redis is ready."

echo "Waiting for Qdrant..."
until docker compose "${COMPOSE_FILES[@]}" exec -T qdrant bash -c '</dev/tcp/127.0.0.1/6333' > /dev/null 2>&1; do
    sleep 2
done
echo "✓ Qdrant vector database is ready."

echo "[2/4] Running database migrations..."
docker compose "${COMPOSE_FILES[@]}" run --rm --no-deps api alembic upgrade head
echo "✓ Database schema migrations applied successfully."

echo "[3/4] Starting application API, Celery worker, Celery Beat, and frontend..."
docker compose "${COMPOSE_FILES[@]}" up -d --build

echo "[4/4] Verifying live endpoints..."
docker compose "${COMPOSE_FILES[@]}" ps
