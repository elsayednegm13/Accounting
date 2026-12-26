<?php

namespace App\Services\Inventory;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\Item;
use App\Models\ItemBundleComponent;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Operations\InventoryService;
use App\Services\Operations\LineCalculationService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ProductVariantAndBundleService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly InventoryService $inventoryService,
        private readonly LineCalculationService $calc,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Create a variable parent product (is_sellable=false) and generate its full matrix of variant items.
     *
     * @param  array<string, mixed>  $payload
     * @return array{parent: Item, variants: list<Item>}
     */
    public function createVariableProductWithMatrix(array $payload, User $actor, ?Request $request = null): array
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $combinations = $this->resolveCombinations($payload);
        if ($combinations === []) {
            throw new HttpResponseException(ApiResponse::error(
                'يجب تحديد خاصية واحدة على الأقل وقيمها لتوليد المتغيرات | At least one attribute with values is required to generate variants.',
                422,
                ['attributes' => ['Variant attributes or explicit variants list is required.']]
            ));
        }

        if (count($combinations) > 100) {
            throw new HttpResponseException(ApiResponse::error(
                'الحد الأقصى للمتغيرات في المصفوفة الواحدة هو 100 متغير | Maximum 100 variants per matrix.',
                422
            ));
        }

        return DB::connection('pgsql')->transaction(function () use ($payload, $combinations, $tenant, $actor, $request): array {
            $baseSku = strtoupper(trim((string) $payload['sku']));
            $taxRateId = $payload['tax_rate_id'] ?? TaxRate::query()->where('is_default', true)->value('id');
            $trackInventory = (bool) ($payload['track_inventory'] ?? true);
            $trackBatchExpiry = (bool) ($payload['track_batch_expiry'] ?? false);
            $defaultSalePrice = $this->calc->roundHalfUp((string) ($payload['sale_price'] ?? '0'), 4);
            $defaultCostPrice = $this->calc->roundHalfUp((string) ($payload['cost_price'] ?? '0'), 4);

            /** @var Item $parent */
            $parent = Item::query()->create([
                'category_id' => $payload['category_id'] ?? null,
                'type' => Item::TYPE_PRODUCT,
                'item_structure' => Item::STRUCTURE_VARIABLE_PARENT,
                'is_sellable' => false,
                'sku' => $baseSku,
                'barcode' => null,
                'name_ar' => trim((string) $payload['name_ar']),
                'name_en' => trim((string) ($payload['name_en'] ?? $payload['name_ar'])),
                'description_ar' => $payload['description_ar'] ?? null,
                'description_en' => $payload['description_en'] ?? null,
                'unit' => (string) ($payload['unit'] ?? 'piece'),
                'sale_price' => $defaultSalePrice,
                'cost_price' => $defaultCostPrice,
                'tax_rate_id' => $taxRateId,
                'tax_inclusive' => (bool) ($payload['tax_inclusive'] ?? false),
                'track_inventory' => false,
                'track_batch_expiry' => $trackBatchExpiry,
                'expiry_alert_days' => (int) ($payload['expiry_alert_days'] ?? 60),
                'show_in_pos' => false,
                'is_active' => true,
            ]);

            $variants = [];
            foreach ($combinations as $idx => $entry) {
                $attrs = $entry['attributes'];
                $attrSuffix = implode(' / ', array_values($attrs));
                $variantSku = ! empty($entry['sku'])
                    ? strtoupper(trim((string) $entry['sku']))
                    : sprintf('%s-%02d', $baseSku, $idx + 1);

                $variantBarcode = isset($entry['barcode']) && trim((string) $entry['barcode']) !== ''
                    ? trim((string) $entry['barcode'])
                    : $this->generateUniqueBarcode($tenant->id);

                $salePrice = isset($entry['sale_price'])
                    ? $this->calc->roundHalfUp((string) $entry['sale_price'], 4)
                    : $defaultSalePrice;
                $costPrice = isset($entry['cost_price'])
                    ? $this->calc->roundHalfUp((string) $entry['cost_price'], 4)
                    : $defaultCostPrice;

                /** @var Item $variant */
                $variant = Item::query()->create([
                    'category_id' => $parent->category_id,
                    'type' => Item::TYPE_PRODUCT,
                    'item_structure' => Item::STRUCTURE_VARIANT,
                    'parent_item_id' => $parent->id,
                    'variant_attributes' => $attrs,
                    'is_sellable' => true,
                    'sku' => $variantSku,
                    'barcode' => $variantBarcode,
                    'name_ar' => trim($parent->name_ar.' — '.$attrSuffix),
                    'name_en' => trim($parent->name_en.' — '.$attrSuffix),
                    'unit' => $parent->unit,
                    'sale_price' => $salePrice,
                    'cost_price' => $costPrice,
                    'tax_rate_id' => $taxRateId,
                    'tax_inclusive' => $parent->tax_inclusive,
                    'track_inventory' => $trackInventory,
                    'track_batch_expiry' => $trackBatchExpiry,
                    'expiry_alert_days' => $parent->expiry_alert_days,
                    'reorder_level' => $this->calc->roundHalfUp((string) ($entry['reorder_level'] ?? $payload['reorder_level'] ?? '0'), 4),
                    'show_in_pos' => (bool) ($payload['show_in_pos'] ?? true),
                    'is_active' => true,
                ]);

                if (
                    $trackInventory
                    && $tenant->hasFeature('inventory')
                    && ! empty($entry['opening_stock'])
                    && bccomp((string) $entry['opening_stock'], '0.0000', 4) > 0
                ) {
                    $this->inventoryService->receiveStock(
                        item: $variant,
                        quantity: (string) $entry['opening_stock'],
                        unitCost: $costPrice,
                        branchId: $payload['branch_id'] ?? null,
                        movementType: 'manual_in',
                        batchData: $trackBatchExpiry ? [
                            'batch_number' => $entry['batch_number'] ?? ('INIT-'.now()->format('Ymd').'-'.($idx + 1)),
                            'expiry_date' => $entry['expiry_date'] ?? now()->addYear()->toDateString(),
                        ] : null,
                        notes: 'رصيد افتتاحي للمتغير | Variant opening stock',
                        actor: $actor,
                        request: $request,
                    );
                }

                $variants[] = $variant->fresh();
            }

            $this->auditLogger->record(
                event: 'inventory.variants_matrix.created',
                actor: $actor,
                auditable: $parent,
                newValues: ['sku' => $parent->sku, 'variants_count' => count($variants)],
                request: $request,
                tenantId: $tenant->id,
            );

            return [
                'parent' => $parent->fresh(['variants', 'category', 'taxRate']),
                'variants' => $variants,
            ];
        });
    }

    /**
     * Synchronize components for a composite/bundle item while preventing circular nesting.
     *
     * @param  list<array{component_item_id: string, quantity: string|int|float}>  $components
     */
    public function syncBundleComponents(Item $bundle, array $components, User $actor, ?Request $request = null): Item
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        if ($bundle->type !== Item::TYPE_PRODUCT) {
            throw new HttpResponseException(ApiResponse::error(
                'الباقات المجمّعة متاحة للمنتجات فقط | Composite bundles must be product items.',
                422
            ));
        }

        if ($components === []) {
            throw new HttpResponseException(ApiResponse::error(
                'يجب إضافة مكوّن واحد على الأقل للباقة | At least one component is required for a bundle.',
                422
            ));
        }

        return DB::connection('pgsql')->transaction(function () use ($bundle, $components, $tenant, $actor, $request): Item {
            $componentIds = array_values(array_unique(array_map(
                static fn (array $c): string => (string) $c['component_item_id'],
                $components
            )));

            $foundComponents = Item::query()
                ->whereIn('id', $componentIds)
                ->get()
                ->keyBy('id');

            $estimatedBundleCost = '0.0000';
            $rows = [];
            $seen = [];

            foreach ($components as $entry) {
                $compId = (string) $entry['component_item_id'];
                if ($compId === $bundle->id) {
                    throw new HttpResponseException(ApiResponse::error(
                        'لا يمكن للباقة أن تحتوي على نفسها كمكوّن | A bundle cannot contain itself.',
                        422
                    ));
                }

                if (isset($seen[$compId])) {
                    continue;
                }
                $seen[$compId] = true;

                /** @var Item|null $compItem */
                $compItem = $foundComponents->get($compId);
                if ($compItem === null) {
                    throw new HttpResponseException(ApiResponse::error('Component item not found in this company.', 422));
                }

                if (in_array($compItem->item_structure, [Item::STRUCTURE_COMPOSITE, Item::STRUCTURE_VARIABLE_PARENT], true)) {
                    throw new HttpResponseException(ApiResponse::error(
                        "لا يُسمح بتداخل باقة داخل باقة أو اختيار منتج أب ({$compItem->name_ar}) | Nested bundles and variable parent items cannot be bundle components.",
                        422
                    ));
                }

                $qty = $this->calc->roundHalfUp((string) $entry['quantity'], 4);
                if (bccomp($qty, '0.0000', 4) <= 0) {
                    throw new HttpResponseException(ApiResponse::error('Component quantity must be greater than zero.', 422));
                }

                $estimatedBundleCost = bcadd(
                    $estimatedBundleCost,
                    $this->calc->roundHalfUp(bcmul($qty, (string) $compItem->cost_price, 8), 4),
                    4
                );

                $rows[] = [
                    'id' => Str::uuid7()->toString(),
                    'tenant_id' => $tenant->id,
                    'bundle_item_id' => $bundle->id,
                    'component_item_id' => $compItem->id,
                    'quantity' => $qty,
                    'created_at' => now(),
                    'updated_at' => now(),
                ];
            }

            ItemBundleComponent::query()->where('bundle_item_id', $bundle->id)->delete();
            DB::connection('pgsql')->table('item_bundle_components')->insert($rows);

            $bundle->update([
                'item_structure' => Item::STRUCTURE_COMPOSITE,
                'is_sellable' => true,
                'track_inventory' => true,
                'cost_price' => $estimatedBundleCost,
            ]);

            $this->auditLogger->record(
                event: 'inventory.bundle.synced',
                actor: $actor,
                auditable: $bundle,
                newValues: ['sku' => $bundle->sku, 'components_count' => count($rows), 'estimated_cost' => $estimatedBundleCost],
                request: $request,
                tenantId: $tenant->id,
            );

            return $bundle->fresh(['bundleComponents.componentItem:id,sku,barcode,name_ar,name_en,current_stock,cost_price,sale_price']);
        });
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return list<array<string, mixed>>
     */
    private function resolveCombinations(array $payload): array
    {
        if (! empty($payload['variants']) && is_array($payload['variants'])) {
            $out = [];
            foreach ($payload['variants'] as $v) {
                if (! is_array($v) || empty($v['attributes']) || ! is_array($v['attributes'])) {
                    continue;
                }
                $out[] = $v;
            }

            return $out;
        }

        if (empty($payload['attributes']) || ! is_array($payload['attributes'])) {
            return [];
        }

        $cartesian = [[]];
        foreach ($payload['attributes'] as $attr) {
            $name = trim((string) ($attr['name'] ?? ''));
            $values = is_array($attr['values'] ?? null)
                ? array_values(array_filter(array_map(static fn ($x): string => trim((string) $x), $attr['values'])))
                : [];
            if ($name === '' || $values === []) {
                continue;
            }

            $next = [];
            foreach ($cartesian as $existing) {
                foreach ($values as $val) {
                    $next[] = array_merge($existing, [$name => $val]);
                }
            }
            $cartesian = $next;
        }

        if ($cartesian === [[]]) {
            return [];
        }

        return array_map(static fn (array $attrs): array => ['attributes' => $attrs], $cartesian);
    }

    private function generateUniqueBarcode(string $tenantId): string
    {
        do {
            $candidate = '628'.str_pad((string) random_int(1000000000, 9999999999), 10, '0', STR_PAD_LEFT);
            $exists = Item::query()->where('barcode', $candidate)->exists();
        } while ($exists);

        return $candidate;
    }
}
