<?php

use App\Http\Controllers\Api\V1\Tenant\Accounting\AccountController as TenantAccountController;
use App\Http\Controllers\Api\V1\Tenant\Accounting\AccountingOverviewController as TenantAccountingOverviewController;
use App\Http\Controllers\Api\V1\Tenant\Accounting\AccountingPeriodController as TenantAccountingPeriodController;
use App\Http\Controllers\Api\V1\Tenant\Accounting\CostCenterController as TenantCostCenterController;
use App\Http\Controllers\Api\V1\Tenant\Accounting\JournalEntryController as TenantJournalEntryController;
use App\Http\Controllers\Api\V1\Tenant\Accounting\PartnerController as TenantPartnerController;
use App\Http\Controllers\Api\V1\Tenant\Accounting\TaxRateController as TenantTaxRateController;
use App\Http\Controllers\Api\V1\Tenant\Accounting\TreasuryController as TenantTreasuryController;
use Illuminate\Support\Facades\Route;

// Shared Tax Rates lookup (accessible to Accounting, Invoicing, Inventory, and POS-only tenants)
Route::get('/accounting/tax-rates', [TenantTaxRateController::class, 'index'])
    ->middleware([
        'tenant.feature:accounting_suite|invoicing_suite|pos_retail|pos_fnb|inventory',
        'tenant.permission:accounting.view|operations.items.view',
    ])
    ->name('accounting.tax-rates.index');

