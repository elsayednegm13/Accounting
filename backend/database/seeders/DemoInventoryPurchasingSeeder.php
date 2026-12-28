<?php

namespace Database\Seeders;

use App\Core\Tenancy\TenantContext;
use App\Models\Branch;
use App\Models\Contact;
use App\Models\CostCenter;
use App\Models\Item;
use App\Models\PurchaseBill;
use App\Models\PurchaseOrder;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TenantRole;
use App\Models\User;
use App\Services\Inventory\ProductVariantAndBundleService;
use App\Services\Operations\InventoryService;
use App\Services\Purchasing\PurchaseBillService;
use App\Services\Purchasing\PurchaseOrderService;
use App\Services\Tenancy\BranchScopeService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Database\Seeder;

class DemoInventoryPurchasingSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment(['local', 'testing'])) {
            return;
        }

        /** @var Tenant|null $ofoqTenant */
        $ofoqTenant = Tenant::query()->where('slug', 'ofoq-trading')->first();
        if ($ofoqTenant === null) {
            return;
        }

        /** @var TenantContext $tenantContext */
        $tenantContext = app(TenantContext::class);
        /** @var TenantRbacService $rbacService */
        $rbacService = app(TenantRbacService::class);

        $tenantContext->runForTenant($ofoqTenant, static function () use ($ofoqTenant, $rbacService): void {
            /** @var User|null $ofoqOwner */
            $ofoqOwner = User::query()->where('email', 'owner@ofoq.local')->first();
            if ($ofoqOwner === null) {
                return;
            }

            $jeddahBranch = Branch::query()->firstOrCreate(
                ['code' => 'JED-02'],
                [
                    'name_ar' => 'فرع جدة التجاري',
                    'name_en' => 'Jeddah Commercial Branch',
                    'city' => 'جدة',
                    'phone' => '+966126600022',
                    'is_main' => false,
                    'is_active' => true,
                ]
            );

            $mainBranch = Branch::query()->orderByDesc('is_main')->first();
            $vat15 = TaxRate::query()->where('code', 'VAT15')->first();
            /** @var InventoryService $invService */
            $invService = app(InventoryService::class);
            /** @var ProductVariantAndBundleService $vbService */
            $vbService = app(ProductVariantAndBundleService::class);

            if (! Item::query()->where('sku', 'TSHIRT-PRO')->exists()) {
                $vbService->createVariableProductWithMatrix([
                    'sku' => 'TSHIRT-PRO',
                    'name_ar' => 'زي عمل موحّد احترافي',
                    'name_en' => 'Professional Work Uniform',
                    'sale_price' => '120.0000',
                    'cost_price' => '65.0000',
                    'tax_rate_id' => $vat15?->id,
                    'track_inventory' => true,
                    'reorder_level' => '5.0000',
                    'branch_id' => $mainBranch?->id,
                    'variants' => [
                        ['attributes' => ['اللون' => 'كحلي', 'المقاس' => 'M'], 'opening_stock' => '18', 'cost_price' => '65.0000'],
                        ['attributes' => ['اللون' => 'كحلي', 'المقاس' => 'L'], 'opening_stock' => '14', 'cost_price' => '65.0000'],
                        ['attributes' => ['اللون' => 'أبيض', 'المقاس' => 'M'], 'opening_stock' => '4', 'cost_price' => '62.0000'],
                        ['attributes' => ['اللون' => 'أبيض', 'المقاس' => 'L'], 'opening_stock' => '10', 'cost_price' => '62.0000'],
                    ],
                ], $ofoqOwner);
            }

            if (! Item::query()->where('sku', 'MED-VITC')->exists()) {
                $batchItem = Item::query()->create([
                    'type' => Item::TYPE_PRODUCT,
                    'item_structure' => Item::STRUCTURE_SIMPLE,
                    'sku' => 'MED-VITC',
                    'barcode' => '6281000099112',
                    'name_ar' => 'مكمل فيتامين سي فوار 1000 ملغ',
                    'name_en' => 'Vitamin C Effervescent 1000mg',
                    'unit' => 'box',
                    'sale_price' => '45.0000',
                    'cost_price' => '22.0000',
                    'tax_rate_id' => $vat15?->id,
                    'track_inventory' => true,
                    'track_batch_expiry' => true,
                    'expiry_alert_days' => 60,
                    'reorder_level' => '10.0000',
                ]);

                $invService->receiveStock(
                    item: $batchItem,
                    quantity: '12.0000',
                    unitCost: '20.0000',
                    branchId: $mainBranch?->id,
                    movementType: 'manual_in',
                    batchData: [
                        'batch_number' => 'LOT-2026-A1',
                        'manufacture_date' => now()->subMonths(11)->toDateString(),
                        'expiry_date' => now()->addDays(20)->toDateString(),
                    ],
                    notes: 'تشغيلة قريبة الانتهاء للعرض في رادار الصلاحية',
                    actor: $ofoqOwner,
                );

                $invService->receiveStock(
                    item: $batchItem,
                    quantity: '30.0000',
                    unitCost: '24.0000',
                    branchId: $jeddahBranch->id,
                    movementType: 'manual_in',
                    batchData: [
                        'batch_number' => 'LOT-2026-B2',
                        'manufacture_date' => now()->subMonth()->toDateString(),
                        'expiry_date' => now()->addDays(180)->toDateString(),
                    ],
                    notes: 'تشغيلة جديدة بفرع جدة',
                    actor: $ofoqOwner,
                );
            }

            if (! Item::query()->where('sku', 'KIT-POS-START')->exists()) {
                $sunmi = Item::query()->where('sku', 'PRD-001')->first();
                $uniform = Item::query()->where('sku', 'TSHIRT-PRO-01')->first();
                if ($sunmi !== null && $uniform !== null) {
                    $bundle = Item::query()->create([
                        'type' => Item::TYPE_PRODUCT,
                        'item_structure' => Item::STRUCTURE_COMPOSITE,
                        'sku' => 'KIT-POS-START',
                        'barcode' => '6281000088001',
                        'name_ar' => 'باقة افتتاح فرع (جهاز كاشير + زي موحّد)',
                        'name_en' => 'Branch Launch Kit (POS Terminal + Uniform)',
                        'unit' => 'kit',
                        'sale_price' => '1290.0000',
                        'cost_price' => '815.0000',
                        'tax_rate_id' => $vat15?->id,
                        'track_inventory' => true,
                    ]);
                    $vbService->syncBundleComponents($bundle, [
                        ['component_item_id' => $sunmi->id, 'quantity' => '1'],
                        ['component_item_id' => $uniform->id, 'quantity' => '2'],
                    ], $ofoqOwner);
                }
            }

            $ccRetail = CostCenter::query()->firstOrCreate(
                ['code' => 'CC-RETAIL'],
                [
                    'name_ar' => 'معارض البيع بالتجزئة',
                    'name_en' => 'Retail Showrooms',
                    'branch_id' => $mainBranch?->id,
                    'description' => 'مركز تكلفة معارض التجزئة ونقاط البيع',
                    'is_active' => true,
                ]
            );
            CostCenter::query()->firstOrCreate(
                ['code' => 'CC-ONLINE'],
                [
                    'name_ar' => 'المتجر الإلكتروني والتوصيل',
                    'name_en' => 'E-Commerce & Delivery',
                    'branch_id' => $jeddahBranch->id,
                    'description' => 'مركز تكلفة المبيعات الرقمية والتجارة الإلكترونية',
                    'is_active' => true,
                ]
            );

            $demoSupplier = Contact::query()->where('code', 'SUPP-0001')->first();
            $sunmiItem = Item::query()->where('sku', 'PRD-001')->first();
            if ($demoSupplier !== null && $sunmiItem !== null && ! PurchaseOrder::query()->exists()) {
                /** @var PurchaseOrderService $poService */
                $poService = app(PurchaseOrderService::class);
                $demoPo = $poService->create([
                    'branch_id' => $mainBranch?->id,
                    'contact_id' => $demoSupplier->id,
                    'cost_center_id' => $ccRetail->id,
                    'order_date' => now()->toDateString(),
                    'expected_date' => now()->addDays(5)->toDateString(),
                    'notes' => 'أمر شراء تجريبي لتعزيز مخزون أجهزة نقاط البيع',
                    'lines' => [
                        [
                            'item_id' => $sunmiItem->id,
                            'description' => $sunmiItem->name_ar,
                            'quantity' => '10',
                            'unit_cost' => '740',
                            'tax_rate_id' => $vat15?->id,
                        ],
                    ],
                ], $ofoqOwner);
                $poService->approve($demoPo, $ofoqOwner);

                if (! PurchaseBill::query()->exists()) {
                    /** @var PurchaseBillService $billService */
                    $billService = app(PurchaseBillService::class);
                    $demoBill = $poService->convertToPurchaseBill($demoPo, [
                        'supplier_invoice_number' => 'SUP-INV-2026-88',
                        'payment_source' => PurchaseBill::SOURCE_PAYABLE,
                        'bill_date' => now()->toDateString(),
                        'lines' => [
                            [
                                'purchase_order_line_id' => $demoPo->lines->first()?->id,
                                'quantity' => '5',
                            ],
                        ],
                    ], $ofoqOwner, $billService);
                    $billService->post($demoBill, $ofoqOwner);
                }
            }

            // Phase 16: Restricted Jeddah Branch Manager for instant 3-tier branch scope testing
            $jeddahManager = User::query()->updateOrCreate(
                ['email' => 'jeddah.manager@ofoq.local'],
                [
                    'name' => 'فيصل مدير فرع جدة',
                    'password' => 'Password123!',
                    'job_title' => 'مدير فرع جدة التجاري',
                    'locale' => 'ar',
                    'default_branch_id' => $jeddahBranch->id,
                    'branch_access_mode' => User::BRANCH_ACCESS_ASSIGNED,
                    'is_active' => true,
                ]
            );

            if (! $jeddahManager->hasVerifiedEmail()) {
                $jeddahManager->forceFill(['email_verified_at' => now()])->save();
            }

            $branchMgrRole = TenantRole::query()->whereIn('code', ['manager', 'branch_manager', 'accountant'])->first()
                ?? TenantRole::query()->first();
            if ($branchMgrRole !== null) {
                $rbacService->syncUserRoles($ofoqTenant, $jeddahManager, [$branchMgrRole->id]);
            }

            app(BranchScopeService::class)->syncUserBranches(
                $ofoqTenant,
                $jeddahManager,
                User::BRANCH_ACCESS_ASSIGNED,
                [$jeddahBranch->id]
            );
        });
    }
}
