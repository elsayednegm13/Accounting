#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Accura Store — Zero-Downtime Attachment to Existing `sm_caddy`
#
# CRITICAL SAFETY RULES:
#   1. `/opt/store-message/deploy/caddy/Caddyfile` is mounted into `sm_caddy`
#      as a Single-File Bind Mount. NEVER use `mv` or `sed -i` (breaks inode!).
#      ALL writes MUST stream in-place via `cat "$TMP_FILE" > "$SM_CADDYFILE"`.
#   2. Saves a timestamped backup before every change.
#   3. Validates with `caddy validate` before calling `caddy reload`.
#   4. Rolls back immediately (preserving inode) if validation fails.
#   5. Supports `--detach` to cleanly remove Accura Store routes without touching
#      a single line of `storemessage.net`.
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
SNIPPET_FILE="${REPO_ROOT}/docker/caddy/sm-caddy-accura.snippet.caddy"

SM_CADDY_CONTAINER="${SM_CADDY_CONTAINER:-sm_caddy}"
SM_CADDYFILE="${SM_CADDYFILE:-/opt/store-message/deploy/caddy/Caddyfile}"
ACCURA_GATEWAY_CONTAINER="${ACCURA_GATEWAY_CONTAINER:-accura_gateway}"
ACCURA_EDGE_NETWORK="${ACCURA_EDGE_NETWORK:-accura_edge}"
BACKUP_DIR="${ACCURA_CADDY_BACKUP_DIR:-/opt/accura-store-backups/caddy-backups}"

START_MARKER="# >>> ACCURA_STORE_START >>>"
END_MARKER="# <<< ACCURA_STORE_END <<<"

MODE="attach"
if [[ "${1:-}" == "--detach" ]]; then
    MODE="detach"
elif [[ -n "${1:-}" ]]; then
    echo "Usage: $0 [--detach]" >&2
    exit 2
fi

if [[ ! -f "${SM_CADDYFILE}" ]]; then
    echo "[attach-caddy] ERROR: Caddyfile not found at ${SM_CADDYFILE}" >&2
    exit 1
fi

if ! docker ps --format '{{.Names}}' | grep -qx "${SM_CADDY_CONTAINER}"; then
    echo "[attach-caddy] ERROR: Container '${SM_CADDY_CONTAINER}' is not running." >&2
    exit 1
fi

mkdir -p "${BACKUP_DIR}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_FILE="${BACKUP_DIR}/Caddyfile.${TIMESTAMP}.bak"
cp "${SM_CADDYFILE}" "${BACKUP_FILE}"
echo "[attach-caddy] Saved backup: ${BACKUP_FILE}"

TMP_FILE="$(mktemp)"
trap 'rm -f "${TMP_FILE}"' EXIT

strip_accura_block() {
    awk -v start="${START_MARKER}" -v end="${END_MARKER}" '
        $0 == start { skip = 1; next }
        $0 == end { skip = 0; next }
        !skip { print }
    ' "$1"
}

if [[ "${MODE}" == "detach" ]]; then
    echo "[attach-caddy] Detaching Accura Store routes from ${SM_CADDYFILE}..."
    strip_accura_block "${SM_CADDYFILE}" > "${TMP_FILE}"

    # Write in-place to preserve Single-File Bind Mount inode
    cat "${TMP_FILE}" > "${SM_CADDYFILE}"

    if ! docker exec "${SM_CADDY_CONTAINER}" caddy validate --config /etc/caddy/Caddyfile; then
        echo "[attach-caddy] ERROR: Caddy validation failed during detach! Restoring backup..." >&2
        cat "${BACKUP_FILE}" > "${SM_CADDYFILE}"
        exit 1
    fi

    docker exec "${SM_CADDY_CONTAINER}" caddy reload --config /etc/caddy/Caddyfile
    docker network disconnect "${ACCURA_EDGE_NETWORK}" "${SM_CADDY_CONTAINER}" 2>/dev/null || true
    echo "[attach-caddy] Detached cleanly with zero downtime."
    exit 0
fi

# --- ATTACH MODE ---
if [[ ! -f "${SNIPPET_FILE}" ]]; then
    echo "[attach-caddy] ERROR: Missing snippet ${SNIPPET_FILE}" >&2
    exit 1
fi

