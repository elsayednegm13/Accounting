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
        Schema::connection($this->connection)->table('users', function (Blueprint $table) {
            $table->string('pos_pin_hash', 255)->nullable()->after('password');
        });

        Schema::connection($this->connection)->create('pos_registers', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->index();
            $table->string('code', 32);
            $table->string('name_ar', 160);
            $table->string('name_en', 160);
            $table->string('mode', 16)->default('retail');
            $table->uuid('cash_treasury_account_id');
            $table->uuid('mada_treasury_account_id')->nullable();
            $table->uuid('card_treasury_account_id')->nullable();
            $table->smallInteger('thermal_width_mm')->default(80);
            $table->text('receipt_header_ar')->nullable();
            $table->text('receipt_header_en')->nullable();
            $table->text('receipt_footer_ar')->nullable();
            $table->text('receipt_footer_en')->nullable();
            $table->decimal('max_cashier_discount_percent', 5, 2)->default(5.00);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->restrictOnDelete();
            $table->foreign('cash_treasury_account_id')->references('id')->on('treasury_accounts')->restrictOnDelete();
            $table->foreign('mada_treasury_account_id')->references('id')->on('treasury_accounts')->nullOnDelete();
            $table->foreign('card_treasury_account_id')->references('id')->on('treasury_accounts')->nullOnDelete();

            $table->unique(['tenant_id', 'code'], 'pos_registers_tenant_code_unique');
        });

        Schema::connection($this->connection)->create('pos_sessions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->index();
            $table->uuid('register_id')->index();
            $table->string('session_number', 40);
            $table->string('status', 16)->default('open')->index();
            $table->uuid('opened_by');
            $table->uuid('closed_by')->nullable();
            $table->timestamp('opened_at');
            $table->timestamp('closed_at')->nullable();
            $table->decimal('opening_cash', 18, 4)->default(0);
            $table->decimal('expected_cash', 18, 4)->default(0);
            $table->decimal('counted_cash', 18, 4)->nullable();
            $table->decimal('cash_difference', 18, 4)->default(0);
            $table->decimal('gross_sales', 18, 4)->default(0);
            $table->decimal('total_refunds', 18, 4)->default(0);
            $table->decimal('net_sales', 18, 4)->default(0);
            $table->decimal('total_tax', 18, 4)->default(0);
            $table->decimal('cash_sales_total', 18, 4)->default(0);
            $table->decimal('mada_sales_total', 18, 4)->default(0);
            $table->decimal('card_sales_total', 18, 4)->default(0);
            $table->integer('orders_count')->default(0);
            $table->integer('refunds_count')->default(0);
            $table->uuid('closing_journal_entry_id')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->restrictOnDelete();
            $table->foreign('register_id')->references('id')->on('pos_registers')->restrictOnDelete();
            $table->foreign('opened_by')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('closed_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('closing_journal_entry_id')->references('id')->on('journal_entries')->nullOnDelete();

            $table->unique(['tenant_id', 'session_number'], 'pos_sessions_tenant_number_unique');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE pos_registers
                ADD CONSTRAINT pos_registers_mode_check CHECK (mode IN ('retail', 'fnb', 'hybrid')),
                ADD CONSTRAINT pos_registers_thermal_width_check CHECK (thermal_width_mm IN (58, 80)),
                ADD CONSTRAINT pos_registers_max_discount_check CHECK (max_cashier_discount_percent >= 0 AND max_cashier_discount_percent <= 100);

            ALTER TABLE pos_sessions
                ADD CONSTRAINT pos_sessions_status_check CHECK (status IN ('open', 'closed')),
                ADD CONSTRAINT pos_sessions_opening_cash_check CHECK (opening_cash >= 0);

            CREATE UNIQUE INDEX pos_sessions_one_open_per_register
                ON pos_sessions (tenant_id, register_id)
                WHERE status = 'open';

            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY['pos_registers', 'pos_sessions'] LOOP
                    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
                    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
                    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tbl || '_tenant_isolation', tbl);
                    EXECUTE format(
                        'CREATE POLICY %I ON %I USING (tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), '''')) WITH CHECK (tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), ''''))',
                        tbl || '_tenant_isolation',
                        tbl
                    );
                END LOOP;
            END $$;
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP INDEX IF EXISTS pos_sessions_one_open_per_register;
            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY['pos_sessions', 'pos_registers'] LOOP
                    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tbl || '_tenant_isolation', tbl);
                    EXECUTE format('ALTER TABLE %I NO FORCE ROW LEVEL SECURITY', tbl);
                    EXECUTE format('ALTER TABLE %I DISABLE ROW LEVEL SECURITY', tbl);
                END LOOP;
            END $$;
        SQL);

        Schema::connection($this->connection)->dropIfExists('pos_sessions');
        Schema::connection($this->connection)->dropIfExists('pos_registers');
        Schema::connection($this->connection)->table('users', function (Blueprint $table) {
            $table->dropColumn('pos_pin_hash');
        });
    }
};
