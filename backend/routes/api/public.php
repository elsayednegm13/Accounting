<?php

use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\Internal\CaddyTlsAskController;
use App\Http\Controllers\Api\V1\PublicSite\CheckoutController as PublicCheckoutController;
use App\Http\Controllers\Api\V1\PublicSite\ContactController as PublicContactController;
use App\Http\Controllers\Api\V1\PublicSite\SiteController as PublicSiteController;
use App\Http\Controllers\Api\V1\PublicSite\UnifiedAuthController;
use App\Http\Controllers\Api\V1\SuperAdmin\CmsMediaController as SuperAdminCmsMediaController;
use Illuminate\Support\Facades\Route;

// Central System Health & Readiness Endpoints
Route::get('/health', HealthController::class)->name('api.v1.health');
Route::get('/health/live', [HealthController::class, 'live'])->name('api.v1.health.live');
Route::get('/health/ready', [HealthController::class, 'ready'])->name('api.v1.health.ready');

// Internal Infrastructure Hook for Caddy On-Demand TLS (not exposed externally by Caddy)
Route::get('/internal/caddy/ask', CaddyTlsAskController::class)->name('api.v1.internal.caddy.ask');

// Phase 21 — Unified Email + Password Login & Multi-Workspace Selector (Zero-Trust RLS Safe)
Route::prefix('auth')
    ->name('auth.')
    ->middleware('throttle:auth-login')
    ->group(function (): void {
        Route::post('/unified-login', [UnifiedAuthController::class, 'login'])->name('unified-login');
        Route::post('/select-workspace', [UnifiedAuthController::class, 'selectWorkspace'])->name('select-workspace');
    });

// Public Marketing Website, CMS, Self-Serve Checkout & Onboarding Endpoints
Route::prefix('public')->name('public.')->group(function (): void {
    Route::get('/site', [PublicSiteController::class, 'show'])->name('site');
    Route::get('/branding', [PublicSiteController::class, 'branding'])->name('branding');
    Route::get('/cms-media/{filename}', [SuperAdminCmsMediaController::class, 'servePublic'])
        ->name('cms-media.show');
    Route::post('/contact', [PublicContactController::class, 'store'])
        ->middleware('throttle:public-contact')
        ->name('contact');
    Route::post('/quote-requests', [PublicContactController::class, 'storeQuoteRequest'])
        ->middleware('throttle:public-checkout')
        ->name('quote-requests');

    Route::prefix('checkout')->name('checkout.')->group(function (): void {
        Route::get('/options', [PublicCheckoutController::class, 'options'])->name('options');
        Route::post('/sessions', [PublicCheckoutController::class, 'createSession'])
            ->middleware('throttle:public-checkout')
            ->name('sessions.create');
        Route::get('/sessions/{token}', [PublicCheckoutController::class, 'showSession'])->name('sessions.show');
        Route::post('/sessions/{token}/confirm', [PublicCheckoutController::class, 'confirmSession'])
            ->middleware('throttle:public-checkout')
            ->name('sessions.confirm');
        Route::post('/sessions/{token}/bank-receipt', [PublicCheckoutController::class, 'uploadBankReceipt'])
            ->middleware('throttle:public-checkout')
            ->name('sessions.bank-receipt');
    });

    Route::post('/payments/webhooks/{provider}', [PublicCheckoutController::class, 'webhook'])
        ->middleware('throttle:60,1')
        ->name('payments.webhook');

    Route::prefix('onboarding')->name('onboarding.')->group(function (): void {
        Route::get('/check-slug', [PublicCheckoutController::class, 'checkSlug'])
            ->middleware('throttle:30,1')
            ->name('check-slug');
        Route::post('/complete', [PublicCheckoutController::class, 'completeOnboarding'])
            ->middleware('throttle:public-checkout')
            ->name('complete');
    });
});
