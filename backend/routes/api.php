<?php

use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\Internal\CaddyTlsAskController;
use App\Http\Controllers\Api\V1\PublicSite\CheckoutController as PublicCheckoutController;
use App\Http\Controllers\Api\V1\PublicSite\ContactController as PublicContactController;
use App\Http\Controllers\Api\V1\PublicSite\SiteController as PublicSiteController;
use App\Http\Controllers\Api\V1\SuperAdmin\AuthController as SuperAdminAuthController;
use App\Http\Controllers\Api\V1\SuperAdmin\CmsController as SuperAdminCmsController;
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
use App\Http\Controllers\Api\V1\Tenant\Accounting\AccountController as TenantAccountController;
use App\Http\Controllers\Api\V1\Tenant\Accounting\AccountingOverviewController as TenantAccountingOverviewController;
use App\Http\Controllers\Api\V1\Tenant\Accounting\AccountingPeriodController as TenantAccountingPeriodController;
use App\Http\Controllers\Api\V1\Tenant\Accounting\CostCenterController as TenantCostCenterController;
use App\Http\Controllers\Api\V1\Tenant\Accounting\JournalEntryController as TenantJournalEntryController;
use App\Http\Controllers\Api\V1\Tenant\Accounting\PartnerController as TenantPartnerController;
use App\Http\Controllers\Api\V1\Tenant\Accounting\TaxRateController as TenantTaxRateController;
use App\Http\Controllers\Api\V1\Tenant\Accounting\TreasuryController as TenantTreasuryController;
use App\Http\Controllers\Api\V1\Tenant\AuthController as TenantAuthController;
use App\Http\Controllers\Api\V1\Tenant\BillingInvoiceController as TenantBillingInvoiceController;
use App\Http\Controllers\Api\V1\Tenant\BootstrapController as TenantBootstrapController;
use App\Http\Controllers\Api\V1\Tenant\BranchController as TenantBranchController;
use App\Http\Controllers\Api\V1\Tenant\ChatController as TenantChatController;
use App\Http\Controllers\Api\V1\Tenant\ChatterController as TenantChatterController;
use App\Http\Controllers\Api\V1\Tenant\Excel\ExcelController as TenantExcelController;
use App\Http\Controllers\Api\V1\Tenant\FileController as TenantFileController;
use App\Http\Controllers\Api\V1\Tenant\Inventory\BarcodeLabelController as TenantBarcodeLabelController;
use App\Http\Controllers\Api\V1\Tenant\Inventory\InventoryOverviewController as TenantInventoryOverviewController;
use App\Http\Controllers\Api\V1\Tenant\Inventory\StocktakeController as TenantStocktakeController;
use App\Http\Controllers\Api\V1\Tenant\Inventory\StockTransferController as TenantStockTransferController;
use App\Http\Controllers\Api\V1\Tenant\NotificationController as TenantNotificationController;
use App\Http\Controllers\Api\V1\Tenant\Operations\ContactController as TenantContactController;
use App\Http\Controllers\Api\V1\Tenant\Operations\ExpenseController as TenantExpenseController;
use App\Http\Controllers\Api\V1\Tenant\Operations\InvoiceController as TenantInvoiceController;
use App\Http\Controllers\Api\V1\Tenant\Operations\ItemCategoryController as TenantItemCategoryController;
use App\Http\Controllers\Api\V1\Tenant\Operations\ItemController as TenantItemController;
use App\Http\Controllers\Api\V1\Tenant\Operations\ModifierGroupController as TenantModifierGroupController;
use App\Http\Controllers\Api\V1\Tenant\Operations\PaymentController as TenantPaymentController;
use App\Http\Controllers\Api\V1\Tenant\Operations\QuoteController as TenantQuoteController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosCashMovementController as TenantPosCashMovementController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosDashboardController as TenantPosDashboardController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosDiningController as TenantPosDiningController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosKdsController as TenantPosKdsController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosOrderController as TenantPosOrderController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosPinController as TenantPosPinController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosRegisterController as TenantPosRegisterController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosSessionController as TenantPosSessionController;
use App\Http\Controllers\Api\V1\Tenant\Pos\PosSyncController as TenantPosSyncController;
use App\Http\Controllers\Api\V1\Tenant\Print\DocumentPrintController as TenantDocumentPrintController;
use App\Http\Controllers\Api\V1\Tenant\Print\PrintTemplateController as TenantPrintTemplateController;
use App\Http\Controllers\Api\V1\Tenant\ProfileController as TenantProfileController;
use App\Http\Controllers\Api\V1\Tenant\Purchasing\PurchaseBillController as TenantPurchaseBillController;
use App\Http\Controllers\Api\V1\Tenant\Purchasing\PurchaseOrderController as TenantPurchaseOrderController;
use App\Http\Controllers\Api\V1\Tenant\Purchasing\PurchaseReturnController as TenantPurchaseReturnController;
use App\Http\Controllers\Api\V1\Tenant\Reports\FinancialReportController as TenantFinancialReportController;
use App\Http\Controllers\Api\V1\Tenant\RoleController as TenantRoleController;
use App\Http\Controllers\Api\V1\Tenant\SettingsController as TenantSettingsController;
use App\Http\Controllers\Api\V1\Tenant\SupportTicketController as TenantSupportTicketController;
use App\Http\Controllers\Api\V1\Tenant\UserController as TenantUserController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    // Central System Health & Readiness Endpoints
    Route::get('/health', HealthController::class)->name('api.v1.health');
    Route::get('/health/live', [HealthController::class, 'live'])->name('api.v1.health.live');
    Route::get('/health/ready', [HealthController::class, 'ready'])->name('api.v1.health.ready');

    // Internal Infrastructure Hook for Caddy On-Demand TLS (not exposed externally by Caddy)
    Route::get('/internal/caddy/ask', CaddyTlsAskController::class)->name('api.v1.internal.caddy.ask');

    // Public Marketing Website, CMS, Self-Serve Checkout & Onboarding Endpoints
    Route::prefix('public')->name('public.')->group(function (): void {
        Route::get('/site', [PublicSiteController::class, 'show'])->name('site');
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
            ->name('payments.webhook');

        Route::prefix('onboarding')->name('onboarding.')->group(function (): void {
            Route::get('/check-slug', [PublicCheckoutController::class, 'checkSlug'])->name('check-slug');
            Route::post('/complete', [PublicCheckoutController::class, 'completeOnboarding'])
                ->middleware('throttle:public-checkout')
                ->name('complete');
        });
    });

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

    // Tenant Portal Endpoints (Strict Tenant Resolution + PostgreSQL RLS + `tenant` Guard)
    Route::prefix('tenant')
        ->name('tenant.')
        ->middleware('tenant.resolve')
        ->group(function (): void {
            Route::prefix('auth')->name('auth.')->group(function (): void {
                Route::post('/login', [TenantAuthController::class, 'login'])
                    ->middleware('throttle:auth-login')
                    ->name('login');

                Route::post('/handoff-exchange', [TenantAuthController::class, 'handoffExchange'])
                    ->middleware('throttle:auth-login')
                    ->name('handoff-exchange');

                Route::post('/forgot-password', [TenantAuthController::class, 'forgotPassword'])
                    ->middleware('throttle:auth-password-reset')
                    ->name('password.email');

                Route::post('/reset-password', [TenantAuthController::class, 'resetPassword'])
                    ->middleware('throttle:auth-password-reset')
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
                // Broadcasting Auth (isolated to `tenant` guard + TenantContext)
                Route::post('/broadcasting/auth', static function (Request $request) {
                    $request->setUserResolver(static fn () => $request->user('tenant'));

                    return Broadcast::auth($request);
                })->name('broadcasting.auth');

                // Tenant Hub Bootstrap
                Route::get('/bootstrap', TenantBootstrapController::class)->name('bootstrap');

                // Phase 13 — Tenant User Profile, Avatar & Active Sessions
                Route::get('/profile', [TenantProfileController::class, 'show'])->name('profile.show');
                Route::put('/profile', [TenantProfileController::class, 'update'])->name('profile.update');
                Route::post('/profile/avatar', [TenantProfileController::class, 'uploadAvatar'])
                    ->middleware('throttle:heavy-io')
                    ->name('profile.avatar.upload');
                Route::put('/profile/password', [TenantProfileController::class, 'updatePassword'])->name('profile.password');
                Route::get('/profile/sessions', [TenantProfileController::class, 'sessions'])->name('profile.sessions.index');
                Route::delete('/profile/sessions/{tokenId}', [TenantProfileController::class, 'revokeSession'])->name('profile.sessions.revoke');
                Route::post('/profile/sessions/revoke-others', [TenantProfileController::class, 'revokeOtherSessions'])->name('profile.sessions.revoke-others');

                // Company Settings & Branding
                Route::get('/settings', [TenantSettingsController::class, 'show'])
                    ->middleware('tenant.permission:company.settings.view')
                    ->name('settings.show');
                Route::put('/settings', [TenantSettingsController::class, 'update'])
                    ->middleware('tenant.permission:company.settings.manage')
                    ->name('settings.update');

                // Branches
                Route::get('/branches', [TenantBranchController::class, 'index'])
                    ->middleware('tenant.permission:branches.view')
                    ->name('branches.index');
                Route::get('/branches/{branch}', [TenantBranchController::class, 'show'])
                    ->middleware('tenant.permission:branches.view')
                    ->name('branches.show');
                Route::post('/branches', [TenantBranchController::class, 'store'])
                    ->middleware('tenant.permission:branches.manage')
                    ->name('branches.store');
                Route::put('/branches/{branch}', [TenantBranchController::class, 'update'])
                    ->middleware('tenant.permission:branches.manage')
                    ->name('branches.update');
                Route::delete('/branches/{branch}', [TenantBranchController::class, 'destroy'])
                    ->middleware('tenant.permission:branches.manage')
                    ->name('branches.destroy');

                // Permissions & Roles (RBAC)
                Route::get('/permissions', [TenantRoleController::class, 'permissions'])
                    ->middleware('tenant.permission:roles.view')
                    ->name('permissions.index');
                Route::get('/roles', [TenantRoleController::class, 'index'])
                    ->middleware('tenant.permission:roles.view')
                    ->name('roles.index');
                Route::post('/roles', [TenantRoleController::class, 'store'])
                    ->middleware('tenant.permission:roles.manage')
                    ->name('roles.store');
                Route::put('/roles/{role}', [TenantRoleController::class, 'update'])
                    ->middleware('tenant.permission:roles.manage')
                    ->name('roles.update');
                Route::delete('/roles/{role}', [TenantRoleController::class, 'destroy'])
                    ->middleware('tenant.permission:roles.manage')
                    ->name('roles.destroy');

                // Team Users
                Route::get('/users', [TenantUserController::class, 'index'])
                    ->middleware('tenant.permission:users.view')
                    ->name('users.index');
                Route::post('/users', [TenantUserController::class, 'store'])
                    ->middleware('tenant.permission:users.manage')
                    ->name('users.store');
                Route::put('/users/{user}', [TenantUserController::class, 'update'])
                    ->middleware('tenant.permission:users.manage')
                    ->name('users.update');
                Route::delete('/users/{user}', [TenantUserController::class, 'destroy'])
                    ->middleware('tenant.permission:users.manage')
                    ->name('users.destroy');

                // Private Tenant Files (upload, signed URL generation, delete)
                Route::post('/files', [TenantFileController::class, 'store'])
                    ->middleware(['tenant.permission:files.upload', 'throttle:heavy-io'])
                    ->name('files.store');
                Route::get('/files/{file}/signed-url', [TenantFileController::class, 'signedUrl'])
                    ->name('files.signed-url');
                Route::delete('/files/{file}', [TenantFileController::class, 'destroy'])
                    ->middleware('tenant.permission:files.delete')
                    ->name('files.destroy');

                // Internal Real-Time Chat (Feature-gated + Permission-gated + RLS-isolated)
                Route::prefix('chat')
                    ->name('chat.')
                    ->middleware(['tenant.feature:internal_chat|chat', 'tenant.permission:chat.access'])
                    ->group(function (): void {
                        Route::get('/channels', [TenantChatController::class, 'channels'])->name('channels.index');
                        Route::post('/channels', [TenantChatController::class, 'storeChannel'])->name('channels.store');
                        Route::get('/channels/{channel}/messages', [TenantChatController::class, 'messages'])->name('messages.index');
                        Route::post('/channels/{channel}/messages', [TenantChatController::class, 'storeMessage'])->name('messages.store');
                        Route::post('/channels/{channel}/read', [TenantChatController::class, 'markRead'])->name('channels.read');
                        Route::post('/messages/{message}/reactions', [TenantChatController::class, 'toggleReaction'])->name('messages.reactions');
                    });

                // Odoo-Style Document Chatter
                Route::get('/chatter/{entityType}/{entityId}', [TenantChatterController::class, 'index'])->name('chatter.index');
                Route::post('/chatter/{entityType}/{entityId}', [TenantChatterController::class, 'store'])->name('chatter.store');

                // Notifications
                Route::get('/notifications', [TenantNotificationController::class, 'index'])->name('notifications.index');
                Route::post('/notifications/read-all', [TenantNotificationController::class, 'markAllRead'])->name('notifications.read-all');
                Route::post('/notifications/{notification}/read', [TenantNotificationController::class, 'markRead'])->name('notifications.read');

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

                // Dual POS Engine: Retail + F&B + Offline Sync + KDS (Phase 7 & 16)
                Route::prefix('pos')
                    ->name('pos.')
                    ->middleware('tenant.feature:pos_retail|pos_fnb')
                    ->group(function (): void {
                        // POS-Only Focused Dashboard Summary (Branch-scoped)
                        Route::get('/dashboard-summary', [TenantPosDashboardController::class, 'summary'])
                            ->middleware('tenant.permission:pos.access')
                            ->name('dashboard-summary');

                        // Registers CRUD (quota-checked)
                        Route::get('/registers', [TenantPosRegisterController::class, 'index'])
                            ->middleware('tenant.permission:pos.access')
                            ->name('registers.index');
                        Route::post('/registers', [TenantPosRegisterController::class, 'store'])
                            ->middleware('tenant.permission:pos.registers.manage')
                            ->name('registers.store');
                        Route::get('/registers/{register}', [TenantPosRegisterController::class, 'show'])
                            ->middleware('tenant.permission:pos.access')
                            ->name('registers.show');
                        Route::put('/registers/{register}', [TenantPosRegisterController::class, 'update'])
                            ->middleware('tenant.permission:pos.registers.manage')
                            ->name('registers.update');
                        Route::delete('/registers/{register}', [TenantPosRegisterController::class, 'destroy'])
                            ->middleware('tenant.permission:pos.registers.manage')
                            ->name('registers.destroy');

                        // Manager PIN Set & Verify
                        Route::post('/pin/set', [TenantPosPinController::class, 'set'])
                            ->middleware('tenant.permission:pos.override')
                            ->name('pin.set');
                        Route::post('/pin/verify', [TenantPosPinController::class, 'verify'])
                            ->middleware(['tenant.permission:pos.access', 'throttle:pos-pin-verify'])
                            ->name('pin.verify');

                        // Offline Bootstrap Snapshot & Batch Sync
                        Route::get('/bootstrap-snapshot', [TenantPosSyncController::class, 'bootstrapSnapshot'])
                            ->middleware('tenant.permission:pos.access')
                            ->name('bootstrap-snapshot');
                        Route::post('/sync/orders', [TenantPosSyncController::class, 'syncOrders'])
                            ->middleware('tenant.permission:pos.access')
                            ->name('sync.orders');

                        // Shift Sessions (Open, X-Report, Z-Report Close)
                        Route::get('/sessions', [TenantPosSessionController::class, 'index'])
                            ->middleware('tenant.permission:pos.access')
                            ->name('sessions.index');
                        Route::post('/sessions/open', [TenantPosSessionController::class, 'open'])
                            ->middleware('tenant.permission:pos.sessions.manage')
                            ->name('sessions.open');
                        Route::get('/sessions/{session}/x-report', [TenantPosSessionController::class, 'xReport'])
                            ->middleware('tenant.permission:pos.sessions.manage')
                            ->name('sessions.x-report');
                        Route::post('/sessions/{session}/close', [TenantPosSessionController::class, 'close'])
                            ->middleware('tenant.permission:pos.sessions.manage')
                            ->name('sessions.close');

                        // POS Shift Cash In / Cash Out Movements (Phase 12B)
                        Route::get('/sessions/{session}/cash-movements', [TenantPosCashMovementController::class, 'index'])
                            ->middleware('tenant.permission:pos.access')
                            ->name('sessions.cash-movements.index');
                        Route::post('/sessions/{session}/cash-movements', [TenantPosCashMovementController::class, 'store'])
                            ->middleware('tenant.permission:pos.cash_movements.manage')
                            ->name('sessions.cash-movements.store');

                        // POS Orders (Create, Hold, Complete Held, Void Held, Manager PIN Refund)
                        Route::get('/orders', [TenantPosOrderController::class, 'index'])
                            ->middleware('tenant.permission:pos.access')
                            ->name('orders.index');
                        Route::post('/orders', [TenantPosOrderController::class, 'store'])
                            ->middleware('tenant.permission:pos.access')
                            ->name('orders.store');
                        Route::post('/orders/{order}/complete-held', [TenantPosOrderController::class, 'completeHeld'])
                            ->middleware('tenant.permission:pos.access')
                            ->name('orders.complete-held');
                        Route::post('/orders/{order}/void', [TenantPosOrderController::class, 'void'])
                            ->middleware('tenant.permission:pos.access')
                            ->name('orders.void');
                        Route::post('/orders/{order}/refund', [TenantPosOrderController::class, 'refund'])
                            ->middleware('tenant.permission:pos.access')
                            ->name('orders.refund');

                        // F&B Dining Areas, Tables & Live KDS (strictly gated by `pos_fnb`)
                        Route::middleware('tenant.feature:pos_fnb')->group(function (): void {
                            Route::get('/dining-areas', [TenantPosDiningController::class, 'indexAreas'])
                                ->middleware('tenant.permission:pos.access')
                                ->name('dining-areas.index');
                            Route::post('/dining-areas', [TenantPosDiningController::class, 'storeArea'])
                                ->middleware('tenant.permission:pos.tables.manage')
                                ->name('dining-areas.store');
                            Route::put('/dining-areas/{diningArea}', [TenantPosDiningController::class, 'updateArea'])
                                ->middleware('tenant.permission:pos.tables.manage')
                                ->name('dining-areas.update');
                            Route::delete('/dining-areas/{diningArea}', [TenantPosDiningController::class, 'destroyArea'])
                                ->middleware('tenant.permission:pos.tables.manage')
                                ->name('dining-areas.destroy');

                            Route::get('/tables', [TenantPosDiningController::class, 'indexTables'])
                                ->middleware('tenant.permission:pos.access')
                                ->name('tables.index');
                            Route::post('/tables', [TenantPosDiningController::class, 'storeTable'])
                                ->middleware('tenant.permission:pos.tables.manage')
                                ->name('tables.store');
                            Route::put('/tables/{table}', [TenantPosDiningController::class, 'updateTable'])
                                ->middleware('tenant.permission:pos.tables.manage')
                                ->name('tables.update');
                            Route::delete('/tables/{table}', [TenantPosDiningController::class, 'destroyTable'])
                                ->middleware('tenant.permission:pos.tables.manage')
                                ->name('tables.destroy');
                            Route::patch('/tables/{table}/status', [TenantPosDiningController::class, 'updateTableStatus'])
                                ->middleware('tenant.permission:pos.access')
                                ->name('tables.status');

                            Route::get('/kds/tickets', [TenantPosKdsController::class, 'index'])
                                ->middleware('tenant.permission:pos.kds.access')
                                ->name('kds.tickets.index');
                            Route::patch('/kds/tickets/{ticket}/status', [TenantPosKdsController::class, 'updateStatus'])
                                ->middleware('tenant.permission:pos.kds.access')
                                ->name('kds.tickets.status');
                        });
                    });

                // Financial & ZATCA VAT Reports (Phase 8)
                Route::prefix('reports')
                    ->name('reports.')
                    ->middleware('tenant.permission:reports.view')
                    ->group(function (): void {
                        Route::get('/income-statement', [TenantFinancialReportController::class, 'incomeStatement'])->name('income-statement');
                        Route::get('/balance-sheet', [TenantFinancialReportController::class, 'balanceSheet'])->name('balance-sheet');
                        Route::get('/cash-flow', [TenantFinancialReportController::class, 'cashFlow'])->name('cash-flow');
                        Route::get('/vat-return', [TenantFinancialReportController::class, 'vatReturn'])->name('vat-return');
                        Route::get('/branches-pos', [TenantFinancialReportController::class, 'branchesPos'])->name('branches-pos');
                    });

                // Drag-and-Drop Print Templates Studio (Phase 8 — Feature-gated + RLS-isolated)
                Route::prefix('print-templates')
                    ->name('print-templates.')
                    ->middleware('tenant.feature:custom_print_templates')
                    ->group(function (): void {
                        Route::get('/', [TenantPrintTemplateController::class, 'index'])
                            ->middleware('tenant.permission:print_templates.view')
                            ->name('index');
                        Route::post('/', [TenantPrintTemplateController::class, 'store'])
                            ->middleware('tenant.permission:print_templates.manage')
                            ->name('store');
                        Route::get('/{printTemplate}', [TenantPrintTemplateController::class, 'show'])
                            ->middleware('tenant.permission:print_templates.view')
                            ->name('show');
                        Route::put('/{printTemplate}', [TenantPrintTemplateController::class, 'update'])
                            ->middleware('tenant.permission:print_templates.manage')
                            ->name('update');
                        Route::delete('/{printTemplate}', [TenantPrintTemplateController::class, 'destroy'])
                            ->middleware('tenant.permission:print_templates.manage')
                            ->name('destroy');
                        Route::post('/{printTemplate}/set-default', [TenantPrintTemplateController::class, 'setDefault'])
                            ->middleware('tenant.permission:print_templates.manage')
                            ->name('set-default');
                        Route::post('/{printTemplate}/duplicate', [TenantPrintTemplateController::class, 'duplicate'])
                            ->middleware('tenant.permission:print_templates.manage')
                            ->name('duplicate');
                    });

                // Document HTML Preview & Live Gotenberg 8 Arabic PDF Engine (Phase 8)
                Route::prefix('print')
                    ->name('print.')
                    ->group(function (): void {
                        Route::get('/invoices/{invoice}/html', [TenantDocumentPrintController::class, 'invoiceHtml'])
                            ->middleware(['tenant.feature:invoicing_suite', 'tenant.permission:operations.invoices.view'])
                            ->name('invoices.html');
                        Route::get('/invoices/{invoice}/pdf', [TenantDocumentPrintController::class, 'invoicePdf'])
                            ->middleware(['tenant.feature:invoicing_suite', 'tenant.permission:operations.invoices.view', 'throttle:heavy-io'])
                            ->name('invoices.pdf');
                        Route::get('/quotes/{quote}/html', [TenantDocumentPrintController::class, 'quoteHtml'])
                            ->middleware(['tenant.feature:invoicing_suite', 'tenant.permission:operations.quotes.view'])
                            ->name('quotes.html');
                        Route::get('/quotes/{quote}/pdf', [TenantDocumentPrintController::class, 'quotePdf'])
                            ->middleware(['tenant.feature:invoicing_suite', 'tenant.permission:operations.quotes.view', 'throttle:heavy-io'])
                            ->name('quotes.pdf');
                        Route::get('/reports/{reportType}/pdf', [TenantDocumentPrintController::class, 'reportPdf'])
                            ->middleware(['tenant.permission:reports.export', 'throttle:heavy-io'])
                            ->name('reports.pdf');
                        Route::get('/purchase-orders/{purchaseOrder}/pdf', [TenantDocumentPrintController::class, 'purchaseOrderPdf'])
                            ->middleware(['tenant.feature:inventory', 'tenant.feature:purchasing_suite', 'tenant.permission:purchasing.view', 'throttle:heavy-io'])
                            ->name('purchase-orders.pdf');
                        Route::get('/purchase-bills/{purchaseBill}/pdf', [TenantDocumentPrintController::class, 'purchaseBillPdf'])
                            ->middleware(['tenant.feature:inventory', 'tenant.feature:purchasing_suite', 'tenant.permission:purchasing.view', 'throttle:heavy-io'])
                            ->name('purchase-bills.pdf');
                    });

                // Smart Excel Import (Dry-Run Validation + Queue) & Styled RTL Export (Phase 8)
                Route::prefix('excel')
                    ->name('excel.')
                    ->middleware('tenant.feature:excel_io')
                    ->group(function (): void {
                        Route::get('/templates/{dataset}', [TenantExcelController::class, 'downloadTemplate'])
                            ->middleware('tenant.permission:excel.import')
                            ->name('templates.download');
                        Route::post('/import/preview', [TenantExcelController::class, 'previewImport'])
                            ->middleware(['tenant.permission:excel.import', 'throttle:heavy-io'])
                            ->name('import.preview');
                        Route::get('/import/jobs', [TenantExcelController::class, 'listImportJobs'])
                            ->middleware('tenant.permission:excel.import')
                            ->name('import.jobs.index');
                        Route::get('/import/jobs/{excelImportJob}', [TenantExcelController::class, 'showImportJob'])
                            ->middleware('tenant.permission:excel.import')
                            ->name('import.jobs.show');
                        Route::post('/import/jobs/{excelImportJob}/commit', [TenantExcelController::class, 'commitImport'])
                            ->middleware(['tenant.permission:excel.import', 'throttle:heavy-io'])
                            ->name('import.jobs.commit');
                        Route::get('/export/{dataset}', [TenantExcelController::class, 'exportDataset'])
                            ->middleware(['tenant.permission:excel.export', 'throttle:heavy-io'])
                            ->name('export');
                    });

                // Tenant Support Tickets (Phase 3)
                Route::get('/tickets', [TenantSupportTicketController::class, 'index'])->name('tickets.index');
                Route::post('/tickets', [TenantSupportTicketController::class, 'store'])->name('tickets.store');
                Route::get('/tickets/{ticketId}', [TenantSupportTicketController::class, 'show'])->name('tickets.show');
                Route::post('/tickets/{ticketId}/replies', [TenantSupportTicketController::class, 'reply'])->name('tickets.reply');

                // Tenant Platform Subscription Invoices & Hybrid Plan Change / Direct Pay (Phase 11 & 17 — strictly scoped to current tenant)
                Route::get('/billing/invoices', [TenantBillingInvoiceController::class, 'index'])->name('billing.invoices.index');
                Route::get('/billing/invoices/{invoice}/pdf', [TenantBillingInvoiceController::class, 'pdf'])
                    ->middleware('throttle:heavy-io')
                    ->name('billing.invoices.pdf');

                Route::middleware('tenant.permission:company.settings.view')->group(function (): void {
                    Route::get('/billing/overview', [TenantBillingInvoiceController::class, 'overview'])->name('billing.overview');
                    Route::post('/billing/plan-change-requests', [TenantBillingInvoiceController::class, 'storePlanChangeRequest'])->name('billing.plan-change-requests.store');
                    Route::post('/billing/plan-change-requests/{planChangeRequest}/cancel', [TenantBillingInvoiceController::class, 'cancelPlanChangeRequest'])->name('billing.plan-change-requests.cancel');
                    Route::get('/billing/invoices/{invoice}', [TenantBillingInvoiceController::class, 'show'])->name('billing.invoices.show');
                    Route::post('/billing/invoices/{invoice}/pay', [TenantBillingInvoiceController::class, 'pay'])
                        ->middleware('throttle:heavy-io')
                        ->name('billing.invoices.pay');
                    Route::post('/billing/invoices/{invoice}/bank-receipt', [TenantBillingInvoiceController::class, 'uploadBankReceipt'])
                        ->middleware('throttle:heavy-io')
                        ->name('billing.invoices.bank-receipt');
                });
            });
        });

    // Signed Private File Download Route (exact route name `api.v1.tenant.files.download`)
    Route::get('/tenant/files/{file}/download', [TenantFileController::class, 'download'])
        ->middleware(['tenant.resolve', 'tenant.guard', 'signed'])
        ->name('api.v1.tenant.files.download');
});
