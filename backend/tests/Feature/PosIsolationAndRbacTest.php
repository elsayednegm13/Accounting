<?php

use App\Core\Tenancy\TenantContext;
use App\Models\TenantRole;
use App\Models\User;
use App\Services\Pos\PosPinService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Support\Facades\DB;

it('enforces Fail-Closed PostgreSQL RLS across all 8 Phase 7 POS tables and blocks cross-tenant access', function (): void {
    [$tenantA, $metaA, $headersA] = setupPosTenant('pos-rls-alpha', true, 5);
    [$tenantB, $metaB, $headersB] = setupPosTenant('pos-rls-beta', true, 5);
    $context = app(TenantContext::class);

    // Populate all 8 POS tables inside Tenant A
    $regA = $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $metaA['branch']->id,
        'code' => 'ALPHA-POS',
        'name_ar' => 'جهاز ألفا',
        'mode' => 'fnb',
        'cash_treasury_account_id' => $metaA['cashTreasury']->id,
    ], $headersA)->assertCreated()->json('data.register.id');

    $sessA = $this->postJson('/api/v1/tenant/pos/sessions/open', [
        'register_id' => $regA,
        'opening_cash' => '100',
    ], $headersA)->assertCreated()->json('data.session.id');

    $areaA = $this->postJson('/api/v1/tenant/pos/dining-areas', [
        'branch_id' => $metaA['branch']->id,
        'name_ar' => 'صالة ألفا',
    ], $headersA)->assertCreated()->json('data.dining_area.id');

    $tableA = $this->postJson('/api/v1/tenant/pos/tables', [
        'dining_area_id' => $areaA,
        'code' => 'A-01',
        'name_ar' => 'طاولة ألفا',
    ], $headersA)->assertCreated()->json('data.table.id');

    $orderA = $this->postJson('/api/v1/tenant/pos/orders', [
        'session_id' => $sessA,
        'service_type' => 'dine_in',
        'table_id' => $tableA,
        'lines' => [['item_id' => $metaA['item']->id, 'quantity' => '1', 'unit_price' => '100', 'tax_rate_id' => $metaA['vat15']->id]],
        'payments' => [['method' => 'cash', 'amount' => '115']],
    ], $headersA)->assertCreated()->json('data.order');

    $ticketA = $orderA['kitchen_tickets'][0]['id'];

    $posTables = [
        'pos_registers',
        'pos_sessions',
        'pos_dining_areas',
        'pos_tables',
        'pos_orders',
        'pos_order_lines',
        'pos_order_payments',
        'pos_kitchen_tickets',
    ];

    // 1. Under Tenant B context: 0 rows of Tenant A visible via raw SQL
    $context->setTenant($tenantB);
    foreach ($posTables as $tbl) {
        expect(DB::connection('pgsql')->select("SELECT id FROM {$tbl} WHERE tenant_id = ?", [$tenantA->id]))->toHaveCount(0);
    }

    // 2. Fail-Closed: cleared context returns 0 rows on ALL 8 POS tables
    $context->clear();
    foreach ($posTables as $tbl) {
        expect(DB::connection('pgsql')->select("SELECT id FROM {$tbl}"))->toHaveCount(0);
    }

    // 3. Cross-tenant API calls from Tenant B targeting Tenant A IDs MUST return 404
    $this->getJson("/api/v1/tenant/pos/registers/{$regA}", $headersB)->assertNotFound();
    $this->getJson("/api/v1/tenant/pos/sessions/{$sessA}/x-report", $headersB)->assertNotFound();
    $this->patchJson("/api/v1/tenant/pos/tables/{$tableA}/status", ['status' => 'cleaning'], $headersB)->assertNotFound();
    $this->patchJson("/api/v1/tenant/pos/kds/tickets/{$ticketA}/status", ['status' => 'ready'], $headersB)->assertNotFound();
});

it('allows cashier to sell and access KDS while blocking register creation and non-override PIN authorization with 403', function (): void {
    [$tenant, $meta, $ownerHeaders] = setupPosTenant('pos-rbac-cashier', true, 5);
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);

    // Owner creates register
    $registerId = $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $meta['branch']->id,
        'code' => 'CASH-01',
        'name_ar' => 'جهاز الكاشير',
        'mode' => 'fnb',
        'cash_treasury_account_id' => $meta['cashTreasury']->id,
    ], $ownerHeaders)->assertCreated()->json('data.register.id');

    // Create a cashier user AND even assign a PIN hash directly to cashier -> verifyManagerPin MUST STILL reject because cashier lacks `pos.override`!
    $cashier = $context->runForTenant($tenant, static function () use ($rbac, $tenant): User {
        $c = User::query()->create(['name' => 'موظف كاشير', 'email' => 'cashier@pos-rbac.test', 'password' => 'Password123!']);
        $role = TenantRole::query()->where('code', 'cashier')->firstOrFail();
        $rbac->syncUserRoles($tenant, $c, [$role->id]);
        app(PosPinService::class)->setPin($c, '8888', $c);

        return $c;
    });

    $cashierHeaders = [
        'X-Tenant-Slug' => 'pos-rbac-cashier',
        'Authorization' => 'Bearer '.$cashier->createToken('c', ['guard:tenant', 'tenant:'.$tenant->id])->plainTextToken,
    ];

    // Cashier CAN open session, sell, and view KDS tickets
    $sessionId = $this->postJson('/api/v1/tenant/pos/sessions/open', [
        'register_id' => $registerId,
        'opening_cash' => '50',
    ], $cashierHeaders)->assertCreated()->json('data.session.id');

    $orderId = $this->postJson('/api/v1/tenant/pos/orders', [
        'session_id' => $sessionId,
        'lines' => [['item_id' => $meta['item']->id, 'quantity' => '1', 'unit_price' => '100', 'tax_rate_id' => $meta['vat15']->id]],
        'payments' => [['method' => 'cash', 'amount' => '115']],
    ], $cashierHeaders)->assertCreated()->json('data.order.id');

    $this->getJson('/api/v1/tenant/pos/kds/tickets', $cashierHeaders)->assertOk();

    // Cashier CANNOT create registers (403) or manage dining areas (403)
    $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $meta['branch']->id,
        'code' => 'HACK-02',
        'name_ar' => 'غير مصرح',
        'mode' => 'retail',
        'cash_treasury_account_id' => $meta['cashTreasury']->id,
    ], $cashierHeaders)->assertForbidden();

    $this->postJson('/api/v1/tenant/pos/dining-areas', [
        'branch_id' => $meta['branch']->id,
        'name_ar' => 'غير مصرح',
    ], $cashierHeaders)->assertForbidden();

    // Cashier's own PIN (8888) MUST be rejected for Manager PIN verify & refund because cashier lacks `pos.override`!
    $this->postJson('/api/v1/tenant/pos/pin/verify', ['pin' => '8888'], $cashierHeaders)->assertForbidden();
    $this->postJson("/api/v1/tenant/pos/orders/{$orderId}/refund", ['manager_pin' => '8888'], $cashierHeaders)->assertForbidden();
});
