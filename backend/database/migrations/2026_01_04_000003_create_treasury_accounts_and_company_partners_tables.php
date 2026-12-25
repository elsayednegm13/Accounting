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
        Schema::connection($this->connection)->create('treasury_accounts', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->nullable()->index();
            $table->uuid('account_id')->index();
            $table->string('type', 20)->default('cash');
            $table->string('name_ar', 160);
            $table->string('name_en', 160);
            $table->string('bank_name', 140)->nullable();
            $table->string('iban', 40)->nullable();
            $table->string('account_number', 60)->nullable();
            $table->string('currency', 3)->default('SAR');
            $table->decimal('opening_balance', 18, 4)->default(0);
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('branch_id')
                ->references('id')
                ->on('branches')
                ->nullOnDelete();

            $table->foreign('account_id')
                ->references('id')
                ->on('accounts')
                ->restrictOnDelete();
        });

        Schema::connection($this->connection)->create('company_partners', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->string('name_ar', 160);
            $table->string('name_en', 160);
            $table->string('national_id', 40)->nullable();
            $table->decimal('ownership_percentage', 7, 4)->default(0);
            $table->uuid('current_account_id')->index();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('current_account_id')
                ->references('id')
                ->on('accounts')
                ->restrictOnDelete();
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE treasury_accounts
                ADD CONSTRAINT treasury_accounts_type_check CHECK (type IN ('cash', 'bank', 'mada_wallet'));

            ALTER TABLE company_partners
                ADD CONSTRAINT company_partners_ownership_check CHECK (ownership_percentage >= 0 AND ownership_percentage <= 100);

            ALTER TABLE treasury_accounts ENABLE ROW LEVEL SECURITY;
            ALTER TABLE treasury_accounts FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS treasury_accounts_tenant_isolation ON treasury_accounts;
            CREATE POLICY treasury_accounts_tenant_isolation ON treasury_accounts
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));

            ALTER TABLE company_partners ENABLE ROW LEVEL SECURITY;
            ALTER TABLE company_partners FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS company_partners_tenant_isolation ON company_partners;
            CREATE POLICY company_partners_tenant_isolation ON company_partners
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP POLICY IF EXISTS company_partners_tenant_isolation ON company_partners;
            ALTER TABLE company_partners NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE company_partners DISABLE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS treasury_accounts_tenant_isolation ON treasury_accounts;
            ALTER TABLE treasury_accounts NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE treasury_accounts DISABLE ROW LEVEL SECURITY;
        SQL);

        Schema::connection($this->connection)->dropIfExists('company_partners');
        Schema::connection($this->connection)->dropIfExists('treasury_accounts');
    }
};
