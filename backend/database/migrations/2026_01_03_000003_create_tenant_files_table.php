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
        Schema::connection($this->connection)->create('tenant_files', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('uploaded_by')->index();
            $table->string('disk', 40)->default('local_private');
            $table->string('path', 500);
            $table->string('original_name');
            $table->string('mime_type', 150);
            $table->unsignedBigInteger('size_bytes');
            $table->string('category', 32)->index();
            $table->string('sha256', 64)->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('uploaded_by')
                ->references('id')
                ->on('users')
                ->restrictOnDelete();
        });

        Schema::connection($this->connection)->table('users', function (Blueprint $table) {
            $table->foreign('avatar_file_id')
                ->references('id')
                ->on('tenant_files')
                ->nullOnDelete();
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE tenant_files
                ADD CONSTRAINT tenant_files_category_check CHECK (category IN ('logo', 'avatar', 'chat', 'chatter', 'document'));

            ALTER TABLE tenant_files ENABLE ROW LEVEL SECURITY;
            ALTER TABLE tenant_files FORCE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS tenant_files_tenant_isolation ON tenant_files;
            CREATE POLICY tenant_files_tenant_isolation ON tenant_files
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP POLICY IF EXISTS tenant_files_tenant_isolation ON tenant_files;
            ALTER TABLE tenant_files NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE tenant_files DISABLE ROW LEVEL SECURITY;
        SQL);

        Schema::connection($this->connection)->table('users', function (Blueprint $table) {
            $table->dropForeign(['avatar_file_id']);
        });

        Schema::connection($this->connection)->dropIfExists('tenant_files');
    }
};
