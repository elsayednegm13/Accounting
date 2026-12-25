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
        Schema::connection($this->connection)->create('item_categories', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('parent_id')->nullable()->index();
            $table->string('code', 40);
            $table->string('name_ar', 160);
            $table->string('name_en', 160);
            $table->integer('sort_order')->default(0);
            $table->boolean('show_in_pos')->default(true);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->unique(['tenant_id', 'code'], 'item_categories_tenant_code_unique');
        });

        // Self-referencing FK added in separate ALTER TABLE after PRIMARY KEY creation in PostgreSQL
        Schema::connection($this->connection)->table('item_categories', function (Blueprint $table) {
            $table->foreign('parent_id')->references('id')->on('item_categories')->nullOnDelete();
        });

        Schema::connection($this->connection)->create('items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('category_id')->nullable()->index();
            $table->string('type', 16)->default('service');
            $table->string('sku', 64);
            $table->string('barcode', 64)->nullable();
            $table->string('name_ar', 180);
            $table->string('name_en', 180);
            $table->text('description_ar')->nullable();
            $table->text('description_en')->nullable();
            $table->string('unit', 32)->default('unit');
            $table->decimal('sale_price', 18, 4)->default(0);
            $table->decimal('cost_price', 18, 4)->default(0);
            $table->uuid('tax_rate_id')->nullable();
            $table->boolean('tax_inclusive')->default(false);
            $table->uuid('revenue_account_id')->nullable();
            $table->uuid('cogs_account_id')->nullable();
            $table->uuid('inventory_account_id')->nullable();
            $table->boolean('track_inventory')->default(false);
            $table->decimal('current_stock', 18, 4)->default(0);
            $table->decimal('reorder_level', 18, 4)->default(0);
            $table->boolean('show_in_pos')->default(true);
            $table->string('kitchen_station', 32)->nullable();
            $table->uuid('image_file_id')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('category_id')->references('id')->on('item_categories')->nullOnDelete();
            $table->foreign('tax_rate_id')->references('id')->on('tax_rates')->nullOnDelete();
            $table->foreign('revenue_account_id')->references('id')->on('accounts')->nullOnDelete();
            $table->foreign('cogs_account_id')->references('id')->on('accounts')->nullOnDelete();
            $table->foreign('inventory_account_id')->references('id')->on('accounts')->nullOnDelete();
            $table->foreign('image_file_id')->references('id')->on('tenant_files')->nullOnDelete();

            $table->unique(['tenant_id', 'sku'], 'items_tenant_sku_unique');
            $table->index(['tenant_id', 'type', 'is_active'], 'items_tenant_type_active_idx');
        });

        Schema::connection($this->connection)->create('item_modifier_groups', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->string('name_ar', 160);
            $table->string('name_en', 160);
            $table->string('selection_type', 16)->default('single');
            $table->boolean('is_required')->default(false);
            $table->smallInteger('min_select')->default(0);
            $table->smallInteger('max_select')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
        });

        Schema::connection($this->connection)->create('item_modifiers', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('modifier_group_id')->index();
            $table->string('name_ar', 160);
            $table->string('name_en', 160);
            $table->decimal('price_delta', 18, 4)->default(0);
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('modifier_group_id')->references('id')->on('item_modifier_groups')->cascadeOnDelete();
        });

        Schema::connection($this->connection)->create('item_modifier_group_item', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('item_id')->index();
            $table->uuid('modifier_group_id')->index();
            $table->integer('sort_order')->default(0);
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('item_id')->references('id')->on('items')->cascadeOnDelete();
            $table->foreign('modifier_group_id')->references('id')->on('item_modifier_groups')->cascadeOnDelete();

            $table->unique(['tenant_id', 'item_id', 'modifier_group_id'], 'item_mod_group_pivot_unique');
        });

        Schema::connection($this->connection)->create('inventory_movements', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('branch_id')->nullable()->index();
            $table->uuid('item_id')->index();
            $table->string('movement_type', 24)->index();
            $table->decimal('quantity_delta', 18, 4);
            $table->decimal('unit_cost', 18, 4)->default(0);
            $table->decimal('total_cost', 18, 4)->default(0);
            $table->decimal('stock_after', 18, 4);
            $table->string('reference_type', 40)->nullable();
            $table->uuid('reference_id')->nullable()->index();
            $table->text('notes')->nullable();
            $table->uuid('created_by')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->nullOnDelete();
            $table->foreign('item_id')->references('id')->on('items')->restrictOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();

            $table->index(['tenant_id', 'item_id', 'created_at'], 'inv_movements_tenant_item_date_idx');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE items
                ADD CONSTRAINT items_type_check CHECK (type IN ('service', 'product')),
                ADD CONSTRAINT items_prices_check CHECK (sale_price >= 0 AND cost_price >= 0);

            CREATE UNIQUE INDEX items_tenant_barcode_unique
                ON items (tenant_id, barcode)
                WHERE barcode IS NOT NULL;

            ALTER TABLE item_modifier_groups
                ADD CONSTRAINT item_mod_groups_selection_check CHECK (selection_type IN ('single', 'multiple'));

            ALTER TABLE inventory_movements
                ADD CONSTRAINT inv_movements_type_check CHECK (
                    movement_type IN ('sale', 'credit_note_return', 'purchase', 'manual_in', 'manual_out', 'pos_sale')
                );

            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY[
                    'item_categories',
                    'items',
                    'item_modifier_groups',
                    'item_modifiers',
                    'item_modifier_group_item',
                    'inventory_movements'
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
            DROP INDEX IF EXISTS items_tenant_barcode_unique;
            DO $$
            DECLARE
                tbl TEXT;
            BEGIN
                FOREACH tbl IN ARRAY ARRAY[
                    'inventory_movements',
                    'item_modifier_group_item',
                    'item_modifiers',
                    'item_modifier_groups',
                    'items',
                    'item_categories'
                ] LOOP
                    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tbl || '_tenant_isolation', tbl);
                    EXECUTE format('ALTER TABLE %I NO FORCE ROW LEVEL SECURITY', tbl);
                    EXECUTE format('ALTER TABLE %I DISABLE ROW LEVEL SECURITY', tbl);
                END LOOP;
            END $$;
        SQL);

        Schema::connection($this->connection)->dropIfExists('inventory_movements');
        Schema::connection($this->connection)->dropIfExists('item_modifier_group_item');
        Schema::connection($this->connection)->dropIfExists('item_modifiers');
        Schema::connection($this->connection)->dropIfExists('item_modifier_groups');
        Schema::connection($this->connection)->dropIfExists('items');
        Schema::connection($this->connection)->dropIfExists('item_categories');
    }
};
