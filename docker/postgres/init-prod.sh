#!/usr/bin/env bash
set -euo pipefail

# Production PostgreSQL Bootstrap:
# Creates the application database and the restricted `accounting_app` role
# with NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS so PostgreSQL RLS is enforced.

APP_DB="${POSTGRES_DB:-accounting}"
APP_USER="${DB_APP_USERNAME:-accounting_app}"
APP_PASS="${DB_APP_PASSWORD:?DB_APP_PASSWORD must be set in .env.prod}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$APP_DB" <<-EOSQL
    DO \$\$
    BEGIN
        IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = '${APP_USER}') THEN
            EXECUTE format(
                'CREATE ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS',
                '${APP_USER}',
                '${APP_PASS}'
            );
        END IF;
    END
    \$\$;

    GRANT CONNECT ON DATABASE ${APP_DB} TO ${APP_USER};
    GRANT USAGE ON SCHEMA public TO ${APP_USER};

    ALTER DEFAULT PRIVILEGES FOR ROLE ${POSTGRES_USER} IN SCHEMA public
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${APP_USER};

    ALTER DEFAULT PRIVILEGES FOR ROLE ${POSTGRES_USER} IN SCHEMA public
        GRANT USAGE, SELECT ON SEQUENCES TO ${APP_USER};

    REVOKE ALL ON SCHEMA public FROM PUBLIC;
    GRANT USAGE ON SCHEMA public TO ${APP_USER};
EOSQL