// Accounting Core (Phase 5 & 16 — Feature-gated by `accounting_suite` + Granular RBAC + PostgreSQL RLS & Triggers)
Route::prefix('accounting')
    ->name('accounting.')
    ->middleware('tenant.feature:accounting_suite')
    ->group(function (): void {
        Route::get('/overview', [TenantAccountingOverviewController::class, 'overview'])
            ->middleware('tenant.permission:accounting.view')
            ->name('overview');
        Route::get('/trial-balance', [TenantAccountingOverviewController::class, 'trialBalance'])
            ->middleware('tenant.permission:accounting.view')
            ->name('trial-balance');

        // Chart of Accounts & Account Ledger
        Route::get('/accounts', [TenantAccountController::class, 'index'])
            ->middleware('tenant.permission:accounting.view')
            ->name('accounts.index');
        Route::post('/accounts/apply-template', [TenantAccountController::class, 'applyTemplate'])
            ->middleware('tenant.permission:accounting.coa.manage')
            ->name('accounts.apply-template');
        Route::post('/accounts', [TenantAccountController::class, 'store'])
            ->middleware('tenant.permission:accounting.coa.manage')
            ->name('accounts.store');
        Route::put('/accounts/{account}', [TenantAccountController::class, 'update'])
            ->middleware('tenant.permission:accounting.coa.manage')
            ->name('accounts.update');
        Route::delete('/accounts/{account}', [TenantAccountController::class, 'destroy'])
            ->middleware('tenant.permission:accounting.coa.manage')
            ->name('accounts.destroy');
        Route::get('/accounts/{account}/ledger', [TenantAccountController::class, 'ledger'])
            ->middleware('tenant.permission:accounting.view')
            ->name('accounts.ledger');

        // Double-Entry Journal Entries
        Route::get('/journals', [TenantJournalEntryController::class, 'index'])
            ->middleware('tenant.permission:accounting.view')
            ->name('journals.index');
        Route::post('/journals', [TenantJournalEntryController::class, 'store'])
            ->middleware('tenant.permission:accounting.journals.manage')
            ->name('journals.store');
        Route::get('/journals/{journal}', [TenantJournalEntryController::class, 'show'])
            ->middleware('tenant.permission:accounting.view')
            ->name('journals.show');
        Route::put('/journals/{journal}', [TenantJournalEntryController::class, 'update'])
            ->middleware('tenant.permission:accounting.journals.manage')
            ->name('journals.update');
        Route::delete('/journals/{journal}', [TenantJournalEntryController::class, 'destroy'])
            ->middleware('tenant.permission:accounting.journals.manage')
            ->name('journals.destroy');
        Route::post('/journals/{journal}/post', [TenantJournalEntryController::class, 'post'])
            ->middleware('tenant.permission:accounting.journals.post')
            ->name('journals.post');
        Route::post('/journals/{journal}/reverse', [TenantJournalEntryController::class, 'reverse'])
            ->middleware('tenant.permission:accounting.journals.post')
            ->name('journals.reverse');

        // Treasury & Bank Accounts
        Route::get('/treasury', [TenantTreasuryController::class, 'index'])
            ->middleware('tenant.permission:accounting.view')
            ->name('treasury.index');
        Route::post('/treasury/transfer', [TenantTreasuryController::class, 'transfer'])
            ->middleware('tenant.permission:accounting.treasury.manage')
            ->name('treasury.transfer');
        Route::post('/treasury', [TenantTreasuryController::class, 'store'])
            ->middleware('tenant.permission:accounting.treasury.manage')
            ->name('treasury.store');
        Route::put('/treasury/{treasury}', [TenantTreasuryController::class, 'update'])
            ->middleware('tenant.permission:accounting.treasury.manage')
            ->name('treasury.update');

        // Company Partners & Current Accounts
        Route::get('/partners', [TenantPartnerController::class, 'index'])
            ->middleware('tenant.permission:accounting.view')
            ->name('partners.index');
        Route::post('/partners', [TenantPartnerController::class, 'store'])
            ->middleware('tenant.permission:accounting.partners.manage')
            ->name('partners.store');
        Route::put('/partners/{partner}', [TenantPartnerController::class, 'update'])
            ->middleware('tenant.permission:accounting.partners.manage')
            ->name('partners.update');
        Route::post('/partners/{partner}/movements', [TenantPartnerController::class, 'recordMovement'])
            ->middleware('tenant.permission:accounting.partners.manage')
            ->name('partners.movements');

        // GCC / ZATCA Tax Rates (mutations strictly require accounting_suite)
        Route::post('/tax-rates', [TenantTaxRateController::class, 'store'])
            ->middleware('tenant.permission:accounting.coa.manage')
            ->name('tax-rates.store');
        Route::put('/tax-rates/{taxRate}', [TenantTaxRateController::class, 'update'])
            ->middleware('tenant.permission:accounting.coa.manage')
            ->name('tax-rates.update');

        // Fiscal Years & Period Locking
        Route::get('/periods', [TenantAccountingPeriodController::class, 'index'])
            ->middleware('tenant.permission:accounting.view')
            ->name('periods.index');
        Route::post('/periods/{period}/lock', [TenantAccountingPeriodController::class, 'lock'])
            ->middleware('tenant.permission:accounting.periods.lock')
            ->name('periods.lock');
        Route::post('/periods/{period}/unlock', [TenantAccountingPeriodController::class, 'unlock'])
            ->middleware('tenant.permission:accounting.periods.lock')
            ->name('periods.unlock');

        // Cost Centers (Phase 12B)
        Route::get('/cost-centers', [TenantCostCenterController::class, 'index'])
            ->middleware('tenant.permission:accounting.view')
            ->name('cost-centers.index');
        Route::post('/cost-centers', [TenantCostCenterController::class, 'store'])
            ->middleware('tenant.permission:accounting.cost_centers.manage')
            ->name('cost-centers.store');
        Route::put('/cost-centers/{costCenter}', [TenantCostCenterController::class, 'update'])
            ->middleware('tenant.permission:accounting.cost_centers.manage')
            ->name('cost-centers.update');
        Route::delete('/cost-centers/{costCenter}', [TenantCostCenterController::class, 'destroy'])
            ->middleware('tenant.permission:accounting.cost_centers.manage')
            ->name('cost-centers.destroy');
    });
