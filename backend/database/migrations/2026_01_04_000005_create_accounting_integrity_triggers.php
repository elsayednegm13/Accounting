<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    protected $connection = 'pgsql_migrator';

    public function up(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            -- 1. Journal Entries Integrity, Period Locking, Double-Entry Balance & Immutability Trigger
            CREATE OR REPLACE FUNCTION fn_journal_entries_integrity()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            DECLARE
                v_period RECORD;
                v_fy_status TEXT;
                v_line_count INTEGER;
                v_sum_debit NUMERIC(18,4);
                v_sum_credit NUMERIC(18,4);
                v_group_lines INTEGER;
            BEGIN
                -- Disallow inserting directly as posted/reversed (must insert lines under draft, then post)
                IF TG_OP = 'INSERT' THEN
                    IF NEW.status <> 'draft' THEN
                        RAISE EXCEPTION 'journal entries must be inserted as draft before posting';
                    END IF;
                    RETURN NEW;
                END IF;

                -- Disallow deleting posted or reversed journal entries
                IF TG_OP = 'DELETE' THEN
                    IF OLD.status IN ('posted', 'reversed') THEN
                        RAISE EXCEPTION 'posted journal entries cannot be deleted';
                    END IF;
                    RETURN OLD;
                END IF;

                -- TG_OP = 'UPDATE'
                IF OLD.status = 'reversed' THEN
                    RAISE EXCEPTION 'reversed journal entries are immutable';
                END IF;

                IF OLD.status = 'posted' THEN
                    -- Only allowed transition on a posted entry is marking it as reversed and linking reversal_entry_id
                    IF NEW.status <> 'reversed'
                        OR NEW.reversal_entry_id IS NULL
                        OR OLD.entry_number IS DISTINCT FROM NEW.entry_number
                        OR OLD.entry_date IS DISTINCT FROM NEW.entry_date
                        OR OLD.period_id IS DISTINCT FROM NEW.period_id
                        OR OLD.source_type IS DISTINCT FROM NEW.source_type
                        OR OLD.source_id IS DISTINCT FROM NEW.source_id
                        OR OLD.description IS DISTINCT FROM NEW.description
                        OR OLD.reference IS DISTINCT FROM NEW.reference
                        OR OLD.currency IS DISTINCT FROM NEW.currency
                        OR OLD.exchange_rate IS DISTINCT FROM NEW.exchange_rate
                        OR OLD.total_debit IS DISTINCT FROM NEW.total_debit
                        OR OLD.total_credit IS DISTINCT FROM NEW.total_credit
                        OR OLD.branch_id IS DISTINCT FROM NEW.branch_id
                        OR OLD.posted_at IS DISTINCT FROM NEW.posted_at
                        OR OLD.posted_by IS DISTINCT FROM NEW.posted_by
                    THEN
                        RAISE EXCEPTION 'posted journal entries are immutable';
                    END IF;

                    RETURN NEW;
                END IF;

                -- Transitioning draft -> posted: enforce period lock, double-entry balance, and postable accounts
                IF OLD.status = 'draft' AND NEW.status = 'posted' THEN
                    SELECT id, fiscal_year_id, start_date, end_date, status
                    INTO v_period
                    FROM accounting_periods
                    WHERE id = NEW.period_id
                      AND tenant_id = NEW.tenant_id;

                    IF NOT FOUND THEN
                        RAISE EXCEPTION 'accounting period is locked or date mismatch';
                    END IF;

                    SELECT status INTO v_fy_status
                    FROM fiscal_years
                    WHERE id = v_period.fiscal_year_id
                      AND tenant_id = NEW.tenant_id;

                    IF v_period.status <> 'open'
                        OR COALESCE(v_fy_status, 'closed') <> 'open'
                        OR NEW.entry_date < v_period.start_date
                        OR NEW.entry_date > v_period.end_date
                    THEN
                        RAISE EXCEPTION 'accounting period is locked or date mismatch';
                    END IF;

                    SELECT
                        COUNT(*),
                        COALESCE(SUM(base_debit), 0),
                        COALESCE(SUM(base_credit), 0)
                    INTO v_line_count, v_sum_debit, v_sum_credit
                    FROM journal_entry_lines
                    WHERE journal_entry_id = NEW.id
                      AND tenant_id = NEW.tenant_id;

                    IF v_line_count < 2
                        OR v_sum_debit <= 0
                        OR v_sum_debit <> v_sum_credit
                        OR NEW.total_debit <> v_sum_debit
                        OR NEW.total_credit <> v_sum_credit
                    THEN
                        RAISE EXCEPTION 'journal entry is not balanced';
                    END IF;

                    SELECT COUNT(*)
                    INTO v_group_lines
                    FROM journal_entry_lines jel
                    INNER JOIN accounts acc
                        ON acc.id = jel.account_id
                       AND acc.tenant_id = jel.tenant_id
                    WHERE jel.journal_entry_id = NEW.id
                      AND jel.tenant_id = NEW.tenant_id
                      AND acc.is_group = true;

                    IF v_group_lines > 0 THEN
                        RAISE EXCEPTION 'cannot post to group account';
                    END IF;
                END IF;

                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_journal_entries_integrity ON journal_entries;
            CREATE TRIGGER trg_journal_entries_integrity
                BEFORE INSERT OR UPDATE OR DELETE ON journal_entries
                FOR EACH ROW
                EXECUTE FUNCTION fn_journal_entries_integrity();

            -- 2. Journal Entry Lines Immutability Trigger (forbids modifying lines of posted/reversed entries)
            CREATE OR REPLACE FUNCTION fn_journal_entry_lines_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            DECLARE
                v_parent_status TEXT;
                v_new_parent_status TEXT;
            BEGIN
                IF TG_OP = 'INSERT' THEN
                    SELECT status INTO v_parent_status
                    FROM journal_entries
                    WHERE id = NEW.journal_entry_id
                      AND tenant_id = NEW.tenant_id;

                    IF v_parent_status IN ('posted', 'reversed') THEN
                        RAISE EXCEPTION 'lines of posted journal entries are immutable';
                    END IF;
                    RETURN NEW;
                END IF;

                IF TG_OP = 'DELETE' THEN
                    SELECT status INTO v_parent_status
                    FROM journal_entries
                    WHERE id = OLD.journal_entry_id
                      AND tenant_id = OLD.tenant_id;

                    IF v_parent_status IN ('posted', 'reversed') THEN
                        RAISE EXCEPTION 'lines of posted journal entries are immutable';
                    END IF;
                    RETURN OLD;
                END IF;

                -- TG_OP = 'UPDATE'
                SELECT status INTO v_parent_status
                FROM journal_entries
                WHERE id = OLD.journal_entry_id
                  AND tenant_id = OLD.tenant_id;

                IF v_parent_status IN ('posted', 'reversed') THEN
                    RAISE EXCEPTION 'lines of posted journal entries are immutable';
                END IF;

                IF NEW.journal_entry_id IS DISTINCT FROM OLD.journal_entry_id THEN
                    SELECT status INTO v_new_parent_status
                    FROM journal_entries
                    WHERE id = NEW.journal_entry_id
                      AND tenant_id = NEW.tenant_id;

                    IF v_new_parent_status IN ('posted', 'reversed') THEN
                        RAISE EXCEPTION 'lines of posted journal entries are immutable';
                    END IF;
                END IF;

                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_journal_entry_lines_immutability ON journal_entry_lines;
            CREATE TRIGGER trg_journal_entry_lines_immutability
                BEFORE INSERT OR UPDATE OR DELETE ON journal_entry_lines
                FOR EACH ROW
                EXECUTE FUNCTION fn_journal_entry_lines_immutability();
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP TRIGGER IF EXISTS trg_journal_entry_lines_immutability ON journal_entry_lines;
            DROP FUNCTION IF EXISTS fn_journal_entry_lines_immutability();

            DROP TRIGGER IF EXISTS trg_journal_entries_integrity ON journal_entries;
            DROP FUNCTION IF EXISTS fn_journal_entries_integrity();
        SQL);
    }
};
