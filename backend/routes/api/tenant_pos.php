<?php

use App\Http\Controllers\Api\V1\Tenant\Pos\PosCashMovementController as TenantPosCashMovementController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosDashboardController as TenantPosDashboardController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosDiningController as TenantPosDiningController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosKdsController as TenantPosKdsController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosOrderController as TenantPosOrderController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosPinController as TenantPosPinController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosRegisterController as TenantPosRegisterController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosSessionController as TenantPosSessionController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosSyncController as TenantPosSyncController;
use Illuminate\Support\Facades\Route;

// Dual POS Engine: Retail + F&B + Offline Sync + KDS (Phase 7 & 16)
Route::prefix('pos')
    ->name('pos.')
    ->middleware('tenant.feature:pos_retail|pos_fnb')
    ->group(function (): void {
        // POS-Only Focused Dashboard Summary (Branch-scoped)
        Route::get('/dashboard-summary', [TenantPosDashboardController::class, 'summary'])
            ->middleware('tenant.permission:pos.access')
            ->name('dashboard-summary');

        // Registers CRUD (quota-checked)
        Route::get('/registers', [TenantPosRegisterController::class, 'index'])
            ->middleware('tenant.permission:pos.access')
            ->name('registers.index');
        Route::post('/registers', [TenantPosRegisterController::class, 'store'])
            ->middleware('tenant.permission:pos.registers.manage')
            ->name('registers.store');
        Route::get('/registers/{register}', [TenantPosRegisterController::class, 'show'])
            ->middleware('tenant.permission:pos.access')
            ->name('registers.show');
        Route::put('/registers/{register}', [TenantPosRegisterController::class, 'update'])
            ->middleware('tenant.permission:pos.registers.manage')
            ->name('registers.update');
        Route::delete('/registers/{register}', [TenantPosRegisterController::class, 'destroy'])
            ->middleware('tenant.permission:pos.registers.manage')
            ->name('registers.destroy');

        // Manager PIN Set & Verify
        Route::post('/pin/set', [TenantPosPinController::class, 'set'])
            ->middleware('tenant.permission:pos.override')
            ->name('pin.set');
        Route::post('/pin/verify', [TenantPosPinController::class, 'verify'])
            ->middleware(['tenant.permission:pos.access', 'throttle:pos-pin-verify'])
            ->name('pin.verify');

        // Offline Bootstrap Snapshot & Batch Sync
        Route::get('/bootstrap-snapshot', [TenantPosSyncController::class, 'bootstrapSnapshot'])
            ->middleware('tenant.permission:pos.access')
            ->name('bootstrap-snapshot');
        Route::post('/sync/orders', [TenantPosSyncController::class, 'syncOrders'])
            ->middleware('tenant.permission:pos.access')
            ->name('sync.orders');

        // Shift Sessions (Open, X-Report, Z-Report Close)
        Route::get('/sessions', [TenantPosSessionController::class, 'index'])
            ->middleware('tenant.permission:pos.access')
            ->name('sessions.index');
        Route::post('/sessions/open', [TenantPosSessionController::class, 'open'])
            ->middleware('tenant.permission:pos.sessions.manage')
            ->name('sessions.open');
        Route::get('/sessions/{session}/x-report', [TenantPosSessionController::class, 'xReport'])
            ->middleware('tenant.permission:pos.sessions.manage')
            ->name('sessions.x-report');
        Route::post('/sessions/{session}/close', [TenantPosSessionController::class, 'close'])
            ->middleware('tenant.permission:pos.sessions.manage')
            ->name('sessions.close');

        // POS Shift Cash In / Cash Out Movements (Phase 12B)
        Route::get('/sessions/{session}/cash-movements', [TenantPosCashMovementController::class, 'index'])
            ->middleware('tenant.permission:pos.access')
            ->name('sessions.cash-movements.index');
        Route::post('/sessions/{session}/cash-movements', [TenantPosCashMovementController::class, 'store'])
            ->middleware('tenant.permission:pos.cash_movements.manage')
            ->name('sessions.cash-movements.store');

        // POS Orders (Create, Hold, Complete Held, Void Held, Manager PIN Refund)
        Route::get('/orders', [TenantPosOrderController::class, 'index'])
            ->middleware('tenant.permission:pos.access')
            ->name('orders.index');
        Route::post('/orders', [TenantPosOrderController::class, 'store'])
            ->middleware('tenant.permission:pos.access')
            ->name('orders.store');
        Route::post('/orders/{order}/complete-held', [TenantPosOrderController::class, 'completeHeld'])
            ->middleware('tenant.permission:pos.access')
            ->name('orders.complete-held');
        Route::post('/orders/{order}/void', [TenantPosOrderController::class, 'void'])
            ->middleware('tenant.permission:pos.access')
            ->name('orders.void');
        Route::post('/orders/{order}/refund', [TenantPosOrderController::class, 'refund'])
            ->middleware('tenant.permission:pos.access')
            ->name('orders.refund');

        // F&B Dining Areas, Tables & Live KDS (strictly gated by `pos_fnb`)
        Route::middleware('tenant.feature:pos_fnb')->group(function (): void {
            Route::get('/dining-areas', [TenantPosDiningController::class, 'indexAreas'])
                ->middleware('tenant.permission:pos.access')
                ->name('dining-areas.index');
            Route::post('/dining-areas', [TenantPosDiningController::class, 'storeArea'])
                ->middleware('tenant.permission:pos.tables.manage')
                ->name('dining-areas.store');
            Route::put('/dining-areas/{diningArea}', [TenantPosDiningController::class, 'updateArea'])
                ->middleware('tenant.permission:pos.tables.manage')
                ->name('dining-areas.update');
            Route::delete('/dining-areas/{diningArea}', [TenantPosDiningController::class, 'destroyArea'])
                ->middleware('tenant.permission:pos.tables.manage')
                ->name('dining-areas.destroy');

            Route::get('/tables', [TenantPosDiningController::class, 'indexTables'])
                ->middleware('tenant.permission:pos.access')
                ->name('tables.index');
            Route::post('/tables', [TenantPosDiningController::class, 'storeTable'])
                ->middleware('tenant.permission:pos.tables.manage')
                ->name('tables.store');
            Route::put('/tables/{table}', [TenantPosDiningController::class, 'updateTable'])
                ->middleware('tenant.permission:pos.tables.manage')
                ->name('tables.update');
            Route::delete('/tables/{table}', [TenantPosDiningController::class, 'destroyTable'])
                ->middleware('tenant.permission:pos.tables.manage')
                ->name('tables.destroy');
            Route::patch('/tables/{table}/status', [TenantPosDiningController::class, 'updateTableStatus'])
                ->middleware('tenant.permission:pos.access')
                ->name('tables.status');

            Route::get('/kds/tickets', [TenantPosKdsController::class, 'index'])
                ->middleware('tenant.permission:pos.kds.access')
                ->name('kds.tickets.index');
            Route::patch('/kds/tickets/{ticket}/status', [TenantPosKdsController::class, 'updateStatus'])
                ->middleware('tenant.permission:pos.kds.access')
                ->name('kds.tickets.status');
        });
    });
