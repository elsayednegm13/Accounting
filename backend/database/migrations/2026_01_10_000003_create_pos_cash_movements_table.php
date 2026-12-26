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
        Schema::connection($this->connection)->create('pos_cash_movements', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->index();
            $table->uuid('register_id')->index();
            $table->uuid('session_id')->index();
            $table->string('movement_type', 16)->index(); // cash_in | cash_out
            $table->decimal('amount', 18, 4);
            $table->string('reason', 255);
            $table->uuid('counter_account_id')->index();
            $table->uuid('journal_entry_id')->nullable()->index();
            $table->uuid('created_by');
            $table->uuid('approved_by')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->restrictOnDelete();
            $table->foreign('register_id')->references('id')->on('pos_registers')->restrictOnDelete();
            $table->foreign('session_id')->references('id')->on('pos_sessions')->cascadeOnDelete();
            $table->foreign('counter_account_id')->references('id')->on('accounts')->restrictOnDelete();
            $table->foreign('journal_entry_id')->references('id')->on('journal_entries')->nullOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('approved_by')->references('id')->on('users')->nullOnDelete();
        });

        Schema::connection($this->connection)->table('pos_sessions', function (Blueprint $table) {
            $table->decimal('cash_in_total', 18, 4)->default(0)->after('opening_cash');
            $table->decimal('cash_out_total', 18, 4)->default(0)->after('cash_in_total');
        });

        Schema::connection($this->connection)->table('pos_orders', function (Blueprint $table) {
            $table->text('offline_stock_warning')->nullable()->after('notes');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE pos_cash_movements
                ADD CONSTRAINT pos_cash_movements_type_check CHECK (movement_type IN ('cash_in', 'cash_out')),
                ADD CONSTRAINT pos_cash_movements_amount_check CHECK (amount > 0);

            ALTER TABLE pos_cash_movements ENABLE ROW LEVEL SECURITY;
            ALTER TABLE pos_cash_movements FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS pos_cash_movements_tenant_isolation ON pos_cash_movements;
            CREATE POLICY pos_cash_movements_tenant_isolation ON pos_cash_movements
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
        SQL);
    }

    public function down(): void
    {
        Schema::connection($this->connection)->table('pos_orders', function (Blueprint $table) {
            $table->dropColumn('offline_stock_warning');
        });

        Schema::connection($this->connection)->table('pos_sessions', function (Blueprint $table) {
            $table->dropColumn(['cash_in_total', 'cash_out_total']);
        });

        Schema::connection($this->connection)->dropIfExists('pos_cash_movements');
    }
};
