#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Accounting SaaS — Encrypted PostgreSQL Backup Script
# 1. Runs `pg_dump --format=custom` inside the production PostgreSQL container
# 2. Encrypts with OpenSSL AES-256-CBC + PBKDF2 (100,000 iterations)
# 3. Generates SHA-256 verification checksum
# 4. Uploads encrypted backup + checksum off-site (rclone / AWS S3 / R2) if set
# 5. Enforces local retention policy (default: 14 days)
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

CONTAINER_NAME="${POSTGRES_CONTAINER:-accounting_postgres_prod}"
BACKEND_CONTAINER="${BACKEND_CONTAINER:-accounting_backend_prod}"
PRIVATE_STORAGE_PATH="${PRIVATE_STORAGE_PATH:-/var/www/html/storage/app/private}"
BACKUP_PRIVATE_STORAGE="${BACKUP_PRIVATE_STORAGE:-true}"
DB_NAME="${POSTGRES_DB:-accounting}"
DB_USER="${POSTGRES_ADMIN_USER:-postgres}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/accounting}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
ENCRYPTION_KEY="${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY must be set}"

umask 077
mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASE_NAME="accounting_${DB_NAME}_${TIMESTAMP}"
ENC_FILE="${BACKUP_DIR}/${BASE_NAME}.dump.enc"
SHA_FILE="${ENC_FILE}.sha256"
STORAGE_BASE_NAME="accounting_private_storage_${TIMESTAMP}"
STORAGE_ENC_FILE="${BACKUP_DIR}/${STORAGE_BASE_NAME}.tar.gz.enc"
STORAGE_SHA_FILE="${STORAGE_ENC_FILE}.sha256"

cleanup_partial() {
    local exit_code=$?
    if [[ ${exit_code} -ne 0 ]]; then
        rm -f "${ENC_FILE}" "${SHA_FILE}" "${STORAGE_ENC_FILE}" "${STORAGE_SHA_FILE}"
    fi
}
trap cleanup_partial EXIT

echo "[backup] Starting encrypted PostgreSQL dump (${DB_NAME}) from ${CONTAINER_NAME}..."

docker exec "${CONTAINER_NAME}" pg_dump \
    --username="${DB_USER}" \
    --dbname="${DB_NAME}" \
    --format=custom \
    --compress=6 \
    --no-owner \
    --no-privileges \
| openssl enc -aes-256-cbc -salt -pbkdf2 -iter 100000 -pass env:BACKUP_ENCRYPTION_KEY -out "${ENC_FILE}"

(cd "${BACKUP_DIR}" && sha256sum "$(basename "${ENC_FILE}")" > "${SHA_FILE}")
echo "[backup] Encrypted DB archive created: ${ENC_FILE}"
echo "[backup] DB SHA-256 checksum written:  ${SHA_FILE}"

STORAGE_BACKED_UP=false
if [[ "${BACKUP_PRIVATE_STORAGE}" == "true" ]]; then
    if docker ps --format '{{.Names}}' | grep -qx "${BACKEND_CONTAINER}"; then
        echo "[backup] Starting encrypted private storage backup (${PRIVATE_STORAGE_PATH}) from ${BACKEND_CONTAINER}..."
        docker exec "${BACKEND_CONTAINER}" tar -C "${PRIVATE_STORAGE_PATH}" -czf - . \
        | openssl enc -aes-256-cbc -salt -pbkdf2 -iter 100000 -pass env:BACKUP_ENCRYPTION_KEY -out "${STORAGE_ENC_FILE}"
        (cd "${BACKUP_DIR}" && sha256sum "$(basename "${STORAGE_ENC_FILE}")" > "${STORAGE_SHA_FILE}")
        STORAGE_BACKED_UP=true
        echo "[backup] Encrypted storage archive created: ${STORAGE_ENC_FILE}"
        echo "[backup] Storage SHA-256 checksum written:  ${STORAGE_SHA_FILE}"
    else
        echo "[backup] WARNING: Backend container '${BACKEND_CONTAINER}' is not running; skipping private storage archive." >&2
    fi
fi

# Optional off-site replication (Cloudflare R2 / S3)
if [[ -n "${OFFSITE_BACKUP_REMOTE:-}" ]]; then
    TOOL="${OFFSITE_BACKUP_TOOL:-rclone}"
    if [[ "${TOOL}" == "rclone" ]] && command -v rclone >/dev/null 2>&1; then
        echo "[backup] Uploading to off-site remote via rclone: ${OFFSITE_BACKUP_REMOTE}"
        rclone copy "${ENC_FILE}" "${OFFSITE_BACKUP_REMOTE}"
        rclone copy "${SHA_FILE}" "${OFFSITE_BACKUP_REMOTE}"
        if [[ "${STORAGE_BACKED_UP}" == "true" ]]; then
            rclone copy "${STORAGE_ENC_FILE}" "${OFFSITE_BACKUP_REMOTE}"
            rclone copy "${STORAGE_SHA_FILE}" "${OFFSITE_BACKUP_REMOTE}"
        fi
    elif [[ "${TOOL}" == "aws" ]] && command -v aws >/dev/null 2>&1; then
        echo "[backup] Uploading to off-site remote via AWS CLI: ${OFFSITE_BACKUP_REMOTE}"
        aws s3 cp "${ENC_FILE}" "${OFFSITE_BACKUP_REMOTE}/$(basename "${ENC_FILE}")"
        aws s3 cp "${SHA_FILE}" "${OFFSITE_BACKUP_REMOTE}/$(basename "${SHA_FILE}")"
        if [[ "${STORAGE_BACKED_UP}" == "true" ]]; then
            aws s3 cp "${STORAGE_ENC_FILE}" "${OFFSITE_BACKUP_REMOTE}/$(basename "${STORAGE_ENC_FILE}")"
            aws s3 cp "${STORAGE_SHA_FILE}" "${OFFSITE_BACKUP_REMOTE}/$(basename "${STORAGE_SHA_FILE}")"
        fi
    else
        echo "[backup] WARNING: OFFSITE_BACKUP_REMOTE is set, but '${TOOL}' CLI is not installed." >&2
    fi
fi

# Retention cleanup
find "${BACKUP_DIR}" -type f \( \
    -name "accounting_*.dump.enc" \
    -o -name "accounting_*.dump.enc.sha256" \
    -o -name "accounting_private_storage_*.tar.gz.enc" \
    -o -name "accounting_private_storage_*.tar.gz.enc.sha256" \
\) -mtime "+${RETENTION_DAYS}" -delete
echo "[backup] Retention pruning complete (kept last ${RETENTION_DAYS} days)."
