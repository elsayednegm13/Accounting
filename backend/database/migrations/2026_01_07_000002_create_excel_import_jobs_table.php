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
        Schema::connection($this->connection)->create('excel_import_jobs', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('created_by');
            $table->string('dataset', 32)->index();
            $table->uuid('file_id')->nullable();
            $table->string('original_filename', 255);
            $table->string('status', 20)->default('previewed')->index();
            $table->integer('total_rows')->default(0);
            $table->integer('valid_rows')->default(0);
            $table->integer('error_rows')->default(0);
            $table->integer('imported_rows')->default(0);
            $table->integer('skipped_rows')->default(0);
            $table->jsonb('validation_summary')->default('{}');
            $table->jsonb('row_errors')->default('[]');
            $table->jsonb('staging_rows')->default('[]');
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->text('error_message')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('file_id')->references('id')->on('tenant_files')->nullOnDelete();
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE excel_import_jobs
                ADD CONSTRAINT excel_import_jobs_dataset_check CHECK (
                    dataset IN ('accounts', 'items', 'contacts')
                ),
                ADD CONSTRAINT excel_import_jobs_status_check CHECK (
                    status IN ('previewed', 'queued', 'processing', 'completed', 'failed')
                );

            ALTER TABLE excel_import_jobs ENABLE ROW LEVEL SECURITY;
            ALTER TABLE excel_import_jobs FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS excel_import_jobs_tenant_isolation ON excel_import_jobs;
            CREATE POLICY excel_import_jobs_tenant_isolation ON excel_import_jobs
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP POLICY IF EXISTS excel_import_jobs_tenant_isolation ON excel_import_jobs;
            ALTER TABLE excel_import_jobs NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE excel_import_jobs DISABLE ROW LEVEL SECURITY;
        SQL);

        Schema::connection($this->connection)->dropIfExists('excel_import_jobs');
    }
};
