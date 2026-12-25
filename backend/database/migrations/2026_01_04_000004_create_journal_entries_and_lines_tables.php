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
        Schema::connection($this->connection)->create('journal_entries', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->nullable()->index();
            $table->string('entry_number', 40);
            $table->date('entry_date')->index();
            $table->uuid('period_id')->index();
            $table->string('source_type', 32)->default('manual')->index();
            $table->uuid('source_id')->nullable()->index();
            $table->string('status', 16)->default('draft')->index();
            $table->text('description');
            $table->string('reference', 120)->nullable();
            $table->string('currency', 3)->default('SAR');
            $table->decimal('exchange_rate', 18, 6)->default(1);
            $table->decimal('total_debit', 18, 4)->default(0);
            $table->decimal('total_credit', 18, 4)->default(0);
            $table->string('idempotency_key', 100)->nullable();
            $table->uuid('reversed_entry_id')->nullable();
            $table->uuid('reversal_entry_id')->nullable();
            $table->timestamp('posted_at')->nullable();
            $table->uuid('posted_by')->nullable();
            $table->uuid('created_by')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('branch_id')
                ->references('id')
                ->on('branches')
                ->nullOnDelete();

            $table->foreign('period_id')
                ->references('id')
                ->on('accounting_periods')
                ->restrictOnDelete();

            $table->foreign('posted_by')
                ->references('id')
                ->on('users')
                ->nullOnDelete();

            $table->foreign('created_by')
                ->references('id')
                ->on('users')
                ->nullOnDelete();

            $table->unique(['tenant_id', 'entry_number'], 'journal_entries_tenant_number_unique');
            $table->index(['tenant_id', 'status', 'entry_date'], 'journal_entries_tenant_status_date_idx');
        });

        // Self-referencing FKs added in separate ALTER TABLE after PRIMARY KEY creation in PostgreSQL
        Schema::connection($this->connection)->table('journal_entries', function (Blueprint $table) {
            $table->foreign('reversed_entry_id')
                ->references('id')
                ->on('journal_entries')
                ->nullOnDelete();

            $table->foreign('reversal_entry_id')
                ->references('id')
                ->on('journal_entries')
                ->nullOnDelete();
        });

        Schema::connection($this->connection)->create('journal_entry_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('journal_entry_id')->index();
            $table->integer('line_number');
            $table->uuid('account_id')->index();
            $table->uuid('branch_id')->nullable()->index();
            $table->string('description', 500)->nullable();
            $table->decimal('debit', 18, 4)->default(0);
            $table->decimal('credit', 18, 4)->default(0);
            $table->string('currency', 3)->default('SAR');
            $table->decimal('exchange_rate', 18, 6)->default(1);
            $table->decimal('base_debit', 18, 4)->default(0);
            $table->decimal('base_credit', 18, 4)->default(0);
            $table->jsonb('meta')->default(DB::raw("'{}'::jsonb"));
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('journal_entry_id')
                ->references('id')
                ->on('journal_entries')
                ->cascadeOnDelete();

            $table->foreign('account_id')
                ->references('id')
                ->on('accounts')
                ->restrictOnDelete();

            $table->foreign('branch_id')
                ->references('id')
                ->on('branches')
                ->nullOnDelete();

            $table->unique(['journal_entry_id', 'line_number'], 'journal_entry_lines_entry_line_unique');
            $table->index(['tenant_id', 'account_id'], 'journal_entry_lines_tenant_account_idx');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE journal_entries
                ADD CONSTRAINT journal_entries_status_check CHECK (status IN ('draft', 'posted', 'reversed')),
                ADD CONSTRAINT journal_entries_source_type_check CHECK (source_type IN (
                    'manual', 'opening', 'treasury_transfer', 'partner_contribution', 'partner_withdrawal',
                    'invoice', 'credit_note', 'expense', 'payment', 'pos_session', 'reversal'
                )),
                ADD CONSTRAINT journal_entries_rate_check CHECK (exchange_rate > 0),
                ADD CONSTRAINT journal_entries_totals_check CHECK (total_debit >= 0 AND total_credit >= 0);

            CREATE UNIQUE INDEX journal_entries_tenant_idempotency_unique
                ON journal_entries (tenant_id, idempotency_key)
                WHERE idempotency_key IS NOT NULL;

            ALTER TABLE journal_entry_lines
                ADD CONSTRAINT journal_entry_lines_amounts_check CHECK (
                    debit >= 0
                    AND credit >= 0
                    AND base_debit >= 0
                    AND base_credit >= 0
                    AND NOT (debit > 0 AND credit > 0)
                    AND (debit > 0 OR credit > 0)
                    AND exchange_rate > 0
                );

            ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;
            ALTER TABLE journal_entries FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS journal_entries_tenant_isolation ON journal_entries;
            CREATE POLICY journal_entries_tenant_isolation ON journal_entries
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));

            ALTER TABLE journal_entry_lines ENABLE ROW LEVEL SECURITY;
            ALTER TABLE journal_entry_lines FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS journal_entry_lines_tenant_isolation ON journal_entry_lines;
            CREATE POLICY journal_entry_lines_tenant_isolation ON journal_entry_lines
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP POLICY IF EXISTS journal_entry_lines_tenant_isolation ON journal_entry_lines;
            ALTER TABLE journal_entry_lines NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE journal_entry_lines DISABLE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS journal_entries_tenant_isolation ON journal_entries;
            ALTER TABLE journal_entries NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE journal_entries DISABLE ROW LEVEL SECURITY;

            DROP INDEX IF EXISTS journal_entries_tenant_idempotency_unique;
        SQL);

        Schema::connection($this->connection)->dropIfExists('journal_entry_lines');
        Schema::connection($this->connection)->dropIfExists('journal_entries');
    }
};
