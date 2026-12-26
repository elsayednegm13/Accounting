<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    protected $connection = 'pgsql_migrator';

    public function up(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            -- 1. Stock Transfers & Transfer Lines Immutability Triggers
            CREATE OR REPLACE FUNCTION fn_stock_transfers_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            BEGIN
                IF TG_OP = 'DELETE' THEN
                    IF OLD.status IN ('received', 'cancelled') THEN
                        RAISE EXCEPTION 'finalized stock transfers cannot be deleted';
                    END IF;
                    RETURN OLD;
                END IF;

                IF OLD.status IN ('received', 'cancelled') THEN
                    RAISE EXCEPTION 'finalized stock transfers are immutable';
                END IF;

                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_stock_transfers_immutability ON stock_transfers;
            CREATE TRIGGER trg_stock_transfers_immutability
                BEFORE UPDATE OR DELETE ON stock_transfers
                FOR EACH ROW
                EXECUTE FUNCTION fn_stock_transfers_immutability();

            CREATE OR REPLACE FUNCTION fn_stock_transfer_lines_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            DECLARE
                v_status TEXT;
            BEGIN
                SELECT status INTO v_status
                FROM stock_transfers
                WHERE id = COALESCE(OLD.stock_transfer_id, NEW.stock_transfer_id)
                  AND tenant_id = COALESCE(OLD.tenant_id, NEW.tenant_id);

                IF v_status IS NOT NULL AND v_status IN ('received', 'cancelled') THEN
                    RAISE EXCEPTION 'lines of finalized stock transfers are immutable';
                END IF;

                IF TG_OP = 'DELETE' THEN
                    RETURN OLD;
                END IF;
                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_stock_transfer_lines_immutability ON stock_transfer_lines;
            CREATE TRIGGER trg_stock_transfer_lines_immutability
                BEFORE INSERT OR UPDATE OR DELETE ON stock_transfer_lines
                FOR EACH ROW
                EXECUTE FUNCTION fn_stock_transfer_lines_immutability();

            -- 2. Stocktakes & Stocktake Lines Immutability Triggers
            CREATE OR REPLACE FUNCTION fn_stocktakes_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            BEGIN
                IF TG_OP = 'DELETE' THEN
                    IF OLD.status IN ('posted', 'cancelled') THEN
                        RAISE EXCEPTION 'posted or cancelled stocktakes cannot be deleted';
                    END IF;
                    RETURN OLD;
                END IF;

                IF OLD.status IN ('posted', 'cancelled') THEN
                    RAISE EXCEPTION 'posted or cancelled stocktakes are immutable';
                END IF;

                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_stocktakes_immutability ON stocktakes;
            CREATE TRIGGER trg_stocktakes_immutability
                BEFORE UPDATE OR DELETE ON stocktakes
                FOR EACH ROW
                EXECUTE FUNCTION fn_stocktakes_immutability();

            CREATE OR REPLACE FUNCTION fn_stocktake_lines_immutability()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            DECLARE
                v_status TEXT;
            BEGIN
                SELECT status INTO v_status
                FROM stocktakes
                WHERE id = COALESCE(OLD.stocktake_id, NEW.stocktake_id)
                  AND tenant_id = COALESCE(OLD.tenant_id, NEW.tenant_id);

                IF v_status IS NOT NULL AND v_status IN ('posted', 'cancelled') THEN
                    RAISE EXCEPTION 'lines of posted or cancelled stocktakes are immutable';
                END IF;

                IF TG_OP = 'DELETE' THEN
                    RETURN OLD;
                END IF;
                RETURN NEW;
            END;
            $$;

            DROP TRIGGER IF EXISTS trg_stocktake_lines_immutability ON stocktake_lines;
            CREATE TRIGGER trg_stocktake_lines_immutability
                BEFORE INSERT OR UPDATE OR DELETE ON stocktake_lines
                FOR EACH ROW
                EXECUTE FUNCTION fn_stocktake_lines_immutability();
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP TRIGGER IF EXISTS trg_stocktake_lines_immutability ON stocktake_lines;
            DROP FUNCTION IF EXISTS fn_stocktake_lines_immutability();

            DROP TRIGGER IF EXISTS trg_stocktakes_immutability ON stocktakes;
            DROP FUNCTION IF EXISTS fn_stocktakes_immutability();

            DROP TRIGGER IF EXISTS trg_stock_transfer_lines_immutability ON stock_transfer_lines;
            DROP FUNCTION IF EXISTS fn_stock_transfer_lines_immutability();

            DROP TRIGGER IF EXISTS trg_stock_transfers_immutability ON stock_transfers;
            DROP FUNCTION IF EXISTS fn_stock_transfers_immutability();
        SQL);
    }
};
