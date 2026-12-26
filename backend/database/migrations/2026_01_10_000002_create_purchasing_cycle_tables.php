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
        // 1. Purchase Orders
        Schema::connection($this->connection)->create('purchase_orders', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->index();
            $table->uuid('contact_id')->index();
            $table->uuid('cost_center_id')->nullable()->index();
            $table->string('po_number', 40);
            $table->string('status', 24)->default('draft')->index();
            $table->date('order_date')->index();
            $table->date('expected_date')->nullable();
            $table->string('currency', 3)->default('SAR');
            $table->decimal('subtotal', 18, 4)->default(0);
            $table->decimal('discount_total', 18, 4)->default(0);
            $table->decimal('taxable_amount', 18, 4)->default(0);
            $table->decimal('tax_total', 18, 4)->default(0);
            $table->decimal('total', 18, 4)->default(0);
            $table->text('notes')->nullable();
            $table->uuid('created_by');
            $table->uuid('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->restrictOnDelete();
            $table->foreign('contact_id')->references('id')->on('contacts')->restrictOnDelete();
            $table->foreign('cost_center_id')->references('id')->on('cost_centers')->nullOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('approved_by')->references('id')->on('users')->nullOnDelete();

            $table->unique(['tenant_id', 'po_number'], 'purchase_orders_tenant_number_unique');
        });

        Schema::connection($this->connection)->create('purchase_order_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('purchase_order_id')->index();
            $table->integer('line_number');
            $table->uuid('item_id')->index();
            $table->string('description', 500);
            $table->decimal('quantity', 18, 4);
            $table->decimal('received_quantity', 18, 4)->default(0);
            $table->decimal('unit_cost', 18, 4);
            $table->string('discount_type', 16)->default('none');
            $table->decimal('discount_value', 18, 4)->default(0);
            $table->uuid('tax_rate_id')->nullable();
            $table->decimal('tax_rate', 8, 4)->default(0);
            $table->boolean('tax_inclusive')->default(false);
            $table->decimal('subtotal', 18, 4)->default(0);
            $table->decimal('discount_amount', 18, 4)->default(0);
            $table->decimal('taxable_amount', 18, 4)->default(0);
            $table->decimal('tax_amount', 18, 4)->default(0);
            $table->decimal('total', 18, 4)->default(0);
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('purchase_order_id')->references('id')->on('purchase_orders')->cascadeOnDelete();
            $table->foreign('item_id')->references('id')->on('items')->restrictOnDelete();
            $table->foreign('tax_rate_id')->references('id')->on('tax_rates')->nullOnDelete();

            $table->unique(['purchase_order_id', 'line_number'], 'purchase_order_lines_po_line_unique');
        });

        // 2. Purchase Bills (Inventory Goods Receipt + Supplier Bill)
        Schema::connection($this->connection)->create('purchase_bills', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->index();
            $table->uuid('contact_id')->index();
            $table->uuid('purchase_order_id')->nullable()->index();
            $table->uuid('cost_center_id')->nullable()->index();
            $table->string('bill_number', 40);
            $table->string('supplier_invoice_number', 80)->nullable();
            $table->string('status', 24)->default('draft')->index();
            $table->string('payment_source', 24)->default('payable')->index();
            $table->uuid('treasury_account_id')->nullable();
            $table->uuid('partner_id')->nullable();
            $table->date('bill_date')->index();
            $table->date('due_date')->nullable()->index();
            $table->string('currency', 3)->default('SAR');
            $table->decimal('subtotal', 18, 4)->default(0);
            $table->decimal('discount_total', 18, 4)->default(0);
            $table->decimal('taxable_amount', 18, 4)->default(0);
            $table->decimal('tax_total', 18, 4)->default(0);
            $table->decimal('total', 18, 4)->default(0);
            $table->decimal('paid_amount', 18, 4)->default(0);
            $table->decimal('returned_amount', 18, 4)->default(0);
            $table->decimal('balance_due', 18, 4)->default(0);
            $table->uuid('journal_entry_id')->nullable()->index();
            $table->string('idempotency_key', 100)->nullable();
            $table->text('notes')->nullable();
            $table->uuid('created_by');
            $table->uuid('posted_by')->nullable();
            $table->timestamp('posted_at')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->restrictOnDelete();
            $table->foreign('contact_id')->references('id')->on('contacts')->restrictOnDelete();
            $table->foreign('purchase_order_id')->references('id')->on('purchase_orders')->nullOnDelete();
            $table->foreign('cost_center_id')->references('id')->on('cost_centers')->nullOnDelete();
            $table->foreign('treasury_account_id')->references('id')->on('treasury_accounts')->nullOnDelete();
            $table->foreign('partner_id')->references('id')->on('company_partners')->nullOnDelete();
            $table->foreign('journal_entry_id')->references('id')->on('journal_entries')->nullOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('posted_by')->references('id')->on('users')->nullOnDelete();

            $table->unique(['tenant_id', 'bill_number'], 'purchase_bills_tenant_number_unique');
        });

        Schema::connection($this->connection)->create('purchase_bill_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('purchase_bill_id')->index();
            $table->uuid('purchase_order_line_id')->nullable()->index();
            $table->integer('line_number');
            $table->uuid('item_id')->index();
            $table->string('description', 500);
            $table->decimal('quantity', 18, 4);
            $table->decimal('returned_quantity', 18, 4)->default(0);
            $table->decimal('unit_cost', 18, 4);
            $table->string('discount_type', 16)->default('none');
            $table->decimal('discount_value', 18, 4)->default(0);
            $table->uuid('tax_rate_id')->nullable();
            $table->decimal('tax_rate', 8, 4)->default(0);
            $table->boolean('tax_inclusive')->default(false);
            $table->decimal('subtotal', 18, 4)->default(0);
            $table->decimal('discount_amount', 18, 4)->default(0);
            $table->decimal('taxable_amount', 18, 4)->default(0);
            $table->decimal('tax_amount', 18, 4)->default(0);
            $table->decimal('total', 18, 4)->default(0);
            $table->string('batch_number', 80)->nullable();
            $table->date('manufacture_date')->nullable();
            $table->date('expiry_date')->nullable();
            $table->uuid('batch_id')->nullable()->index();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('purchase_bill_id')->references('id')->on('purchase_bills')->cascadeOnDelete();
            $table->foreign('purchase_order_line_id')->references('id')->on('purchase_order_lines')->nullOnDelete();
            $table->foreign('item_id')->references('id')->on('items')->restrictOnDelete();
            $table->foreign('tax_rate_id')->references('id')->on('tax_rates')->nullOnDelete();
            $table->foreign('batch_id')->references('id')->on('item_batches')->nullOnDelete();

            $table->unique(['purchase_bill_id', 'line_number'], 'purchase_bill_lines_bill_line_unique');
        });

        // 3. Purchase Returns
        Schema::connection($this->connection)->create('purchase_returns', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->index();
            $table->uuid('contact_id')->index();
            $table->uuid('purchase_bill_id')->nullable()->index();
            $table->uuid('cost_center_id')->nullable()->index();
            $table->string('return_number', 40);
            $table->string('status', 24)->default('draft')->index();
            $table->string('settlement_mode', 24)->default('payable_credit');
            $table->uuid('treasury_account_id')->nullable();
            $table->date('return_date')->index();
            $table->string('currency', 3)->default('SAR');
            $table->decimal('subtotal', 18, 4)->default(0);
            $table->decimal('taxable_amount', 18, 4)->default(0);
            $table->decimal('tax_total', 18, 4)->default(0);
            $table->decimal('total', 18, 4)->default(0);
            $table->decimal('wac_cost_total', 18, 4)->default(0);
            $table->decimal('cost_variance_amount', 18, 4)->default(0);
            $table->uuid('journal_entry_id')->nullable()->index();
            $table->string('reason', 255)->nullable();
            $table->text('notes')->nullable();
            $table->uuid('created_by');
            $table->uuid('posted_by')->nullable();
            $table->timestamp('posted_at')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->restrictOnDelete();
            $table->foreign('contact_id')->references('id')->on('contacts')->restrictOnDelete();
            $table->foreign('purchase_bill_id')->references('id')->on('purchase_bills')->nullOnDelete();
            $table->foreign('cost_center_id')->references('id')->on('cost_centers')->nullOnDelete();
            $table->foreign('treasury_account_id')->references('id')->on('treasury_accounts')->nullOnDelete();
            $table->foreign('journal_entry_id')->references('id')->on('journal_entries')->nullOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('posted_by')->references('id')->on('users')->nullOnDelete();

            $table->unique(['tenant_id', 'return_number'], 'purchase_returns_tenant_number_unique');
        });

        Schema::connection($this->connection)->create('purchase_return_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('purchase_return_id')->index();
            $table->uuid('purchase_bill_line_id')->nullable()->index();
            $table->integer('line_number');
            $table->uuid('item_id')->index();
            $table->uuid('batch_id')->nullable()->index();
            $table->string('description', 500);
            $table->decimal('quantity', 18, 4);
            $table->decimal('unit_cost', 18, 4);
            $table->uuid('tax_rate_id')->nullable();
            $table->decimal('tax_rate', 8, 4)->default(0);
            $table->boolean('tax_inclusive')->default(false);
            $table->decimal('taxable_amount', 18, 4)->default(0);
            $table->decimal('tax_amount', 18, 4)->default(0);
            $table->decimal('total', 18, 4)->default(0);
            $table->decimal('wac_unit_cost', 18, 4)->default(0);
            $table->decimal('wac_total', 18, 4)->default(0);
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('purchase_return_id')->references('id')->on('purchase_returns')->cascadeOnDelete();
            $table->foreign('purchase_bill_line_id')->references('id')->on('purchase_bill_lines')->nullOnDelete();
            $table->foreign('item_id')->references('id')->on('items')->restrictOnDelete();
            $table->foreign('batch_id')->references('id')->on('item_batches')->nullOnDelete();
            $table->foreign('tax_rate_id')->references('id')->on('tax_rates')->nullOnDelete();

            $table->unique(['purchase_return_id', 'line_number'], 'purchase_return_lines_pr_line_unique');
        });

        // 4. Link payments to purchase_bills
        Schema::connection($this->connection)->table('payments', function (Blueprint $table) {
            $table->uuid('purchase_bill_id')->nullable()->after('expense_id')->index();

            $table->foreign('purchase_bill_id', 'payments_purchase_bill_id_foreign')
                ->references('id')
                ->on('purchase_bills')
                ->nullOnDelete();
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE purchase_orders
                ADD CONSTRAINT purchase_orders_status_check CHECK (
                    status IN ('draft', 'approved', 'partially_received', 'received', 'cancelled')
                );

            ALTER TABLE purchase_bills
                ADD CONSTRAINT purchase_bills_status_check CHECK (
                    status IN ('draft', 'posted', 'partially_paid', 'paid', 'cancelled')
                ),
                ADD CONSTRAINT purchase_bills_payment_source_check CHECK (
                    payment_source IN ('payable', 'treasury', 'partner')
                );

            CREATE UNIQUE INDEX purchase_bills_tenant_idempotency_unique
                ON purchase_bills (tenant_id, idempotency_key)
                WHERE idempotency_key IS NOT NULL;

            ALTER TABLE purchase_returns
                ADD CONSTRAINT purchase_returns_status_check CHECK (
                    status IN ('draft', 'posted', 'cancelled')
                ),
                ADD CONSTRAINT purchase_returns_settlement_check CHECK (
                    settlement_mode IN ('payable_credit', 'treasury_refund')
                );

            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY[
                    'purchase_orders',
                    'purchase_order_lines',
                    'purchase_bills',
                    'purchase_bill_lines',
                    'purchase_returns',
                    'purchase_return_lines'
                ] LOOP
                    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
                    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
                    EXECUTE format('DROP POLICY IF EXISTS %I_tenant_isolation ON %I', tbl, tbl);
                    EXECUTE format(
                        'CREATE POLICY %I_tenant_isolation ON %I USING (tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), '''')) WITH CHECK (tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), ''''))',
                        tbl, tbl
                    );
                END LOOP;
            END $$;
        SQL);
    }

    public function down(): void
    {
        Schema::connection($this->connection)->table('payments', function (Blueprint $table) {
            $table->dropForeign('payments_purchase_bill_id_foreign');
            $table->dropColumn('purchase_bill_id');
        });

        Schema::connection($this->connection)->dropIfExists('purchase_return_lines');
        Schema::connection($this->connection)->dropIfExists('purchase_returns');
        Schema::connection($this->connection)->dropIfExists('purchase_bill_lines');
        Schema::connection($this->connection)->dropIfExists('purchase_bills');
        Schema::connection($this->connection)->dropIfExists('purchase_order_lines');
        Schema::connection($this->connection)->dropIfExists('purchase_orders');
    }
};
