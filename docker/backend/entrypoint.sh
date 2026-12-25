#!/usr/bin/env bash
set -euo pipefail

cd /var/www/html

# Ensure writable private storage and framework directories on mounted volumes
mkdir -p \
    storage/app/private \
    storage/framework/cache/data \
    storage/framework/sessions \
    storage/framework/views \
    storage/logs \
    bootstrap/cache \
    /run/nginx

chown -R www-data:www-data storage bootstrap/cache

# When running worker/scheduler/reverb commands directly, drop privileges to www-data
if [[ "${1:-}" == "php" ]]; then
    exec su -s /bin/sh www-data -c "$(printf '%q ' "$@")"
fi

exec "$@"
