<?php

use App\Http\Controllers\Api\V1\Tenant\Inventory\BarcodeLabelController as TenantBarcodeLabelController;
use App\Http\Controllers\Api\V1\Tenant\Inventory\InventoryOverviewController as TenantInventoryOverviewController;
use App\Http\Controllers\Api\V1\Tenant\Inventory\StocktakeController as TenantStocktakeController;
use App\Http\Controllers\Api\V1\Tenant\Inventory\StockTransferController as TenantStockTransferController;
use Illuminate\Support\Facades\Route;

// Advanced Multi-Branch Inventory Engine (Phase 12A — WAC, FEFO Batches, Variants, Bundles, Transfers, Stocktake, Barcodes)
Route::prefix('inventory')
    ->name('inventory.')
    ->middleware('tenant.feature:inventory')
    ->group(function (): void {
        Route::get('/overview', [TenantInventoryOverviewController::class, 'overview'])
            ->middleware('tenant.permission:inventory.view')
            ->name('overview');
        Route::get('/branch-stocks', [TenantInventoryOverviewController::class, 'branchStocks'])
            ->middleware('tenant.permission:inventory.view')
            ->name('branch-stocks');
        Route::get('/batches', [TenantInventoryOverviewController::class, 'listBatches'])
            ->middleware('tenant.permission:inventory.view')
            ->name('batches.index');
        Route::post('/batches', [TenantInventoryOverviewController::class, 'storeBatch'])
            ->middleware('tenant.permission:inventory.manage')
            ->name('batches.store');

        Route::post('/items/variants-matrix', [TenantInventoryOverviewController::class, 'createVariantsMatrix'])
            ->middleware('tenant.permission:inventory.manage')
            ->name('items.variants-matrix');
        Route::put('/items/{item}/bundle', [TenantInventoryOverviewController::class, 'syncBundle'])
            ->middleware('tenant.permission:inventory.manage')
            ->name('items.bundle');

        // Branch-to-Branch Stock Transfers (Two-Step & Instant)
        Route::get('/transfers', [TenantStockTransferController::class, 'index'])
            ->middleware('tenant.permission:inventory.view')
            ->name('transfers.index');
        Route::post('/transfers', [TenantStockTransferController::class, 'store'])
            ->middleware('tenant.permission:inventory.transfers.manage')
            ->name('transfers.store');
        Route::get('/transfers/{transfer}', [TenantStockTransferController::class, 'show'])
            ->middleware('tenant.permission:inventory.view')
            ->name('transfers.show');
        Route::post('/transfers/{transfer}/ship', [TenantStockTransferController::class, 'ship'])
            ->middleware('tenant.permission:inventory.transfers.manage')
            ->name('transfers.ship');
        Route::post('/transfers/{transfer}/receive', [TenantStockTransferController::class, 'receive'])
            ->middleware('tenant.permission:inventory.transfers.manage')
            ->name('transfers.receive');
        Route::post('/transfers/{transfer}/cancel', [TenantStockTransferController::class, 'cancel'])
            ->middleware('tenant.permission:inventory.transfers.manage')
            ->name('transfers.cancel');

        // Drift-Safe Inventory Stocktakes
        Route::get('/stocktakes', [TenantStocktakeController::class, 'index'])
            ->middleware('tenant.permission:inventory.view')
            ->name('stocktakes.index');
        Route::post('/stocktakes', [TenantStocktakeController::class, 'store'])
            ->middleware('tenant.permission:inventory.stocktake.manage')
            ->name('stocktakes.store');
        Route::get('/stocktakes/{stocktake}', [TenantStocktakeController::class, 'show'])
            ->middleware('tenant.permission:inventory.view')
            ->name('stocktakes.show');
        Route::put('/stocktakes/{stocktake}/counts', [TenantStocktakeController::class, 'updateCounts'])
            ->middleware('tenant.permission:inventory.stocktake.manage')
            ->name('stocktakes.counts');
        Route::post('/stocktakes/{stocktake}/post', [TenantStocktakeController::class, 'post'])
            ->middleware('tenant.permission:inventory.stocktake.post')
            ->name('stocktakes.post');

        // Barcode Labels Studio (SVG Preview & Gotenberg PDF)
        Route::post('/barcode-labels/preview', [TenantBarcodeLabelController::class, 'preview'])
            ->middleware('tenant.permission:inventory.view')
            ->name('barcode-labels.preview');
        Route::post('/barcode-labels/pdf', [TenantBarcodeLabelController::class, 'pdf'])
            ->middleware(['tenant.permission:inventory.view', 'throttle:heavy-io'])
            ->name('barcode-labels.pdf');
    });
