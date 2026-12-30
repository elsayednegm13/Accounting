#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Accura Store — Daily Co-Existence Backup Script
# Backs up:
#   1. `accura_postgres` via `pg_dump --format=custom --compress=6`
#   2. `accura_private_storage` (/var/www/html/storage/app/private)
#   3. `accura_public_storage`  (/var/www/html/storage/app/public)
# Encrypts with AES-256-CBC + PBKDF2 when BACKUP_ENCRYPTION_KEY is configured,
# writes SHA-256 checksums, and enforces 14-day retention in /opt/accura-store-backups/.
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${ENV_FILE:-${REPO_ROOT}/docker/.env.accura}"

if [[ -f "${ENV_FILE}" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "${ENV_FILE}"
    set +a
fi

PG_CONTAINER="${POSTGRES_CONTAINER:-accura_postgres}"
BACKEND_CONTAINER="${BACKEND_CONTAINER:-accura_backend}"
DB_NAME="${POSTGRES_DB:-accounting}"
DB_USER="${POSTGRES_ADMIN_USER:-postgres}"
BACKUP_DIR="${BACKUP_DIR:-/opt/accura-store-backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
ENCRYPTION_KEY="${BACKUP_ENCRYPTION_KEY:-}"

umask 077
mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
CREATED_FILES=()

cleanup_partial() {
    local exit_code=$?
    if [[ ${exit_code} -ne 0 && ${#CREATED_FILES[@]} -gt 0 ]]; then
        rm -f "${CREATED_FILES[@]}"
    fi
}
trap cleanup_partial EXIT

write_stream() {
    local out_file="$1"
    if [[ -n "${ENCRYPTION_KEY}" ]]; then
        openssl enc -aes-256-cbc -salt -pbkdf2 -iter 100000 -pass env:BACKUP_ENCRYPTION_KEY -out "${out_file}"
    else
        cat > "${out_file}"
    fi
}

EXT_SUFFIX=""
if [[ -n "${ENCRYPTION_KEY}" ]]; then
    EXT_SUFFIX=".enc"
fi

# 1. PostgreSQL dump
DB_FILE="${BACKUP_DIR}/accura_db_${DB_NAME}_${TIMESTAMP}.dump${EXT_SUFFIX}"
DB_SHA="${DB_FILE}.sha256"
CREATED_FILES+=("${DB_FILE}" "${DB_SHA}")

echo "[accura-backup] Dumping PostgreSQL (${DB_NAME}) from ${PG_CONTAINER}..."
docker exec "${PG_CONTAINER}" pg_dump \
    --username="${DB_USER}" \
    --dbname="${DB_NAME}" \
    --format=custom \
    --compress=6 \
    --no-owner \
    --no-privileges \
| write_stream "${DB_FILE}"

(cd "${BACKUP_DIR}" && sha256sum "$(basename "${DB_FILE}")" > "${DB_SHA}")
echo "[accura-backup] Created ${DB_FILE}"

# 2. Private & Public storage archives (if backend container is running)
if docker ps --format '{{.Names}}' | grep -qx "${BACKEND_CONTAINER}"; then
    PRIV_FILE="${BACKUP_DIR}/accura_private_storage_${TIMESTAMP}.tar.gz${EXT_SUFFIX}"
    PRIV_SHA="${PRIV_FILE}.sha256"
    CREATED_FILES+=("${PRIV_FILE}" "${PRIV_SHA}")

    echo "[accura-backup] Archiving accura_private_storage..."
    docker exec "${BACKEND_CONTAINER}" tar -C /var/www/html/storage/app/private -czf - . \
    | write_stream "${PRIV_FILE}"
    (cd "${BACKUP_DIR}" && sha256sum "$(basename "${PRIV_FILE}")" > "${PRIV_SHA}")
    echo "[accura-backup] Created ${PRIV_FILE}"

    PUB_FILE="${BACKUP_DIR}/accura_public_storage_${TIMESTAMP}.tar.gz${EXT_SUFFIX}"
    PUB_SHA="${PUB_FILE}.sha256"
    CREATED_FILES+=("${PUB_FILE}" "${PUB_SHA}")

    echo "[accura-backup] Archiving accura_public_storage..."
    docker exec "${BACKEND_CONTAINER}" tar -C /var/www/html/storage/app/public -czf - . \
    | write_stream "${PUB_FILE}"
    (cd "${BACKUP_DIR}" && sha256sum "$(basename "${PUB_FILE}")" > "${PUB_SHA}")
    echo "[accura-backup] Created ${PUB_FILE}"
else
    echo "[accura-backup] WARNING: '${BACKEND_CONTAINER}' is not running; skipped storage archives." >&2
fi

# 3. Optional off-site upload (rclone / AWS S3 / R2)
if [[ -n "${OFFSITE_BACKUP_REMOTE:-}" ]]; then
    TOOL="${OFFSITE_BACKUP_TOOL:-rclone}"
    if [[ "${TOOL}" == "rclone" ]] && command -v rclone >/dev/null 2>&1; then
        for f in "${CREATED_FILES[@]}"; do
            rclone copy "${f}" "${OFFSITE_BACKUP_REMOTE}"
        done
    elif [[ "${TOOL}" == "aws" ]] && command -v aws >/dev/null 2>&1; then
        for f in "${CREATED_FILES[@]}"; do
            aws s3 cp "${f}" "${OFFSITE_BACKUP_REMOTE}/$(basename "${f}")"
        done
    fi
fi

# 4. Enforce 14-day local retention
find "${BACKUP_DIR}" -maxdepth 1 -type f \( \
    -name "accura_db_*.dump*" \
    -o -name "accura_private_storage_*.tar.gz*" \
    -o -name "accura_public_storage_*.tar.gz*" \
\) -mtime "+${RETENTION_DAYS}" -delete

echo "[accura-backup] Backup and ${RETENTION_DAYS}-day retention cleanup complete."
