<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    protected $connection = 'pgsql_migrator';

    public function up(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            -- 1) Protect completed/refunded POS orders from deletion or financial mutation
            CREATE OR REPLACE FUNCTION fn_pos_orders_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            BEGIN
                IF TG_OP = 'DELETE' THEN
                    IF OLD.status IN ('completed', 'refunded') THEN
                        RAISE EXCEPTION 'completed or refunded pos orders cannot be deleted';
                    END IF;
                    RETURN OLD;
                END IF;

                IF OLD.status IN ('completed', 'refunded') THEN
                    -- Allow ONLY status transition completed -> refunded (with updated_at)
                    IF OLD.status = 'completed'
                       AND NEW.status = 'refunded'
                       AND NEW.order_number IS NOT DISTINCT FROM OLD.order_number
                       AND NEW.order_kind IS NOT DISTINCT FROM OLD.order_kind
                       AND NEW.session_id IS NOT DISTINCT FROM OLD.session_id
                       AND NEW.register_id IS NOT DISTINCT FROM OLD.register_id
                       AND NEW.contact_id IS NOT DISTINCT FROM OLD.contact_id
                       AND NEW.subtotal IS NOT DISTINCT FROM OLD.subtotal
                       AND NEW.discount_total IS NOT DISTINCT FROM OLD.discount_total
                       AND NEW.taxable_amount IS NOT DISTINCT FROM OLD.taxable_amount
                       AND NEW.tax_total IS NOT DISTINCT FROM OLD.tax_total
                       AND NEW.total IS NOT DISTINCT FROM OLD.total
                       AND NEW.paid_total IS NOT DISTINCT FROM OLD.paid_total
                       AND NEW.change_amount IS NOT DISTINCT FROM OLD.change_amount
                       AND NEW.cogs_total IS NOT DISTINCT FROM OLD.cogs_total
                       AND NEW.zatca_uuid IS NOT DISTINCT FROM OLD.zatca_uuid
                       AND NEW.zatca_icv IS NOT DISTINCT FROM OLD.zatca_icv
                       AND NEW.zatca_pih IS NOT DISTINCT FROM OLD.zatca_pih
                       AND NEW.zatca_hash IS NOT DISTINCT FROM OLD.zatca_hash
                       AND NEW.zatca_qr_tlv IS NOT DISTINCT FROM OLD.zatca_qr_tlv
                    THEN
                        RETURN NEW;
                    END IF;

                    RAISE EXCEPTION 'completed or refunded pos orders are immutable';
                END IF;

                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_pos_orders_immutability ON pos_orders;
            CREATE TRIGGER trg_pos_orders_immutability
                BEFORE UPDATE OR DELETE ON pos_orders
                FOR EACH ROW
                EXECUTE FUNCTION fn_pos_orders_immutability();

            -- 2) Protect lines of completed/refunded POS orders
            CREATE OR REPLACE FUNCTION fn_pos_order_lines_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            DECLARE
                parent_status TEXT;
                target_order_id UUID;
            BEGIN
                target_order_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.pos_order_id ELSE NEW.pos_order_id END;
                SELECT status INTO parent_status FROM pos_orders WHERE id = target_order_id;

                IF parent_status IN ('completed', 'refunded') THEN
                    RAISE EXCEPTION 'lines of completed pos orders are immutable';
                END IF;

                RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_pos_order_lines_immutability ON pos_order_lines;
            CREATE TRIGGER trg_pos_order_lines_immutability
                BEFORE INSERT OR UPDATE OR DELETE ON pos_order_lines
                FOR EACH ROW
                EXECUTE FUNCTION fn_pos_order_lines_immutability();

            -- 3) Protect payments of completed/refunded POS orders
            CREATE OR REPLACE FUNCTION fn_pos_order_payments_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            DECLARE
                parent_status TEXT;
                target_order_id UUID;
            BEGIN
                target_order_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.pos_order_id ELSE NEW.pos_order_id END;
                SELECT status INTO parent_status FROM pos_orders WHERE id = target_order_id;

                IF parent_status IN ('completed', 'refunded') THEN
                    RAISE EXCEPTION 'payments of completed pos orders are immutable';
                END IF;

                RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_pos_order_payments_immutability ON pos_order_payments;
            CREATE TRIGGER trg_pos_order_payments_immutability
                BEFORE INSERT OR UPDATE OR DELETE ON pos_order_payments
                FOR EACH ROW
                EXECUTE FUNCTION fn_pos_order_payments_immutability();

            -- 4) Protect closed POS sessions from any modification or deletion
            CREATE OR REPLACE FUNCTION fn_pos_sessions_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            BEGIN
                IF OLD.status = 'closed' THEN
                    RAISE EXCEPTION 'closed pos sessions are immutable';
                END IF;
                RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_pos_sessions_immutability ON pos_sessions;
            CREATE TRIGGER trg_pos_sessions_immutability
                BEFORE UPDATE OR DELETE ON pos_sessions
                FOR EACH ROW
                EXECUTE FUNCTION fn_pos_sessions_immutability();
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP TRIGGER IF EXISTS trg_pos_sessions_immutability ON pos_sessions;
            DROP FUNCTION IF EXISTS fn_pos_sessions_immutability();
            DROP TRIGGER IF EXISTS trg_pos_order_payments_immutability ON pos_order_payments;
            DROP FUNCTION IF EXISTS fn_pos_order_payments_immutability();
            DROP TRIGGER IF EXISTS trg_pos_order_lines_immutability ON pos_order_lines;
            DROP FUNCTION IF EXISTS fn_pos_order_lines_immutability();
            DROP TRIGGER IF EXISTS trg_pos_orders_immutability ON pos_orders;
            DROP FUNCTION IF EXISTS fn_pos_orders_immutability();
        SQL);
    }
};
