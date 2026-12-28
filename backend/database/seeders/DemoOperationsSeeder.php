<?php

namespace Database\Seeders;

use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\ChatChannel;
use App\Models\CompanyPartner;
use App\Models\Contact;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Item;
use App\Models\ItemCategory;
use App\Models\ItemModifier;
use App\Models\ItemModifierGroup;
use App\Models\JournalEntry;
use App\Models\Quote;
use App\Models\SupportTicket;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\JournalEngineService;
use App\Services\Accounting\PartnerCurrentAccountService;
use App\Services\Accounting\TreasuryService;
use App\Services\Operations\ExpenseService;
use App\Services\Operations\InventoryService;
use App\Services\Operations\InvoiceService;
use App\Services\Operations\QuoteService;
use App\Services\Platform\SupportTicketService;
use App\Services\TenantHub\ChatService;
use Illuminate\Database\Seeder;

class DemoOperationsSeeder extends Seeder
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

        $ofoqOwner = $tenantContext->runForTenant($ofoqTenant, static function () use ($ofoqTenant): ?User {
            /** @var User|null $owner */
            $owner = User::query()->where('email', 'owner@ofoq.local')->first();
            /** @var User|null $accountant */
            $accountant = User::query()->where('email', 'accountant@ofoq.local')->first();

            if ($owner === null) {
                return null;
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
                ], $owner);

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
                        actor: $owner,
                        idempotencyKey: 'seed-ofoq-transfer-1',
                    );
                }

                if (! CompanyPartner::query()->exists()) {
                    $partner = $partnerService->createPartner([
                        'name_ar' => 'أحمد بن عبدالعزيز',
                        'name_en' => 'Ahmed Al-Abdulaziz',
                        'ownership_percentage' => '60.0000',
                    ], $owner);

                    $partnerService->recordMovement(
                        partner: $partner,
                        direction: PartnerCurrentAccountService::DIRECTION_CONTRIBUTION,
                        treasury: $bankTreasury,
                        amount: '25000.0000',
                        date: $today,
                        description: 'تمويل مؤقت لتوسعة الفرع الرئيسي',
                        actor: $owner,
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
                    ], $owner);
                }
            }

            if (! ChatChannel::query()->exists() && $accountant !== null) {
                /** @var ChatService $chatService */
                $chatService = app(ChatService::class);
                $channel = $chatService->createChannel(
                    tenant: $ofoqTenant,
                    creator: $owner,
                    type: ChatChannel::TYPE_GROUP,
                    memberIds: [$accountant->id],
                    name: 'فريق عمل أفق',
                    description: 'القناة الرئيسية للتواصل المحاسبي والإداري الداخلي',
                );
                $chatService->sendMessage(
                    tenant: $ofoqTenant,
                    channel: $channel,
                    sender: $owner,
                    body: 'مرحباً بكم في مساحة التواصل الداخلية المعزولة لشركة أفق! يمكنكم الإشارة للتذاكر مثل #TKT-2026-0002.',
                );
            }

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
                    'name_ar' => 'استشارة مالية وتجهيز الفوترة الإلكترونية',
                    'name_en' => 'Financial & E-Invoicing Consulting',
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
                    actor: $owner,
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
                    ], $owner);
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
                    ], $owner);
                    $invoiceService->post($inv, $owner);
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
                        ], $owner);
                        $expenseService->post($exp, $owner);
                    }
                }
            }

            return $owner;
        });

        if ($ofoqOwner !== null) {
            $this->seedDemoTickets($tenantContext, $ofoqTenant, $ofoqOwner);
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

        $tenantContext->runForTenant($tenant, static function () use ($ticketService, $tenant, $user): void {
            $ticketService->createTenantTicket($tenant, $user, [
                'department' => 'accounting_support',
                'priority' => 'medium',
                'subject' => 'تفعيل قوالب الطباعة ثنائية اللغة لـ ZATCA',
                'message' => 'نحتاج مساعدة سريعة في ضبط ترويسة الفاتورة الضريبية للفرع الرئيسي.',
            ]);
        });
    }
}
