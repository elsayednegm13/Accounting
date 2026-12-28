<?php

use App\Http\Controllers\Api\V1\Tenant\Purchasing\PurchaseBillController as TenantPurchaseBillController;
use App\Http\Controllers\Api\V1\Tenant\Purchasing\PurchaseOrderController as TenantPurchaseOrderController;
use App\Http\Controllers\Api\V1\Tenant\Purchasing\PurchaseReturnController as TenantPurchaseReturnController;
use Illuminate\Support\Facades\Route;

// Purchasing Cycle: Purchase Orders, Inventory Purchase Bills, Purchase Returns (Phase 12B & 16)
Route::prefix('purchasing')
    ->name('purchasing.')
    ->middleware(['tenant.feature:inventory', 'tenant.feature:purchasing_suite'])
    ->group(function (): void {
        // Purchase Orders
        Route::get('/orders', [TenantPurchaseOrderController::class, 'index'])
            ->middleware('tenant.permission:purchasing.view')
            ->name('orders.index');
        Route::post('/orders', [TenantPurchaseOrderController::class, 'store'])
            ->middleware('tenant.permission:purchasing.manage')
            ->name('orders.store');
        Route::get('/orders/{order}', [TenantPurchaseOrderController::class, 'show'])
            ->middleware('tenant.permission:purchasing.view')
            ->name('orders.show');
        Route::put('/orders/{order}', [TenantPurchaseOrderController::class, 'update'])
            ->middleware('tenant.permission:purchasing.manage')
            ->name('orders.update');
        Route::delete('/orders/{order}', [TenantPurchaseOrderController::class, 'destroy'])
            ->middleware('tenant.permission:purchasing.manage')
            ->name('orders.destroy');
        Route::post('/orders/{order}/approve', [TenantPurchaseOrderController::class, 'approve'])
            ->middleware('tenant.permission:purchasing.manage')
            ->name('orders.approve');
        Route::post('/orders/{order}/cancel', [TenantPurchaseOrderController::class, 'cancel'])
            ->middleware('tenant.permission:purchasing.manage')
            ->name('orders.cancel');
        Route::post('/orders/{order}/convert-to-bill', [TenantPurchaseOrderController::class, 'convertToBill'])
            ->middleware('tenant.permission:purchasing.manage')
            ->name('orders.convert-to-bill');

        // Inventory Purchase Bills
        Route::get('/bills', [TenantPurchaseBillController::class, 'index'])
            ->middleware('tenant.permission:purchasing.view')
            ->name('bills.index');
        Route::post('/bills', [TenantPurchaseBillController::class, 'store'])
            ->middleware('tenant.permission:purchasing.manage')
            ->name('bills.store');
        Route::get('/bills/{bill}', [TenantPurchaseBillController::class, 'show'])
            ->middleware('tenant.permission:purchasing.view')
            ->name('bills.show');
        Route::put('/bills/{bill}', [TenantPurchaseBillController::class, 'update'])
            ->middleware('tenant.permission:purchasing.manage')
            ->name('bills.update');
        Route::delete('/bills/{bill}', [TenantPurchaseBillController::class, 'destroy'])
            ->middleware('tenant.permission:purchasing.manage')
            ->name('bills.destroy');
        Route::post('/bills/{bill}/post', [TenantPurchaseBillController::class, 'post'])
            ->middleware('tenant.permission:purchasing.post')
            ->name('bills.post');
        Route::post('/bills/{bill}/cancel', [TenantPurchaseBillController::class, 'cancel'])
            ->middleware('tenant.permission:purchasing.manage')
            ->name('bills.cancel');

        // Purchase Returns
        Route::get('/returns', [TenantPurchaseReturnController::class, 'index'])
            ->middleware('tenant.permission:purchasing.view')
            ->name('returns.index');
        Route::post('/returns', [TenantPurchaseReturnController::class, 'store'])
            ->middleware('tenant.permission:purchasing.return')
            ->name('returns.store');
        Route::get('/returns/{return}', [TenantPurchaseReturnController::class, 'show'])
            ->middleware('tenant.permission:purchasing.view')
            ->name('returns.show');
        Route::post('/returns/{return}/post', [TenantPurchaseReturnController::class, 'post'])
            ->middleware('tenant.permission:purchasing.return')
            ->name('returns.post');
        Route::post('/returns/{return}/cancel', [TenantPurchaseReturnController::class, 'cancel'])
            ->middleware('tenant.permission:purchasing.return')
            ->name('returns.cancel');
    });
