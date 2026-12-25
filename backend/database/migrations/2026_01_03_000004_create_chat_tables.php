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
        Schema::connection($this->connection)->create('chat_channels', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->string('type', 20)->index();
            $table->string('name')->nullable();
            $table->text('description')->nullable();
            $table->uuid('created_by')->index();
            $table->timestamp('last_message_at')->nullable()->index();
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('created_by')
                ->references('id')
                ->on('users')
                ->restrictOnDelete();
        });

        Schema::connection($this->connection)->create('chat_channel_members', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('channel_id')->index();
            $table->uuid('user_id')->index();
            $table->string('role', 20)->default('member');
            $table->timestamp('last_read_at')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('channel_id')
                ->references('id')
                ->on('chat_channels')
                ->cascadeOnDelete();

            $table->foreign('user_id')
                ->references('id')
                ->on('users')
                ->cascadeOnDelete();

            $table->unique(['tenant_id', 'channel_id', 'user_id'], 'chat_channel_members_unique');
        });

        Schema::connection($this->connection)->create('chat_messages', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('channel_id')->index();
            $table->uuid('sender_id')->index();
            $table->uuid('reply_to_message_id')->nullable()->index();
            $table->text('body')->nullable();
            $table->jsonb('mentions')->default(DB::raw("'[]'::jsonb"));
            $table->uuid('attachment_file_id')->nullable()->index();
            $table->timestamp('edited_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('channel_id')
                ->references('id')
                ->on('chat_channels')
                ->cascadeOnDelete();

            $table->foreign('sender_id')
                ->references('id')
                ->on('users')
                ->restrictOnDelete();

            $table->foreign('attachment_file_id')
                ->references('id')
                ->on('tenant_files')
                ->nullOnDelete();

            $table->index(['tenant_id', 'channel_id', 'created_at'], 'chat_messages_channel_timeline_idx');
        });

        // Self-referencing FK added after CREATE TABLE + PRIMARY KEY creation in PostgreSQL
        Schema::connection($this->connection)->table('chat_messages', function (Blueprint $table) {
            $table->foreign('reply_to_message_id')
                ->references('id')
                ->on('chat_messages')
                ->nullOnDelete();
        });

        Schema::connection($this->connection)->create('chat_message_reactions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('message_id')->index();
            $table->uuid('user_id')->index();
            $table->string('emoji', 32);
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('message_id')
                ->references('id')
                ->on('chat_messages')
                ->cascadeOnDelete();

            $table->foreign('user_id')
                ->references('id')
                ->on('users')
                ->cascadeOnDelete();

            $table->unique(['tenant_id', 'message_id', 'user_id', 'emoji'], 'chat_message_reactions_unique');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE chat_channels
                ADD CONSTRAINT chat_channels_type_check CHECK (type IN ('direct', 'group'));

            ALTER TABLE chat_channel_members
                ADD CONSTRAINT chat_channel_members_role_check CHECK (role IN ('admin', 'member'));

            ALTER TABLE chat_channels ENABLE ROW LEVEL SECURITY;
            ALTER TABLE chat_channels FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS chat_channels_tenant_isolation ON chat_channels;
            CREATE POLICY chat_channels_tenant_isolation ON chat_channels
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));

            ALTER TABLE chat_channel_members ENABLE ROW LEVEL SECURITY;
            ALTER TABLE chat_channel_members FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS chat_channel_members_tenant_isolation ON chat_channel_members;
            CREATE POLICY chat_channel_members_tenant_isolation ON chat_channel_members
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));

            ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
            ALTER TABLE chat_messages FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS chat_messages_tenant_isolation ON chat_messages;
            CREATE POLICY chat_messages_tenant_isolation ON chat_messages
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));

            ALTER TABLE chat_message_reactions ENABLE ROW LEVEL SECURITY;
            ALTER TABLE chat_message_reactions FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS chat_message_reactions_tenant_isolation ON chat_message_reactions;
            CREATE POLICY chat_message_reactions_tenant_isolation ON chat_message_reactions
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP POLICY IF EXISTS chat_message_reactions_tenant_isolation ON chat_message_reactions;
            ALTER TABLE chat_message_reactions NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE chat_message_reactions DISABLE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS chat_messages_tenant_isolation ON chat_messages;
            ALTER TABLE chat_messages NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE chat_messages DISABLE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS chat_channel_members_tenant_isolation ON chat_channel_members;
            ALTER TABLE chat_channel_members NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE chat_channel_members DISABLE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS chat_channels_tenant_isolation ON chat_channels;
            ALTER TABLE chat_channels NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE chat_channels DISABLE ROW LEVEL SECURITY;
        SQL);

        Schema::connection($this->connection)->dropIfExists('chat_message_reactions');
        Schema::connection($this->connection)->dropIfExists('chat_messages');
        Schema::connection($this->connection)->dropIfExists('chat_channel_members');
        Schema::connection($this->connection)->dropIfExists('chat_channels');
    }
};
