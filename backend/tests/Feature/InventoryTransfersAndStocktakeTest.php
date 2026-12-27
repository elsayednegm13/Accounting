<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\Branch;
use App\Models\BranchItemStock;
use App\Models\Contact;
use App\Models\Item;
use App\Models\ItemBatch;
use App\Models\JournalEntry;
use App\Models\Plan;
use App\Models\Stocktake;
use App\Models\StockTransfer;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\ChartOfAccountsTemplateService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

function makeTransferStocktakeTenant(string $slug): array
{
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);

    $tenant = Tenant::query()->create([
        'name' => 'شركة التحويلات والجرد',
        'slug' => $slug,
        'status' => Tenant::STATUS_ACTIVE,
        'currency' => 'SAR',
        'settings' => [
            'name_ar' => 'شركة التحويلات والجرد',
            'name_en' => 'Transfers & Stocktake Co.',
            'vat_number' => '310123456700003',
        ],
        'features' => array_merge(Plan::DEFAULT_FEATURES, [
            'accounting_core' => true,
            'inventory' => true,
        ]),
    ]);

    [$owner, $branchA, $branchB] = $context->runForTenant($tenant, static function () use ($rbac, $bootstrap, $tenant): array {
        $user = User::query()->create([
            'name' => 'مدير المستودعات',
            'email' => "owner@{$tenant->slug}.test",
            'password' => 'Password123!',
        ]);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $user);
        $bootstrap->initializeForTenant($tenant, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        $main = Branch::query()->where('is_main', true)->firstOrFail();
        $second = Branch::query()->create([
            'code' => 'JED-02',
            'name_ar' => 'فرع جدة',
            'name_en' => 'Jeddah Branch',
            'city' => 'Jeddah',
            'is_main' => false,
            'is_active' => true,
        ]);

        return [$user, $main, $second];
    });

    $headers = [
        'X-Tenant-Slug' => $slug,
        'Authorization' => 'Bearer '.$owner->createToken('trf-test', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];

    return [$tenant, $owner, $branchA, $branchB, $headers];
}

