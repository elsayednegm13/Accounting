<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Branch;
use App\Models\BranchItemStock;
use App\Models\Contact;
use App\Models\Item;
use App\Models\ItemBatch;
use App\Models\JournalEntry;
use App\Models\Plan;
use App\Models\PurchaseBill;
use App\Models\PurchaseOrder;
use App\Models\PurchaseReturn;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\ChartOfAccountsTemplateService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

function makePurchasingTenant(string $slug): array
{
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);

    $tenant = Tenant::query()->create([
        'name' => 'شركة الإمداد والمشتريات',
        'slug' => $slug,
        'status' => Tenant::STATUS_ACTIVE,
        'currency' => 'SAR',
        'settings' => [
            'name_ar' => 'شركة الإمداد والمشتريات',
            'name_en' => 'Supply & Purchasing Co.',
            'vat_number' => '310123456700003',
            'allow_negative_stock' => false,
        ],
        'features' => array_merge(Plan::DEFAULT_FEATURES, [
            'accounting_core' => true,
            'inventory' => true,
            'excel_io' => true,
            'custom_print_templates' => true,
        ]),
    ]);

    $meta = $context->runForTenant($tenant, static function () use ($rbac, $bootstrap, $tenant): array {
        $owner = User::query()->create([
            'name' => 'مالك المشتريات',
            'email' => "owner@{$tenant->slug}.test",
            'password' => 'Password123!',
        ]);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $owner);
        $bootstrap->initializeForTenant($tenant, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        $branch = Branch::query()->orderByDesc('is_main')->firstOrFail();
        $treasury = TreasuryAccount::query()->where('type', 'cash')->firstOrFail();
        $vat15 = TaxRate::query()->where('code', 'VAT15')->firstOrFail();

        $supplier = Contact::query()->create([
            'type' => 'supplier',
            'code' => 'SUP-001',
            'name_ar' => 'مورد التوريدات المتحدة',
            'name_en' => 'United Supplies Vendor',
            'vat_number' => '300987654300003',
            'is_active' => true,
        ]);

        return [
            'owner' => $owner,
            'branch' => $branch,
            'treasury' => $treasury,
            'vat15' => $vat15,
            'supplier' => $supplier,
        ];
    });

    $headers = [
        'X-Tenant-Slug' => $slug,
        'Authorization' => 'Bearer '.$meta['owner']->createToken('purch-test', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];

    return [$tenant, $meta, $headers];
}

