<?php

use App\Core\Tenancy\TenantContext;
use App\Events\PosKitchenTicketUpdated;
use App\Events\PosTableStatusUpdated;
use App\Models\ItemModifier;
use App\Models\ItemModifierGroup;
use Illuminate\Support\Facades\Event;

it('blocks F&B dining tables and KDS with 403 when pos_fnb feature is disabled', function (): void {
    [, , $headers] = setupPosTenant('pos-retail-only', false, 2);

    $this->getJson('/api/v1/tenant/pos/dining-areas', $headers)->assertForbidden();
    $this->getJson('/api/v1/tenant/pos/tables', $headers)->assertForbidden();
    $this->getJson('/api/v1/tenant/pos/kds/tickets', $headers)->assertForbidden();
});

it('executes F&B dine-in workflow with paid modifiers, table occupancy, real-time KDS ticket broadcasting, and status progression to served', function (): void {
    [$tenant, $meta, $headers] = setupPosTenant('pos-fnb-kds', true, 3);
    $context = app(TenantContext::class);

    // Create F&B register & open session
    $registerId = $this->postJson('/api/v1/tenant/pos/registers', [
        'branch_id' => $meta['branch']->id,
        'code' => 'FNB-01',
        'name_ar' => 'كاشير المطعم 1',
        'mode' => 'fnb',
        'cash_treasury_account_id' => $meta['cashTreasury']->id,
    ], $headers)->assertCreated()->json('data.register.id');

    $sessionId = $this->postJson('/api/v1/tenant/pos/sessions/open', [
        'register_id' => $registerId,
        'opening_cash' => '100',
    ], $headers)->assertCreated()->json('data.session.id');

    // Create Dining Area + Table
    $areaId = $this->postJson('/api/v1/tenant/pos/dining-areas', [
        'branch_id' => $meta['branch']->id,
        'name_ar' => 'الصالة الرئيسية',
        'name_en' => 'Main Hall',
    ], $headers)->assertCreated()->json('data.dining_area.id');

    $tableId = $this->postJson('/api/v1/tenant/pos/tables', [
        'dining_area_id' => $areaId,
        'code' => 'T-01',
        'name_ar' => 'طاولة 1',
        'name_en' => 'Table 1',
        'capacity' => 4,
    ], $headers)->assertCreated()->json('data.table.id');

    // Create paid modifier (+15 SAR)
    $modifier = $context->runForTenant($tenant, static function (): ItemModifier {
        $group = ItemModifierGroup::query()->create([
            'name_ar' => 'إضافات القهوة',
            'name_en' => 'Coffee Add-ons',
            'selection_type' => 'multiple',
        ]);

        return ItemModifier::query()->create([
            'modifier_group_id' => $group->id,
            'name_ar' => 'حليب شوفان',
            'name_en' => 'Oat Milk',
            'price_delta' => '15.0000',
        ]);
    });

    Event::fake([PosKitchenTicketUpdated::class, PosTableStatusUpdated::class]);

    // Dine-in order: unit_price 20 + modifier 15 = 35 * qty 2 = 70 + 15% VAT (10.50) = 80.50
    $orderRes = $this->postJson('/api/v1/tenant/pos/orders', [
        'session_id' => $sessionId,
        'service_type' => 'dine_in',
        'table_id' => $tableId,
        'lines' => [
            [
                'item_id' => $meta['item']->id,
                'item_name' => 'لاتيه مثلج',
                'quantity' => '2',
                'unit_price' => '20',
                'modifier_ids' => [$modifier->id],
                'tax_rate_id' => $meta['vat15']->id,
                'kitchen_station' => 'barista',
            ],
        ],
        'payments' => [['method' => 'mada', 'amount' => '80.50']],
    ], $headers)->assertCreated();

    expect($orderRes->json('data.order.total'))->toBe('80.5000')
        ->and($orderRes->json('data.order.lines.0.modifiers_total'))->toBe('15.0000')
        ->and($orderRes->json('data.order.kitchen_tickets'))->toHaveCount(1);

    // Assert Reverb broadcast events fired for both KDS ticket & table status
    Event::assertDispatched(PosKitchenTicketUpdated::class);
    Event::assertDispatched(PosTableStatusUpdated::class);

    // Table is now occupied
    $this->getJson('/api/v1/tenant/pos/tables', $headers)
        ->assertOk()
        ->assertJsonPath('data.tables.0.status', 'occupied');

    // Advance KDS ticket: pending -> preparing -> ready -> served
    $ticketId = $orderRes->json('data.order.kitchen_tickets.0.id');
    $this->getJson('/api/v1/tenant/pos/kds/tickets?station=barista', $headers)
        ->assertOk()
        ->assertJsonCount(1, 'data.tickets');

    $this->patchJson("/api/v1/tenant/pos/kds/tickets/{$ticketId}/status", ['status' => 'preparing'], $headers)
        ->assertOk()
        ->assertJsonPath('data.ticket.status', 'preparing');

    $this->patchJson("/api/v1/tenant/pos/kds/tickets/{$ticketId}/status", ['status' => 'ready'], $headers)
        ->assertOk()
        ->assertJsonPath('data.ticket.status', 'ready');

    $this->patchJson("/api/v1/tenant/pos/kds/tickets/{$ticketId}/status", ['status' => 'served'], $headers)
        ->assertOk()
        ->assertJsonPath('data.ticket.status', 'served');
});
