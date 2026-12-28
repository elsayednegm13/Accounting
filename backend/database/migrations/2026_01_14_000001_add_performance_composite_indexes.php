<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    protected $connection = 'pgsql_migrator';

    /**
     * @var list<array{name: string, sql: string}>
     */
    private array $indexes = [
        // invoices
        [
            'name' => 'idx_invoices_ten_br_issue',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_invoices_ten_br_issue ON invoices (tenant_id, branch_id, issue_date)',
        ],
        [
            'name' => 'idx_invoices_ten_br_status',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_invoices_ten_br_status ON invoices (tenant_id, branch_id, status)',
        ],
        [
            'name' => 'idx_invoices_ten_cnt_status',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_invoices_ten_cnt_status ON invoices (tenant_id, contact_id, status)',
        ],
        // expenses
        [
            'name' => 'idx_expenses_ten_br_date',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_expenses_ten_br_date ON expenses (tenant_id, branch_id, expense_date)',
        ],
        [
            'name' => 'idx_expenses_ten_stat_due',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_expenses_ten_stat_due ON expenses (tenant_id, status, due_date)',
        ],
        [
            'name' => 'idx_expenses_ten_cnt_stat',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_expenses_ten_cnt_stat ON expenses (tenant_id, contact_id, status)',
        ],
        // payments
        [
            'name' => 'idx_payments_ten_br_date',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_payments_ten_br_date ON payments (tenant_id, branch_id, payment_date)',
        ],
        [
            'name' => 'idx_payments_ten_dir_date',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_payments_ten_dir_date ON payments (tenant_id, direction, payment_date)',
        ],
        [
            'name' => 'idx_payments_ten_cnt_date',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_payments_ten_cnt_date ON payments (tenant_id, contact_id, payment_date)',
        ],
        // quotes
        [
            'name' => 'idx_quotes_ten_br_stat_crt',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_quotes_ten_br_stat_crt ON quotes (tenant_id, branch_id, status, created_at)',
        ],
        // journal_entries
        [
            'name' => 'idx_je_ten_br_stat_date',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_je_ten_br_stat_date ON journal_entries (tenant_id, branch_id, status, entry_date)',
        ],
        [
            'name' => 'idx_je_ten_source',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_je_ten_source ON journal_entries (tenant_id, source_type, source_id)',
        ],
        // journal_entry_lines
        [
            'name' => 'idx_jel_ten_cc_acct',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_jel_ten_cc_acct ON journal_entry_lines (tenant_id, cost_center_id, account_id)',
        ],
        [
            'name' => 'idx_jel_ten_br_acct',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_jel_ten_br_acct ON journal_entry_lines (tenant_id, branch_id, account_id)',
        ],
        // inventory_movements & item_batches
        [
            'name' => 'idx_inv_mov_ten_br_item_crt',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_inv_mov_ten_br_item_crt ON inventory_movements (tenant_id, branch_id, item_id, created_at)',
        ],
        [
            'name' => 'idx_item_batches_ten_stat_exp',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_item_batches_ten_stat_exp ON item_batches (tenant_id, status, expiry_date)',
        ],
        // purchasing
        [
            'name' => 'idx_pb_ten_br_stat_date',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_pb_ten_br_stat_date ON purchase_bills (tenant_id, branch_id, status, bill_date)',
        ],
        [
            'name' => 'idx_pb_ten_cnt_stat_due',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_pb_ten_cnt_stat_due ON purchase_bills (tenant_id, contact_id, status, due_date)',
        ],
        [
            'name' => 'idx_po_ten_br_stat_date',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_po_ten_br_stat_date ON purchase_orders (tenant_id, branch_id, status, order_date)',
        ],
        [
            'name' => 'idx_pr_ten_br_stat_date',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_pr_ten_br_stat_date ON purchase_returns (tenant_id, branch_id, status, return_date)',
        ],
        // POS
        [
            'name' => 'idx_pos_ord_ten_br_stat_crt',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_pos_ord_ten_br_stat_crt ON pos_orders (tenant_id, branch_id, status, created_at)',
        ],
        [
            'name' => 'idx_pos_ord_ten_sess_stat',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_pos_ord_ten_sess_stat ON pos_orders (tenant_id, session_id, status)',
        ],
        [
            'name' => 'idx_pos_ord_ten_eff_date',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_pos_ord_ten_eff_date ON pos_orders (tenant_id, COALESCE(offline_created_at, created_at))',
        ],
        [
            'name' => 'idx_pos_sess_ten_br_open',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_pos_sess_ten_br_open ON pos_sessions (tenant_id, branch_id, opened_at)',
        ],
        [
            'name' => 'idx_pos_cm_ten_sess_crt',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_pos_cm_ten_sess_crt ON pos_cash_movements (tenant_id, session_id, created_at)',
        ],
        // stock_transfers & stocktakes
        [
            'name' => 'idx_st_ten_stat_date',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_st_ten_stat_date ON stock_transfers (tenant_id, status, transfer_date)',
        ],
        [
            'name' => 'idx_st_ten_from_stat',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_st_ten_from_stat ON stock_transfers (tenant_id, from_branch_id, status)',
        ],
        [
            'name' => 'idx_st_ten_to_stat',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_st_ten_to_stat ON stock_transfers (tenant_id, to_branch_id, status)',
        ],
        [
            'name' => 'idx_stocktakes_ten_br_stat_crt',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_stocktakes_ten_br_stat_crt ON stocktakes (tenant_id, branch_id, status, created_at)',
        ],
        // platform billing & unified login prep
        [
            'name' => 'idx_plat_inv_stat_due',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_plat_inv_stat_due ON platform_invoices (status, due_date)',
        ],
        [
            'name' => 'idx_plat_inv_stat_paid',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_plat_inv_stat_paid ON platform_invoices (status, paid_at)',
        ],
        [
            'name' => 'idx_plat_sub_stat_ar_ends',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_plat_sub_stat_ar_ends ON platform_subscriptions (status, auto_renew, ends_at)',
        ],
        [
            'name' => 'idx_users_lower_email',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_users_lower_email ON users (LOWER(email)) WHERE deleted_at IS NULL',
        ],
    ];

    public function up(): void
    {
        $db = DB::connection($this->connection);
        foreach ($this->indexes as $index) {
            $db->statement($index['sql']);
        }
    }

    public function down(): void
    {
        $db = DB::connection($this->connection);
        foreach (array_reverse($this->indexes) as $index) {
            $db->statement("DROP INDEX IF EXISTS {$index['name']}");
        }
    }
};
