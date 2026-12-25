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
        Schema::connection($this->connection)->create('quotes', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->nullable()->index();
            $table->uuid('contact_id')->index();
            $table->string('quote_number', 40);
            $table->date('issue_date');
            $table->date('expiry_date')->nullable();
            $table->string('status', 20)->default('draft')->index();
            $table->string('currency', 3)->default('SAR');
            $table->decimal('exchange_rate', 18, 6)->default(1);
            $table->decimal('subtotal', 18, 4)->default(0);
            $table->decimal('discount_total', 18, 4)->default(0);
            $table->decimal('taxable_amount', 18, 4)->default(0);
            $table->decimal('tax_total', 18, 4)->default(0);
            $table->decimal('total', 18, 4)->default(0);
            $table->text('notes_ar')->nullable();
            $table->text('notes_en')->nullable();
            $table->text('terms_ar')->nullable();
            $table->text('terms_en')->nullable();
            $table->uuid('converted_invoice_id')->nullable();
            $table->uuid('created_by')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->nullOnDelete();
            $table->foreign('contact_id')->references('id')->on('contacts')->restrictOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();

            $table->unique(['tenant_id', 'quote_number'], 'quotes_tenant_number_unique');
        });

        Schema::connection($this->connection)->create('quote_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('quote_id')->index();
            $table->integer('line_number');
            $table->uuid('item_id')->nullable();
            $table->string('description', 500);
            $table->decimal('quantity', 18, 4)->default(1);
            $table->decimal('unit_price', 18, 4)->default(0);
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
            $table->foreign('quote_id')->references('id')->on('quotes')->cascadeOnDelete();
            $table->foreign('item_id')->references('id')->on('items')->nullOnDelete();
            $table->foreign('tax_rate_id')->references('id')->on('tax_rates')->nullOnDelete();

            $table->unique(['quote_id', 'line_number'], 'quote_lines_quote_line_unique');
        });

        Schema::connection($this->connection)->create('invoices', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->nullable()->index();
            $table->uuid('contact_id')->index();
            $table->string('document_type', 16)->default('invoice')->index();
            $table->string('invoice_type', 8)->default('b2b');
            $table->string('invoice_number', 40);
            $table->uuid('original_invoice_id')->nullable()->index();
            $table->uuid('quote_id')->nullable()->index();
            $table->date('issue_date')->index();
            $table->timestamp('issue_time')->nullable();
            $table->date('due_date')->nullable()->index();
            $table->string('hijri_date', 32)->nullable();
            $table->string('status', 20)->default('draft')->index();
            $table->string('currency', 3)->default('SAR');
            $table->decimal('exchange_rate', 18, 6)->default(1);
            $table->decimal('subtotal', 18, 4)->default(0);
            $table->decimal('discount_total', 18, 4)->default(0);
            $table->decimal('taxable_amount', 18, 4)->default(0);
            $table->decimal('tax_total', 18, 4)->default(0);
            $table->decimal('total', 18, 4)->default(0);
            $table->decimal('paid_amount', 18, 4)->default(0);
            $table->decimal('balance_due', 18, 4)->default(0);
            $table->uuid('zatca_uuid')->nullable();
            $table->bigInteger('zatca_icv')->nullable();
            $table->string('zatca_pih', 128)->nullable();
            $table->string('zatca_hash', 128)->nullable();
            $table->text('zatca_qr_tlv')->nullable();
            $table->text('reason')->nullable();
            $table->text('notes_ar')->nullable();
            $table->text('notes_en')->nullable();
            $table->uuid('journal_entry_id')->nullable()->index();
            $table->string('idempotency_key', 100)->nullable();
            $table->timestamp('posted_at')->nullable();
            $table->uuid('posted_by')->nullable();
            $table->uuid('created_by')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->nullOnDelete();
            $table->foreign('contact_id')->references('id')->on('contacts')->restrictOnDelete();
            $table->foreign('quote_id')->references('id')->on('quotes')->nullOnDelete();
            $table->foreign('journal_entry_id')->references('id')->on('journal_entries')->nullOnDelete();
            $table->foreign('posted_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();

            $table->unique(['tenant_id', 'invoice_number'], 'invoices_tenant_number_unique');
            $table->index(['tenant_id', 'status', 'due_date'], 'invoices_tenant_status_due_idx');
        });

        // Self-referencing FK for invoices.original_invoice_id + cross-FK for quotes.converted_invoice_id
        Schema::connection($this->connection)->table('invoices', function (Blueprint $table) {
            $table->foreign('original_invoice_id')->references('id')->on('invoices')->restrictOnDelete();
        });

        Schema::connection($this->connection)->table('quotes', function (Blueprint $table) {
            $table->foreign('converted_invoice_id')->references('id')->on('invoices')->nullOnDelete();
        });

        Schema::connection($this->connection)->create('invoice_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('invoice_id')->index();
            $table->integer('line_number');
            $table->uuid('item_id')->nullable();
            $table->string('description', 500);
            $table->decimal('quantity', 18, 4)->default(1);
            $table->decimal('unit_price', 18, 4)->default(0);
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
            $table->uuid('revenue_account_id')->nullable();
            $table->decimal('cost_unit_price', 18, 4)->default(0);
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('invoice_id')->references('id')->on('invoices')->cascadeOnDelete();
            $table->foreign('item_id')->references('id')->on('items')->nullOnDelete();
            $table->foreign('tax_rate_id')->references('id')->on('tax_rates')->nullOnDelete();
            $table->foreign('revenue_account_id')->references('id')->on('accounts')->nullOnDelete();

            $table->unique(['invoice_id', 'line_number'], 'invoice_lines_invoice_line_unique');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE quotes
                ADD CONSTRAINT quotes_status_check CHECK (status IN ('draft', 'sent', 'accepted', 'rejected', 'converted', 'expired'));

            ALTER TABLE quote_lines
                ADD CONSTRAINT quote_lines_discount_type_check CHECK (discount_type IN ('none', 'percent', 'fixed')),
                ADD CONSTRAINT quote_lines_qty_check CHECK (quantity > 0 AND unit_price >= 0);

            ALTER TABLE invoices
                ADD CONSTRAINT invoices_doc_type_check CHECK (document_type IN ('invoice', 'credit_note')),
                ADD CONSTRAINT invoices_inv_type_check CHECK (invoice_type IN ('b2b', 'b2c')),
                ADD CONSTRAINT invoices_status_check CHECK (status IN ('draft', 'posted', 'partially_paid', 'paid', 'credited')),
                ADD CONSTRAINT invoices_amounts_check CHECK (total >= 0 AND paid_amount >= 0 AND balance_due >= 0);

            CREATE UNIQUE INDEX invoices_tenant_zatca_icv_unique
                ON invoices (tenant_id, zatca_icv)
                WHERE zatca_icv IS NOT NULL;

            CREATE UNIQUE INDEX invoices_tenant_idempotency_unique
                ON invoices (tenant_id, idempotency_key)
                WHERE idempotency_key IS NOT NULL;

            ALTER TABLE invoice_lines
                ADD CONSTRAINT invoice_lines_discount_type_check CHECK (discount_type IN ('none', 'percent', 'fixed')),
                ADD CONSTRAINT invoice_lines_qty_check CHECK (quantity > 0 AND unit_price >= 0);

            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY['quotes', 'quote_lines', 'invoices', 'invoice_lines'] LOOP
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
            DROP INDEX IF EXISTS invoices_tenant_zatca_icv_unique;
            DROP INDEX IF EXISTS invoices_tenant_idempotency_unique;
            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY['invoice_lines', 'invoices', 'quote_lines', 'quotes'] LOOP
                    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tbl || '_tenant_isolation', tbl);
                    EXECUTE format('ALTER TABLE %I NO FORCE ROW LEVEL SECURITY', tbl);
                    EXECUTE format('ALTER TABLE %I DISABLE ROW LEVEL SECURITY', tbl);
                END LOOP;
            END $$;
        SQL);

        Schema::connection($this->connection)->table('quotes', function (Blueprint $table) {
            $table->dropForeign(['converted_invoice_id']);
        });
        Schema::connection($this->connection)->dropIfExists('invoice_lines');
        Schema::connection($this->connection)->dropIfExists('invoices');
        Schema::connection($this->connection)->dropIfExists('quote_lines');
        Schema::connection($this->connection)->dropIfExists('quotes');
    }
};
