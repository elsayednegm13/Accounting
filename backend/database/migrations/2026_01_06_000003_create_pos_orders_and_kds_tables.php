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
        Schema::connection($this->connection)->create('pos_orders', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->index();
            $table->uuid('register_id')->index();
            $table->uuid('session_id')->index();
            $table->uuid('contact_id')->index();
            $table->uuid('cashier_id')->index();
            $table->string('order_number', 40);
            $table->string('order_kind', 16)->default('sale')->index();
            $table->string('service_type', 20)->default('counter');
            $table->uuid('table_id')->nullable()->index();
            $table->uuid('original_order_id')->nullable()->index();
            $table->string('status', 16)->default('held')->index();
            $table->string('currency', 3)->default('SAR');
            $table->decimal('subtotal', 18, 4)->default(0);
            $table->decimal('discount_total', 18, 4)->default(0);
            $table->decimal('taxable_amount', 18, 4)->default(0);
            $table->decimal('tax_total', 18, 4)->default(0);
            $table->decimal('total', 18, 4)->default(0);
            $table->decimal('paid_total', 18, 4)->default(0);
            $table->decimal('change_amount', 18, 4)->default(0);
            $table->decimal('cogs_total', 18, 4)->default(0);
            $table->uuid('zatca_uuid')->nullable();
            $table->bigInteger('zatca_icv')->nullable();
            $table->string('zatca_pih', 128)->nullable();
            $table->string('zatca_hash', 128)->nullable();
            $table->text('zatca_qr_tlv')->nullable();
            $table->uuid('client_uuid')->nullable();
            $table->string('idempotency_key', 100)->nullable();
            $table->boolean('is_offline_synced')->default(false);
            $table->timestamp('offline_created_at')->nullable();
            $table->timestamp('synced_at')->nullable();
            $table->uuid('manager_approved_by')->nullable();
            $table->string('override_reason', 255)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->restrictOnDelete();
            $table->foreign('register_id')->references('id')->on('pos_registers')->restrictOnDelete();
            $table->foreign('session_id')->references('id')->on('pos_sessions')->restrictOnDelete();
            $table->foreign('contact_id')->references('id')->on('contacts')->restrictOnDelete();
            $table->foreign('cashier_id')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('table_id')->references('id')->on('pos_tables')->nullOnDelete();
            $table->foreign('manager_approved_by')->references('id')->on('users')->nullOnDelete();

            $table->unique(['tenant_id', 'order_number'], 'pos_orders_tenant_number_unique');
        });

        // Self-referencing FK added in separate ALTER TABLE after PRIMARY KEY creation in PostgreSQL
        Schema::connection($this->connection)->table('pos_orders', function (Blueprint $table) {
            $table->foreign('original_order_id')->references('id')->on('pos_orders')->nullOnDelete();
        });

        // Link pos_tables.current_order_id -> pos_orders.id
        Schema::connection($this->connection)->table('pos_tables', function (Blueprint $table) {
            $table->foreign('current_order_id')->references('id')->on('pos_orders')->nullOnDelete();
        });

        Schema::connection($this->connection)->create('pos_order_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('pos_order_id')->index();
            $table->integer('line_number');
            $table->uuid('item_id')->nullable();
            $table->string('item_name', 200);
            $table->string('barcode', 64)->nullable();
            $table->decimal('quantity', 18, 4);
            $table->decimal('unit_price', 18, 4);
            $table->jsonb('modifiers_json')->default('[]');
            $table->decimal('modifiers_total', 18, 4)->default(0);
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
            $table->decimal('cost_unit_price', 18, 4)->default(0);
            $table->decimal('cogs_amount', 18, 4)->default(0);
            $table->string('kitchen_station', 32)->nullable();
            $table->string('notes', 500)->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('pos_order_id')->references('id')->on('pos_orders')->cascadeOnDelete();
            $table->foreign('item_id')->references('id')->on('items')->nullOnDelete();
            $table->foreign('tax_rate_id')->references('id')->on('tax_rates')->nullOnDelete();
        });

        Schema::connection($this->connection)->create('pos_order_payments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('pos_order_id')->index();
            $table->string('method', 16);
            $table->decimal('amount', 18, 4);
            $table->decimal('tendered_amount', 18, 4)->default(0);
            $table->decimal('change_amount', 18, 4)->default(0);
            $table->string('reference', 80)->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('pos_order_id')->references('id')->on('pos_orders')->cascadeOnDelete();
        });

        Schema::connection($this->connection)->create('pos_kitchen_tickets', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->index();
            $table->uuid('pos_order_id')->index();
            $table->string('ticket_number', 40);
            $table->string('station', 32)->default('main')->index();
            $table->string('service_type', 20)->default('dine_in');
            $table->string('table_label', 64)->nullable();
            $table->string('status', 16)->default('pending')->index();
            $table->jsonb('items_snapshot')->default('[]');
            $table->text('notes')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('ready_at')->nullable();
            $table->timestamp('served_at')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->restrictOnDelete();
            $table->foreign('pos_order_id')->references('id')->on('pos_orders')->cascadeOnDelete();

            $table->index(['tenant_id', 'branch_id', 'status'], 'pos_kds_tenant_branch_status_idx');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE pos_orders
                ADD CONSTRAINT pos_orders_kind_check CHECK (order_kind IN ('sale', 'refund')),
                ADD CONSTRAINT pos_orders_service_type_check CHECK (service_type IN ('counter', 'dine_in', 'takeaway', 'delivery')),
                ADD CONSTRAINT pos_orders_status_check CHECK (status IN ('held', 'completed', 'refunded', 'voided'));

            CREATE UNIQUE INDEX pos_orders_tenant_idempotency_unique
                ON pos_orders (tenant_id, idempotency_key)
                WHERE idempotency_key IS NOT NULL;

            CREATE UNIQUE INDEX pos_orders_tenant_client_uuid_unique
                ON pos_orders (tenant_id, client_uuid)
                WHERE client_uuid IS NOT NULL;

            CREATE UNIQUE INDEX pos_orders_tenant_zatca_icv_unique
                ON pos_orders (tenant_id, zatca_icv)
                WHERE zatca_icv IS NOT NULL;

            ALTER TABLE pos_order_lines
                ADD CONSTRAINT pos_order_lines_discount_type_check CHECK (discount_type IN ('none', 'percent', 'fixed')),
                ADD CONSTRAINT pos_order_lines_qty_check CHECK (quantity > 0);

            ALTER TABLE pos_order_payments
                ADD CONSTRAINT pos_order_payments_method_check CHECK (method IN ('cash', 'mada', 'card')),
                ADD CONSTRAINT pos_order_payments_amount_check CHECK (amount > 0);

            ALTER TABLE pos_kitchen_tickets
                ADD CONSTRAINT pos_kitchen_tickets_status_check CHECK (status IN ('pending', 'preparing', 'ready', 'served', 'cancelled'));

            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY[
                    'pos_orders',
                    'pos_order_lines',
                    'pos_order_payments',
                    'pos_kitchen_tickets'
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
            DROP INDEX IF EXISTS pos_orders_tenant_idempotency_unique;
            DROP INDEX IF EXISTS pos_orders_tenant_client_uuid_unique;
            DROP INDEX IF EXISTS pos_orders_tenant_zatca_icv_unique;
            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY[
                    'pos_kitchen_tickets',
                    'pos_order_payments',
                    'pos_order_lines',
                    'pos_orders'
                ] LOOP
                    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tbl || '_tenant_isolation', tbl);
                    EXECUTE format('ALTER TABLE %I NO FORCE ROW LEVEL SECURITY', tbl);
                    EXECUTE format('ALTER TABLE %I DISABLE ROW LEVEL SECURITY', tbl);
                END LOOP;
            END $$;
        SQL);

        Schema::connection($this->connection)->table('pos_tables', function (Blueprint $table) {
            $table->dropForeign(['current_order_id']);
        });
        Schema::connection($this->connection)->dropIfExists('pos_kitchen_tickets');
        Schema::connection($this->connection)->dropIfExists('pos_order_payments');
        Schema::connection($this->connection)->dropIfExists('pos_order_lines');
        Schema::connection($this->connection)->dropIfExists('pos_orders');
    }
};
