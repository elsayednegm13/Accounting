#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Accounting SaaS — Safe Production Deployment Script (Hostinger KVM 4)
# 1. Verifies docker/.env.prod and backend/.env exist
# 2. Takes an automatic pre-deployment encrypted PostgreSQL backup (if running)
# 3. Builds production images (PHP 8.4 backend, Next.js standalone web, SPAs)
# 4. Executes DDL migrations exclusively via `pgsql_migrator`
# 5. Warms Laravel production caches (`config:cache`, `route:cache`, `view:cache`)
# 6. Restarts services gracefully and verifies `/api/v1/health/ready`
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
COMPOSE_FILE="${REPO_ROOT}/docker/docker-compose.prod.yml"
ENV_FILE="${REPO_ROOT}/docker/.env.prod"
BACKEND_ENV="${REPO_ROOT}/backend/.env"

if [[ ! -f "${ENV_FILE}" ]]; then
    echo "[deploy] ERROR: Missing ${ENV_FILE}. Copy docker/.env.prod.example first." >&2
    exit 1
fi

if [[ ! -f "${BACKEND_ENV}" ]]; then
    echo "[deploy] ERROR: Missing ${BACKEND_ENV}. Copy backend/.env.production.example first." >&2
    exit 1
fi

COMPOSE_CMD=(docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}")

# 1. Pre-deployment encrypted backup if Postgres container is already running
if docker ps --format '{{.Names}}' | grep -qx "accounting_postgres_prod"; then
    echo "[deploy] Running mandatory pre-deployment encrypted PostgreSQL backup..."
    ENV_FILE="${ENV_FILE}" "${SCRIPT_DIR}/backup-postgres.sh"
fi

# 2. Validate compose configuration
echo "[deploy] Validating docker-compose.prod.yml..."
"${COMPOSE_CMD[@]}" config --quiet

# 3. Build production images
echo "[deploy] Building production images..."
"${COMPOSE_CMD[@]}" build backend web super-admin tenant pos

# 4. Ensure core stateful services are healthy first
echo "[deploy] Starting postgres, redis, and gotenberg..."
"${COMPOSE_CMD[@]}" up -d postgres redis gotenberg

# 5. Start/update backend container and run DDL migrations via dedicated migrator role
echo "[deploy] Updating backend API container..."
"${COMPOSE_CMD[@]}" up -d --no-deps backend

echo "[deploy] Running PostgreSQL migrations on pgsql_migrator..."
"${COMPOSE_CMD[@]}" exec -T backend php artisan migrate --database=pgsql_migrator --force

echo "[deploy] Ensuring public storage symlink exists..."
"${COMPOSE_CMD[@]}" exec -T backend php artisan storage:link --no-interaction || true

echo "[deploy] Optimizing Laravel production caches..."
"${COMPOSE_CMD[@]}" exec -T backend php artisan optimize

# 6. Roll out background workers, Reverb, frontends, and Caddy edge proxy
echo "[deploy] Rolling out queue, scheduler, reverb, frontends, and Caddy..."
"${COMPOSE_CMD[@]}" up -d --remove-orphans

# 7. Verify production readiness probe
echo "[deploy] Checking /api/v1/health/ready inside backend container..."
for attempt in $(seq 1 15); do
    if "${COMPOSE_CMD[@]}" exec -T backend curl -fsS http://127.0.0.1:8000/api/v1/health/ready >/dev/null; then
        echo "[deploy] Readiness check PASSED! Deployment complete."
        exit 0
    fi
    echo "[deploy] Waiting for readiness probe (${attempt}/15)..."
    sleep 2
done

echo "[deploy] ERROR: Backend readiness probe did not pass within timeout!" >&2
"${COMPOSE_CMD[@]}" logs --tail=60 backend
exit 1
