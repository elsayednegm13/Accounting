<?php

use App\Http\Controllers\Api\V1\Tenant\FileController as TenantFileController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    require __DIR__.'/api/public.php';
    require __DIR__.'/api/super_admin.php';

    // Tenant Portal Endpoints (Strict Tenant Resolution + PostgreSQL RLS + `tenant` Guard)
    Route::prefix('tenant')
        ->name('tenant.')
        ->middleware('tenant.resolve')
        ->group(function (): void {
            require __DIR__.'/api/tenant_core.php';

            Route::middleware('tenant.guard')->group(function (): void {
                require __DIR__.'/api/tenant_accounting.php';
                require __DIR__.'/api/tenant_operations.php';
                require __DIR__.'/api/tenant_inventory.php';
                require __DIR__.'/api/tenant_purchasing.php';
                require __DIR__.'/api/tenant_pos.php';
                require __DIR__.'/api/tenant_reports_print.php';
            });
        });

    // Signed Private File Download Route (exact route name `api.v1.tenant.files.download`)
    Route::get('/tenant/files/{file}/download', [TenantFileController::class, 'download'])
        ->middleware(['tenant.resolve', 'tenant.guard', 'signed'])
        ->name('api.v1.tenant.files.download');
});
