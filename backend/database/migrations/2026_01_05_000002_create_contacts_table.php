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
        Schema::connection($this->connection)->create('contacts', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->string('type', 16)->default('customer');
            $table->string('code', 40);
            $table->string('name_ar', 180);
            $table->string('name_en', 180);
            $table->string('contact_person', 140)->nullable();
            $table->string('email', 190)->nullable();
            $table->string('phone', 40)->nullable();
            $table->string('vat_number', 32)->nullable();
            $table->string('cr_number', 32)->nullable();
            $table->jsonb('national_address')->default(DB::raw("'{}'::jsonb"));
            $table->integer('payment_terms_days')->default(0);
            $table->uuid('receivable_account_id')->nullable();
            $table->uuid('payable_account_id')->nullable();
            $table->boolean('is_walk_in')->default(false);
            $table->boolean('is_active')->default(true);
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('receivable_account_id')->references('id')->on('accounts')->nullOnDelete();
            $table->foreign('payable_account_id')->references('id')->on('accounts')->nullOnDelete();

            $table->unique(['tenant_id', 'code'], 'contacts_tenant_code_unique');
            $table->index(['tenant_id', 'type', 'is_active'], 'contacts_tenant_type_active_idx');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE contacts
                ADD CONSTRAINT contacts_type_check CHECK (type IN ('customer', 'supplier', 'both')),
                ADD CONSTRAINT contacts_terms_check CHECK (payment_terms_days >= 0);

            ALTER TABLE contacts ENABLE ROW LEVEL SECURITY;
            ALTER TABLE contacts FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS contacts_tenant_isolation ON contacts;
            CREATE POLICY contacts_tenant_isolation ON contacts
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP POLICY IF EXISTS contacts_tenant_isolation ON contacts;
            ALTER TABLE contacts NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE contacts DISABLE ROW LEVEL SECURITY;
        SQL);

        Schema::connection($this->connection)->dropIfExists('contacts');
    }
};
