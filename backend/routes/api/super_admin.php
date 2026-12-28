<?php

use App\Http\Controllers\Api\V1\SuperAdmin\AuthController as SuperAdminAuthController;
use App\Http\Controllers\Api\V1\SuperAdmin\CmsController as SuperAdminCmsController;
use App\Http\Controllers\Api\V1\SuperAdmin\CmsMediaController as SuperAdminCmsMediaController;
use App\Http\Controllers\Api\V1\SuperAdmin\ContactLeadController as SuperAdminContactLeadController;
use App\Http\Controllers\Api\V1\SuperAdmin\DashboardController as SuperAdminDashboardController;
use App\Http\Controllers\Api\V1\SuperAdmin\EmailCampaignController as SuperAdminEmailCampaignController;
use App\Http\Controllers\Api\V1\SuperAdmin\MailIntegrationController as SuperAdminMailIntegrationController;
use App\Http\Controllers\Api\V1\SuperAdmin\NotificationController as SuperAdminNotificationController;
use App\Http\Controllers\Api\V1\SuperAdmin\PaymentGatewayController as SuperAdminPaymentGatewayController;
use App\Http\Controllers\Api\V1\SuperAdmin\PlanChangeRequestController as SuperAdminPlanChangeRequestController;
use App\Http\Controllers\Api\V1\SuperAdmin\PlanController as SuperAdminPlanController;
use App\Http\Controllers\Api\V1\SuperAdmin\PlatformInvoiceController as SuperAdminPlatformInvoiceController;
use App\Http\Controllers\Api\V1\SuperAdmin\ProfileController as SuperAdminProfileController;
use App\Http\Controllers\Api\V1\SuperAdmin\SubscriptionController as SuperAdminSubscriptionController;
use App\Http\Controllers\Api\V1\SuperAdmin\SupportTicketController as SuperAdminSupportTicketController;
use App\Http\Controllers\Api\V1\SuperAdmin\TenantController as SuperAdminTenantController;
use Illuminate\Support\Facades\Route;

