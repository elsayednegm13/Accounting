<?php

use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\PublicSite\ContactController as PublicContactController;
use App\Http\Controllers\Api\V1\PublicSite\SiteController as PublicSiteController;
use App\Http\Controllers\Api\V1\SuperAdmin\AuthController as SuperAdminAuthController;
use App\Http\Controllers\Api\V1\SuperAdmin\CmsController as SuperAdminCmsController;
use App\Http\Controllers\Api\V1\SuperAdmin\DashboardController as SuperAdminDashboardController;
use App\Http\Controllers\Api\V1\SuperAdmin\EmailCampaignController as SuperAdminEmailCampaignController;
use App\Http\Controllers\Api\V1\SuperAdmin\PlanController as SuperAdminPlanController;
use App\Http\Controllers\Api\V1\SuperAdmin\SupportTicketController as SuperAdminSupportTicketController;
use App\Http\Controllers\Api\V1\SuperAdmin\TenantController as SuperAdminTenantController;
use App\Http\Controllers\Api\V1\Tenant\AuthController as TenantAuthController;
use App\Http\Controllers\Api\V1\Tenant\SupportTicketController as TenantSupportTicketController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    // Central System Health Endpoint
    Route::get('/health', HealthController::class)->name('api.v1.health');

    // Public Marketing Website & CMS Endpoints (Redis-cached GET + Rate-limited Contact POST)
    Route::prefix('public')->name('public.')->group(function (): void {
        Route::get('/site', [PublicSiteController::class, 'show'])->name('site');
        Route::post('/contact', [PublicContactController::class, 'store'])
            ->middleware('throttle:10,1')
            ->name('contact');
    });

    // Platform Super Admin Portal (Isolated `super_admin` Guard)
    Route::prefix('super-admin')->name('super_admin.')->group(function (): void {
        Route::prefix('auth')->name('auth.')->group(function (): void {
            Route::post('/login', [SuperAdminAuthController::class, 'login'])
                ->middleware('throttle:10,1')
                ->name('login');

            Route::middleware('super_admin.guard')->group(function (): void {
                Route::post('/logout', [SuperAdminAuthController::class, 'logout'])->name('logout');
                Route::get('/me', [SuperAdminAuthController::class, 'me'])->name('me');
            });
        });

        Route::middleware('super_admin.guard')->group(function (): void {
            Route::get('/dashboard', [SuperAdminDashboardController::class, 'index'])->name('dashboard');

            Route::apiResource('plans', SuperAdminPlanController::class);
            Route::apiResource('tenants', SuperAdminTenantController::class);

            Route::get('/cms', [SuperAdminCmsController::class, 'index'])->name('cms.index');
            Route::put('/cms', [SuperAdminCmsController::class, 'update'])->name('cms.update');

            Route::get('/tickets', [SuperAdminSupportTicketController::class, 'index'])->name('tickets.index');
            Route::post('/tickets', [SuperAdminSupportTicketController::class, 'store'])->name('tickets.store');
            Route::get('/tickets/{ticket}', [SuperAdminSupportTicketController::class, 'show'])->name('tickets.show');
            Route::patch('/tickets/{ticket}', [SuperAdminSupportTicketController::class, 'update'])->name('tickets.update');
            Route::post('/tickets/{ticket}/replies', [SuperAdminSupportTicketController::class, 'reply'])->name('tickets.reply');

            Route::get('/campaigns', [SuperAdminEmailCampaignController::class, 'index'])->name('campaigns.index');
            Route::post('/campaigns', [SuperAdminEmailCampaignController::class, 'store'])->name('campaigns.store');
            Route::get('/campaigns/{campaign}', [SuperAdminEmailCampaignController::class, 'show'])->name('campaigns.show');
            Route::post('/campaigns/{campaign}/send', [SuperAdminEmailCampaignController::class, 'send'])->name('campaigns.send');
        });
    });

    // Tenant Portal Endpoints (Strict Tenant Resolution + PostgreSQL RLS + `tenant` Guard)
    Route::prefix('tenant')
        ->name('tenant.')
        ->middleware('tenant.resolve')
        ->group(function (): void {
            Route::prefix('auth')->name('auth.')->group(function (): void {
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

            Route::middleware('tenant.guard')->group(function (): void {
                Route::get('/tickets', [TenantSupportTicketController::class, 'index'])->name('tickets.index');
                Route::post('/tickets', [TenantSupportTicketController::class, 'store'])->name('tickets.store');
                Route::get('/tickets/{ticketId}', [TenantSupportTicketController::class, 'show'])->name('tickets.show');
                Route::post('/tickets/{ticketId}/replies', [TenantSupportTicketController::class, 'reply'])->name('tickets.reply');
            });
        });
});
