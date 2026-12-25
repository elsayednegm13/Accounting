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
        Schema::connection($this->connection)->create('chatter_entries', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->string('entity_type', 64);
            $table->uuid('entity_id');
            $table->uuid('author_id')->nullable()->index();
            $table->string('entry_type', 32)->default('note');
            $table->text('body');
            $table->uuid('attachment_file_id')->nullable()->index();
            $table->jsonb('meta')->default(DB::raw("'{}'::jsonb"));
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('author_id')
                ->references('id')
                ->on('users')
                ->nullOnDelete();

            $table->foreign('attachment_file_id')
                ->references('id')
                ->on('tenant_files')
                ->nullOnDelete();

            $table->index(['tenant_id', 'entity_type', 'entity_id', 'created_at'], 'chatter_entries_entity_timeline_idx');
        });

        Schema::connection($this->connection)->create('tenant_notifications', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('user_id')->index();
            $table->string('type', 40)->index();
            $table->string('title_ar');
            $table->string('title_en');
            $table->text('body_ar')->nullable();
            $table->text('body_en')->nullable();
            $table->string('action_url')->nullable();
            $table->jsonb('data')->default(DB::raw("'{}'::jsonb"));
            $table->timestamp('read_at')->nullable()->index();
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('user_id')
                ->references('id')
                ->on('users')
                ->cascadeOnDelete();

            $table->index(['tenant_id', 'user_id', 'read_at'], 'tenant_notifications_user_unread_idx');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE chatter_entries
                ADD CONSTRAINT chatter_entries_type_check CHECK (entry_type IN ('note', 'activity', 'system_log'));

            ALTER TABLE tenant_notifications
                ADD CONSTRAINT tenant_notifications_type_check CHECK (type IN ('chat_reply', 'chat_mention', 'ticket_reply', 'user_invited', 'system'));

            ALTER TABLE chatter_entries ENABLE ROW LEVEL SECURITY;
            ALTER TABLE chatter_entries FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS chatter_entries_tenant_isolation ON chatter_entries;
            CREATE POLICY chatter_entries_tenant_isolation ON chatter_entries
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));

            ALTER TABLE tenant_notifications ENABLE ROW LEVEL SECURITY;
            ALTER TABLE tenant_notifications FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS tenant_notifications_tenant_isolation ON tenant_notifications;
            CREATE POLICY tenant_notifications_tenant_isolation ON tenant_notifications
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP POLICY IF EXISTS tenant_notifications_tenant_isolation ON tenant_notifications;
            ALTER TABLE tenant_notifications NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE tenant_notifications DISABLE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS chatter_entries_tenant_isolation ON chatter_entries;
            ALTER TABLE chatter_entries NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE chatter_entries DISABLE ROW LEVEL SECURITY;
        SQL);

        Schema::connection($this->connection)->dropIfExists('tenant_notifications');
        Schema::connection($this->connection)->dropIfExists('chatter_entries');
    }
};
