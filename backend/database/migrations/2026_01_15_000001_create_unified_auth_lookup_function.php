<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    protected $connection = 'pgsql_migrator';

    public function up(): void
    {
        $conn = DB::connection($this->connection);

        $conn->unprepared(<<<'SQL'
            CREATE OR REPLACE FUNCTION public.auth_resolve_tenants_by_email(p_email TEXT)
            RETURNS TABLE(tenant_id UUID, user_id UUID)
            LANGUAGE sql
            STABLE
            SECURITY DEFINER
            SET search_path = public, pg_temp
            AS $$
                SELECT u.tenant_id, u.id AS user_id
                FROM public.users u
                INNER JOIN public.tenants t ON t.id = u.tenant_id
                WHERE LOWER(u.email) = LOWER(TRIM(p_email))
                  AND u.deleted_at IS NULL
                  AND u.is_active = TRUE
                  AND t.deleted_at IS NULL
                  AND t.status IN ('active', 'trial', 'grace', 'readonly', 'suspended')
                ORDER BY t.created_at ASC
                LIMIT 20;
            $$;

            REVOKE ALL ON FUNCTION public.auth_resolve_tenants_by_email(TEXT) FROM PUBLIC;

            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'accounting_app') THEN
                    GRANT EXECUTE ON FUNCTION public.auth_resolve_tenants_by_email(TEXT) TO accounting_app;
                END IF;
            END $$;
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(
            'DROP FUNCTION IF EXISTS public.auth_resolve_tenants_by_email(TEXT);'
        );
    }
};
