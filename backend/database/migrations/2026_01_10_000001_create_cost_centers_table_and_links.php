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
        Schema::connection($this->connection)->create('cost_centers', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->string('code', 32);
            $table->string('name_ar', 180);
            $table->string('name_en', 180);
            $table->uuid('parent_id')->nullable()->index();
            $table->uuid('branch_id')->nullable()->index();
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true)->index();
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

            $table->unique(['tenant_id', 'code'], 'cost_centers_tenant_code_unique');
        });

        // Self-referencing FK added in separate ALTER TABLE after PRIMARY KEY creation in PostgreSQL
        Schema::connection($this->connection)->table('cost_centers', function (Blueprint $table) {
            $table->foreign('parent_id', 'cost_centers_parent_id_foreign')
                ->references('id')
                ->on('cost_centers')
                ->nullOnDelete();
        });

        // Add optional cost_center_id to journal_entry_lines, invoices, and expenses
        Schema::connection($this->connection)->table('journal_entry_lines', function (Blueprint $table) {
            $table->uuid('cost_center_id')->nullable()->after('branch_id')->index();

            $table->foreign('cost_center_id', 'journal_entry_lines_cost_center_id_foreign')
                ->references('id')
                ->on('cost_centers')
                ->nullOnDelete();
        });

        Schema::connection($this->connection)->table('invoices', function (Blueprint $table) {
            $table->uuid('cost_center_id')->nullable()->after('branch_id')->index();

            $table->foreign('cost_center_id', 'invoices_cost_center_id_foreign')
                ->references('id')
                ->on('cost_centers')
                ->nullOnDelete();
        });

        Schema::connection($this->connection)->table('expenses', function (Blueprint $table) {
            $table->uuid('cost_center_id')->nullable()->after('branch_id')->index();

            $table->foreign('cost_center_id', 'expenses_cost_center_id_foreign')
                ->references('id')
                ->on('cost_centers')
                ->nullOnDelete();
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE cost_centers ENABLE ROW LEVEL SECURITY;
            ALTER TABLE cost_centers FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS cost_centers_tenant_isolation ON cost_centers;
            CREATE POLICY cost_centers_tenant_isolation ON cost_centers
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));

            -- Extend journal_entries.source_type for Purchasing & POS Cash In/Out
            ALTER TABLE journal_entries DROP CONSTRAINT IF EXISTS journal_entries_source_type_check;
            ALTER TABLE journal_entries
                ADD CONSTRAINT journal_entries_source_type_check CHECK (source_type IN (
                    'manual', 'opening', 'treasury_transfer', 'partner_contribution', 'partner_withdrawal',
                    'invoice', 'credit_note', 'expense', 'payment', 'pos_session', 'reversal',
                    'stock_transfer', 'stocktake',
                    'purchase_bill', 'purchase_return', 'pos_cash_movement'
                ));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE journal_entries DROP CONSTRAINT IF EXISTS journal_entries_source_type_check;
            ALTER TABLE journal_entries
                ADD CONSTRAINT journal_entries_source_type_check CHECK (source_type IN (
                    'manual', 'opening', 'treasury_transfer', 'partner_contribution', 'partner_withdrawal',
                    'invoice', 'credit_note', 'expense', 'payment', 'pos_session', 'reversal',
                    'stock_transfer', 'stocktake'
                ));
        SQL);

        Schema::connection($this->connection)->table('expenses', function (Blueprint $table) {
            $table->dropForeign('expenses_cost_center_id_foreign');
            $table->dropColumn('cost_center_id');
        });

        Schema::connection($this->connection)->table('invoices', function (Blueprint $table) {
            $table->dropForeign('invoices_cost_center_id_foreign');
            $table->dropColumn('cost_center_id');
        });

        Schema::connection($this->connection)->table('journal_entry_lines', function (Blueprint $table) {
            $table->dropForeign('journal_entry_lines_cost_center_id_foreign');
            $table->dropColumn('cost_center_id');
        });

        Schema::connection($this->connection)->dropIfExists('cost_centers');
    }
};
