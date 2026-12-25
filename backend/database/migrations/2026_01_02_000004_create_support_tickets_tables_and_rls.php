<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    protected $connection = 'pgsql_migrator';

    public function up(): void
    {
        Schema::connection($this->connection)->create('support_tickets', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('ticket_number', 32)->unique();
            $table->string('source', 20)->index();
            $table->uuid('tenant_id')->nullable()->index();
            $table->uuid('user_id')->nullable()->index();
            $table->string('requester_name');
            $table->string('requester_email');
            $table->string('requester_phone', 40)->nullable();
            $table->string('requester_company')->nullable();
            $table->string('department', 32)->index();
            $table->string('priority', 20)->default('medium')->index();
            $table->string('status', 32)->default('open')->index();
            $table->string('subject');
            $table->uuid('assigned_to')->nullable()->index();
            $table->timestamp('last_reply_at')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('user_id')
                ->references('id')
                ->on('users')
                ->nullOnDelete();

            $table->foreign('assigned_to')
                ->references('id')
                ->on('super_admins')
                ->nullOnDelete();

            $table->index(['tenant_id', 'status'], 'support_tickets_tenant_status_idx');
            $table->index(['source', 'department', 'status'], 'support_tickets_platform_filter_idx');
        });

        Schema::connection($this->connection)->create('support_ticket_messages', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('ticket_id')->index();
            $table->uuid('tenant_id')->nullable()->index();
            $table->string('sender_type', 20)->index();
            $table->uuid('sender_id')->nullable();
            $table->string('sender_name');
            $table->text('body');
            $table->boolean('is_internal_note')->default(false)->index();
            $table->timestamps();

            $table->foreign('ticket_id')
                ->references('id')
                ->on('support_tickets')
                ->cascadeOnDelete();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE support_tickets
                ADD CONSTRAINT support_tickets_source_check CHECK (source IN ('website', 'tenant')),
                ADD CONSTRAINT support_tickets_department_check CHECK (department IN ('sales', 'technical', 'billing', 'accounting_support', 'general')),
                ADD CONSTRAINT support_tickets_priority_check CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
                ADD CONSTRAINT support_tickets_status_check CHECK (status IN ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed'));

            ALTER TABLE support_ticket_messages
                ADD CONSTRAINT support_ticket_messages_sender_type_check CHECK (sender_type IN ('visitor', 'tenant_user', 'super_admin'));

            CREATE SEQUENCE IF NOT EXISTS support_ticket_number_seq START WITH 1 INCREMENT BY 1;
            GRANT USAGE, SELECT ON SEQUENCE support_ticket_number_seq TO accounting_app;

            -- Enforce PostgreSQL Row-Level Security on `support_tickets`
            ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
            ALTER TABLE support_tickets FORCE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS support_tickets_select ON support_tickets;
            CREATE POLICY support_tickets_select ON support_tickets
                FOR SELECT
                USING (
                    current_setting('app.is_super_admin', true) = 'true'
                    OR (
                        tenant_id IS NOT NULL
                        AND tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
                    )
                );

            DROP POLICY IF EXISTS support_tickets_insert ON support_tickets;
            CREATE POLICY support_tickets_insert ON support_tickets
                FOR INSERT
                WITH CHECK (
                    current_setting('app.is_super_admin', true) = 'true'
                    OR (
                        tenant_id IS NOT NULL
                        AND tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
                    )
                    OR (
                        source = 'website'
                        AND tenant_id IS NULL
                    )
                );

            DROP POLICY IF EXISTS support_tickets_update ON support_tickets;
            CREATE POLICY support_tickets_update ON support_tickets
                FOR UPDATE
                USING (
                    current_setting('app.is_super_admin', true) = 'true'
                    OR (
                        tenant_id IS NOT NULL
                        AND tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
                    )
                )
                WITH CHECK (
                    current_setting('app.is_super_admin', true) = 'true'
                    OR (
                        tenant_id IS NOT NULL
                        AND tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
                    )
                );

            DROP POLICY IF EXISTS support_tickets_delete ON support_tickets;
            CREATE POLICY support_tickets_delete ON support_tickets
                FOR DELETE
                USING (current_setting('app.is_super_admin', true) = 'true');

            -- Enforce PostgreSQL Row-Level Security on `support_ticket_messages`
            ALTER TABLE support_ticket_messages ENABLE ROW LEVEL SECURITY;
            ALTER TABLE support_ticket_messages FORCE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS support_ticket_messages_select ON support_ticket_messages;
            CREATE POLICY support_ticket_messages_select ON support_ticket_messages
                FOR SELECT
                USING (
                    current_setting('app.is_super_admin', true) = 'true'
                    OR (
                        tenant_id IS NOT NULL
                        AND tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
                        AND is_internal_note = false
                    )
                );

            DROP POLICY IF EXISTS support_ticket_messages_insert ON support_ticket_messages;
            CREATE POLICY support_ticket_messages_insert ON support_ticket_messages
                FOR INSERT
                WITH CHECK (
                    current_setting('app.is_super_admin', true) = 'true'
                    OR (
                        tenant_id IS NOT NULL
                        AND tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
                        AND is_internal_note = false
                    )
                    OR (
                        sender_type = 'visitor'
                        AND tenant_id IS NULL
                        AND is_internal_note = false
                    )
                );

            DROP POLICY IF EXISTS support_ticket_messages_update ON support_ticket_messages;
            CREATE POLICY support_ticket_messages_update ON support_ticket_messages
                FOR UPDATE
                USING (current_setting('app.is_super_admin', true) = 'true')
                WITH CHECK (current_setting('app.is_super_admin', true) = 'true');

            DROP POLICY IF EXISTS support_ticket_messages_delete ON support_ticket_messages;
            CREATE POLICY support_ticket_messages_delete ON support_ticket_messages
                FOR DELETE
                USING (current_setting('app.is_super_admin', true) = 'true');
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP POLICY IF EXISTS support_ticket_messages_delete ON support_ticket_messages;
            DROP POLICY IF EXISTS support_ticket_messages_update ON support_ticket_messages;
            DROP POLICY IF EXISTS support_ticket_messages_insert ON support_ticket_messages;
            DROP POLICY IF EXISTS support_ticket_messages_select ON support_ticket_messages;
            ALTER TABLE support_ticket_messages NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE support_ticket_messages DISABLE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS support_tickets_delete ON support_tickets;
            DROP POLICY IF EXISTS support_tickets_update ON support_tickets;
            DROP POLICY IF EXISTS support_tickets_insert ON support_tickets;
            DROP POLICY IF EXISTS support_tickets_select ON support_tickets;
            ALTER TABLE support_tickets NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE support_tickets DISABLE ROW LEVEL SECURITY;

            DROP SEQUENCE IF EXISTS support_ticket_number_seq;
        SQL);

        Schema::connection($this->connection)->dropIfExists('support_ticket_messages');
        Schema::connection($this->connection)->dropIfExists('support_tickets');
    }
};