it('executes two-step branch transfer via 1132 In-Transit, preserves batch & cost, supports instant mode and cancellation', function (): void {
    [$tenant, $owner, $branchA, $branchB, $headers] = makeTransferStocktakeTenant('inv-transfers-flow');
    $context = app(TenantContext::class);

    $itemId = $this->postJson('/api/v1/tenant/operations/items', [
        'type' => 'product',
        'sku' => 'TRF-MED-01',
        'name_ar' => 'منتج تحويلات بتشغيلة',
        'name_en' => 'Batch Transfer Product',
        'sale_price' => '220.0000',
        'cost_price' => '100.0000',
        'track_inventory' => true,
        'track_batch_expiry' => true,
    ], $headers)->assertCreated()->json('data.item.id');

    $expiry = now()->addDays(120)->toDateString();
    $batchId = $this->postJson('/api/v1/tenant/inventory/batches', [
        'item_id' => $itemId,
        'branch_id' => $branchA->id,
        'batch_number' => 'LOT-TRF-01',
        'expiry_date' => $expiry,
        'quantity' => '10',
        'unit_cost' => '100.0000',
    ], $headers)->assertCreated()->json('data.batch.id');

    // 1. Two-step transfer: draft -> ship -> receive
    $draftRes = $this->postJson('/api/v1/tenant/inventory/transfers', [
        'from_branch_id' => $branchA->id,
        'to_branch_id' => $branchB->id,
        'transfer_mode' => 'two_step',
        'auto_execute' => false,
        'lines' => [['item_id' => $itemId, 'source_batch_id' => $batchId, 'quantity' => '4']],
    ], $headers)->assertCreated();
    $transferId = $draftRes->json('data.transfer.id');
    expect($draftRes->json('data.transfer.status'))->toBe('draft');

    // Ship -> deducts Branch A (10 -> 6) and debits 1132 In-Transit by 400.0000
    $shipRes = $this->postJson("/api/v1/tenant/inventory/transfers/{$transferId}/ship", [], $headers)->assertOk();
    expect($shipRes->json('data.transfer.status'))->toBe('in_transit')
        ->and($shipRes->json('data.transfer.shipping_journal_entry_id'))->not->toBeNull();

    // Receive -> adds 4 to Branch B preserving batch LOT-TRF-01 + cost 100.0000, clears 1132 to 0.0000
    $recvRes = $this->postJson("/api/v1/tenant/inventory/transfers/{$transferId}/receive", [], $headers)->assertOk();
    expect($recvRes->json('data.transfer.status'))->toBe('received')
        ->and($recvRes->json('data.transfer.receiving_journal_entry_id'))->not->toBeNull();

    $context->runForTenant($tenant, static function () use ($itemId, $branchA, $branchB, $expiry): void {
        $stockA = BranchItemStock::query()->where('item_id', $itemId)->where('branch_id', $branchA->id)->firstOrFail();
        $stockB = BranchItemStock::query()->where('item_id', $itemId)->where('branch_id', $branchB->id)->firstOrFail();
        $destBatch = ItemBatch::query()->where('item_id', $itemId)->where('branch_id', $branchB->id)->where('batch_number', 'LOT-TRF-01')->first();

        expect((string) $stockA->quantity)->toBe('6.0000')
            ->and((string) $stockB->quantity)->toBe('4.0000')
            ->and((string) $stockB->avg_cost)->toBe('100.0000')
            ->and($destBatch)->not->toBeNull()
            ->and((string) $destBatch->quantity_remaining)->toBe('4.0000')
            ->and($destBatch->expiry_date?->toDateString())->toBe($expiry);

        // Verify 1132 Inventory In-Transit net balance === 0.0000
        $inTransitAcc = Account::query()->where('sub_type', 'inventory_in_transit')->firstOrFail();
        $net = DB::connection('pgsql')->table('journal_entry_lines as l')
            ->join('journal_entries as j', 'j.id', '=', 'l.journal_entry_id')
            ->where('l.account_id', $inTransitAcc->id)
            ->whereIn('j.status', [JournalEntry::STATUS_POSTED, JournalEntry::STATUS_REVERSED])
            ->selectRaw('COALESCE(SUM(l.debit - l.credit), 0) as net')
            ->value('net');
        expect(bcadd((string) $net, '0', 4))->toBe('0.0000');
    });

    // Trial Balance remains balanced
    $tb = $this->getJson('/api/v1/tenant/accounting/trial-balance', $headers)->assertOk();
    expect($tb->json('data.is_balanced'))->toBeTrue();

    // 2. Instant transfer: 2 units in one request -> immediately received (A: 6->4, B: 4->6)
    $instantRes = $this->postJson('/api/v1/tenant/inventory/transfers', [
        'from_branch_id' => $branchA->id,
        'to_branch_id' => $branchB->id,
        'transfer_mode' => 'instant',
        'auto_execute' => true,
        'lines' => [['item_id' => $itemId, 'quantity' => '2']],
    ], $headers)->assertCreated();
    expect($instantRes->json('data.transfer.status'))->toBe('received');

    // 3. Cancel an in-transit transfer -> restores Branch A stock
    $trfCancelId = $this->postJson('/api/v1/tenant/inventory/transfers', [
        'from_branch_id' => $branchA->id,
        'to_branch_id' => $branchB->id,
        'transfer_mode' => 'two_step',
        'auto_execute' => false,
        'lines' => [['item_id' => $itemId, 'quantity' => '1']],
    ], $headers)->assertCreated()->json('data.transfer.id');

    $this->postJson("/api/v1/tenant/inventory/transfers/{$trfCancelId}/ship", [], $headers)->assertOk();
    $this->postJson("/api/v1/tenant/inventory/transfers/{$trfCancelId}/cancel", [], $headers)
        ->assertOk()
        ->assertJsonPath('data.transfer.status', 'cancelled');

    $context->runForTenant($tenant, static function () use ($itemId, $branchA, $branchB): void {
        expect((string) BranchItemStock::query()->where('item_id', $itemId)->where('branch_id', $branchA->id)->value('quantity'))->toBe('4.0000')
            ->and((string) BranchItemStock::query()->where('item_id', $itemId)->where('branch_id', $branchB->id)->value('quantity'))->toBe('6.0000');
    });

    // 4. PostgreSQL Immutability Trigger blocks raw UPDATE & DELETE on received transfer!
    $context->runForTenant($tenant, static function () use ($transferId): void {
        expect(static fn () => DB::connection('pgsql')->table('stock_transfers')
            ->where('id', $transferId)
            ->update(['notes' => 'tampered']))->toThrow(QueryException::class);

        expect(static fn () => DB::connection('pgsql')->table('stock_transfers')
            ->where('id', $transferId)
            ->delete())->toThrow(QueryException::class);
    });
});