// Platform Super Admin Portal (Isolated `super_admin` Guard)
Route::prefix('super-admin')->name('super_admin.')->group(function (): void {
    Route::prefix('auth')->name('auth.')->group(function (): void {
        Route::post('/login', [SuperAdminAuthController::class, 'login'])
            ->middleware('throttle:auth-login')
            ->name('login');

        Route::middleware('super_admin.guard')->group(function (): void {
            Route::post('/logout', [SuperAdminAuthController::class, 'logout'])->name('logout');
            Route::get('/me', [SuperAdminAuthController::class, 'me'])->name('me');
        });
    });

    Route::middleware('super_admin.guard')->group(function (): void {
        Route::get('/dashboard', [SuperAdminDashboardController::class, 'index'])->name('dashboard');

        Route::apiResource('plans', SuperAdminPlanController::class);
        Route::put('/tenants/{tenant}/customization', [SuperAdminTenantController::class, 'customization'])
            ->name('tenants.customization');
        Route::apiResource('tenants', SuperAdminTenantController::class);

        Route::get('/cms', [SuperAdminCmsController::class, 'index'])->name('cms.index');
        Route::put('/cms', [SuperAdminCmsController::class, 'update'])->name('cms.update');
        Route::post('/cms/media', [SuperAdminCmsMediaController::class, 'store'])
            ->middleware('throttle:heavy-io')
            ->name('cms.media.store');
        Route::delete('/cms/media/{slot}', [SuperAdminCmsMediaController::class, 'destroy'])
            ->name('cms.media.destroy');

        Route::get('/tickets', [SuperAdminSupportTicketController::class, 'index'])->name('tickets.index');
        Route::post('/tickets', [SuperAdminSupportTicketController::class, 'store'])->name('tickets.store');
        Route::get('/tickets/{ticket}', [SuperAdminSupportTicketController::class, 'show'])->name('tickets.show');
        Route::patch('/tickets/{ticket}', [SuperAdminSupportTicketController::class, 'update'])->name('tickets.update');
        Route::post('/tickets/{ticket}/replies', [SuperAdminSupportTicketController::class, 'reply'])->name('tickets.reply');

        Route::get('/campaigns', [SuperAdminEmailCampaignController::class, 'index'])->name('campaigns.index');
        Route::post('/campaigns', [SuperAdminEmailCampaignController::class, 'store'])->name('campaigns.store');
        Route::get('/campaigns/{campaign}', [SuperAdminEmailCampaignController::class, 'show'])->name('campaigns.show');
        Route::post('/campaigns/{campaign}/send', [SuperAdminEmailCampaignController::class, 'send'])->name('campaigns.send');

        // Phase 11 — Platform Subscriptions & Bank Transfer Reviews
        Route::get('/subscriptions', [SuperAdminSubscriptionController::class, 'index'])->name('subscriptions.index');
        Route::post('/subscriptions', [SuperAdminSubscriptionController::class, 'store'])->name('subscriptions.store');
        Route::put('/subscriptions/{subscription}', [SuperAdminSubscriptionController::class, 'update'])->name('subscriptions.update');
        Route::get('/checkout-sessions', [SuperAdminSubscriptionController::class, 'checkoutSessions'])->name('checkout-sessions.index');
        Route::post('/checkout-sessions/{session}/approve-bank', [SuperAdminSubscriptionController::class, 'approveBank'])->name('checkout-sessions.approve-bank');
        Route::post('/checkout-sessions/{session}/reject-bank', [SuperAdminSubscriptionController::class, 'rejectBank'])->name('checkout-sessions.reject-bank');
        Route::get('/checkout-sessions/{session}/receipt', [SuperAdminSubscriptionController::class, 'receipt'])->name('checkout-sessions.receipt');

        // Phase 11 & 17 — Platform Billing Invoices (Gotenberg PDF, Auto Email, Reminders, Bank Review, Automation)
        Route::get('/invoices', [SuperAdminPlatformInvoiceController::class, 'index'])->name('invoices.index');
        Route::post('/invoices', [SuperAdminPlatformInvoiceController::class, 'store'])->name('invoices.store');
        Route::get('/invoices/{invoice}', [SuperAdminPlatformInvoiceController::class, 'show'])->name('invoices.show');
        Route::get('/invoices/{invoice}/pdf', [SuperAdminPlatformInvoiceController::class, 'pdf'])
            ->middleware('throttle:heavy-io')
            ->name('invoices.pdf');
        Route::post('/invoices/{invoice}/send-email', [SuperAdminPlatformInvoiceController::class, 'sendEmail'])->name('invoices.send-email');
        Route::post('/invoices/{invoice}/send-reminder', [SuperAdminPlatformInvoiceController::class, 'sendReminder'])->name('invoices.send-reminder');
        Route::post('/invoices/{invoice}/mark-paid', [SuperAdminPlatformInvoiceController::class, 'markPaid'])->name('invoices.mark-paid');
        Route::post('/invoices/{invoice}/approve-bank', [SuperAdminPlatformInvoiceController::class, 'approveBank'])->name('invoices.approve-bank');
        Route::post('/invoices/{invoice}/reject-bank', [SuperAdminPlatformInvoiceController::class, 'rejectBank'])->name('invoices.reject-bank');
        Route::get('/invoices/{invoice}/receipt', [SuperAdminPlatformInvoiceController::class, 'receipt'])->name('invoices.receipt');
        Route::post('/invoices/{invoice}/void', [SuperAdminPlatformInvoiceController::class, 'void'])->name('invoices.void');

        // Phase 17 — Hybrid Plan Change Requests & Billing Automation
        Route::get('/plan-change-requests', [SuperAdminPlanChangeRequestController::class, 'index'])->name('plan-change-requests.index');
        Route::post('/plan-change-requests/{planChangeRequest}/approve', [SuperAdminPlanChangeRequestController::class, 'approve'])->name('plan-change-requests.approve');
        Route::post('/plan-change-requests/{planChangeRequest}/reject', [SuperAdminPlanChangeRequestController::class, 'reject'])->name('plan-change-requests.reject');
        Route::get('/billing/automation-settings', [SuperAdminPlatformInvoiceController::class, 'automationSettings'])->name('billing.automation-settings.show');
        Route::put('/billing/automation-settings', [SuperAdminPlatformInvoiceController::class, 'updateAutomationSettings'])->name('billing.automation-settings.update');
        Route::post('/billing/run-reminders', [SuperAdminPlatformInvoiceController::class, 'runReminders'])->name('billing.run-reminders');

        // Phase 11 — Payment Gateways Control Center
        Route::get('/payment-gateways', [SuperAdminPaymentGatewayController::class, 'index'])->name('payment-gateways.index');
        Route::put('/payment-gateways/{code}', [SuperAdminPaymentGatewayController::class, 'update'])->name('payment-gateways.update');

        // Phase 11 — Mail Integration (Resend / SMTP) & Delivery Logs
        Route::get('/integrations/mail', [SuperAdminMailIntegrationController::class, 'show'])->name('integrations.mail.show');
        Route::put('/integrations/mail', [SuperAdminMailIntegrationController::class, 'update'])->name('integrations.mail.update');
        Route::post('/integrations/mail/test', [SuperAdminMailIntegrationController::class, 'test'])->name('integrations.mail.test');
        Route::get('/integrations/mail/logs', [SuperAdminMailIntegrationController::class, 'logs'])->name('integrations.mail.logs');

        // Phase 11 — Contact Leads, Quote Requests & Website Form Config
        Route::get('/leads', [SuperAdminContactLeadController::class, 'index'])->name('leads.index');
        Route::patch('/leads/{lead}', [SuperAdminContactLeadController::class, 'update'])->name('leads.update');
        Route::post('/leads/{lead}/reply', [SuperAdminContactLeadController::class, 'reply'])->name('leads.reply');
        Route::post('/leads/{lead}/convert-to-invoice', [SuperAdminContactLeadController::class, 'convertToInvoice'])->name('leads.convert');
        Route::get('/contact-form-config', [SuperAdminContactLeadController::class, 'showFormConfig'])->name('contact-form-config.show');
        Route::put('/contact-form-config', [SuperAdminContactLeadController::class, 'updateFormConfig'])->name('contact-form-config.update');

        // Phase 11 — Super Admin Notifications Bell
        Route::get('/notifications', [SuperAdminNotificationController::class, 'index'])->name('notifications.index');
        Route::post('/notifications/read-all', [SuperAdminNotificationController::class, 'markAllRead'])->name('notifications.read-all');
        Route::post('/notifications/{notification}/read', [SuperAdminNotificationController::class, 'markRead'])->name('notifications.read');

        // Phase 13 — Super Admin Profile, Avatar & Active Sessions
        Route::get('/profile', [SuperAdminProfileController::class, 'show'])->name('profile.show');
        Route::put('/profile', [SuperAdminProfileController::class, 'update'])->name('profile.update');
        Route::post('/profile/avatar', [SuperAdminProfileController::class, 'uploadAvatar'])
            ->middleware('throttle:heavy-io')
            ->name('profile.avatar.upload');
        Route::put('/profile/password', [SuperAdminProfileController::class, 'updatePassword'])->name('profile.password');
        Route::get('/profile/sessions', [SuperAdminProfileController::class, 'sessions'])->name('profile.sessions.index');
        Route::delete('/profile/sessions/{tokenId}', [SuperAdminProfileController::class, 'revokeSession'])->name('profile.sessions.revoke');
        Route::post('/profile/sessions/revoke-others', [SuperAdminProfileController::class, 'revokeOtherSessions'])->name('profile.sessions.revoke-others');
    });
});

// Signed Temporary Download Route for Super Admin Avatars (HMAC-signed + nosniff)
Route::get('/super-admin/profile/avatar/{admin}', [SuperAdminProfileController::class, 'showAvatar'])
    ->middleware('signed')
    ->name('api.v1.super_admin.profile.avatar.show');
