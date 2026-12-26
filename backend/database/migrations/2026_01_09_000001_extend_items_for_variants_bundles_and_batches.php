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
        Schema::connection($this->connection)->table('items', function (Blueprint $table) {
            $table->string('item_structure', 24)->default('simple')->after('type');
            $table->uuid('parent_item_id')->nullable()->after('item_structure')->index();
            $table->jsonb('variant_attributes')->default(DB::raw("'{}'::jsonb"))->after('parent_item_id');
            $table->boolean('is_sellable')->default(true)->after('variant_attributes');
            $table->boolean('track_batch_expiry')->default(false)->after('track_inventory');
            $table->smallInteger('expiry_alert_days')->default(60)->after('track_batch_expiry');
            $table->boolean('allow_negative_stock_override')->nullable()->after('expiry_alert_days');

            $table->index(['tenant_id', 'item_structure', 'is_active'], 'items_tenant_structure_active_idx');
        });

        // Self-referencing FK in separate ALTER TABLE after table exists (PostgreSQL best practice)
        Schema::connection($this->connection)->table('items', function (Blueprint $table) {
            $table->foreign('parent_item_id')
                ->references('id')
                ->on('items')
                ->cascadeOnDelete();
        });

        Schema::connection($this->connection)->create('item_bundle_components', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('bundle_item_id')->index();
            $table->uuid('component_item_id')->index();
            $table->decimal('quantity', 18, 4);
            $table->timestamps();

            $table->foreign('tenant_id')->references('id')->on('tenants')->cascadeOnDelete();
            $table->foreign('bundle_item_id')->references('id')->on('items')->cascadeOnDelete();
            $table->foreign('component_item_id')->references('id')->on('items')->restrictOnDelete();

            $table->unique(
                ['tenant_id', 'bundle_item_id', 'component_item_id'],
                'item_bundle_components_unique'
            );
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE items
                ADD CONSTRAINT items_structure_check CHECK (
                    item_structure IN ('simple', 'variable_parent', 'variant', 'composite')
                ),
                ADD CONSTRAINT items_expiry_alert_days_check CHECK (expiry_alert_days >= 0);

            ALTER TABLE item_bundle_components
                ADD CONSTRAINT item_bundle_components_qty_check CHECK (quantity > 0),
                ADD CONSTRAINT item_bundle_components_no_self_check CHECK (bundle_item_id <> component_item_id);

            ALTER TABLE item_bundle_components ENABLE ROW LEVEL SECURITY;
            ALTER TABLE item_bundle_components FORCE ROW LEVEL SECURITY;
            DROP POLICY IF EXISTS item_bundle_components_tenant_isolation ON item_bundle_components;
            CREATE POLICY item_bundle_components_tenant_isolation ON item_bundle_components
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP POLICY IF EXISTS item_bundle_components_tenant_isolation ON item_bundle_components;
            ALTER TABLE item_bundle_components NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE item_bundle_components DISABLE ROW LEVEL SECURITY;
        SQL);

        Schema::connection($this->connection)->dropIfExists('item_bundle_components');

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE items DROP CONSTRAINT IF EXISTS items_structure_check;
            ALTER TABLE items DROP CONSTRAINT IF EXISTS items_expiry_alert_days_check;
        SQL);

        Schema::connection($this->connection)->table('items', function (Blueprint $table) {
            $table->dropForeign(['parent_item_id']);
            $table->dropIndex('items_tenant_structure_active_idx');
            $table->dropColumn([
                'item_structure',
                'parent_item_id',
                'variant_attributes',
                'is_sellable',
                'track_batch_expiry',
                'expiry_alert_days',
                'allow_negative_stock_override',
            ]);
        });
    }
};