it('executes drift-safe stocktake with live sales during count, posts balanced 5120/4210 GL entry, enforces immutability trigger, and renders Gotenberg barcode PDF', function (): void {
    [$tenant, $owner, $branchA, $branchB, $headers] = makeTransferStocktakeTenant('inv-stocktake-pdf');
    $context = app(TenantContext::class);

    $customerId = $context->runForTenant($tenant, static fn () => Contact::query()->where('code', 'WALK-IN')->value('id'));

    // Seed two products in Branch A: STK-LOSS (10 @ 50), STK-GAIN (5 @ 80)
    $lossItemId = $this->postJson('/api/v1/tenant/operations/items', [
        'type' => 'product',
        'sku' => 'STK-LOSS',
        'barcode' => '628100009001',
        'name_ar' => 'صنف اختبار عجز',
        'name_en' => 'Shortage Test Item',
        'sale_price' => '120',
        'cost_price' => '50',
        'track_inventory' => true,
        'opening_stock' => '10',
        'opening_branch_id' => $branchA->id,
    ], $headers)->assertCreated()->json('data.item.id');

    $gainItemId = $this->postJson('/api/v1/tenant/operations/items', [
        'type' => 'product',
        'sku' => 'STK-GAIN',
        'barcode' => '628100009002',
        'name_ar' => 'صنف اختبار زيادة',
        'name_en' => 'Overage Test Item',
        'sale_price' => '160',
        'cost_price' => '80',
        'track_inventory' => true,
        'opening_stock' => '5',
        'opening_branch_id' => $branchA->id,
    ], $headers)->assertCreated()->json('data.item.id');

    // 1. Start partial stocktake snapshot (STK-LOSS snapshot=10, STK-GAIN snapshot=5)
    $stRes = $this->postJson('/api/v1/tenant/inventory/stocktakes', [
        'branch_id' => $branchA->id,
        'scope' => 'partial',
        'item_ids' => [$lossItemId, $gainItemId],
        'notes' => 'جرد تجريبي مع حركة بيع أثناء العد',
    ], $headers)->assertCreated();
    $stocktakeId = $stRes->json('data.stocktake.id');

    // 2. While counting is in progress, sell 2 units of STK-LOSS (live balance drops 10 -> 8!)
    $this->postJson('/api/v1/tenant/operations/invoices', [
        'contact_id' => $customerId,
        'invoice_type' => 'b2c',
        'issue_date' => now()->toDateString(),
        'post_immediately' => true,
        'lines' => [
            ['item_id' => $lossItemId, 'description' => 'Sold during count', 'quantity' => '2', 'unit_price' => '120', 'tax_rate' => '15'],
        ],
    ], $headers)->assertCreated();

    // 3. Submit physical counts: STK-LOSS counted=7 (drift -2, expected 8 -> TRUE variance = -1, NOT -3!), STK-GAIN counted=8 (variance = +3)
    $this->putJson("/api/v1/tenant/inventory/stocktakes/{$stocktakeId}/counts", [
        'lines' => [
            ['item_id' => $lossItemId, 'counted_qty' => '7'],
            ['item_id' => $gainItemId, 'counted_qty' => '8'],
        ],
    ], $headers)->assertOk();

    // 4. Post stocktake -> computes drift-safe variance & posts balanced GL entry to 5120 & 4210
    $postRes = $this->postJson("/api/v1/tenant/inventory/stocktakes/{$stocktakeId}/post", [], $headers)->assertOk();
    expect($postRes->json('data.stocktake.status'))->toBe('posted')
        ->and($postRes->json('data.stocktake.adjustment_journal_entry_id'))->not->toBeNull();

    $linesByItem = collect($postRes->json('data.stocktake.lines'))->keyBy('item_id');
    expect($linesByItem[$lossItemId]['system_qty_snapshot'])->toBe('10.0000')
        ->and($linesByItem[$lossItemId]['movement_delta_during_count'])->toBe('-2.0000')
        ->and($linesByItem[$lossItemId]['expected_qty_at_post'])->toBe('8.0000')
        ->and($linesByItem[$lossItemId]['variance_qty'])->toBe('-1.0000')
        ->and($linesByItem[$lossItemId]['variance_value'])->toBe('-50.0000')
        ->and($linesByItem[$gainItemId]['variance_qty'])->toBe('3.0000')
        ->and($linesByItem[$gainItemId]['variance_value'])->toBe('240.0000');

    $journalId = $postRes->json('data.stocktake.adjustment_journal_entry_id');
    $context->runForTenant($tenant, static function () use ($lossItemId, $gainItemId, $branchA, $journalId, $stocktakeId): void {
        expect((string) BranchItemStock::query()->where('item_id', $lossItemId)->where('branch_id', $branchA->id)->value('quantity'))->toBe('7.0000')
            ->and((string) BranchItemStock::query()->where('item_id', $gainItemId)->where('branch_id', $branchA->id)->value('quantity'))->toBe('8.0000');

        $je = JournalEntry::query()->with('lines.account')->findOrFail($journalId);
        $lossLine = $je->lines->first(static fn ($l) => $l->account?->sub_type === 'inventory_loss');
        $gainLine = $je->lines->first(static fn ($l) => $l->account?->sub_type === 'inventory_gain');

        expect($je->status)->toBe(JournalEntry::STATUS_POSTED)
            ->and((string) $je->total_debit)->toBe((string) $je->total_credit)
            ->and($lossLine)->not->toBeNull()
            ->and((string) $lossLine->debit)->toBe('50.0000')
            ->and($gainLine)->not->toBeNull()
            ->and((string) $gainLine->credit)->toBe('240.0000');

        // 5. PostgreSQL Immutability Trigger blocks raw UPDATE & DELETE on posted stocktake!
        expect(static fn () => DB::connection('pgsql')->table('stocktakes')
            ->where('id', $stocktakeId)
            ->update(['notes' => 'tampered']))->toThrow(QueryException::class);

        expect(static fn () => DB::connection('pgsql')->table('stocktakes')
            ->where('id', $stocktakeId)
            ->delete())->toThrow(QueryException::class);
    });

    // 6. Barcode Label Preview + Live Gotenberg 8 PDF Generation
    $previewRes = $this->postJson('/api/v1/tenant/inventory/barcode-labels/preview', [
        'label_size' => '50x25mm',
        'show_company_name' => true,
        'show_item_name' => true,
        'show_price' => true,
        'show_expiry' => false,
        'items' => [
            ['item_id' => $lossItemId, 'quantity' => 2],
        ],
    ], $headers)->assertOk();
    expect($previewRes->json('data.html'))
        ->toContain('<svg')
        ->toContain('628100009001')
        ->toContain('1124.14 1256.39')
        ->toContain('data-currency-symbol="SAR"')
        ->toContain('height: 8.5mm');

    $pdfRes = $this->postJson('/api/v1/tenant/inventory/barcode-labels/pdf', [
        'label_size' => '50x25mm',
        'show_company_name' => true,
        'show_item_name' => true,
        'show_price' => true,
        'show_expiry' => false,
        'items' => [
            ['item_id' => $lossItemId, 'quantity' => 2],
        ],
    ], $headers)->assertOk();

    expect($pdfRes->headers->get('content-type'))->toContain('application/pdf')
        ->and(substr((string) $pdfRes->getContent(), 0, 5))->toBe('%PDF-');
});
