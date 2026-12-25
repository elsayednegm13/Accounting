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
        Schema::connection($this->connection)->create('expenses', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->nullable()->index();
            $table->uuid('contact_id')->nullable()->index();
            $table->string('expense_number', 40);
            $table->string('expense_type', 20)->default('direct_expense');
            $table->string('vendor_invoice_number', 80)->nullable();
            $table->date('expense_date')->index();
            $table->date('due_date')->nullable()->index();
            $table->string('status', 20)->default('draft')->index();
            $table->string('payment_source', 16)->default('payable');
            $table->uuid('treasury_account_id')->nullable();
            $table->uuid('company_partner_id')->nullable();
            $table->uuid('receipt_file_id')->nullable();
            $table->string('currency', 3)->default('SAR');
            $table->decimal('exchange_rate', 18, 6)->default(1);
            $table->decimal('subtotal', 18, 4)->default(0);
            $table->decimal('tax_total', 18, 4)->default(0);
            $table->decimal('total', 18, 4)->default(0);
            $table->decimal('paid_amount', 18, 4)->default(0);
            $table->decimal('balance_due', 18, 4)->default(0);
            $table->text('notes')->nullable();
            $table->uuid('journal_entry_id')->nullable()->index();
            $table->string('idempotency_key', 100)->nullable();
            $table->timestamp('posted_at')->nullable();
            $table->uuid('posted_by')->nullable();
            $table->uuid('created_by')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->nullOnDelete();
            $table->foreign('contact_id')->references('id')->on('contacts')->nullOnDelete();
            $table->foreign('treasury_account_id')->references('id')->on('treasury_accounts')->nullOnDelete();
            $table->foreign('company_partner_id')->references('id')->on('company_partners')->nullOnDelete();
            $table->foreign('receipt_file_id')->references('id')->on('tenant_files')->nullOnDelete();
            $table->foreign('journal_entry_id')->references('id')->on('journal_entries')->nullOnDelete();
            $table->foreign('posted_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();

            $table->unique(['tenant_id', 'expense_number'], 'expenses_tenant_number_unique');
        });

        Schema::connection($this->connection)->create('expense_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('expense_id')->index();
            $table->integer('line_number');
            $table->uuid('account_id')->index();
            $table->string('description', 500);
            $table->decimal('quantity', 18, 4)->default(1);
            $table->decimal('unit_price', 18, 4)->default(0);
            $table->uuid('tax_rate_id')->nullable();
            $table->decimal('tax_rate', 8, 4)->default(0);
            $table->boolean('tax_inclusive')->default(false);
            $table->decimal('taxable_amount', 18, 4)->default(0);
            $table->decimal('tax_amount', 18, 4)->default(0);
            $table->decimal('total', 18, 4)->default(0);
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('expense_id')->references('id')->on('expenses')->cascadeOnDelete();
            $table->foreign('account_id')->references('id')->on('accounts')->restrictOnDelete();
            $table->foreign('tax_rate_id')->references('id')->on('tax_rates')->nullOnDelete();

            $table->unique(['expense_id', 'line_number'], 'expense_lines_expense_line_unique');
        });

        Schema::connection($this->connection)->create('payments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->nullable()->index();
            $table->string('payment_number', 40);
            $table->string('direction', 16)->index();
            $table->uuid('contact_id')->index();
            $table->uuid('treasury_account_id')->index();
            $table->string('payment_method', 24)->default('bank_transfer');
            $table->date('payment_date')->index();
            $table->decimal('amount', 18, 4);
            $table->string('currency', 3)->default('SAR');
            $table->decimal('exchange_rate', 18, 6)->default(1);
            $table->string('reference', 120)->nullable();
            $table->text('notes')->nullable();
            $table->uuid('invoice_id')->nullable()->index();
            $table->uuid('expense_id')->nullable()->index();
            $table->uuid('journal_entry_id')->nullable()->index();
            $table->string('idempotency_key', 100)->nullable();
            $table->uuid('created_by')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->nullOnDelete();
            $table->foreign('contact_id')->references('id')->on('contacts')->restrictOnDelete();
            $table->foreign('treasury_account_id')->references('id')->on('treasury_accounts')->restrictOnDelete();
            $table->foreign('invoice_id')->references('id')->on('invoices')->nullOnDelete();
            $table->foreign('expense_id')->references('id')->on('expenses')->nullOnDelete();
            $table->foreign('journal_entry_id')->references('id')->on('journal_entries')->nullOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();

            $table->unique(['tenant_id', 'payment_number'], 'payments_tenant_number_unique');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE expenses
                ADD CONSTRAINT expenses_type_check CHECK (expense_type IN ('direct_expense', 'supplier_bill')),
                ADD CONSTRAINT expenses_status_check CHECK (status IN ('draft', 'posted', 'partially_paid', 'paid')),
                ADD CONSTRAINT expenses_source_check CHECK (payment_source IN ('payable', 'treasury', 'partner')),
                ADD CONSTRAINT expenses_amounts_check CHECK (total >= 0 AND paid_amount >= 0 AND balance_due >= 0);

            CREATE UNIQUE INDEX expenses_tenant_idempotency_unique
                ON expenses (tenant_id, idempotency_key)
                WHERE idempotency_key IS NOT NULL;

            ALTER TABLE expense_lines
                ADD CONSTRAINT expense_lines_qty_check CHECK (quantity > 0 AND unit_price >= 0);

            ALTER TABLE payments
                ADD CONSTRAINT payments_direction_check CHECK (direction IN ('inbound', 'outbound')),
                ADD CONSTRAINT payments_method_check CHECK (payment_method IN ('cash', 'bank_transfer', 'mada', 'card', 'cheque')),
                ADD CONSTRAINT payments_amount_check CHECK (amount > 0);

            CREATE UNIQUE INDEX payments_tenant_idempotency_unique
                ON payments (tenant_id, idempotency_key)
                WHERE idempotency_key IS NOT NULL;

            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY['expenses', 'expense_lines', 'payments'] LOOP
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
            DROP INDEX IF EXISTS payments_tenant_idempotency_unique;
            DROP INDEX IF EXISTS expenses_tenant_idempotency_unique;
            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY['payments', 'expense_lines', 'expenses'] LOOP
                    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tbl || '_tenant_isolation', tbl);
                    EXECUTE format('ALTER TABLE %I NO FORCE ROW LEVEL SECURITY', tbl);
                    EXECUTE format('ALTER TABLE %I DISABLE ROW LEVEL SECURITY', tbl);
                END LOOP;
            END $$;
        SQL);

        Schema::connection($this->connection)->dropIfExists('payments');
        Schema::connection($this->connection)->dropIfExists('expense_lines');
        Schema::connection($this->connection)->dropIfExists('expenses');
    }
};
