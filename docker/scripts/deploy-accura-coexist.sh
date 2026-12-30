#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Accura Store (store-accura.com) — Co-Existence Production Deployment Script
# Target: Hostinger VPS (191.45.2.5) at /opt/accura-store alongside /opt/store-message
#
# Safety Guarantees:
#   - Isolated compose project `-p accura-store` (`accura_*` containers/volumes/networks)
#   - Runs DDL migrations exclusively on `pgsql_migrator`
#   - Seeds ONLY `PlansAndCmsSeeder` (NEVER dummy demo companies in production)
#   - Attaches to `sm_caddy` via `attach-to-sm-caddy.sh` with 0s downtime
#   - Smoke-tests BOTH `storemessage.net` AND `store-accura.com` after rollout
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
COMPOSE_FILE="${REPO_ROOT}/docker/docker-compose.coexist.yml"
ENV_FILE="${REPO_ROOT}/docker/.env.accura"
BACKEND_ENV="${REPO_ROOT}/backend/.env"

if [[ ! -f "${ENV_FILE}" ]]; then
    echo "[accura-deploy] ERROR: Missing ${ENV_FILE}. Copy docker/.env.accura.example to docker/.env.accura and fill real secrets." >&2
    exit 1
fi

if [[ ! -f "${BACKEND_ENV}" ]]; then
    echo "[accura-deploy] ERROR: Missing ${BACKEND_ENV}. Copy backend/.env.production.example to backend/.env and fill matching secrets." >&2
    exit 1
fi

COMPOSE_CMD=(docker compose -p accura-store -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}")

# 1. Pre-deployment backup if accura_postgres is already running
if docker ps --format '{{.Names}}' | grep -qx "accura_postgres"; then
    echo "[accura-deploy] Taking automatic pre-deployment backup..."
    "${SCRIPT_DIR}/backup-accura-coexist.sh" || echo "[accura-deploy] WARNING: Pre-deploy backup skipped/warned; check logs." >&2
fi

# 2. Validate compose configuration
echo "[accura-deploy] Validating docker-compose.coexist.yml..."
"${COMPOSE_CMD[@]}" config --quiet

# 3. Build production images
echo "[accura-deploy] Building Accura Store production images..."
"${COMPOSE_CMD[@]}" build accura_backend accura_web accura_super_admin accura_tenant accura_pos

# 4. Boot stateful services and wait for healthy PostgreSQL & Redis
echo "[accura-deploy] Starting accura_postgres, accura_redis, and accura_gotenberg..."
"${COMPOSE_CMD[@]}" up -d accura_postgres accura_redis accura_gotenberg

echo "[accura-deploy] Waiting for accura_postgres and accura_redis health checks..."
for attempt in $(seq 1 30); do
    PG_STATUS="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}starting{{end}}' accura_postgres 2>/dev/null || echo starting)"
    RD_STATUS="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}starting{{end}}' accura_redis 2>/dev/null || echo starting)"
    if [[ "${PG_STATUS}" == "healthy" && "${RD_STATUS}" == "healthy" ]]; then
        echo "[accura-deploy] Stateful services healthy (postgres=${PG_STATUS}, redis=${RD_STATUS})."
        break
    fi
    if [[ "${attempt}" -eq 30 ]]; then
        echo "[accura-deploy] ERROR: Timed out waiting for accura_postgres/accura_redis." >&2
        exit 1
    fi
    sleep 2
done

# 5. Start backend and run production migrations + PlansAndCmsSeeder ONLY + production caches
echo "[accura-deploy] Starting accura_backend..."
"${COMPOSE_CMD[@]}" up -d --no-deps accura_backend

echo "[accura-deploy] Running PostgreSQL migrations on pgsql_migrator..."
"${COMPOSE_CMD[@]}" exec -T accura_backend php artisan migrate --database=pgsql_migrator --force

echo "[accura-deploy] Ensuring public storage symlink exists..."
"${COMPOSE_CMD[@]}" exec -T accura_backend php artisan storage:link --no-interaction || true

echo "[accura-deploy] Seeding base plans and Accura Store CMS defaults (PlansAndCmsSeeder ONLY)..."
"${COMPOSE_CMD[@]}" exec -T accura_backend php artisan db:seed --class=PlansAndCmsSeeder --force

echo "[accura-deploy] Warming Laravel production caches (config, routes, views)..."
"${COMPOSE_CMD[@]}" exec -T accura_backend php artisan config:cache
"${COMPOSE_CMD[@]}" exec -T accura_backend php artisan route:cache
"${COMPOSE_CMD[@]}" exec -T accura_backend php artisan view:cache

# 6. Roll out workers, Reverb, frontends, and internal accura_gateway
echo "[accura-deploy] Rolling out queue, scheduler, reverb, frontends, and accura_gateway..."
"${COMPOSE_CMD[@]}" up -d --remove-orphans

# 7. Wait for internal backend readiness probe
echo "[accura-deploy] Checking internal /api/v1/health/ready inside accura_backend..."
for attempt in $(seq 1 20); do
    if "${COMPOSE_CMD[@]}" exec -T accura_backend curl -fsS http://127.0.0.1:8000/api/v1/health/ready >/dev/null; then
        echo "[accura-deploy] Internal readiness probe PASSED."
        break
    fi
    if [[ "${attempt}" -eq 20 ]]; then
        echo "[accura-deploy] ERROR: accura_backend readiness probe failed!" >&2
        "${COMPOSE_CMD[@]}" logs --tail=80 accura_backend
        exit 1
    fi
    sleep 2
done

# 8. Attach accura_gateway cleanly to existing sm_caddy (0s downtime)
echo "[accura-deploy] Attaching accura_gateway to host sm_caddy..."
"${SCRIPT_DIR}/attach-to-sm-caddy.sh"

# 9. End-to-end live HTTPS verification for BOTH co-existing projects
check_http_200() {
    local url="$1"
    local code
    code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 "${url}" || echo "000")"
    echo "[accura-deploy] Probe ${url} -> HTTP ${code}"
    [[ "${code}" == "200" ]]
}

echo "[accura-deploy] Running live HTTPS co-existence verification..."
sleep 3
FAIL=0
check_http_200 "https://storemessage.net" || FAIL=1
check_http_200 "https://store-accura.com" || FAIL=1
check_http_200 "https://api.store-accura.com/api/v1/health/ready" || FAIL=1

if [[ "${FAIL}" -ne 0 ]]; then
    echo "[accura-deploy] WARNING: One or more live HTTPS probes did not return HTTP 200 yet (ACME cert issuance may still be in progress for 10-30s). Re-test with curl." >&2
    exit 1
fi

echo "[accura-deploy] DEPLOYMENT COMPLETE: storemessage.net and store-accura.com are both serving HTTP 200."
