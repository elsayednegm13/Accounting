<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Branch;
use App\Models\Item;
use App\Models\JournalEntry;
use App\Models\Plan;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\ChartOfAccountsTemplateService;
use App\Services\Accounting\TreasuryService;
use App\Services\Operations\InventoryService;
use App\Services\Operations\ZatcaQrService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

function setupPosTenant(string $slug, bool $posFnb = false, int $maxRegisters = 2): array
{
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);
    $bootstrap = app(AccountingBootstrapService::class);

    $plan = Plan::query()->create([
        'code' => "plan-{$slug}",
        'name_ar' => 'باقة الكاشير',
        'name_en' => 'POS Plan',
        'price_monthly' => '449.0000',
        'price_yearly' => '4490.0000',
        'quotas' => [
            'max_users' => 15,
            'max_branches' => 3,
            'max_registers' => $maxRegisters,
            'max_storage_mb' => 2048,
        ],
        'features' => array_merge(Plan::DEFAULT_FEATURES, [
            'accounting_core' => true,
            'pos_retail' => true,
            'pos_fnb' => $posFnb,
            'inventory' => true,
        ]),
    ]);

    $tenant = Tenant::query()->create([
        'plan_id' => $plan->id,
        'name' => 'متجر الريادة للتجزئة',
        'slug' => $slug,
        'status' => Tenant::STATUS_ACTIVE,
        'currency' => 'SAR',
        'settings' => [
            'name_ar' => 'متجر الريادة للتجزئة',
            'name_en' => 'Riyadah Retail Store',
            'vat_number' => '310123456700003',
        ],
        'features' => $plan->features,
    ]);

    $meta = $context->runForTenant($tenant, static function () use ($rbac, $bootstrap, $tenant): array {
        $owner = User::query()->create([
            'name' => 'مدير المتجر',
            'email' => "owner@{$tenant->slug}.test",
            'password' => 'Password123!',
        ]);
        $rbac->provisionDefaultsForCurrentTenant($tenant, $owner);
        $bootstrap->initializeForTenant($tenant, ChartOfAccountsTemplateService::TEMPLATE_RETAIL);

        $branch = Branch::query()->orderByDesc('is_main')->firstOrFail();
        $cashTreasury = TreasuryAccount::query()->where('type', 'cash')->firstOrFail();
        $madaRes = app(TreasuryService::class)->createAccount([
            'type' => 'mada_wallet',
            'name_ar' => 'تسوية مدى POS',
            'name_en' => 'Mada POS Clearing',
        ], $owner);

        $vat15 = TaxRate::query()->where('code', 'VAT15')->firstOrFail();
        $item = Item::query()->create([
            'type' => Item::TYPE_PRODUCT,
            'sku' => 'RET-001',
            'barcode' => '6281111222233',
            'name_ar' => 'سماعة بلوتوث لاسلكية',
            'name_en' => 'Wireless Earbuds',
            'sale_price' => '200.0000',
            'cost_price' => '100.0000',
            'tax_rate_id' => $vat15->id,
            'track_inventory' => true,
        ]);

        app(InventoryService::class)->recordMovement(
            item: $item,
            movementType: 'manual_in',
            quantityDelta: '20',
            unitCost: '100',
            notes: 'Opening stock',
            actor: $owner,
        );

        return [
            'owner' => $owner,
            'branch' => $branch,
            'cashTreasury' => $cashTreasury,
            'madaTreasury' => $madaRes['treasury'],
            'vat15' => $vat15,
            'item' => $item,
        ];
    });

    $headers = [
        'X-Tenant-Slug' => $slug,
        'Authorization' => 'Bearer '.$meta['owner']->createToken('pos-test', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];

    return [$tenant, $meta, $headers];
}

