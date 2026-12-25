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
        Schema::connection($this->connection)->create('print_templates', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->string('document_type', 32)->index();
            $table->string('code', 64);
            $table->string('name_ar', 160);
            $table->string('name_en', 160);
            $table->string('preset_key', 40)->default('classic_zatca');
            $table->string('paper_size', 16)->default('A4');
            $table->string('orientation', 16)->default('portrait');
            $table->string('language_mode', 16)->default('bilingual');
            $table->boolean('is_default')->default(false);
            $table->boolean('is_system')->default(false);
            $table->jsonb('schema_json')->default('{}');
            $table->uuid('stamp_file_id')->nullable();
            $table->uuid('signature_file_id')->nullable();
            $table->uuid('created_by')->nullable();
            $table->uuid('updated_by')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('stamp_file_id')->references('id')->on('tenant_files')->nullOnDelete();
            $table->foreign('signature_file_id')->references('id')->on('tenant_files')->nullOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('updated_by')->references('id')->on('users')->nullOnDelete();

            $table->unique(['tenant_id', 'code'], 'print_templates_tenant_code_unique');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE print_templates
                ADD CONSTRAINT print_templates_doc_type_check CHECK (
                    document_type IN ('invoice_a4', 'quote_a4', 'thermal_receipt_80mm', 'financial_report_a4')
                ),
                ADD CONSTRAINT print_templates_preset_check CHECK (
                    preset_key IN ('classic_zatca', 'modern_minimal', 'executive_compact', 'thermal_standard')
                ),
                ADD CONSTRAINT print_templates_paper_check CHECK (
                    paper_size IN ('A4', '80mm', '58mm')
                ),
                ADD CONSTRAINT print_templates_orientation_check CHECK (
                    orientation IN ('portrait', 'landscape')
                ),
                ADD CONSTRAINT print_templates_lang_check CHECK (
                    language_mode IN ('bilingual', 'ar', 'en')
                );

            CREATE UNIQUE INDEX print_templates_one_default_per_type
                ON print_templates (tenant_id, document_type)
                WHERE is_default = true AND deleted_at IS NULL;

            ALTER TABLE print_templates ENABLE ROW LEVEL SECURITY;
            ALTER TABLE print_templates FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS print_templates_tenant_isolation ON print_templates;
            CREATE POLICY print_templates_tenant_isolation ON print_templates
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP INDEX IF EXISTS print_templates_one_default_per_type;
            DROP POLICY IF EXISTS print_templates_tenant_isolation ON print_templates;
            ALTER TABLE print_templates NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE print_templates DISABLE ROW LEVEL SECURITY;
        SQL);

        Schema::connection($this->connection)->dropIfExists('print_templates');
    }
};
