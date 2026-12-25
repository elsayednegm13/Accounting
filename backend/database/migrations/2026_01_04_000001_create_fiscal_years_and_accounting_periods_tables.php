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
        Schema::connection($this->connection)->create('fiscal_years', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->string('name', 40);
            $table->date('start_date');
            $table->date('end_date');
            $table->string('status', 16)->default('open');
            $table->timestamp('closed_at')->nullable();
            $table->uuid('closed_by')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('closed_by')
                ->references('id')
                ->on('users')
                ->nullOnDelete();

            $table->unique(['tenant_id', 'name'], 'fiscal_years_tenant_name_unique');
            $table->index(['tenant_id', 'start_date', 'end_date'], 'fiscal_years_tenant_dates_idx');
        });

        Schema::connection($this->connection)->create('accounting_periods', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('fiscal_year_id')->index();
            $table->smallInteger('period_number');
            $table->string('name_ar', 80);
            $table->string('name_en', 80);
            $table->date('start_date');
            $table->date('end_date');
            $table->string('status', 16)->default('open');
            $table->timestamp('locked_at')->nullable();
            $table->uuid('locked_by')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('fiscal_year_id')
                ->references('id')
                ->on('fiscal_years')
                ->cascadeOnDelete();

            $table->foreign('locked_by')
                ->references('id')
                ->on('users')
                ->nullOnDelete();

            $table->unique(['tenant_id', 'fiscal_year_id', 'period_number'], 'accounting_periods_tenant_fy_num_unique');
            $table->index(['tenant_id', 'start_date', 'end_date'], 'accounting_periods_tenant_dates_idx');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE fiscal_years
                ADD CONSTRAINT fiscal_years_status_check CHECK (status IN ('open', 'closed')),
                ADD CONSTRAINT fiscal_years_dates_check CHECK (end_date >= start_date);

            ALTER TABLE accounting_periods
                ADD CONSTRAINT accounting_periods_status_check CHECK (status IN ('open', 'locked')),
                ADD CONSTRAINT accounting_periods_number_check CHECK (period_number BETWEEN 1 AND 12),
                ADD CONSTRAINT accounting_periods_dates_check CHECK (end_date >= start_date);

            ALTER TABLE fiscal_years ENABLE ROW LEVEL SECURITY;
            ALTER TABLE fiscal_years FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS fiscal_years_tenant_isolation ON fiscal_years;
            CREATE POLICY fiscal_years_tenant_isolation ON fiscal_years
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));

            ALTER TABLE accounting_periods ENABLE ROW LEVEL SECURITY;
            ALTER TABLE accounting_periods FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS accounting_periods_tenant_isolation ON accounting_periods;
            CREATE POLICY accounting_periods_tenant_isolation ON accounting_periods
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP POLICY IF EXISTS accounting_periods_tenant_isolation ON accounting_periods;
            ALTER TABLE accounting_periods NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE accounting_periods DISABLE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS fiscal_years_tenant_isolation ON fiscal_years;
            ALTER TABLE fiscal_years NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE fiscal_years DISABLE ROW LEVEL SECURITY;
        SQL);

        Schema::connection($this->connection)->dropIfExists('accounting_periods');
        Schema::connection($this->connection)->dropIfExists('fiscal_years');
    }
};
