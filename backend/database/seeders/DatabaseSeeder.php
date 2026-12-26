<?php

namespace Database\Seeders;

use App\Core\Rbac\TenantPermissions;
use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\Branch;
use App\Models\ChatChannel;
use App\Models\CompanyPartner;
use App\Models\Contact;
use App\Models\ContactLead;
use App\Models\CostCenter;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Item;
use App\Models\ItemCategory;
use App\Models\ItemModifier;
use App\Models\ItemModifierGroup;
use App\Models\JournalEntry;
use App\Models\Plan;
use App\Models\PlatformInvoice;
use App\Models\PlatformSetting;
use App\Models\PlatformSubscription;
use App\Models\PosDiningArea;
use App\Models\PosRegister;
use App\Models\PosTable;
use App\Models\PurchaseBill;
use App\Models\PurchaseOrder;
use App\Models\Quote;
use App\Models\SuperAdmin;
use App\Models\SuperAdminNotification;
use App\Models\SupportTicket;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TenantRole;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\JournalEngineService;
use App\Services\Accounting\PartnerCurrentAccountService;
use App\Services\Accounting\TreasuryService;
use App\Services\Inventory\ProductVariantAndBundleService;
use App\Services\Operations\ExpenseService;
use App\Services\Operations\InventoryService;
use App\Services\Operations\InvoiceService;
use App\Services\Operations\QuoteService;
use App\Services\Platform\ContactLeadService;
use App\Services\Platform\Payments\PaymentGatewayManager;
use App\Services\Platform\PlatformBillingService;
use App\Services\Platform\PlatformMailService;
use App\Services\Platform\SuperAdminNotificationService;
use App\Services\Platform\SupportTicketService;
use App\Services\Pos\PosPinService;
use App\Services\Purchasing\PurchaseBillService;
use App\Services\Purchasing\PurchaseOrderService;
use App\Services\TenantHub\ChatService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed Super Admin, Saudi Market Plans, Bilingual Platform CMS, and Demo Tenants/Tickets.
     */
    public function run(): void
    {
        /** @var SuperAdmin $superAdmin */
        $superAdmin = SuperAdmin::query()->updateOrCreate(
            ['email' => strtolower((string) env('SEED_SUPER_ADMIN_EMAIL', 'superadmin@accounting.local'))],
            [
                'name' => (string) env('SEED_SUPER_ADMIN_NAME', 'Platform Super Admin'),
                'password' => (string) env('SEED_SUPER_ADMIN_PASSWORD', 'ChangeMe123!'),
                'is_active' => true,
            ]
        );

        $plans = $this->seedPlans();
        $this->seedPlatformSettings($superAdmin);
        app(PaymentGatewayManager::class)->ensureSeededGateways();
        app(PlatformMailService::class)->getConfig();

        if (! app()->environment(['local', 'testing'])) {
            return;
        }

        /** @var TenantContext $tenantContext */
        $tenantContext = app(TenantContext::class);
        /** @var TenantRbacService $rbacService */
        $rbacService = app(TenantRbacService::class);
        /** @var AccountingBootstrapService $accountingBootstrap */
        $accountingBootstrap = app(AccountingBootstrapService::class);

        $demoTenants = [
            [
                'plan' => $plans['business-pos'],
                'tenant' => [
                    'name' => 'شركة أفق للتجارة | Ofoq Trading Co.',
                    'slug' => 'ofoq-trading',
                    'status' => Tenant::STATUS_ACTIVE,
                    'locale' => 'ar',
                    'currency' => 'SAR',
                    'timezone' => 'Asia/Riyadh',
                    'settings' => [
                        'name_ar' => 'شركة أفق للتجارة',
                        'name_en' => 'Ofoq Trading Co.',
                        'vat_number' => '310123456700003',
                        'cr_number' => '1010554433',
                        'vat_rate' => '15.0000',
                        'hijri_enabled' => true,
                    ],
                    'features' => $plans['business-pos']->features,
                    'branding' => ['primary_color' => '#0F766E', 'accent_color' => '#0284C7'],
                ],
                'user' => [
                    'name' => 'أحمد المدير',
                    'email' => 'owner@ofoq.local',
                    'password' => 'Password123!',
                    'job_title' => 'المدير العام',
                    'locale' => 'ar',
                ],
            ],
            [
                'plan' => $plans['fnb-enterprise'],
                'tenant' => [
                    'name' => 'مقهى نجد | Najd Cafe',
                    'slug' => 'najd-cafe',
                    'status' => Tenant::STATUS_TRIAL,
                    'trial_ends_at' => now()->addDays(14),
                    'locale' => 'ar',
                    'currency' => 'SAR',
                    'timezone' => 'Asia/Riyadh',
                    'settings' => [
                        'name_ar' => 'مقهى نجد للضيافة',
                        'name_en' => 'Najd Cafe Hospitality',
                        'vat_rate' => '15.0000',
                        'hijri_enabled' => true,
                    ],
                    'features' => $plans['fnb-enterprise']->features,
                    'branding' => ['primary_color' => '#B45309', 'accent_color' => '#D97706'],
                ],
                'user' => [
                    'name' => 'سارة المؤسسة',
                    'email' => 'owner@najdcafe.local',
                    'password' => 'Password123!',
                    'job_title' => 'المؤسس والمدير',
                    'locale' => 'ar',
                ],
            ],
        ];

        $seededTenants = [];
        $seededUsers = [];

        foreach ($demoTenants as $entry) {
            /** @var Tenant $tenant */
            $tenant = Tenant::query()->updateOrCreate(
                ['slug' => $entry['tenant']['slug']],
                array_merge($entry['tenant'], ['plan_id' => $entry['plan']->id])
            );

            $user = $tenantContext->runForTenant($tenant, static function () use ($entry, $tenant, $rbacService, $accountingBootstrap): User {
                $created = User::query()->updateOrCreate(
                    ['email' => $entry['user']['email']],
                    [
                        'name' => $entry['user']['name'],
                        'password' => $entry['user']['password'],
                        'job_title' => $entry['user']['job_title'] ?? null,
                        'locale' => $entry['user']['locale'],
                        'is_active' => true,
                    ]
                );

                if (! $created->hasVerifiedEmail()) {
                    $created->forceFill(['email_verified_at' => now()])->save();
                }

                $rbacService->provisionDefaultsForCurrentTenant($tenant, $created);
                // Keep system role permissions synced on re-seed across phases
                foreach (TenantPermissions::defaultSystemRoles() as $roleDef) {
                    TenantRole::query()
                        ->where('code', $roleDef['code'])
                        ->update(['permissions' => $roleDef['permissions']]);
                }
                $template = $accountingBootstrap->inferTemplateFromFeatures($tenant->features ?? []);
                $accountingBootstrap->initializeForTenant($tenant, $template);

                // Phase 7: Default POS Register & Demo Manager PIN (1234) + F&B dining tables if pos_fnb enabled
                if ($tenant->hasFeature('pos_retail') || $tenant->hasFeature('pos_fnb')) {
                    if (empty($created->pos_pin_hash)) {
                        app(PosPinService::class)->setPin($created, '1234', $created);
                    }

                    $mainBranch = Branch::query()->orderByDesc('is_main')->first();
                    $mainCash = TreasuryAccount::query()->where('type', 'cash')->first()
                        ?? TreasuryAccount::query()->first();

                    if ($mainBranch !== null && $mainCash !== null && ! PosRegister::query()->exists()) {
                        PosRegister::query()->create([
                            'branch_id' => $mainBranch->id,
                            'code' => 'POS-01',
                            'name_ar' => 'كاشير الفرع الرئيسي 1',
                            'name_en' => 'Main Branch Register 1',
                            'mode' => $tenant->hasFeature('pos_fnb') ? 'fnb' : 'retail',
                            'cash_treasury_account_id' => $mainCash->id,
                            'thermal_width_mm' => 80,
                            'receipt_header_ar' => data_get($tenant->settings, 'name_ar') ?: $tenant->name,
                            'receipt_header_en' => data_get($tenant->settings, 'name_en') ?: $tenant->name,
                            'receipt_footer_ar' => 'شكراً لتسوقكم معنا — الفاتورة الضريبية المبسطة',
                            'receipt_footer_en' => 'Thank you for your business — Simplified Tax Invoice',
                            'max_cashier_discount_percent' => '5.00',
                        ]);
                    }

                    if ($tenant->hasFeature('pos_fnb') && $mainBranch !== null && ! PosDiningArea::query()->exists()) {
                        $hall = PosDiningArea::query()->create([
                            'branch_id' => $mainBranch->id,
                            'name_ar' => 'الصالة الداخلية الرئيسية',
                            'name_en' => 'Main Dining Hall',
                            'sort_order' => 1,
                        ]);

                        foreach ([1, 2, 3, 4] as $num) {
                            PosTable::query()->create([
                                'branch_id' => $mainBranch->id,
                                'dining_area_id' => $hall->id,
                                'code' => "T-0{$num}",
                                'name_ar' => "طاولة {$num}",
                                'name_en' => "Table {$num}",
                                'capacity' => $num <= 2 ? 2 : 4,
                                'status' => 'available',
                            ]);
                        }
                    }
                }

                return $created;
            });

            $seededTenants[$tenant->slug] = $tenant;
            $seededUsers[$tenant->slug] = $user;
        }

        // Seed a second colleague & welcome team channel on ofoq-trading for immediate local chat & RBAC testing
        $ofoqTenant = $seededTenants['ofoq-trading'];
        $ofoqOwner = $seededUsers['ofoq-trading'];
        $tenantContext->runForTenant($ofoqTenant, static function () use ($ofoqTenant, $ofoqOwner, $rbacService): void {
            $accountant = User::query()->updateOrCreate(
                ['email' => 'accountant@ofoq.local'],
                [
                    'name' => 'خالد المحاسب',
                    'password' => 'Password123!',
                    'job_title' => 'محاسب أول',
                    'locale' => 'ar',
                    'default_branch_id' => $ofoqOwner->default_branch_id,
                    'is_active' => true,
                ]
            );

            if (! $accountant->hasVerifiedEmail()) {
                $accountant->forceFill(['email_verified_at' => now()])->save();
            }

            $accountantRole = TenantRole::query()->where('code', 'accountant')->first();
            if ($accountantRole !== null) {
                $accountantRole->update([
                    'permissions' => collect(\App\Core\Rbac\TenantPermissions::defaultSystemRoles())
                        ->firstWhere('code', 'accountant')['permissions'] ?? $accountantRole->permissions,
                ]);
                $rbacService->syncUserRoles($ofoqTenant, $accountant, [$accountantRole->id]);
            }

            if (! JournalEntry::query()->exists()) {
                /** @var TreasuryService $treasuryService */
                $treasuryService = app(TreasuryService::class);
                /** @var PartnerCurrentAccountService $partnerService */
                $partnerService = app(PartnerCurrentAccountService::class);
                /** @var JournalEngineService $journalEngine */
                $journalEngine = app(JournalEngineService::class);

                $today = now()->toDateString();
                $bankRes = $treasuryService->createAccount([
                    'type' => 'bank',
                    'name_ar' => 'البنك الأهلي السعودي (SNB)',
                    'name_en' => 'Saudi National Bank (SNB)',
                    'bank_name' => 'SNB',
                    'iban' => 'SA4420000001234567890001',
                    'opening_balance' => '120000.0000',
                    'opening_date' => $today,
                ], $ofoqOwner);

                /** @var TreasuryAccount $bankTreasury */
                $bankTreasury = $bankRes['treasury'];
                $mainCash = TreasuryAccount::query()->where('type', 'cash')->first();
                if ($mainCash !== null) {
                    $treasuryService->transfer(
                        from: $bankTreasury,
                        to: $mainCash,
                        amount: '15000.0000',
                        date: $today,
                        description: 'تمويل الصندوق الرئيسي من البنك الأهلي',
                        actor: $ofoqOwner,
                        idempotencyKey: 'seed-ofoq-transfer-1',
                    );
                }

                if (! CompanyPartner::query()->exists()) {
                    $partner = $partnerService->createPartner([
                        'name_ar' => 'أحمد بن عبدالعزيز',
                        'name_en' => 'Ahmed Al-Abdulaziz',
                        'ownership_percentage' => '60.0000',
                    ], $ofoqOwner);

                    $partnerService->recordMovement(
                        partner: $partner,
                        direction: PartnerCurrentAccountService::DIRECTION_CONTRIBUTION,
                        treasury: $bankTreasury,
                        amount: '25000.0000',
                        date: $today,
                        description: 'تمويل مؤقت لتوسعة الفرع الرئيسي',
                        actor: $ofoqOwner,
                        idempotencyKey: 'seed-ofoq-partner-1',
                    );
                }

                $rentAccount = Account::query()->where('code', '5202')->first();
                if ($rentAccount !== null) {
                    $journalEngine->createAndPost([
                        'entry_date' => $today,
                        'source_type' => 'manual',
                        'description' => 'سداد إيجار المقر الرئيسي للشهر الحالي',
                        'idempotency_key' => 'seed-ofoq-rent-1',
                        'lines' => [
                            ['account_id' => $rentAccount->id, 'debit' => '12500.0000', 'credit' => '0.0000', 'description' => 'إيجار المقر'],
                            ['account_id' => $bankTreasury->account_id, 'debit' => '0.0000', 'credit' => '12500.0000', 'description' => 'حوالة بنكية للإيجار'],
                        ],
                    ], $ofoqOwner);
                }
            }

            if (! ChatChannel::query()->exists()) {
                /** @var ChatService $chatService */
                $chatService = app(ChatService::class);
                $channel = $chatService->createChannel(
                    tenant: $ofoqTenant,
                    creator: $ofoqOwner,
                    type: ChatChannel::TYPE_GROUP,
                    memberIds: [$accountant->id],
                    name: 'فريق عمل أفق',
                    description: 'القناة الرئيسية للتواصل المحاسبي والإداري الداخلي',
                );
                $chatService->sendMessage(
                    tenant: $ofoqTenant,
                    channel: $channel,
                    sender: $ofoqOwner,
                    body: 'مرحباً بكم في مساحة التواصل الداخلية المعزولة لشركة أفق! يمكنكم الإشارة للتذاكر مثل #TKT-2026-0002.',
                );
            }

            // Seed Phase 6 Daily Operations sample data on ofoq-trading
            if (! Item::query()->exists()) {
                $vat15 = TaxRate::query()->where('code', 'VAT15')->first();
                $catServices = ItemCategory::query()->create([
                    'code' => 'SRV',
                    'name_ar' => 'الخدمات الاستشارية والتقنية',
                    'name_en' => 'Consulting & Tech Services',
                    'sort_order' => 1,
                ]);
                $catProducts = ItemCategory::query()->create([
                    'code' => 'PRD',
                    'name_ar' => 'الأجهزة والمنتجات',
                    'name_en' => 'Devices & Products',
                    'sort_order' => 2,
                ]);

                $serviceItem = Item::query()->create([
                    'category_id' => $catServices->id,
                    'type' => Item::TYPE_SERVICE,
                    'sku' => 'SRV-001',
                    'name_ar' => 'استشارة مالية وتجهيز ZATCA',
                    'name_en' => 'Financial & ZATCA Consulting',
                    'unit' => 'service',
                    'sale_price' => '2500.0000',
                    'cost_price' => '0.0000',
                    'tax_rate_id' => $vat15?->id,
                    'track_inventory' => false,
                ]);

                $productItem = Item::query()->create([
                    'category_id' => $catProducts->id,
                    'type' => Item::TYPE_PRODUCT,
                    'sku' => 'PRD-001',
                    'barcode' => '6281000000011',
                    'name_ar' => 'جهاز نقاط بيع محمول Sunmi',
                    'name_en' => 'Sunmi Handheld POS Terminal',
                    'unit' => 'piece',
                    'sale_price' => '1200.0000',
                    'cost_price' => '750.0000',
                    'tax_rate_id' => $vat15?->id,
                    'track_inventory' => true,
                    'reorder_level' => '5.0000',
                ]);

                /** @var InventoryService $invService */
                $invService = app(InventoryService::class);
                $invService->recordMovement(
                    item: $productItem,
                    movementType: 'manual_in',
                    quantityDelta: '25.0000',
                    unitCost: '750.0000',
                    notes: 'رصيد مخزني افتتاحي | Demo opening stock',
                    actor: $ofoqOwner,
                );

                $sizeGroup = ItemModifierGroup::query()->create([
                    'name_ar' => 'الضمان والإكسسوارات',
                    'name_en' => 'Warranty & Accessories',
                    'selection_type' => 'multiple',
                ]);
                ItemModifier::query()->create([
                    'modifier_group_id' => $sizeGroup->id,
                    'name_ar' => 'ضمان ممتد سنتين',
                    'name_en' => '2-Year Extended Warranty',
                    'price_delta' => '150.0000',
                ]);

                $customer = Contact::query()->create([
                    'type' => 'customer',
                    'code' => 'CUST-0001',
                    'name_ar' => 'شركة الرواد للحلول الرقمية',
                    'name_en' => 'Al-Ruwad Digital Solutions Co.',
                    'phone' => '+966551112233',
                    'email' => 'finance@alruwad.local',
                    'vat_number' => '310987654300003',
                    'cr_number' => '1010998877',
                    'payment_terms_days' => 30,
                ]);

                $supplier = Contact::query()->create([
                    'type' => 'supplier',
                    'code' => 'SUPP-0001',
                    'name_ar' => 'مؤسسة التوريد الذكي للأجهزة',
                    'name_en' => 'Smart Hardware Supply Est.',
                    'phone' => '+966559998877',
                    'email' => 'ap@smartsupply.local',
                    'vat_number' => '310555444300003',
                    'payment_terms_days' => 15,
                ]);

                $today = now()->toDateString();

                if (! Quote::query()->exists()) {
                    /** @var QuoteService $quoteService */
                    $quoteService = app(QuoteService::class);
                    $quoteService->create([
                        'contact_id' => $customer->id,
                        'issue_date' => $today,
                        'expiry_date' => now()->addDays(15)->toDateString(),
                        'notes_ar' => 'عرض سعر مبدئي لتجهيز الفروع',
                        'lines' => [
                            ['item_id' => $serviceItem->id, 'description' => $serviceItem->name_ar, 'quantity' => '1', 'unit_price' => '2500', 'tax_rate_id' => $vat15?->id],
                        ],
                    ], $ofoqOwner);
                }

                if (! Invoice::query()->exists()) {
                    /** @var InvoiceService $invoiceService */
                    $invoiceService = app(InvoiceService::class);
                    $inv = $invoiceService->createDraft([
                        'contact_id' => $customer->id,
                        'invoice_type' => Invoice::TYPE_B2B,
                        'issue_date' => $today,
                        'lines' => [
                            ['item_id' => $productItem->id, 'description' => $productItem->name_ar, 'quantity' => '2', 'unit_price' => '1200', 'tax_rate_id' => $vat15?->id],
                            ['item_id' => $serviceItem->id, 'description' => $serviceItem->name_ar, 'quantity' => '1', 'unit_price' => '2500', 'tax_rate_id' => $vat15?->id],
                        ],
                    ], $ofoqOwner);
                    $invoiceService->post($inv, $ofoqOwner);
                }

                if (! Expense::query()->exists()) {
                    $telecomAccount = Account::query()->where('code', '5203')->first()
                        ?: Account::query()->where('type', 'expense')->where('is_group', false)->first();
                    if ($telecomAccount !== null) {
                        /** @var ExpenseService $expenseService */
                        $expenseService = app(ExpenseService::class);
                        $exp = $expenseService->createDraft([
                            'contact_id' => $supplier->id,
                            'expense_type' => Expense::TYPE_SUPPLIER_BILL,
                            'vendor_invoice_number' => 'SHS-2026-88',
                            'expense_date' => $today,
                            'due_date' => now()->addDays(15)->toDateString(),
                            'payment_source' => Expense::SOURCE_PAYABLE,
                            'lines' => [
                                ['account_id' => $telecomAccount->id, 'description' => 'باقة إنترنت وربط سحابي للفروع', 'quantity' => '1', 'unit_price' => '800', 'tax_rate_id' => $vat15?->id],
                            ],
                        ], $ofoqOwner);
                        $expenseService->post($exp, $ofoqOwner);
                    }
                }
            }

            // Phase 12A: Seed second branch, variants, composite bundle, and FEFO expiry batches on ofoq-trading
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

                // Batch 1: Expiring in 20 days (triggers Expiry Radar 30d alert!)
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

                // Batch 2: Fresh stock in Jeddah branch expiring in 180 days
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

            // Seed Phase 12B Cost Centers & Purchasing Cycle Demo on ofoq-trading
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
        });

        $this->seedDemoTickets($tenantContext, $seededTenants['ofoq-trading'], $seededUsers['ofoq-trading']);
        $this->seedPlatformCommerceDemo($superAdmin, $plans, $seededTenants);
    }

    /**
     * @return array<string, Plan>
     */
    private function seedPlans(): array
    {
        $definitions = [
            [
                'code' => 'startup-services',
                'name_ar' => 'باقة الشركات الناشئة والخدمات',
                'name_en' => 'Startup & Services',
                'description_ar' => 'مثالية للشركات الناشئة، المكاتب الاستشارية، وشركات الخدمات الباحثة عن محاسبة ذكية وفوترة متوافقة مع ZATCA.',
                'description_en' => 'Ideal for startups, agencies, and service businesses needing automated double-entry accounting and ZATCA invoicing.',
                'price_monthly' => '199.0000',
                'price_yearly' => '1990.0000',
                'currency' => 'SAR',
                'trial_days' => 14,
                'is_public' => true,
                'is_active' => true,
                'sort_order' => 1,
                'quotas' => [
                    'max_users' => 5,
                    'max_branches' => 1,
                    'max_registers' => 0,
                    'max_storage_mb' => 2048,
                ],
                'features' => [
                    'accounting_core' => true,
                    'pos_retail' => false,
                    'pos_fnb' => false,
                    'inventory' => false,
                    'internal_chat' => true,
                    'custom_print_templates' => true,
                    'excel_io' => true,
                ],
            ],
            [
                'code' => 'business-pos',
                'name_ar' => 'باقة الأعمال وكاشير التجزئة',
                'name_en' => 'Business & Retail POS',
                'description_ar' => 'تجمع بين المحاسبة الكاملة وإدارة المخزون وتطبيق الكاشير Offline-First لمتاجر التجزئة والعمل بدون إنترنت.',
                'description_en' => 'Combines full accounting, inventory & COGS tracking, and Offline-First Retail POS for uninterrupted store operations.',
                'price_monthly' => '449.0000',
                'price_yearly' => '4490.0000',
                'currency' => 'SAR',
                'trial_days' => 14,
                'is_public' => true,
                'is_active' => true,
                'sort_order' => 2,
                'quotas' => [
                    'max_users' => 15,
                    'max_branches' => 3,
                    'max_registers' => 6,
                    'max_storage_mb' => 10240,
                ],
                'features' => [
                    'accounting_core' => true,
                    'pos_retail' => true,
                    'pos_fnb' => false,
                    'inventory' => true,
                    'internal_chat' => true,
                    'custom_print_templates' => true,
                    'excel_io' => true,
                ],
            ],
            [
                'code' => 'fnb-enterprise',
                'name_ar' => 'باقة المطاعم والفروع المتكاملة',
                'name_en' => 'F&B & Multi-Branch Enterprise',
                'description_ar' => 'الحل الشامل للمطاعم والكافيهات وسلاسل الفروع: صالات وطاولات، إضافات، شاشة مطبخ KDS لحظية، وكاشير Offline-First.',
                'description_en' => 'Complete platform for restaurants, cafes, and chains: dining tables, modifiers, real-time KDS, and Offline-First POS.',
                'price_monthly' => '799.0000',
                'price_yearly' => '7990.0000',
                'currency' => 'SAR',
                'trial_days' => 14,
                'is_public' => true,
                'is_active' => true,
                'sort_order' => 3,
                'quotas' => [
                    'max_users' => 50,
                    'max_branches' => 10,
                    'max_registers' => 25,
                    'max_storage_mb' => 51200,
                ],
                'features' => [
                    'accounting_core' => true,
                    'pos_retail' => true,
                    'pos_fnb' => true,
                    'inventory' => true,
                    'internal_chat' => true,
                    'custom_print_templates' => true,
                    'excel_io' => true,
                ],
            ],
        ];

        $seeded = [];
        foreach ($definitions as $def) {
            $plan = Plan::query()->updateOrCreate(['code' => $def['code']], $def);
            $seeded[$plan->code] = $plan;
        }

        return $seeded;
    }

    private function seedPlatformSettings(SuperAdmin $admin): void
    {
        $settings = [
            [
                'key' => 'branding',
                'group' => 'branding',
                'value_ar' => [
                    'platform_name' => 'Accounting',
                    'tagline' => 'نظام المحاسبة السحابي ونقاط البيع الذكية للسوق السعودي والخليجي',
                ],
                'value_en' => [
                    'platform_name' => 'Accounting',
                    'tagline' => 'Cloud Accounting & Offline-First Dual POS Built for Saudi & GCC Businesses',
                ],
                'meta' => [
                    'primary_color' => '#0F766E',
                    'accent_color' => '#0284C7',
                    'logo_url' => null,
                    'radius' => '0.5rem',
                ],
            ],
            [
                'key' => 'cms_hero',
                'group' => 'cms_hero',
                'value_ar' => [
                    'badge' => 'متوافق مع الفوترة الإلكترونية ZATCA المرحلة 1 و 2',
                    'title' => 'محاسبة سحابية دقيقة وكاشير يعمل بدون إنترنت في منصة واحدة',
                    'subtitle' => 'أدر فواتيرك الضريبية، القيود المزدوجة التلقائية، مخزونك، وكاشير التجزئة والمطاعم مع شاشة مطبخ KDS لحظية وعزل بيانات مطلق لكل شركة.',
                    'primary_cta' => 'اطلب تجربة مجانية 14 يوماً',
                    'secondary_cta' => 'استعرض الباقات',
                    'highlights' => [
                        'جاهزية ZATCA TLV QR و B2B/B2C',
                        'عمل متواصل Offline-First للكاشير',
                        'عزل بيانات ثلاثي بـ PostgreSQL RLS',
                    ],
                ],
                'value_en' => [
                    'badge' => 'ZATCA Phase 1 & 2 E-Invoicing Ready',
                    'title' => 'Precision Cloud Accounting & Offline-First Dual POS in One Platform',
                    'subtitle' => 'Automate double-entry accounting, Saudi VAT compliance, inventory COGS, and Retail/F&B POS with real-time KDS and zero-trust tenant isolation.',
                    'primary_cta' => 'Request 14-Day Free Trial',
                    'secondary_cta' => 'View Pricing Plans',
                    'highlights' => [
                        'ZATCA TLV QR & B2B/B2C Compliant',
                        'Uninterrupted Offline-First POS',
                        'Zero-Trust PostgreSQL RLS Isolation',
                    ],
                ],
                'meta' => [],
            ],
            [
                'key' => 'cms_features',
                'group' => 'cms_features',
                'value_ar' => [
                    'title' => 'مبني بمعايير محاسبية وهندسية لا تقبل المساومة',
                    'items' => [
                        ['title' => 'دقة مالية مطلقة', 'description' => 'حسابات عشرية بدقة 4 خانات NUMERIC(18,4) بدون أي أخطاء تقريب، وقيد مزدوج متوازن آلياً.'],
                        ['title' => 'امتثال ZATCA الكامل', 'description' => 'تسلسل ICV وربط PIH ورمز TLV QR وتقارير ضريبة القيمة المضافة للخليج (15%، 5%، 0%، معفى).'],
                        ['title' => 'مؤشرات السيولة وجاري الشركاء', 'description' => 'تتبّع التدفق النقدي ومعدل الحرق الشهري ومدة البقاء النقدي (Runway) وحسابات الشركاء لحظياً.'],
                        ['title' => 'تجربة مستخدم فائقة السرعة', 'description' => 'حقول ذكية بإنشاء فوري وتنقل بلوحة المفاتيح ودعم أصيل للعربية RTL والإنجليزية LTR والوضع الليلي.'],
                    ],
                ],
                'value_en' => [
                    'title' => 'Engineered with Zero-Compromise Accounting & Security Standards',
                    'items' => [
                        ['title' => 'Exact Financial Precision', 'description' => '4-decimal NUMERIC(18,4) math with zero floating-point drift and automated balanced double-entry journals.'],
                        ['title' => 'Saudi & GCC ZATCA Compliance', 'description' => 'Sequential ICV, PIH hash chaining, TLV QR codes, and flexible GCC VAT presets (15%, 5%, 0%, Exempt).'],
                        ['title' => 'Startup Cash & Partner Accounts', 'description' => 'Monitor real-time Cash Flow, Burn Rate, Cash Runway, and Partner Current Accounts effortlessly.'],
                        ['title' => 'Odoo-Style Productivity UX', 'description' => 'Smart instant-create pickers, keyboard-first invoice grids, native RTL/LTR, and dark/light themes.'],
                    ],
                ],
                'meta' => [],
            ],
            [
                'key' => 'cms_modules',
                'group' => 'cms_modules',
                'value_ar' => [
                    'title' => 'وحدات متكاملة تنمو مع نشاطك التجاري',
                    'items' => [
                        ['key' => 'accounting_core', 'title' => 'المحاسبة الذكية والفوترة', 'description' => 'دليل حسابات سعودي SOCPA، فواتير B2B/B2C، إشعارات دائن ومدين، إغلاق فترات، وتقارير مالية فورية.'],
                        ['key' => 'pos_retail', 'title' => 'كاشير التجزئة والمخزون', 'description' => 'فروع ونقاط بيع، ورديات X/Z-Report مع العجز والزيادة، قارئ باركود، دفع مقسم، وPIN المشرف.'],
                        ['key' => 'pos_fnb', 'title' => 'كاشير المطاعم وشاشة KDS', 'description' => 'إدارة الصالات والطاولات، الإضافات والتعديلات (Modifiers)، محلي/سفري/توصيل، وشاشة مطبخ لحظية.'],
                        ['key' => 'offline_first', 'title' => 'محرك العمل بدون إنترنت Offline-First', 'description' => 'بيع وطباعة إيصال حراري بـ ZATCA QR حتى عند انقطاع الإنترنت، مع مزامنة آمنة بلا تكرار (Idempotency).'],
                    ],
                ],
                'value_en' => [
                    'title' => 'Modular Architecture Built to Scale with Your Business',
                    'items' => [
                        ['key' => 'accounting_core', 'title' => 'Smart Accounting & E-Invoicing', 'description' => 'SOCPA chart of accounts, B2B/B2C invoices, credit/debit notes, period locking, and instant financial statements.'],
                        ['key' => 'pos_retail', 'title' => 'Retail POS & Inventory', 'description' => 'Multi-branch registers, X/Z-Report shifts with variance tracking, barcode scanning, split payments, and supervisor PIN.'],
                        ['key' => 'pos_fnb', 'title' => 'Restaurant POS & Live KDS', 'description' => 'Interactive dining halls & tables, paid/free modifiers, dine-in/takeaway/delivery, and real-time kitchen display.'],
                        ['key' => 'offline_first', 'title' => 'Offline-First Sync Engine', 'description' => 'Keep selling and printing ZATCA QR thermal receipts offline with idempotent background sync and Z-Report gating.'],
                    ],
                ],
                'meta' => [],
            ],
            [
                'key' => 'cms_faq',
                'group' => 'cms_faq',
                'value_ar' => [
                    'title' => 'الأسئلة الشائعة',
                    'items' => [
                        ['question' => 'هل يعمل الكاشير فعلياً عند انقطاع الإنترنت؟', 'answer' => 'نعم، يعمل تطبيق الكاشير PWA بالكامل عبر قاعدة IndexedDB محلية ويولّد رمز ZATCA QR ويطبع الإيصالات الحرارية فوراً، ثم يزامن الفواتير تلقائياً دون تكرار عند عودة الاتصال.'],
                        ['question' => 'كيف تضمن المنصة عزل بيانات شركتي عن باقي الشركات؟', 'answer' => 'نطبق عزلاً ثلاثياً: نطاق فرعي مخصص لكل شركة، عزل على مستوى التطبيق، وتفعيل Row-Level Security (RLS) الإلزامي داخل PostgreSQL 16 نفسه.'],
                        ['question' => 'هل يمكنني تفعيل وحدة المطاعم أو المخزون لاحقاً؟', 'answer' => 'بالتأكيد، النظام يعتمد على Feature Flags مرنة تتيح تفعيل أو ترقية أي وحدة في أي وقت دون فقدان أي بيانات.'],
                    ],
                ],
                'value_en' => [
                    'title' => 'Frequently Asked Questions',
                    'items' => [
                        ['question' => 'Does the POS truly continue operating when the internet drops?', 'answer' => 'Yes. The standalone POS PWA stores catalog data locally in IndexedDB, generates valid ZATCA TLV QR codes for thermal receipts offline, and syncs idempotently once connectivity returns.'],
                        ['question' => 'How is our company data isolated from other tenants?', 'answer' => 'We enforce zero-trust triple-layer isolation: dedicated company subdomains, application middleware + global scopes, and forced PostgreSQL 16 Row-Level Security (RLS).'],
                        ['question' => 'Can we enable F&B POS or Inventory modules later?', 'answer' => 'Absolutely. Modular feature flags let you upgrade plans or enable individual modules instantly without migrating data.'],
                    ],
                ],
                'meta' => [],
            ],
            [
                'key' => 'cms_footer',
                'group' => 'cms_footer',
                'value_ar' => [
                    'copyright' => 'جميع الحقوق محفوظة © 2026 منصة Accounting للمحاسبة ونقاط البيع.',
                    'address' => 'الرياض، المملكة العربية السعودية',
                    'email' => 'support@accounting.local',
                    'phone' => '+966 11 000 0000',
                ],
                'value_en' => [
                    'copyright' => '© 2026 Accounting Cloud Platform. All rights reserved.',
                    'address' => 'Riyadh, Kingdom of Saudi Arabia',
                    'email' => 'support@accounting.local',
                    'phone' => '+966 11 000 0000',
                ],
                'meta' => [],
            ],
            [
                'key' => 'cms_seo',
                'group' => 'cms_seo',
                'value_ar' => [
                    'title' => 'Accounting | نظام المحاسبة السحابي ونقاط البيع المتوافق مع ZATCA',
                    'description' => 'منصة محاسبة سحابية متعددة الشركات ونظام كاشير للتجزئة والمطاعم يعمل بدون إنترنت ومتوافق مع هيئة الزكاة والضريبة والجمارك.',
                ],
                'value_en' => [
                    'title' => 'Accounting | Cloud Accounting & Offline-First Dual POS for GCC',
                    'description' => 'Multi-tenant SaaS accounting and Offline-First Retail & F&B POS platform built for Saudi Arabia and GCC compliance.',
                ],
                'meta' => [],
            ],
            [
                'key' => 'contact_form_config',
                'group' => 'contact_form',
                'value_ar' => [
                    'auto_reply' => 'شكراً لتواصلك معنا! تم استلام طلبك بنجاح وسيتواصل معك فريق المبيعات خلال ساعات العمل الرسمية.',
                ],
                'value_en' => [
                    'auto_reply' => 'Thank you for contacting us! We have received your inquiry and our sales team will reply shortly.',
                ],
                'meta' => [
                    'show_company_field' => true,
                    'show_phone_field' => true,
                    'show_branches_field' => true,
                    'show_employees_field' => true,
                    'show_plan_selector' => true,
                    'notification_email' => 'sales@accounting.local',
                ],
            ],
        ];

        foreach ($settings as $item) {
            PlatformSetting::query()->updateOrCreate(
                ['key' => $item['key']],
                [
                    'group' => $item['group'],
                    'value_ar' => $item['value_ar'],
                    'value_en' => $item['value_en'],
                    'meta' => $item['meta'],
                    'updated_by' => $admin->id,
                ]
            );
        }
    }

    private function seedDemoTickets(TenantContext $tenantContext, Tenant $tenant, User $user): void
    {
        $hasTickets = $tenantContext->runAsSuperAdmin(static fn (): bool => SupportTicket::query()->exists());
        if ($hasTickets) {
            return;
        }

        /** @var SupportTicketService $ticketService */
        $ticketService = app(SupportTicketService::class);

        // 1. Website visitor demo ticket
        $tenantContext->clear();
        $ticketService->createWebsiteTicket([
            'requester_name' => 'فيصل القحطاني',
            'requester_email' => 'faisal@demo-visitor.local',
            'requester_phone' => '+966500000001',
            'requester_company' => 'مطاعم الأصالة',
            'department' => 'sales',
            'priority' => 'high',
            'subject' => 'استفسار عن باقة المطاعم وربط شاشة المطبخ KDS',
            'message' => 'نرغب في تجربة باقة المطاعم لعدد 3 فروع في الرياض مع العمل بدون إنترنت.',
        ]);

        // 2. Tenant demo ticket
        $tenantContext->runForTenant($tenant, static function () use ($ticketService, $tenant, $user): void {
            $ticketService->createTenantTicket($tenant, $user, [
                'department' => 'accounting_support',
                'priority' => 'medium',
                'subject' => 'تفعيل قوالب الطباعة ثنائية اللغة لـ ZATCA',
                'message' => 'نحتاج مساعدة سريعة في ضبط ترويسة الفاتورة الضريبية للفرع الرئيسي.',
            ]);
        });
    }

    /**
     * @param  array<string, Plan>  $plans
     * @param  array<string, Tenant>  $seededTenants
     */
    private function seedPlatformCommerceDemo(SuperAdmin $superAdmin, array $plans, array $seededTenants): void
    {
        /** @var PlatformBillingService $billingService */
        $billingService = app(PlatformBillingService::class);
        /** @var ContactLeadService $leadService */
        $leadService = app(ContactLeadService::class);
        /** @var SuperAdminNotificationService $notifications */
        $notifications = app(SuperAdminNotificationService::class);

        if (! PlatformSubscription::query()->exists()) {
            $ofoqSub = $billingService->createSubscription([
                'tenant_id' => $seededTenants['ofoq-trading']->id,
                'plan_id' => $plans['business-pos']->id,
                'billing_cycle' => PlatformSubscription::CYCLE_YEARLY,
                'status' => PlatformSubscription::STATUS_ACTIVE,
                'price_amount' => (string) $plans['business-pos']->price_yearly,
                'currency' => 'SAR',
                'starts_at' => now()->subDays(10)->toIso8601String(),
                'ends_at' => now()->addYear()->subDays(10)->toIso8601String(),
                'auto_renew' => true,
                'notes' => 'اشتراك سنوي مفعل لشركة أفق للتجارة',
            ], $superAdmin);

            $najdSub = $billingService->createSubscription([
                'tenant_id' => $seededTenants['najd-cafe']->id,
                'plan_id' => $plans['fnb-enterprise']->id,
                'billing_cycle' => PlatformSubscription::CYCLE_MONTHLY,
                'status' => PlatformSubscription::STATUS_TRIAL,
                'price_amount' => (string) $plans['fnb-enterprise']->price_monthly,
                'currency' => 'SAR',
                'starts_at' => now()->toIso8601String(),
                'ends_at' => now()->addDays(14)->toIso8601String(),
                'auto_renew' => true,
                'notes' => 'فترة تجريبية مجانية لمقهى نجد',
            ], $superAdmin);

            if (! PlatformInvoice::query()->exists()) {
                $billingService->createInvoice([
                    'tenant_id' => $seededTenants['ofoq-trading']->id,
                    'subscription_id' => $ofoqSub->id,
                    'plan_id' => $plans['business-pos']->id,
                    'billing_cycle' => PlatformSubscription::CYCLE_YEARLY,
                    'status' => PlatformInvoice::STATUS_PAID,
                    'paid_at' => now()->subDays(10)->toIso8601String(),
                    'payment_gateway_code' => 'bank_transfer',
                    'payment_reference' => 'TRX-OFOQ-2026-01',
                    'recipient_email' => 'owner@ofoq.local',
                    'send_email' => false,
                ], $superAdmin);

                $billingService->createInvoice([
                    'tenant_id' => $seededTenants['najd-cafe']->id,
                    'subscription_id' => $najdSub->id,
                    'plan_id' => $plans['fnb-enterprise']->id,
                    'billing_cycle' => PlatformSubscription::CYCLE_MONTHLY,
                    'status' => PlatformInvoice::STATUS_ISSUED,
                    'due_date' => now()->addDays(14)->toDateString(),
                    'recipient_email' => 'owner@najdcafe.local',
                    'send_email' => false,
                ], $superAdmin);
            }
        }

        if (! ContactLead::query()->exists()) {
            ContactLead::query()->create([
                'lead_number' => $leadService->generateLeadNumber(),
                'inquiry_type' => ContactLead::TYPE_QUOTE_REQUEST,
                'name' => 'سلطان الدوسري',
                'email' => 'sultan@riyadh-hospitality.local',
                'phone' => '+966554443322',
                'company_name' => 'مجموعة الرياض للضيافة والمطاعم',
                'employees_count' => '25-50',
                'branches_count' => 6,
                'interested_plan_id' => $plans['fnb-enterprise']->id,
                'subject' => 'عرض سعر لربط 6 فروع مع نظام نقاط البيع وشاشة المطبخ',
                'message' => 'نرغب في الحصول على عرض سعر سنوي شامل لتفعيل النظام في 6 فروع بالرياض وجدة مع التدريب.',
                'status' => ContactLead::STATUS_NEW,
            ]);
        }

        if (! SuperAdminNotification::query()->exists()) {
            $notifications->notifyAllAdmins(
                type: SuperAdminNotification::TYPE_NEW_LEAD,
                titleAr: 'طلب عرض سعر جديد من مجموعة الرياض للضيافة',
                titleEn: 'New Quote Request from Riyadh Hospitality Group',
                bodyAr: 'طلب عرض سعر لـ 6 فروع على باقة المطاعم والفروع المتكاملة.',
                bodyEn: 'Quote requested for 6 branches on F&B & Multi-Branch Enterprise.',
                actionUrl: '/leads',
            );
        }
    }
}
