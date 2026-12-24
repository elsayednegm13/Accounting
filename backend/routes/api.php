<?php

use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\SuperAdmin\AuthController as SuperAdminAuthController;
use App\Http\Controllers\Api\V1\Tenant\AuthController as TenantAuthController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    // Central System Health Endpoint
    Route::get('/health', HealthController::class)->name('api.v1.health');

    // Platform Super Admin Portal Authentication (Isolated `super_admin` Guard)
    Route::prefix('super-admin/auth')->name('super_admin.auth.')->group(function (): void {
        Route::post('/login', [SuperAdminAuthController::class, 'login'])
            ->middleware('throttle:10,1')
            ->name('login');

        Route::middleware('super_admin.guard')->group(function (): void {
            Route::post('/logout', [SuperAdminAuthController::class, 'logout'])->name('logout');
            Route::get('/me', [SuperAdminAuthController::class, 'me'])->name('me');
        });
    });

    // Tenant Portal Authentication (Strict Tenant Resolution + PostgreSQL RLS + `tenant` Guard)
    Route::prefix('tenant/auth')
        ->name('tenant.auth.')
        ->middleware('tenant.resolve')
        ->group(function (): void {
            Route::post('/login', [TenantAuthController::class, 'login'])
                ->middleware('throttle:10,1')
                ->name('login');

            Route::post('/forgot-password', [TenantAuthController::class, 'forgotPassword'])
                ->middleware('throttle:6,1')
                ->name('password.email');

            Route::post('/reset-password', [TenantAuthController::class, 'resetPassword'])
                ->middleware('throttle:6,1')
                ->name('password.reset');

            Route::get('/email/verify/{id}/{hash}', [TenantAuthController::class, 'verifyEmail'])
                ->middleware(['signed', 'throttle:6,1'])
                ->name('verification.verify');

            Route::middleware('tenant.guard')->group(function (): void {
                Route::post('/logout', [TenantAuthController::class, 'logout'])->name('logout');
                Route::get('/me', [TenantAuthController::class, 'me'])->name('me');
                Route::post('/email/verification-notification', [TenantAuthController::class, 'sendVerificationNotification'])
                    ->middleware('throttle:6,1')
                    ->name('verification.send');
            });
        });
});
