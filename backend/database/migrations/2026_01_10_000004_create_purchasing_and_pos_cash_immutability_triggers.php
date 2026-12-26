<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    protected $connection = 'pgsql_migrator';

    public function up(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            -- 1. Purchase Bills & Lines Immutability Triggers
            CREATE OR REPLACE FUNCTION fn_purchase_bills_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            BEGIN
                IF TG_OP = 'DELETE' THEN
                    IF OLD.status IN ('posted', 'partially_paid', 'paid') THEN
                        RAISE EXCEPTION 'posted purchase bills cannot be deleted';
                    END IF;
                    RETURN OLD;
                END IF;

                IF OLD.status IN ('posted', 'partially_paid', 'paid') THEN
                    IF OLD.bill_number IS DISTINCT FROM NEW.bill_number
                        OR OLD.branch_id IS DISTINCT FROM NEW.branch_id
                        OR OLD.contact_id IS DISTINCT FROM NEW.contact_id
                        OR OLD.purchase_order_id IS DISTINCT FROM NEW.purchase_order_id
                        OR OLD.cost_center_id IS DISTINCT FROM NEW.cost_center_id
                        OR OLD.supplier_invoice_number IS DISTINCT FROM NEW.supplier_invoice_number
                        OR OLD.payment_source IS DISTINCT FROM NEW.payment_source
                        OR OLD.treasury_account_id IS DISTINCT FROM NEW.treasury_account_id
                        OR OLD.partner_id IS DISTINCT FROM NEW.partner_id
                        OR OLD.bill_date IS DISTINCT FROM NEW.bill_date
                        OR OLD.currency IS DISTINCT FROM NEW.currency
                        OR OLD.subtotal IS DISTINCT FROM NEW.subtotal
                        OR OLD.discount_total IS DISTINCT FROM NEW.discount_total
                        OR OLD.taxable_amount IS DISTINCT FROM NEW.taxable_amount
                        OR OLD.tax_total IS DISTINCT FROM NEW.tax_total
                        OR OLD.total IS DISTINCT FROM NEW.total
                        OR OLD.journal_entry_id IS DISTINCT FROM NEW.journal_entry_id
                        OR OLD.posted_by IS DISTINCT FROM NEW.posted_by
                        OR OLD.posted_at IS DISTINCT FROM NEW.posted_at
                        OR NEW.status NOT IN ('posted', 'partially_paid', 'paid')
                    THEN
                        RAISE EXCEPTION 'financial fields of posted purchase bills are immutable';
                    END IF;
                END IF;

                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_purchase_bills_immutability ON purchase_bills;
            CREATE TRIGGER trg_purchase_bills_immutability
                BEFORE UPDATE OR DELETE ON purchase_bills
                FOR EACH ROW
                EXECUTE FUNCTION fn_purchase_bills_immutability();

            CREATE OR REPLACE FUNCTION fn_purchase_bill_lines_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            DECLARE
                v_status TEXT;
            BEGIN
                SELECT status INTO v_status
                FROM purchase_bills
                WHERE id = COALESCE(OLD.purchase_bill_id, NEW.purchase_bill_id)
                  AND tenant_id = COALESCE(OLD.tenant_id, NEW.tenant_id);

                IF v_status IS NOT NULL AND v_status IN ('posted', 'partially_paid', 'paid') THEN
                    IF TG_OP IN ('INSERT', 'DELETE') THEN
                        RAISE EXCEPTION 'lines of posted purchase bills are immutable';
                    END IF;

                    IF OLD.item_id IS DISTINCT FROM NEW.item_id
                        OR OLD.quantity IS DISTINCT FROM NEW.quantity
                        OR OLD.unit_cost IS DISTINCT FROM NEW.unit_cost
                        OR OLD.discount_type IS DISTINCT FROM NEW.discount_type
                        OR OLD.discount_value IS DISTINCT FROM NEW.discount_value
                        OR OLD.tax_rate IS DISTINCT FROM NEW.tax_rate
                        OR OLD.subtotal IS DISTINCT FROM NEW.subtotal
                        OR OLD.taxable_amount IS DISTINCT FROM NEW.taxable_amount
                        OR OLD.tax_amount IS DISTINCT FROM NEW.tax_amount
                        OR OLD.total IS DISTINCT FROM NEW.total
                    THEN
                        RAISE EXCEPTION 'financial fields of posted purchase bill lines are immutable';
                    END IF;
                END IF;

                IF TG_OP = 'DELETE' THEN
                    RETURN OLD;
                END IF;
                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_purchase_bill_lines_immutability ON purchase_bill_lines;
            CREATE TRIGGER trg_purchase_bill_lines_immutability
                BEFORE INSERT OR UPDATE OR DELETE ON purchase_bill_lines
                FOR EACH ROW
                EXECUTE FUNCTION fn_purchase_bill_lines_immutability();

            -- 2. Purchase Returns & Lines Immutability Triggers
            CREATE OR REPLACE FUNCTION fn_purchase_returns_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            BEGIN
                IF TG_OP = 'DELETE' THEN
                    IF OLD.status = 'posted' THEN
                        RAISE EXCEPTION 'posted purchase returns cannot be deleted';
                    END IF;
                    RETURN OLD;
                END IF;

                IF OLD.status = 'posted' THEN
                    RAISE EXCEPTION 'posted purchase returns are immutable';
                END IF;

                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_purchase_returns_immutability ON purchase_returns;
            CREATE TRIGGER trg_purchase_returns_immutability
                BEFORE UPDATE OR DELETE ON purchase_returns
                FOR EACH ROW
                EXECUTE FUNCTION fn_purchase_returns_immutability();

            CREATE OR REPLACE FUNCTION fn_purchase_return_lines_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            DECLARE
                v_status TEXT;
            BEGIN
                SELECT status INTO v_status
                FROM purchase_returns
                WHERE id = COALESCE(OLD.purchase_return_id, NEW.purchase_return_id)
                  AND tenant_id = COALESCE(OLD.tenant_id, NEW.tenant_id);

                IF v_status IS NOT NULL AND v_status = 'posted' THEN
                    RAISE EXCEPTION 'lines of posted purchase returns are immutable';
                END IF;

                IF TG_OP = 'DELETE' THEN
                    RETURN OLD;
                END IF;
                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_purchase_return_lines_immutability ON purchase_return_lines;
            CREATE TRIGGER trg_purchase_return_lines_immutability
                BEFORE INSERT OR UPDATE OR DELETE ON purchase_return_lines
                FOR EACH ROW
                EXECUTE FUNCTION fn_purchase_return_lines_immutability();

            -- 3. POS Cash Movements Immutability Trigger
            CREATE OR REPLACE FUNCTION fn_pos_cash_movements_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            DECLARE
                v_session_status TEXT;
            BEGIN
                SELECT status INTO v_session_status
                FROM pos_sessions
                WHERE id = OLD.session_id
                  AND tenant_id = OLD.tenant_id;

                IF TG_OP = 'DELETE' THEN
                    IF OLD.journal_entry_id IS NOT NULL OR v_session_status = 'closed' THEN
                        RAISE EXCEPTION 'posted or closed-session pos cash movements cannot be deleted';
                    END IF;
                    RETURN OLD;
                END IF;

                IF OLD.journal_entry_id IS NOT NULL OR v_session_status = 'closed' THEN
                    RAISE EXCEPTION 'posted or closed-session pos cash movements are immutable';
                END IF;

                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_pos_cash_movements_immutability ON pos_cash_movements;
            CREATE TRIGGER trg_pos_cash_movements_immutability
                BEFORE UPDATE OR DELETE ON pos_cash_movements
                FOR EACH ROW
                EXECUTE FUNCTION fn_pos_cash_movements_immutability();
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP TRIGGER IF EXISTS trg_pos_cash_movements_immutability ON pos_cash_movements;
            DROP FUNCTION IF EXISTS fn_pos_cash_movements_immutability();

            DROP TRIGGER IF EXISTS trg_purchase_return_lines_immutability ON purchase_return_lines;
            DROP FUNCTION IF EXISTS fn_purchase_return_lines_immutability();

            DROP TRIGGER IF EXISTS trg_purchase_returns_immutability ON purchase_returns;
            DROP FUNCTION IF EXISTS fn_purchase_returns_immutability();

            DROP TRIGGER IF EXISTS trg_purchase_bill_lines_immutability ON purchase_bill_lines;
            DROP FUNCTION IF EXISTS fn_purchase_bill_lines_immutability();

            DROP TRIGGER IF EXISTS trg_purchase_bills_immutability ON purchase_bills;
            DROP FUNCTION IF EXISTS fn_purchase_bills_immutability();
        SQL);
    }
};
