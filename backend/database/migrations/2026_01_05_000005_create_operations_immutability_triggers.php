<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    protected $connection = 'pgsql_migrator';

    public function up(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            -- 1. Invoices & Invoice Lines Immutability Triggers
            CREATE OR REPLACE FUNCTION fn_invoices_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            BEGIN
                IF TG_OP = 'DELETE' THEN
                    IF OLD.status <> 'draft' THEN
                        RAISE EXCEPTION 'posted invoices cannot be deleted';
                    END IF;
                    RETURN OLD;
                END IF;

                -- TG_OP = 'UPDATE'
                IF OLD.status <> 'draft' THEN
                    -- Allow updating ONLY payment settlement fields (paid_amount, balance_due, status, updated_at)
                    IF OLD.invoice_number IS DISTINCT FROM NEW.invoice_number
                        OR OLD.document_type IS DISTINCT FROM NEW.document_type
                        OR OLD.invoice_type IS DISTINCT FROM NEW.invoice_type
                        OR OLD.contact_id IS DISTINCT FROM NEW.contact_id
                        OR OLD.original_invoice_id IS DISTINCT FROM NEW.original_invoice_id
                        OR OLD.issue_date IS DISTINCT FROM NEW.issue_date
                        OR OLD.currency IS DISTINCT FROM NEW.currency
                        OR OLD.exchange_rate IS DISTINCT FROM NEW.exchange_rate
                        OR OLD.subtotal IS DISTINCT FROM NEW.subtotal
                        OR OLD.discount_total IS DISTINCT FROM NEW.discount_total
                        OR OLD.taxable_amount IS DISTINCT FROM NEW.taxable_amount
                        OR OLD.tax_total IS DISTINCT FROM NEW.tax_total
                        OR OLD.total IS DISTINCT FROM NEW.total
                        OR OLD.zatca_uuid IS DISTINCT FROM NEW.zatca_uuid
                        OR OLD.zatca_icv IS DISTINCT FROM NEW.zatca_icv
                        OR OLD.zatca_pih IS DISTINCT FROM NEW.zatca_pih
                        OR OLD.zatca_hash IS DISTINCT FROM NEW.zatca_hash
                        OR OLD.zatca_qr_tlv IS DISTINCT FROM NEW.zatca_qr_tlv
                        OR OLD.journal_entry_id IS DISTINCT FROM NEW.journal_entry_id
                        OR NEW.status = 'draft'
                    THEN
                        RAISE EXCEPTION 'posted invoices are immutable';
                    END IF;
                END IF;

                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_invoices_immutability ON invoices;
            CREATE TRIGGER trg_invoices_immutability
                BEFORE UPDATE OR DELETE ON invoices
                FOR EACH ROW
                EXECUTE FUNCTION fn_invoices_immutability();

            CREATE OR REPLACE FUNCTION fn_invoice_lines_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            DECLARE
                v_status TEXT;
            BEGIN
                SELECT status INTO v_status
                FROM invoices
                WHERE id = COALESCE(OLD.invoice_id, NEW.invoice_id)
                  AND tenant_id = COALESCE(OLD.tenant_id, NEW.tenant_id);

                IF v_status IS NOT NULL AND v_status <> 'draft' THEN
                    RAISE EXCEPTION 'lines of posted invoices are immutable';
                END IF;

                IF TG_OP = 'DELETE' THEN
                    RETURN OLD;
                END IF;
                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_invoice_lines_immutability ON invoice_lines;
            CREATE TRIGGER trg_invoice_lines_immutability
                BEFORE INSERT OR UPDATE OR DELETE ON invoice_lines
                FOR EACH ROW
                EXECUTE FUNCTION fn_invoice_lines_immutability();

            -- 2. Expenses & Expense Lines Immutability Triggers
            CREATE OR REPLACE FUNCTION fn_expenses_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            BEGIN
                IF TG_OP = 'DELETE' THEN
                    IF OLD.status <> 'draft' THEN
                        RAISE EXCEPTION 'posted expenses cannot be deleted';
                    END IF;
                    RETURN OLD;
                END IF;

                IF OLD.status <> 'draft' THEN
                    IF OLD.expense_number IS DISTINCT FROM NEW.expense_number
                        OR OLD.expense_type IS DISTINCT FROM NEW.expense_type
                        OR OLD.contact_id IS DISTINCT FROM NEW.contact_id
                        OR OLD.expense_date IS DISTINCT FROM NEW.expense_date
                        OR OLD.payment_source IS DISTINCT FROM NEW.payment_source
                        OR OLD.treasury_account_id IS DISTINCT FROM NEW.treasury_account_id
                        OR OLD.company_partner_id IS DISTINCT FROM NEW.company_partner_id
                        OR OLD.currency IS DISTINCT FROM NEW.currency
                        OR OLD.exchange_rate IS DISTINCT FROM NEW.exchange_rate
                        OR OLD.subtotal IS DISTINCT FROM NEW.subtotal
                        OR OLD.tax_total IS DISTINCT FROM NEW.tax_total
                        OR OLD.total IS DISTINCT FROM NEW.total
                        OR OLD.journal_entry_id IS DISTINCT FROM NEW.journal_entry_id
                        OR NEW.status = 'draft'
                    THEN
                        RAISE EXCEPTION 'posted expenses are immutable';
                    END IF;
                END IF;

                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_expenses_immutability ON expenses;
            CREATE TRIGGER trg_expenses_immutability
                BEFORE UPDATE OR DELETE ON expenses
                FOR EACH ROW
                EXECUTE FUNCTION fn_expenses_immutability();

            CREATE OR REPLACE FUNCTION fn_expense_lines_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            DECLARE
                v_status TEXT;
            BEGIN
                SELECT status INTO v_status
                FROM expenses
                WHERE id = COALESCE(OLD.expense_id, NEW.expense_id)
                  AND tenant_id = COALESCE(OLD.tenant_id, NEW.tenant_id);

                IF v_status IS NOT NULL AND v_status <> 'draft' THEN
                    RAISE EXCEPTION 'lines of posted expenses are immutable';
                END IF;

                IF TG_OP = 'DELETE' THEN
                    RETURN OLD;
                END IF;
                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_expense_lines_immutability ON expense_lines;
            CREATE TRIGGER trg_expense_lines_immutability
                BEFORE INSERT OR UPDATE OR DELETE ON expense_lines
                FOR EACH ROW
                EXECUTE FUNCTION fn_expense_lines_immutability();

            -- 3. Payments Immutability Trigger
            CREATE OR REPLACE FUNCTION fn_payments_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            BEGIN
                IF TG_OP = 'DELETE' THEN
                    RAISE EXCEPTION 'payments cannot be deleted';
                END IF;

                IF OLD.payment_number IS DISTINCT FROM NEW.payment_number
                    OR OLD.direction IS DISTINCT FROM NEW.direction
                    OR OLD.contact_id IS DISTINCT FROM NEW.contact_id
                    OR OLD.treasury_account_id IS DISTINCT FROM NEW.treasury_account_id
                    OR OLD.payment_method IS DISTINCT FROM NEW.payment_method
                    OR OLD.payment_date IS DISTINCT FROM NEW.payment_date
                    OR OLD.amount IS DISTINCT FROM NEW.amount
                    OR OLD.currency IS DISTINCT FROM NEW.currency
                    OR OLD.exchange_rate IS DISTINCT FROM NEW.exchange_rate
                    OR OLD.invoice_id IS DISTINCT FROM NEW.invoice_id
                    OR OLD.expense_id IS DISTINCT FROM NEW.expense_id
                    OR OLD.journal_entry_id IS DISTINCT FROM NEW.journal_entry_id
                THEN
                    RAISE EXCEPTION 'posted payments are immutable';
                END IF;

                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_payments_immutability ON payments;
            CREATE TRIGGER trg_payments_immutability
                BEFORE UPDATE OR DELETE ON payments
                FOR EACH ROW
                EXECUTE FUNCTION fn_payments_immutability();
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP TRIGGER IF EXISTS trg_payments_immutability ON payments;
            DROP FUNCTION IF EXISTS fn_payments_immutability();

            DROP TRIGGER IF EXISTS trg_expense_lines_immutability ON expense_lines;
            DROP FUNCTION IF EXISTS fn_expense_lines_immutability();

            DROP TRIGGER IF EXISTS trg_expenses_immutability ON expenses;
            DROP FUNCTION IF EXISTS fn_expenses_immutability();

            DROP TRIGGER IF EXISTS trg_invoice_lines_immutability ON invoice_lines;
            DROP FUNCTION IF EXISTS fn_invoice_lines_immutability();

            DROP TRIGGER IF EXISTS trg_invoices_immutability ON invoices;
            DROP FUNCTION IF EXISTS fn_invoices_immutability();
        SQL);
    }
};