it('executes full PO -> PurchaseBill with batch validation & exact WAC, VAT return, Supplier Statement/Aging, Payments, Cost-Variance Returns, Immutability Triggers, Gotenberg PDF, and Excel Export', function (): void {
    [$tenant, $meta, $headers] = makePurchasingTenant('purch-full-cycle');
    $context = app(TenantContext::class);

    $today = now()->toDateString();

    // 1. Create an expiry-tracked product with 0 opening stock
    $itemId = $this->postJson('/api/v1/tenant/operations/items', [
        'type' => 'product',
        'sku' => 'EXP-MED-01',
        'name_ar' => 'منتج بتشغيلة وصلاحية',
        'name_en' => 'Expiry Tracked Product',
        'sale_price' => '300.0000',
        'cost_price' => '100.0000',
        'tax_rate_id' => $meta['vat15']->id,
        'track_inventory' => true,
        'track_batch_expiry' => true,
    ], $headers)->assertCreated()->json('data.item.id');

    // 2. Receive initial Purchase Bill #1 directly: 10 units @ 100.0000 + 15% VAT (total 1150) with LOT-A
    $bill1Res = $this->postJson('/api/v1/tenant/purchasing/bills', [
        'branch_id' => $meta['branch']->id,
        'contact_id' => $meta['supplier']->id,
        'supplier_invoice_number' => 'VINV-1001',
        'payment_source' => 'payable',
        'bill_date' => $today,
        'post_immediately' => true,
        'lines' => [
            [
                'item_id' => $itemId,
                'quantity' => '10',
                'unit_cost' => '100',
                'tax_rate_id' => $meta['vat15']->id,
                'batch_number' => 'LOT-A',
                'expiry_date' => now()->addDays(120)->toDateString(),
            ],
        ],
    ], $headers)->assertCreated();
    $bill1Id = $bill1Res->json('data.bill.id');
    expect($bill1Res->json('data.bill.status'))->toBe('posted')
        ->and($bill1Res->json('data.bill.total'))->toBe('1150.0000');

    // 3. Create Purchase Order for 10 more units @ 150.0000 -> Approve -> Convert to Draft Purchase Bill #2
    $poRes = $this->postJson('/api/v1/tenant/purchasing/orders', [
        'branch_id' => $meta['branch']->id,
        'contact_id' => $meta['supplier']->id,
        'order_date' => $today,
        'lines' => [
            [
                'item_id' => $itemId,
                'quantity' => '10',
                'unit_cost' => '150',
                'tax_rate_id' => $meta['vat15']->id,
            ],
        ],
    ], $headers)->assertCreated();
    $poId = $poRes->json('data.order.id');
    expect($poRes->json('data.order.status'))->toBe('draft')
        ->and($poRes->json('data.order.total'))->toBe('1725.0000');

    $this->postJson("/api/v1/tenant/purchasing/orders/{$poId}/approve", [], $headers)
        ->assertOk()
        ->assertJsonPath('data.order.status', 'approved');

    $bill2Draft = $this->postJson("/api/v1/tenant/purchasing/orders/{$poId}/convert-to-bill", [
        'supplier_invoice_number' => 'VINV-1002',
        'payment_source' => 'payable',
        'bill_date' => $today,
    ], $headers)->assertCreated()->json('data.bill');
    $bill2Id = $bill2Draft['id'];
    $poLineId = $bill2Draft['lines'][0]['purchase_order_line_id'];

    // 4. Posting Bill #2 WITHOUT batch_number/expiry_date on expiry-tracked item MUST fail 422!
    $this->postJson("/api/v1/tenant/purchasing/bills/{$bill2Id}/post", [], $headers)
        ->assertStatus(422);

    // 5. Update draft adding LOT-B + expiry_date, then post -> WAC must become (10*100 + 10*150)/20 = 125.0000!
    $this->putJson("/api/v1/tenant/purchasing/bills/{$bill2Id}", [
        'lines' => [
            [
                'purchase_order_line_id' => $poLineId,
                'item_id' => $itemId,
                'quantity' => '10',
                'unit_cost' => '150',
                'tax_rate_id' => $meta['vat15']->id,
                'batch_number' => 'LOT-B',
                'expiry_date' => now()->addDays(180)->toDateString(),
            ],
        ],
    ], $headers)->assertOk();

    $bill2Posted = $this->postJson("/api/v1/tenant/purchasing/bills/{$bill2Id}/post", [], $headers)
        ->assertOk()
        ->json('data.bill');

    $bill2LineId = $bill2Posted['lines'][0]['id'];
    $bill2BatchId = $bill2Posted['lines'][0]['batch_id'];

    // Verify WAC, branch stock, batch, balanced GL, and PO status -> received
    $context->runForTenant($tenant, static function () use ($itemId, $meta, $poId, $bill2Posted): void {
        $stock = BranchItemStock::query()
            ->where('item_id', $itemId)
            ->where('branch_id', $meta['branch']->id)
            ->firstOrFail();
        $item = Item::query()->findOrFail($itemId);
        $po = PurchaseOrder::query()->findOrFail($poId);
        $je = JournalEntry::query()->findOrFail($bill2Posted['journal_entry_id']);

        expect((string) $stock->quantity)->toBe('20.0000')
            ->and((string) $stock->avg_cost)->toBe('125.0000')
            ->and((string) $item->current_stock)->toBe('20.0000')
            ->and((string) $item->cost_price)->toBe('125.0000')
            ->and($po->status)->toBe(PurchaseOrder::STATUS_RECEIVED)
            ->and(ItemBatch::query()->where('item_id', $itemId)->count())->toBe(2)
            ->and($je->status)->toBe('posted')
            ->and((string) $je->total_debit)->toBe('1725.0000')
            ->and((string) $je->total_credit)->toBe('1725.0000');
    });

    // 6. Verify Input VAT in ZATCA VAT Return (150 + 225 = 375.0000)
    $this->getJson("/api/v1/tenant/reports/vat-return?from_date={$today}&to_date={$today}", $headers)
        ->assertOk()
        ->assertJsonPath('data.purchases.total_input_vat', '375.0000')
        ->assertJsonPath('data.summary.total_input_vat', '375.0000');

    // 7. Verify Supplier Statement & Aging Report include both Purchase Bills (1150 + 1725 = 2875.0000)
    $stmt = $this->getJson("/api/v1/tenant/operations/contacts/{$meta['supplier']->id}/statement", $headers)
        ->assertOk();
    expect($stmt->json('data.total_credit'))->toBe('2875.0000')
        ->and($stmt->json('data.closing_balance'))->toBe('-2875.0000');

    $aging = $this->getJson('/api/v1/tenant/operations/contacts/aging?type=supplier', $headers)
        ->assertOk();
    expect($aging->json('data.totals.total_due'))->toBe('2875.0000');

    // 8. Partial supplier payment on Bill #1 (500.0000) + Overpayment guard (700 > 650 remaining -> 422)
    $this->postJson('/api/v1/tenant/operations/payments', [
        'direction' => 'outbound',
        'contact_id' => $meta['supplier']->id,
        'treasury_account_id' => $meta['treasury']->id,
        'purchase_bill_id' => $bill1Id,
        'payment_date' => $today,
        'amount' => '500',
        'payment_method' => 'cash',
    ], $headers)->assertCreated();

    $this->getJson("/api/v1/tenant/purchasing/bills/{$bill1Id}", $headers)
        ->assertOk()
        ->assertJsonPath('data.bill.status', 'partially_paid')
        ->assertJsonPath('data.bill.paid_amount', '500.0000')
        ->assertJsonPath('data.bill.balance_due', '650.0000');

    $this->postJson('/api/v1/tenant/operations/payments', [
        'direction' => 'outbound',
        'contact_id' => $meta['supplier']->id,
        'treasury_account_id' => $meta['treasury']->id,
        'purchase_bill_id' => $bill1Id,
        'payment_date' => $today,
        'amount' => '700',
        'payment_method' => 'cash',
    ], $headers)->assertStatus(422);

    // 9. Purchase Return #1 (Cost Gain variance): Return 2 units from Bill #2 at 150.0000 while current WAC is 125.0000!
    // Supplier credits 2*150 = 300 + 45 VAT = 345.0000; Inventory leaves at 2*125 = 250.0000 -> Gain variance = +50.0000 (Cr 4210 inventory_gain)!
    $retGainRes = $this->postJson('/api/v1/tenant/purchasing/returns', [
        'branch_id' => $meta['branch']->id,
        'contact_id' => $meta['supplier']->id,
        'purchase_bill_id' => $bill2Id,
        'settlement_mode' => 'payable_credit',
        'return_date' => $today,
        'reason' => 'مرتجع فائض بسعر أعلى من المتوسط',
        'post_immediately' => true,
        'lines' => [
            [
                'purchase_bill_line_id' => $bill2LineId,
                'item_id' => $itemId,
                'batch_id' => $bill2BatchId,
                'quantity' => '2',
                'unit_cost' => '150',
                'tax_rate_id' => $meta['vat15']->id,
            ],
        ],
    ], $headers)->assertCreated();

    $retGain = $retGainRes->json('data.return');
    expect($retGain['status'])->toBe('posted')
        ->and($retGain['total'])->toBe('345.0000')
        ->and($retGain['wac_cost_total'])->toBe('250.0000')
        ->and($retGain['cost_variance_amount'])->toBe('50.0000');

    // 10. Purchase Return #2 (Cost Loss variance): Return 2 units from Bill #2 at 100.0000 while WAC is 125.0000!
    // Supplier credits 2*100 = 200 + 30 VAT = 230.0000; Inventory leaves at 2*125 = 250.0000 -> Loss variance = -50.0000 (Dr 5120 inventory_loss)!
    $retLossRes = $this->postJson('/api/v1/tenant/purchasing/returns', [
        'branch_id' => $meta['branch']->id,
        'contact_id' => $meta['supplier']->id,
        'purchase_bill_id' => $bill2Id,
        'settlement_mode' => 'payable_credit',
        'return_date' => $today,
        'reason' => 'مرتجع بسعر أقل من المتوسط',
        'post_immediately' => true,
        'lines' => [
            [
                'purchase_bill_line_id' => $bill2LineId,
                'item_id' => $itemId,
                'batch_id' => $bill2BatchId,
                'quantity' => '2',
                'unit_cost' => '100',
                'tax_rate_id' => $meta['vat15']->id,
            ],
        ],
    ], $headers)->assertCreated();

    $retLoss = $retLossRes->json('data.return');
    expect($retLoss['cost_variance_amount'])->toBe('-50.0000');

    // Verify GL lines for both gain (4210) and loss (5120), batch deduction (10 -> 6), and Bill #2 balance_due (1725 - 345 - 230 = 1150)
    $context->runForTenant($tenant, static function () use ($retGain, $retLoss, $bill2BatchId, $bill2Id, $itemId, $meta): void {
        $jeGain = JournalEntry::query()->with('lines.account')->findOrFail($retGain['journal_entry_id']);
        $jeLoss = JournalEntry::query()->with('lines.account')->findOrFail($retLoss['journal_entry_id']);

        expect((string) $jeGain->total_debit)->toBe((string) $jeGain->total_credit)
            ->and($jeGain->lines->contains(static fn ($l) => $l->account?->sub_type === 'inventory_gain' && (string) $l->credit === '50.0000'))->toBeTrue()
            ->and((string) $jeLoss->total_debit)->toBe((string) $jeLoss->total_credit)
            ->and($jeLoss->lines->contains(static fn ($l) => $l->account?->sub_type === 'inventory_loss' && (string) $l->debit === '50.0000'))->toBeTrue();

        $batch = ItemBatch::query()->findOrFail($bill2BatchId);
        $stock = BranchItemStock::query()->where('item_id', $itemId)->where('branch_id', $meta['branch']->id)->firstOrFail();
        $bill2 = PurchaseBill::query()->findOrFail($bill2Id);

        expect((string) $batch->quantity_remaining)->toBe('6.0000')
            ->and((string) $stock->quantity)->toBe('16.0000')
            ->and((string) $bill2->returned_amount)->toBe('575.0000')
            ->and((string) $bill2->balance_due)->toBe('1150.0000');
    });

    // Verify Input VAT reduced by 45 + 30 = 75 -> 375 - 75 = 300.0000
    $this->getJson("/api/v1/tenant/reports/vat-return?from_date={$today}&to_date={$today}", $headers)
        ->assertOk()
        ->assertJsonPath('data.purchases.purchase_returns.vat_amount', '75.0000')
        ->assertJsonPath('data.summary.total_input_vat', '300.0000');

    // Trial Balance remains 100% balanced!
    $this->getJson('/api/v1/tenant/accounting/trial-balance', $headers)
        ->assertOk()
        ->assertJsonPath('data.is_balanced', true);

    // 11. PostgreSQL Immutability Triggers block direct SQL UPDATE & DELETE on posted purchase_bills & purchase_returns
    $context->setTenant($tenant);
    expect(fn () => DB::connection('pgsql')->update('UPDATE purchase_bills SET total = 9999 WHERE id = ?', [$bill2Id]))
        ->toThrow(QueryException::class);
    expect(fn () => DB::connection('pgsql')->delete('DELETE FROM purchase_bills WHERE id = ?', [$bill2Id]))
        ->toThrow(QueryException::class);
    expect(fn () => DB::connection('pgsql')->update('UPDATE purchase_bill_lines SET unit_cost = 999 WHERE id = ?', [$bill2LineId]))
        ->toThrow(QueryException::class);
    expect(fn () => DB::connection('pgsql')->update('UPDATE purchase_returns SET total = 999 WHERE id = ?', [$retGain['id']]))
        ->toThrow(QueryException::class);
    expect(fn () => DB::connection('pgsql')->delete('DELETE FROM purchase_returns WHERE id = ?', [$retGain['id']]))
        ->toThrow(QueryException::class);
    $context->clear();

    // 12. Live Gotenberg 8 PDF rendering for Purchase Order & Purchase Bill
    $poPdf = $this->get("/api/v1/tenant/print/purchase-orders/{$poId}/pdf", $headers);
    $poPdf->assertOk();
    expect($poPdf->headers->get('Content-Type'))->toContain('application/pdf')
        ->and(str_starts_with($poPdf->getContent(), '%PDF-'))->toBeTrue();

    $pbPdf = $this->get("/api/v1/tenant/print/purchase-bills/{$bill2Id}/pdf", $headers);
    $pbPdf->assertOk();
    expect($pbPdf->headers->get('Content-Type'))->toContain('application/pdf')
        ->and(str_starts_with($pbPdf->getContent(), '%PDF-'))->toBeTrue();

    // 13. Styled Excel export for purchase_bills returns valid .xlsx binary (ZIP PK header)
    $xlsxRes = $this->get('/api/v1/tenant/excel/export/purchase_bills', $headers);
    $xlsxRes->assertOk();
    $binary = $xlsxRes->getContent();
    expect(str_starts_with((string) $binary, 'PK'))->toBeTrue();
});
