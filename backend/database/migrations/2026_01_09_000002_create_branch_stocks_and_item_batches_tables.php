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
        Schema::connection($this->connection)->create('branch_item_stocks', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->index();
            $table->uuid('item_id')->index();
            $table->decimal('quantity', 18, 4)->default(0);
            $table->decimal('reserved_quantity', 18, 4)->default(0);
            $table->decimal('avg_cost', 18, 4)->default(0);
            $table->decimal('reorder_level', 18, 4)->default(0);
            $table->timestamp('last_movement_at')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->cascadeOnDelete();
            $table->foreign('item_id')->references('id')->on('items')->cascadeOnDelete();

            $table->unique(['tenant_id', 'branch_id', 'item_id'], 'branch_item_stocks_unique');
        });

        Schema::connection($this->connection)->create('item_batches', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->index();
            $table->uuid('item_id')->index();
            $table->string('batch_number', 80);
            $table->date('manufacture_date')->nullable();
            $table->date('expiry_date')->nullable();
            $table->decimal('quantity_received', 18, 4)->default(0);
            $table->decimal('quantity_remaining', 18, 4)->default(0);
            $table->decimal('unit_cost', 18, 4)->default(0);
            $table->string('status', 24)->default('active')->index();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->cascadeOnDelete();
            $table->foreign('item_id')->references('id')->on('items')->cascadeOnDelete();

            $table->unique(
                ['tenant_id', 'branch_id', 'item_id', 'batch_number'],
                'item_batches_tenant_branch_item_number_unique'
            );
            $table->index(
                ['tenant_id', 'branch_id', 'item_id', 'expiry_date'],
                'item_batches_fefo_lookup_idx'
            );
        });

        Schema::connection($this->connection)->table('inventory_movements', function (Blueprint $table) {
            $table->uuid('batch_id')->nullable()->after('item_id')->index();
            $table->decimal('avg_cost_after', 18, 4)->default(0)->after('stock_after');

            $table->foreign('batch_id')
                ->references('id')
                ->on('item_batches')
                ->nullOnDelete();
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE inventory_movements
                ALTER COLUMN movement_type TYPE VARCHAR(32);

            ALTER TABLE inventory_movements
                DROP CONSTRAINT IF EXISTS inv_movements_type_check;

            ALTER TABLE inventory_movements
                ADD CONSTRAINT inv_movements_type_check CHECK (
                    movement_type IN (
                        'sale', 'credit_note_return', 'purchase', 'purchase_return',
                        'manual_in', 'manual_out', 'pos_sale', 'pos_refund',
                        'transfer_out', 'transfer_in', 'stocktake_gain', 'stocktake_loss',
                        'bundle_component_sale', 'bundle_component_return'
                    )
                );

            ALTER TABLE item_batches
                ADD CONSTRAINT item_batches_status_check CHECK (
                    status IN ('active', 'depleted', 'expired', 'quarantined')
                ),
                ADD CONSTRAINT item_batches_costs_check CHECK (unit_cost >= 0);

            ALTER TABLE branch_item_stocks
                ADD CONSTRAINT branch_item_stocks_cost_check CHECK (avg_cost >= 0 AND reorder_level >= 0);

            -- Extend accounts.sub_type & journal_entries.source_type for Inventory In-Transit & Stocktake Adjustments
            ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_sub_type_check;
            ALTER TABLE accounts
                ADD CONSTRAINT accounts_sub_type_check CHECK (sub_type IN (
                    'general', 'cash', 'bank', 'pos_clearing', 'receivable', 'payable',
                    'inventory', 'inventory_in_transit', 'inventory_loss', 'inventory_gain',
                    'vat_input', 'vat_output', 'vat_settlement', 'partner_current', 'capital',
                    'retained_earnings', 'sales_revenue', 'pos_revenue', 'sales_returns', 'cogs', 'cash_over_short'
                ));

            ALTER TABLE journal_entries DROP CONSTRAINT IF EXISTS journal_entries_source_type_check;
            ALTER TABLE journal_entries
                ADD CONSTRAINT journal_entries_source_type_check CHECK (source_type IN (
                    'manual', 'opening', 'treasury_transfer', 'partner_contribution', 'partner_withdrawal',
                    'invoice', 'credit_note', 'expense', 'payment', 'pos_session', 'reversal',
                    'stock_transfer', 'stocktake'
                ));

            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY['branch_item_stocks', 'item_batches'] LOOP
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
        Schema::connection($this->connection)->table('inventory_movements', function (Blueprint $table) {
            $table->dropForeign(['batch_id']);
            $table->dropColumn(['batch_id', 'avg_cost_after']);
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY['item_batches', 'branch_item_stocks'] LOOP
                    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tbl || '_tenant_isolation', tbl);
                    EXECUTE format('ALTER TABLE %I NO FORCE ROW LEVEL SECURITY', tbl);
                    EXECUTE format('ALTER TABLE %I DISABLE ROW LEVEL SECURITY', tbl);
                END LOOP;
            END $$;
        SQL);

        Schema::connection($this->connection)->dropIfExists('item_batches');
        Schema::connection($this->connection)->dropIfExists('branch_item_stocks');
    }
};