if ! docker network inspect "${ACCURA_EDGE_NETWORK}" >/dev/null 2>&1; then
    echo "[attach-caddy] ERROR: Docker network '${ACCURA_EDGE_NETWORK}' does not exist. Start accura-store stack first." >&2
    exit 1
fi

if ! docker ps --format '{{.Names}}' | grep -qx "${ACCURA_GATEWAY_CONTAINER}"; then
    echo "[attach-caddy] ERROR: Container '${ACCURA_GATEWAY_CONTAINER}' is not running. Start accura-store stack first." >&2
    exit 1
fi

echo "[attach-caddy] Connecting '${SM_CADDY_CONTAINER}' to '${ACCURA_EDGE_NETWORK}' (idempotent)..."
docker network connect "${ACCURA_EDGE_NETWORK}" "${SM_CADDY_CONTAINER}" 2>/dev/null || true

BASE_TMP="$(mktemp)"
trap 'rm -f "${TMP_FILE}" "${BASE_TMP}"' EXIT

# 1. Strip any previous Accura Store block cleanly
strip_accura_block "${SM_CADDYFILE}" > "${BASE_TMP}"

# 2. Ensure global `on_demand_tls { ask http://accura_gateway/internal/caddy/ask }` exists
if grep -qE '^[[:space:]]*on_demand_tls[[:space:]]*\{' "${BASE_TMP}"; then
    echo "[attach-caddy] Global on_demand_tls block already present; keeping intact."
    cp "${BASE_TMP}" "${TMP_FILE}"
else
    echo "[attach-caddy] Injecting on_demand_tls ask directive into global options block..."
    FIRST_NON_COMMENT="$(awk '!/^[[:space:]]*($|#)/ { print; exit }' "${BASE_TMP}")"
    if [[ "${FIRST_NON_COMMENT}" =~ ^[[:space:]]*\{[[:space:]]*$ ]]; then
        awk '
            BEGIN { in_global = 0; depth = 0; inserted = 0 }
            {
                if (!inserted && !in_global && $0 ~ /^[[:space:]]*\{[[:space:]]*$/) {
                    in_global = 1
                    depth = 1
                    print
                    next
                }
                if (in_global) {
                    line = $0
                    opens = gsub(/\{/, "{", line)
                    closes = gsub(/\}/, "}", line)
                    if (depth + opens - closes == 0) {
                        print "\ton_demand_tls {"
                        print "\t\task http://accura_gateway/internal/caddy/ask"
                        print "\t}"
                        print
                        in_global = 0
                        inserted = 1
                        next
                    }
                    depth = depth + opens - closes
                }
                print
            }
        ' "${BASE_TMP}" > "${TMP_FILE}"
    else
        {
            printf '{\n\ton_demand_tls {\n\t\task http://accura_gateway/internal/caddy/ask\n\t}\n}\n\n'
            cat "${BASE_TMP}"
        } > "${TMP_FILE}"
    fi
fi

# 3. Append fresh Accura Store routes snippet
printf '\n' >> "${TMP_FILE}"
cat "${SNIPPET_FILE}" >> "${TMP_FILE}"

# 4. Write in-place to preserve Single-File Bind Mount inode (NEVER mv / sed -i)
cat "${TMP_FILE}" > "${SM_CADDYFILE}"

# 5. Validate BEFORE reloading; automatic rollback on any syntax error
echo "[attach-caddy] Validating updated Caddyfile inside '${SM_CADDY_CONTAINER}'..."
if ! docker exec "${SM_CADDY_CONTAINER}" caddy validate --config /etc/caddy/Caddyfile; then
    echo "[attach-caddy] ERROR: Caddy validation FAILED! Rolling back ${SM_CADDYFILE} from ${BACKUP_FILE}..." >&2
    cat "${BACKUP_FILE}" > "${SM_CADDYFILE}"
    exit 1
fi

# 6. Zero-downtime live reload
echo "[attach-caddy] Reloading '${SM_CADDY_CONTAINER}' gracefully (0s downtime)..."
docker exec "${SM_CADDY_CONTAINER}" caddy reload --config /etc/caddy/Caddyfile

echo "[attach-caddy] SUCCESS: Accura Store is live behind '${SM_CADDY_CONTAINER}' via '${ACCURA_EDGE_NETWORK}'."
