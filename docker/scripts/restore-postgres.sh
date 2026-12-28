#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Accounting SaaS — Verified Encrypted PostgreSQL Restore Script
# Usage:
#   ./docker/scripts/restore-postgres.sh <backup.dump.enc> --confirm
#   ./docker/scripts/restore-postgres.sh <backup.dump.enc> --target-db accounting_restore_test
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${ENV_FILE:-${REPO_ROOT}/docker/.env.prod}"

if [[ -f "${ENV_FILE}" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "${ENV_FILE}"
    set +a
fi

ENC_FILE="${1:-}"
shift || true

if [[ -z "${ENC_FILE}" || ! -f "${ENC_FILE}" ]]; then
    echo "Usage: $0 <path-to-backup.dump.enc> [--confirm | --target-db <db_name>]" >&2
    exit 1
fi

CONFIRMED=false
TARGET_DB=""

while [[ $# -gt 0 ]]; do
    case "$1" in
        --confirm)
            CONFIRMED=true
            shift
            ;;
        --target-db)
            TARGET_DB="${2:?Missing database name after --target-db}"
            shift 2
            ;;
        *)
            echo "Unknown option: $1" >&2
            exit 1
            ;;
    esac
done

CONTAINER_NAME="${POSTGRES_CONTAINER:-accounting_postgres_prod}"
DB_USER="${POSTGRES_ADMIN_USER:-postgres}"
DB_APP_USER="${DB_APP_USERNAME:-accounting_app}"
PROD_DB="${POSTGRES_DB:-accounting}"
RESTORE_DB="${TARGET_DB:-${PROD_DB}}"
ENCRYPTION_KEY="${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY must be set}"

if [[ "${RESTORE_DB}" == "${PROD_DB}" && "${CONFIRMED}" != "true" ]]; then
    echo "[restore] SAFETY ABORT: Restoring directly into production DB '${PROD_DB}' requires explicit --confirm flag." >&2
    echo "[restore] Or pass --target-db <staging_db> to verify restore safely." >&2
    exit 1
fi

# 1. Verify SHA-256 checksum if sidecar exists
SHA_FILE="${ENC_FILE}.sha256"
if [[ -f "${SHA_FILE}" ]]; then
    echo "[restore] Verifying SHA-256 integrity checksum..."
    (cd "$(dirname "${ENC_FILE}")" && sha256sum -c "$(basename "${SHA_FILE}")")
else
    echo "[restore] WARNING: Sidecar checksum file ${SHA_FILE} not found; proceeding with decryption verification." >&2
fi

# 2. Decrypt to private temporary file & always clean up on exit
TMP_DUMP="$(mktemp /tmp/accounting_restore_XXXXXX.dump)"
trap 'rm -f "${TMP_DUMP}"' EXIT

echo "[restore] Decrypting archive with AES-256-CBC (PBKDF2)..."
openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -pass env:BACKUP_ENCRYPTION_KEY -in "${ENC_FILE}" -out "${TMP_DUMP}"

# 3. Ensure target DB exists when restoring to a scratch/staging database
if [[ -n "${TARGET_DB}" ]]; then
    docker exec "${CONTAINER_NAME}" psql -U "${DB_USER}" -d postgres -tc "SELECT 1 FROM pg_database WHERE datname = '${RESTORE_DB}'" | grep -q 1 || \
        docker exec "${CONTAINER_NAME}" createdb -U "${DB_USER}" "${RESTORE_DB}"
fi

echo "[restore] Restoring dump into database '${RESTORE_DB}' on ${CONTAINER_NAME}..."
docker exec -i "${CONTAINER_NAME}" pg_restore \
    --username="${DB_USER}" \
    --dbname="${RESTORE_DB}" \
    --clean \
    --if-exists \
    --no-owner \
    --no-privileges \
    --exit-on-error < "${TMP_DUMP}"

# 4. Re-grant runtime application role privileges (stripped by --no-privileges)
echo "[restore] Re-granting '${DB_APP_USER}' privileges on '${RESTORE_DB}' (schema public tables & sequences)..."
docker exec -i "${CONTAINER_NAME}" psql -v ON_ERROR_STOP=1 --username="${DB_USER}" --dbname="${RESTORE_DB}" <<SQL
DO \$\$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${DB_APP_USER}') THEN
        EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', '${RESTORE_DB}', '${DB_APP_USER}');
        EXECUTE format('GRANT USAGE ON SCHEMA public TO %I', '${DB_APP_USER}');
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO %I', '${DB_APP_USER}');
        EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO %I', '${DB_APP_USER}');
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I', '${DB_USER}', '${DB_APP_USER}');
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO %I', '${DB_USER}', '${DB_APP_USER}');
    ELSE
        RAISE NOTICE 'Role % does not exist yet; skipping privilege re-grant.', '${DB_APP_USER}';
    END IF;
END
\$\$;
SQL

echo "[restore] Restore into '${RESTORE_DB}' completed successfully."
