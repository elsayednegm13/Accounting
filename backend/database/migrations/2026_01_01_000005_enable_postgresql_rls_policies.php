<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    protected $connection = 'pgsql_migrator';

    public function up(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            -- 1. Enforce Fail-Closed Row-Level Security on `users`
            ALTER TABLE users ENABLE ROW LEVEL SECURITY;
            ALTER TABLE users FORCE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS users_tenant_isolation ON users;
            CREATE POLICY users_tenant_isolation ON users
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));

            -- 2. Enforce Fail-Closed Row-Level Security on `password_reset_tokens`
            ALTER TABLE password_reset_tokens ENABLE ROW LEVEL SECURITY;
            ALTER TABLE password_reset_tokens FORCE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS password_reset_tokens_tenant_isolation ON password_reset_tokens;
            CREATE POLICY password_reset_tokens_tenant_isolation ON password_reset_tokens
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));

            -- 3. Enforce Fail-Closed Row-Level Security on `audit_logs`
            -- Tenant rows require matching `app.current_tenant_id`.
            -- Platform-level rows (`tenant_id IS NULL`) require explicit `app.actor_scope = 'super_admin'`.
            ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
            ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS audit_logs_tenant_isolation ON audit_logs;
            CREATE POLICY audit_logs_tenant_isolation ON audit_logs
                USING (
                    (tenant_id IS NOT NULL AND tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                    OR
                    (tenant_id IS NULL AND current_setting('app.actor_scope', true) = 'super_admin')
                )
                WITH CHECK (
                    (tenant_id IS NOT NULL AND tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                    OR
                    (tenant_id IS NULL AND current_setting('app.actor_scope', true) = 'super_admin')
                );
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP POLICY IF EXISTS audit_logs_tenant_isolation ON audit_logs;
            ALTER TABLE audit_logs NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE audit_logs DISABLE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS password_reset_tokens_tenant_isolation ON password_reset_tokens;
            ALTER TABLE password_reset_tokens NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE password_reset_tokens DISABLE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS users_tenant_isolation ON users;
            ALTER TABLE users NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE users DISABLE ROW LEVEL SECURITY;
        SQL);
    }
};
