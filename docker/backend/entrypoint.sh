#!/usr/bin/env bash
set -euo pipefail

cd /var/www/html

# Ensure writable private/public storage and framework directories on mounted volumes
mkdir -p \
    storage/app/private \
    storage/app/public/cms-media \
    storage/framework/cache/data \
    storage/framework/sessions \
    storage/framework/views \
    storage/logs \
    bootstrap/cache \
    /run/nginx

if [[ ! -L public/storage ]]; then
    php artisan storage:link --no-interaction >/dev/null 2>&1 || true
fi

chown -R www-data:www-data storage bootstrap/cache

# When running worker/scheduler/reverb commands directly, drop privileges to www-data
if [[ "${1:-}" == "php" ]]; then
    exec su -s /bin/sh www-data -c "$(printf '%q ' "$@")"
fi

exec "$@"
