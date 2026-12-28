<?php

use App\Models\CheckoutSession;
use App\Models\TenantHandoffToken;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('platform:process-billing-reminders')
    ->dailyAt('09:00')
    ->withoutOverlapping();

// Daily maintenance: prune expired Sanctum tokens, expired handoff tokens, and stale checkout sessions
Schedule::command('sanctum:prune-expired --hours=24')
    ->dailyAt('03:00')
    ->withoutOverlapping();

Schedule::call(static function (): void {
    TenantHandoffToken::query()
        ->where('expires_at', '<', now()->subDay())
        ->delete();

    CheckoutSession::query()
        ->whereIn('status', [CheckoutSession::STATUS_PENDING, CheckoutSession::STATUS_FAILED])
        ->where('expires_at', '<', now())
        ->update(['status' => CheckoutSession::STATUS_EXPIRED]);

    CheckoutSession::query()
        ->where('status', CheckoutSession::STATUS_EXPIRED)
        ->where('expires_at', '<', now()->subDays(30))
        ->delete();
})
    ->name('platform:prune-ephemeral-tokens')
    ->dailyAt('03:15')
    ->withoutOverlapping();
