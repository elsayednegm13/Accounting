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
        Schema::connection($this->connection)->create('accounts', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('parent_id')->nullable()->index();
            $table->string('code', 32);
            $table->string('name_ar', 160);
            $table->string('name_en', 160);
            $table->string('type', 20);
            $table->string('sub_type', 32)->default('general');
            $table->string('normal_balance', 10);
            $table->boolean('is_group')->default(false);
            $table->boolean('is_system')->default(false);
            $table->boolean('is_active')->default(true);
            $table->string('currency', 3)->default('SAR');
            $table->text('description_ar')->nullable();
            $table->text('description_en')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->unique(['tenant_id', 'code'], 'accounts_tenant_code_unique');
            $table->index(['tenant_id', 'type', 'is_active'], 'accounts_tenant_type_active_idx');
            $table->index(['tenant_id', 'sub_type'], 'accounts_tenant_sub_type_idx');
        });

        // Self-referencing FK MUST be added in separate ALTER TABLE after PRIMARY KEY creation in PostgreSQL
        Schema::connection($this->connection)->table('accounts', function (Blueprint $table) {
            $table->foreign('parent_id')
                ->references('id')
                ->on('accounts')
                ->restrictOnDelete();
        });

        Schema::connection($this->connection)->create('tax_rates', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->string('code', 32);
            $table->string('name_ar', 120);
            $table->string('name_en', 120);
            $table->decimal('rate', 8, 4)->default(0);
            $table->string('category', 24)->default('standard');
            $table->string('zatca_code', 4)->default('S');
            $table->string('scope', 16)->default('both');
            $table->uuid('output_account_id')->nullable();
            $table->uuid('input_account_id')->nullable();
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('output_account_id')
                ->references('id')
                ->on('accounts')
                ->nullOnDelete();

            $table->foreign('input_account_id')
                ->references('id')
                ->on('accounts')
                ->nullOnDelete();

            $table->unique(['tenant_id', 'code'], 'tax_rates_tenant_code_unique');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE accounts
                ADD CONSTRAINT accounts_type_check CHECK (type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
                ADD CONSTRAINT accounts_normal_balance_check CHECK (normal_balance IN ('debit', 'credit')),
                ADD CONSTRAINT accounts_sub_type_check CHECK (sub_type IN (
                    'general', 'cash', 'bank', 'pos_clearing', 'receivable', 'payable', 'inventory',
                    'vat_input', 'vat_output', 'vat_settlement', 'partner_current', 'capital',
                    'retained_earnings', 'sales_revenue', 'pos_revenue', 'sales_returns', 'cogs', 'cash_over_short'
                ));

            ALTER TABLE tax_rates
                ADD CONSTRAINT tax_rates_rate_check CHECK (rate >= 0 AND rate <= 100),
                ADD CONSTRAINT tax_rates_category_check CHECK (category IN ('standard', 'zero_rated', 'exempt', 'out_of_scope')),
                ADD CONSTRAINT tax_rates_zatca_code_check CHECK (zatca_code IN ('S', 'Z', 'E', 'O')),
                ADD CONSTRAINT tax_rates_scope_check CHECK (scope IN ('sales', 'purchases', 'both'));

            ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
            ALTER TABLE accounts FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS accounts_tenant_isolation ON accounts;
            CREATE POLICY accounts_tenant_isolation ON accounts
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));

            ALTER TABLE tax_rates ENABLE ROW LEVEL SECURITY;
            ALTER TABLE tax_rates FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS tax_rates_tenant_isolation ON tax_rates;
            CREATE POLICY tax_rates_tenant_isolation ON tax_rates
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP POLICY IF EXISTS tax_rates_tenant_isolation ON tax_rates;
            ALTER TABLE tax_rates NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE tax_rates DISABLE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS accounts_tenant_isolation ON accounts;
            ALTER TABLE accounts NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE accounts DISABLE ROW LEVEL SECURITY;
        SQL);

        Schema::connection($this->connection)->dropIfExists('tax_rates');
        Schema::connection($this->connection)->dropIfExists('accounts');
    }
};