it('executes retail POS shift lifecycle, register quota, split payment, ZATCA QR, Manager PIN overrides, offline idempotent sync, shortage & overage Z-Reports, and Postgres immutability triggers', function (): void {
    [$tenant, $meta, $headers] = setupPosTenant('pos-retail-cycle', false, 1);
    $context = app(TenantContext::class);

    // 1. Register CRUD + max_registers quota enforcement (max = 1)
    $reg1Res = $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $meta['branch']->id,
        'code' => 'POS-01',
        'name_ar' => 'كاشير التجزئة 1',
        'name_en' => 'Retail Register 1',
        'mode' => 'retail',
        'cash_treasury_account_id' => $meta['cashTreasury']->id,
        'mada_treasury_account_id' => $meta['madaTreasury']->id,
        'thermal_width_mm' => 80,
        'max_cashier_discount_percent' => 5,
    ], $headers)->assertCreated();
    $registerId = $reg1Res->json('data.register.id');

    // Second register exceeds plan max_registers = 1 -> 422
    $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $meta['branch']->id,
        'code' => 'POS-02',
        'name_ar' => 'كاشير ثاني',
        'mode' => 'retail',
        'cash_treasury_account_id' => $meta['cashTreasury']->id,
    ], $headers)->assertStatus(422);

    // Set Manager PIN = 4567
    $this->postJson('/api/v1/tenant/pos/pin/set', ['pin' => '4567'], $headers)->assertOk();
    $this->postJson('/api/v1/tenant/pos/pin/verify', ['pin' => '9999'], $headers)->assertForbidden();
    $this->postJson('/api/v1/tenant/pos/pin/verify', ['pin' => '4567'], $headers)->assertOk();

    // 2. Open Shift 1 (opening_cash = 500) + block second concurrent shift on same register (422)
    $s1Res = $this->postJson('/api/v1/tenant/pos/sessions/open', [
        'register_id' => $registerId,
        'opening_cash' => '500',
    ], $headers)->assertCreated();
    $session1Id = $s1Res->json('data.session.id');

    $this->postJson('/api/v1/tenant/pos/sessions/open', [
        'register_id' => $registerId,
        'opening_cash' => '100',
    ], $headers)->assertStatus(422);

    // 3. Retail Sale with Split Payment (Cash 130 + Mada 100 = 230 for qty 1 x 200 + 15% VAT 30)
    $order1Res = $this->postJson('/api/v1/tenant/pos/orders', [
        'session_id' => $session1Id,
        'service_type' => 'counter',
        'lines' => [
            ['item_id' => $meta['item']->id, 'quantity' => '1', 'unit_price' => '200', 'tax_rate_id' => $meta['vat15']->id],
        ],
        'payments' => [
            ['method' => 'cash', 'amount' => '130', 'tendered_amount' => '150'],
            ['method' => 'mada', 'amount' => '100'],
        ],
    ], $headers)->assertCreated();

    $order1 = $order1Res->json('data.order');
    $decoded = app(ZatcaQrService::class)->decodeTlv($order1['zatca_qr_tlv']);
    expect($order1['status'])->toBe('completed')
        ->and($order1['total'])->toBe('230.0000')
        ->and($order1['change_amount'])->toBe('20.0000')
        ->and($order1['zatca_icv'])->toBe(1)
        ->and($decoded['seller_name'])->toBe('متجر الريادة للتجزئة')
        ->and($decoded['vat_number'])->toBe('310123456700003')
        ->and($decoded['total_with_vat'])->toBe('230.00')
        ->and($decoded['vat_total'])->toBe('30.00');

    // Stock deducted 20 -> 19
    $this->getJson("/api/v1/tenant/operations/items/{$meta['item']->id}", $headers)
        ->assertJsonPath('data.item.current_stock', '19.0000');

    // 4. Manager PIN required for discount > 5% (10% rejected without PIN -> 403; succeeds with 4567)
    $this->postJson('/api/v1/tenant/pos/orders', [
        'session_id' => $session1Id,
        'lines' => [
            ['item_id' => $meta['item']->id, 'quantity' => '1', 'unit_price' => '200', 'discount_type' => 'percent', 'discount_value' => '10', 'tax_rate_id' => $meta['vat15']->id],
        ],
        'payments' => [['method' => 'cash', 'amount' => '207']],
    ], $headers)->assertForbidden();

    $order2Res = $this->postJson('/api/v1/tenant/pos/orders', [
        'session_id' => $session1Id,
        'manager_pin' => '4567',
        'lines' => [
            ['item_id' => $meta['item']->id, 'quantity' => '1', 'unit_price' => '200', 'discount_type' => 'percent', 'discount_value' => '10', 'tax_rate_id' => $meta['vat15']->id],
        ],
        'payments' => [['method' => 'cash', 'amount' => '207']],
    ], $headers)->assertCreated();
    $order2Id = $order2Res->json('data.order.id');
    expect($order2Res->json('data.order.total'))->toBe('207.0000');

    // 5. Refund requires Manager PIN (rejected with wrong PIN -> 403, succeeds with 4567 -> stock restored 18 -> 19)
    $this->postJson("/api/v1/tenant/pos/orders/{$order2Id}/refund", [
        'manager_pin' => '0000',
        'reason' => 'Customer return',
    ], $headers)->assertForbidden();

    $this->postJson("/api/v1/tenant/pos/orders/{$order2Id}/refund", [
        'manager_pin' => '4567',
        'refund_method' => 'cash',
        'reason' => 'Customer return',
    ], $headers)->assertCreated();

    $this->getJson("/api/v1/tenant/operations/items/{$meta['item']->id}", $headers)
        ->assertJsonPath('data.item.current_stock', '19.0000');

    // 6. Offline Sync Batch + Idempotency (sending exact same batch twice -> synced first, duplicate second, NO double stock deduction!)
    $clientUuid = Str::uuid()->toString();
    $syncPayload = [
        'orders' => [
            [
                'session_id' => $session1Id,
                'client_uuid' => $clientUuid,
                'idempotency_key' => "offline-{$clientUuid}",
                'offline_created_at' => now()->subMinutes(2)->toIso8601String(),
                'service_type' => 'counter',
                'lines' => [
                    ['item_id' => $meta['item']->id, 'quantity' => '1', 'unit_price' => '200', 'tax_rate_id' => $meta['vat15']->id],
                ],
                'payments' => [['method' => 'cash', 'amount' => '230']],
            ],
        ],
    ];

    $this->postJson('/api/v1/tenant/pos/sync/orders', $syncPayload, $headers)
        ->assertOk()
        ->assertJsonPath('data.summary.synced', 1)
        ->assertJsonPath('data.summary.duplicate', 0);

    $this->postJson('/api/v1/tenant/pos/sync/orders', $syncPayload, $headers)
        ->assertOk()
        ->assertJsonPath('data.summary.synced', 0)
        ->assertJsonPath('data.summary.duplicate', 1);

    // Stock deducted once only (19 -> 18)
    $this->getJson("/api/v1/tenant/operations/items/{$meta['item']->id}", $headers)
        ->assertJsonPath('data.item.current_stock', '18.0000');

    // 7. X-Report verification:
    // Order 1: +130 cash, +100 mada. Order 2: +207 cash. Refund 2: -207 cash. Synced Order 3: +230 cash.
    // Net cash = 360, Mada = 100, Expected cash = 500 + 360 = 860.0000, Net sales = 460.0000, Tax = 60.0000
    $this->getJson("/api/v1/tenant/pos/sessions/{$session1Id}/x-report", $headers)
        ->assertOk()
        ->assertJsonPath('data.x_report.expected_cash', '860.0000')
        ->assertJsonPath('data.x_report.cash_sales_total', '360.0000')
        ->assertJsonPath('data.x_report.mada_sales_total', '100.0000')
        ->assertJsonPath('data.x_report.net_sales', '460.0000')
        ->assertJsonPath('data.x_report.total_tax', '60.0000');

    // 8. Z-Report Offline Gate: refuse close if pending_offline_count > 0 (422)
    $this->postJson("/api/v1/tenant/pos/sessions/{$session1Id}/close", [
        'counted_cash' => '850',
        'pending_offline_count' => 2,
    ], $headers)->assertStatus(422);

    // 9. Close Shift 1 with Cash SHORTAGE (counted 850 vs expected 860 => -10.0000 shortage -> DEBIT cash_over_short)
    $close1Res = $this->postJson("/api/v1/tenant/pos/sessions/{$session1Id}/close", [
        'counted_cash' => '850',
        'pending_offline_count' => 0,
    ], $headers)->assertOk();

    $closed1 = $close1Res->json('data.session');
    expect($closed1['status'])->toBe('closed')
        ->and($closed1['cash_difference'])->toBe('-10.0000')
        ->and($closed1['closing_journal_entry_id'])->not->toBeNull();

    // Verify aggregated journal has DEBIT 10.0000 on `cash_over_short` and balanced debits === credits
    $shortageJournalOk = $context->runForTenant($tenant, static function () use ($closed1): bool {
        $je = JournalEntry::query()->with('lines.account')->findOrFail($closed1['closing_journal_entry_id']);
        $hasShortageDebit = $je->lines->contains(static fn ($l): bool => $l->account?->sub_type === 'cash_over_short' && (string) $l->debit === '10.0000');
        $hasCogs = $je->lines->contains(static fn ($l): bool => $l->account?->sub_type === 'cogs' && (string) $l->debit === '200.0000');

        return $je->status === 'posted'
            && (string) $je->total_debit === (string) $je->total_credit
            && $hasShortageDebit
            && $hasCogs;
    });
    expect($shortageJournalOk)->toBeTrue();

    // 10. Open Shift 2 (opening 200), sell 1 item cash (230 -> expected 430), close with OVERAGE (counted 445 => +15.0000 -> CREDIT cash_over_short)
    $s2Id = $this->postJson('/api/v1/tenant/pos/sessions/open', [
        'register_id' => $registerId,
        'opening_cash' => '200',
    ], $headers)->assertCreated()->json('data.session.id');

    $this->postJson('/api/v1/tenant/pos/orders', [
        'session_id' => $s2Id,
        'lines' => [['item_id' => $meta['item']->id, 'quantity' => '1', 'unit_price' => '200', 'tax_rate_id' => $meta['vat15']->id]],
        'payments' => [['method' => 'cash', 'amount' => '230']],
    ], $headers)->assertCreated();

    $closed2 = $this->postJson("/api/v1/tenant/pos/sessions/{$s2Id}/close", [
        'counted_cash' => '445',
        'pending_offline_count' => 0,
    ], $headers)->assertOk()->json('data.session');

    expect($closed2['cash_difference'])->toBe('15.0000');

    $overageJournalOk = $context->runForTenant($tenant, static function () use ($closed2): bool {
        $je = JournalEntry::query()->with('lines.account')->findOrFail($closed2['closing_journal_entry_id']);
        $hasOverageCredit = $je->lines->contains(static fn ($l): bool => $l->account?->sub_type === 'cash_over_short' && (string) $l->credit === '15.0000');

        return $je->status === 'posted' && (string) $je->total_debit === (string) $je->total_credit && $hasOverageCredit;
    });
    expect($overageJournalOk)->toBeTrue();

    // Trial Balance remains 100% balanced after both shortage & overage Z-Reports!
    $this->getJson('/api/v1/tenant/accounting/trial-balance', $headers)
        ->assertOk()
        ->assertJsonPath('data.is_balanced', true);

    // 11. PostgreSQL Immutability Triggers: direct SQL UPDATE/DELETE on completed order or closed session MUST fail
    $context->setTenant($tenant);
    expect(fn () => DB::connection('pgsql')->update('UPDATE pos_orders SET total = 999 WHERE id = ?', [$order1['id']]))
        ->toThrow(QueryException::class);
    expect(fn () => DB::connection('pgsql')->delete('DELETE FROM pos_orders WHERE id = ?', [$order1['id']]))
        ->toThrow(QueryException::class);
    expect(fn () => DB::connection('pgsql')->update('UPDATE pos_sessions SET counted_cash = 0 WHERE id = ?', [$session1Id]))
        ->toThrow(QueryException::class);
    expect(fn () => DB::connection('pgsql')->delete('DELETE FROM pos_sessions WHERE id = ?', [$session1Id]))
        ->toThrow(QueryException::class);
    $context->clear();
});
