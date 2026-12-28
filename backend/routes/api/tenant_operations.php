<?php

use App\Http\Controllers\Api\V1\Tenant\Operations\ContactController as TenantContactController;
use App\Http\Controllers\Api\V1\Tenant\Operations\ExpenseController as TenantExpenseController;
use App\Http\Controllers\Api\V1\Tenant\Operations\InvoiceController as TenantInvoiceController;
use App\Http\Controllers\Api\V1\Tenant\Operations\ItemCategoryController as TenantItemCategoryController;
use App\Http\Controllers\Api\V1\Tenant\Operations\ItemController as TenantItemController;
use App\Http\Controllers\Api\V1\Tenant\Operations\ModifierGroupController as TenantModifierGroupController;
use App\Http\Controllers\Api\V1\Tenant\Operations\PaymentController as TenantPaymentController;
use App\Http\Controllers\Api\V1\Tenant\Operations\QuoteController as TenantQuoteController;
use Illuminate\Support\Facades\Route;

// Daily Operations Engine (Phase 6 & 16 — Modular Catalog/Contacts vs. Invoicing Suite)
Route::prefix('operations')
    ->name('operations.')
    ->group(function (): void {
        // Catalog & Contacts (available when invoicing_suite OR POS OR Inventory is enabled)
        Route::middleware('tenant.feature:invoicing_suite|pos_retail|pos_fnb|inventory')->group(function (): void {
            // Item Categories
            Route::get('/item-categories', [TenantItemCategoryController::class, 'index'])
                ->middleware('tenant.permission:operations.items.view')
                ->name('item-categories.index');
            Route::post('/item-categories', [TenantItemCategoryController::class, 'store'])
                ->middleware('tenant.permission:operations.items.manage')
                ->name('item-categories.store');
            Route::put('/item-categories/{category}', [TenantItemCategoryController::class, 'update'])
                ->middleware('tenant.permission:operations.items.manage')
                ->name('item-categories.update');
            Route::delete('/item-categories/{category}', [TenantItemCategoryController::class, 'destroy'])
                ->middleware('tenant.permission:operations.items.manage')
                ->name('item-categories.destroy');

            // Items & Optional Inventory Adjustment
            Route::get('/items', [TenantItemController::class, 'index'])
                ->middleware('tenant.permission:operations.items.view')
                ->name('items.index');
            Route::post('/items', [TenantItemController::class, 'store'])
                ->middleware('tenant.permission:operations.items.manage')
                ->name('items.store');
            Route::get('/items/{item}', [TenantItemController::class, 'show'])
                ->middleware('tenant.permission:operations.items.view')
                ->name('items.show');
            Route::put('/items/{item}', [TenantItemController::class, 'update'])
                ->middleware('tenant.permission:operations.items.manage')
                ->name('items.update');
            Route::delete('/items/{item}', [TenantItemController::class, 'destroy'])
                ->middleware('tenant.permission:operations.items.manage')
                ->name('items.destroy');
            Route::post('/items/{item}/adjust-stock', [TenantItemController::class, 'adjustStock'])
                ->middleware(['tenant.feature:inventory', 'tenant.permission:operations.items.manage'])
                ->name('items.adjust-stock');

            // F&B Modifier Groups
            Route::get('/modifier-groups', [TenantModifierGroupController::class, 'index'])
                ->middleware('tenant.permission:operations.items.view')
                ->name('modifier-groups.index');
            Route::post('/modifier-groups', [TenantModifierGroupController::class, 'store'])
                ->middleware('tenant.permission:operations.items.manage')
                ->name('modifier-groups.store');
            Route::put('/modifier-groups/{modifierGroup}', [TenantModifierGroupController::class, 'update'])
                ->middleware('tenant.permission:operations.items.manage')
                ->name('modifier-groups.update');
            Route::delete('/modifier-groups/{modifierGroup}', [TenantModifierGroupController::class, 'destroy'])
                ->middleware('tenant.permission:operations.items.manage')
                ->name('modifier-groups.destroy');

            // Contacts, Statements & Aging Report (aging MUST precede {contact})
            Route::get('/contacts/aging', [TenantContactController::class, 'aging'])
                ->middleware('tenant.permission:operations.contacts.view')
                ->name('contacts.aging');
            Route::get('/contacts', [TenantContactController::class, 'index'])
                ->middleware('tenant.permission:operations.contacts.view')
                ->name('contacts.index');
            Route::post('/contacts', [TenantContactController::class, 'store'])
                ->middleware('tenant.permission:operations.contacts.manage')
                ->name('contacts.store');
            Route::get('/contacts/{contact}', [TenantContactController::class, 'show'])
                ->middleware('tenant.permission:operations.contacts.view')
                ->name('contacts.show');
            Route::put('/contacts/{contact}', [TenantContactController::class, 'update'])
                ->middleware('tenant.permission:operations.contacts.manage')
                ->name('contacts.update');
            Route::delete('/contacts/{contact}', [TenantContactController::class, 'destroy'])
                ->middleware('tenant.permission:operations.contacts.manage')
                ->name('contacts.destroy');
            Route::get('/contacts/{contact}/statement', [TenantContactController::class, 'statement'])
                ->middleware('tenant.permission:operations.contacts.view')
                ->name('contacts.statement');
        });

        // Invoicing, Quotes, Expenses & Payments (strictly gated by `invoicing_suite`)
        Route::middleware('tenant.feature:invoicing_suite')->group(function (): void {
            // Quotes & Conversion to Invoice
            Route::get('/quotes', [TenantQuoteController::class, 'index'])
                ->middleware('tenant.permission:operations.quotes.view')
                ->name('quotes.index');
            Route::post('/quotes', [TenantQuoteController::class, 'store'])
                ->middleware('tenant.permission:operations.quotes.manage')
                ->name('quotes.store');
            Route::get('/quotes/{quote}', [TenantQuoteController::class, 'show'])
                ->middleware('tenant.permission:operations.quotes.view')
                ->name('quotes.show');
            Route::put('/quotes/{quote}', [TenantQuoteController::class, 'update'])
                ->middleware('tenant.permission:operations.quotes.manage')
                ->name('quotes.update');
            Route::delete('/quotes/{quote}', [TenantQuoteController::class, 'destroy'])
                ->middleware('tenant.permission:operations.quotes.manage')
                ->name('quotes.destroy');
            Route::patch('/quotes/{quote}/status', [TenantQuoteController::class, 'updateStatus'])
                ->middleware('tenant.permission:operations.quotes.manage')
                ->name('quotes.status');
            Route::post('/quotes/{quote}/convert', [TenantQuoteController::class, 'convert'])
                ->middleware('tenant.permission:operations.quotes.manage')
                ->name('quotes.convert');

            // Tax Invoices & Credit Notes (ZATCA Phase 1 & 2)
            Route::get('/invoices', [TenantInvoiceController::class, 'index'])
                ->middleware('tenant.permission:operations.invoices.view')
                ->name('invoices.index');
            Route::post('/invoices', [TenantInvoiceController::class, 'store'])
                ->middleware('tenant.permission:operations.invoices.manage')
                ->name('invoices.store');
            Route::get('/invoices/{invoice}', [TenantInvoiceController::class, 'show'])
                ->middleware('tenant.permission:operations.invoices.view')
                ->name('invoices.show');
            Route::put('/invoices/{invoice}', [TenantInvoiceController::class, 'update'])
                ->middleware('tenant.permission:operations.invoices.manage')
                ->name('invoices.update');
            Route::delete('/invoices/{invoice}', [TenantInvoiceController::class, 'destroy'])
                ->middleware('tenant.permission:operations.invoices.manage')
                ->name('invoices.destroy');
            Route::post('/invoices/{invoice}/post', [TenantInvoiceController::class, 'post'])
                ->middleware('tenant.permission:operations.invoices.post')
                ->name('invoices.post');
            Route::post('/invoices/{invoice}/credit-note', [TenantInvoiceController::class, 'creditNote'])
                ->middleware('tenant.permission:operations.invoices.manage')
                ->name('invoices.credit-note');

            // Expenses & Supplier Bills
            Route::get('/expenses', [TenantExpenseController::class, 'index'])
                ->middleware('tenant.permission:operations.expenses.view')
                ->name('expenses.index');
            Route::post('/expenses', [TenantExpenseController::class, 'store'])
                ->middleware('tenant.permission:operations.expenses.manage')
                ->name('expenses.store');
            Route::get('/expenses/{expense}', [TenantExpenseController::class, 'show'])
                ->middleware('tenant.permission:operations.expenses.view')
                ->name('expenses.show');
            Route::delete('/expenses/{expense}', [TenantExpenseController::class, 'destroy'])
                ->middleware('tenant.permission:operations.expenses.manage')
                ->name('expenses.destroy');
            Route::post('/expenses/{expense}/post', [TenantExpenseController::class, 'post'])
                ->middleware('tenant.permission:operations.expenses.post')
                ->name('expenses.post');

            // Customer Receipts & Supplier Payments
            Route::get('/payments', [TenantPaymentController::class, 'index'])
                ->middleware('tenant.permission:operations.payments.view')
                ->name('payments.index');
            Route::post('/payments', [TenantPaymentController::class, 'store'])
                ->middleware('tenant.permission:operations.payments.manage')
                ->name('payments.store');
        });
    });
