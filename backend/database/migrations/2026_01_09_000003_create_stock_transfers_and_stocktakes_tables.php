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
        Schema::connection($this->connection)->create('stock_transfers', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->string('transfer_number', 40);
            $table->uuid('from_branch_id')->index();
            $table->uuid('to_branch_id')->index();
            $table->string('transfer_mode', 20)->default('two_step');
            $table->string('status', 20)->default('draft')->index();
            $table->date('transfer_date')->index();
            $table->timestamp('shipped_at')->nullable();
            $table->uuid('shipped_by')->nullable();
            $table->timestamp('received_at')->nullable();
            $table->uuid('received_by')->nullable();
            $table->decimal('total_cost', 18, 4)->default(0);
            $table->uuid('shipping_journal_entry_id')->nullable();
            $table->uuid('receiving_journal_entry_id')->nullable();
            $table->text('notes')->nullable();
            $table->uuid('created_by');
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('from_branch_id')->references('id')->on('branches')->restrictOnDelete();
            $table->foreign('to_branch_id')->references('id')->on('branches')->restrictOnDelete();
            $table->foreign('shipped_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('received_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('shipping_journal_entry_id')->references('id')->on('journal_entries')->nullOnDelete();
            $table->foreign('receiving_journal_entry_id')->references('id')->on('journal_entries')->nullOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->restrictOnDelete();

            $table->unique(['tenant_id', 'transfer_number'], 'stock_transfers_tenant_number_unique');
        });

        Schema::connection($this->connection)->create('stock_transfer_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('stock_transfer_id')->index();
            $table->integer('line_number');
            $table->uuid('item_id')->index();
            $table->uuid('source_batch_id')->nullable();
            $table->string('batch_number', 80)->nullable();
            $table->date('expiry_date')->nullable();
            $table->decimal('quantity_shipped', 18, 4);
            $table->decimal('quantity_received', 18, 4)->default(0);
            $table->decimal('unit_cost', 18, 4)->default(0);
            $table->decimal('total_cost', 18, 4)->default(0);
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('stock_transfer_id')->references('id')->on('stock_transfers')->cascadeOnDelete();
            $table->foreign('item_id')->references('id')->on('items')->restrictOnDelete();
            $table->foreign('source_batch_id')->references('id')->on('item_batches')->nullOnDelete();
        });

        Schema::connection($this->connection)->create('stocktakes', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->index();
            $table->string('stocktake_number', 40);
            $table->string('scope', 24)->default('full');
            $table->uuid('category_id')->nullable();
            $table->string('status', 24)->default('draft')->index();
            $table->timestamp('snapshot_taken_at');
            $table->timestamp('posted_at')->nullable();
            $table->uuid('posted_by')->nullable();
            $table->integer('total_items_counted')->default(0);
            $table->decimal('total_gain_value', 18, 4)->default(0);
            $table->decimal('total_loss_value', 18, 4)->default(0);
            $table->decimal('net_variance_value', 18, 4)->default(0);
            $table->uuid('adjustment_journal_entry_id')->nullable();
            $table->text('notes')->nullable();
            $table->uuid('created_by');
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->restrictOnDelete();
            $table->foreign('category_id')->references('id')->on('item_categories')->nullOnDelete();
            $table->foreign('posted_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('adjustment_journal_entry_id')->references('id')->on('journal_entries')->nullOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->restrictOnDelete();

            $table->unique(['tenant_id', 'stocktake_number'], 'stocktakes_tenant_number_unique');
        });

        Schema::connection($this->connection)->create('stocktake_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('stocktake_id')->index();
            $table->uuid('item_id')->index();
            $table->uuid('batch_id')->nullable();
            $table->decimal('system_qty_snapshot', 18, 4)->default(0);
            $table->decimal('movement_delta_during_count', 18, 4)->default(0);
            $table->decimal('expected_qty_at_post', 18, 4)->default(0);
            $table->decimal('counted_qty', 18, 4)->nullable();
            $table->decimal('variance_qty', 18, 4)->default(0);
            $table->decimal('unit_cost', 18, 4)->default(0);
            $table->decimal('variance_value', 18, 4)->default(0);
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('stocktake_id')->references('id')->on('stocktakes')->cascadeOnDelete();
            $table->foreign('item_id')->references('id')->on('items')->restrictOnDelete();
            $table->foreign('batch_id')->references('id')->on('item_batches')->nullOnDelete();
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE stock_transfers
                ADD CONSTRAINT stock_transfers_mode_check CHECK (transfer_mode IN ('two_step', 'instant')),
                ADD CONSTRAINT stock_transfers_status_check CHECK (status IN ('draft', 'in_transit', 'received', 'cancelled')),
                ADD CONSTRAINT stock_transfers_diff_branch_check CHECK (from_branch_id <> to_branch_id);

            ALTER TABLE stock_transfer_lines
                ADD CONSTRAINT stock_transfer_lines_qty_check CHECK (quantity_shipped > 0 AND quantity_received >= 0);

            ALTER TABLE stocktakes
                ADD CONSTRAINT stocktakes_scope_check CHECK (scope IN ('full', 'category', 'partial')),
                ADD CONSTRAINT stocktakes_status_check CHECK (status IN ('draft', 'in_progress', 'posted', 'cancelled'));

            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY[
                    'stock_transfers',
                    'stock_transfer_lines',
                    'stocktakes',
                    'stocktake_lines'
                ] LOOP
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
            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY[
                    'stocktake_lines',
                    'stocktakes',
                    'stock_transfer_lines',
                    'stock_transfers'
                ] LOOP
                    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tbl || '_tenant_isolation', tbl);
                    EXECUTE format('ALTER TABLE %I NO FORCE ROW LEVEL SECURITY', tbl);
                    EXECUTE format('ALTER TABLE %I DISABLE ROW LEVEL SECURITY', tbl);
                END LOOP;
            END $$;
        SQL);

        Schema::connection($this->connection)->dropIfExists('stocktake_lines');
        Schema::connection($this->connection)->dropIfExists('stocktakes');
        Schema::connection($this->connection)->dropIfExists('stock_transfer_lines');
        Schema::connection($this->connection)->dropIfExists('stock_transfers');
    }
};
