<?php

use App\Http\Controllers\Api\V1\Tenant\AuthController as TenantAuthController;
use App\Http\Controllers\Api\V1\Tenant\BillingInvoiceController as TenantBillingInvoiceController;
use App\Http\Controllers\Api\V1\Tenant\BootstrapController as TenantBootstrapController;
use App\Http\Controllers\Api\V1\Tenant\BranchController as TenantBranchController;
use App\Http\Controllers\Api\V1\Tenant\BroadcastingAuthController as TenantBroadcastingAuthController;
use App\Http\Controllers\Api\V1\Tenant\ChatController as TenantChatController;
use App\Http\Controllers\Api\V1\Tenant\ChatterController as TenantChatterController;
use App\Http\Controllers\Api\V1\Tenant\FileController as TenantFileController;
use App\Http\Controllers\Api\V1\Tenant\NotificationController as TenantNotificationController;
use App\Http\Controllers\Api\V1\Tenant\ProfileController as TenantProfileController;
use App\Http\Controllers\Api\V1\Tenant\RoleController as TenantRoleController;
use App\Http\Controllers\Api\V1\Tenant\SettingsController as TenantSettingsController;
use App\Http\Controllers\Api\V1\Tenant\SupportTicketController as TenantSupportTicketController;
use App\Http\Controllers\Api\V1\Tenant\UserController as TenantUserController;
use Illuminate\Support\Facades\Route;

// Tenant Auth Endpoints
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

// Authenticated Tenant Core Hub Endpoints
Route::middleware('tenant.guard')->group(function (): void {
    // Broadcasting Auth (isolated to `tenant` guard + TenantContext)
    Route::post('/broadcasting/auth', TenantBroadcastingAuthController::class)->name('broadcasting.auth');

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

    // Odoo-Style Document Chatter (RBAC & branch-scope checked inside controller)
    Route::get('/chatter/{entityType}/{entityId}', [TenantChatterController::class, 'index'])->name('chatter.index');
    Route::post('/chatter/{entityType}/{entityId}', [TenantChatterController::class, 'store'])->name('chatter.store');

    // Notifications
    Route::get('/notifications', [TenantNotificationController::class, 'index'])->name('notifications.index');
    Route::post('/notifications/read-all', [TenantNotificationController::class, 'markAllRead'])->name('notifications.read-all');
    Route::post('/notifications/{notification}/read', [TenantNotificationController::class, 'markRead'])->name('notifications.read');

    // Tenant Support Tickets
    Route::get('/tickets', [TenantSupportTicketController::class, 'index'])->name('tickets.index');
    Route::post('/tickets', [TenantSupportTicketController::class, 'store'])->name('tickets.store');
    Route::get('/tickets/{ticketId}', [TenantSupportTicketController::class, 'show'])->name('tickets.show');
    Route::post('/tickets/{ticketId}/replies', [TenantSupportTicketController::class, 'reply'])->name('tickets.reply');

    // Tenant Platform Subscription Invoices & Hybrid Plan Change / Direct Pay (Phase 11, 17, 19)
    // Read endpoints require `company.settings.view`; mutations & payments strictly require `company.settings.manage`.
    Route::middleware('tenant.permission:company.settings.view')->group(function (): void {
        Route::get('/billing/invoices', [TenantBillingInvoiceController::class, 'index'])->name('billing.invoices.index');
        Route::get('/billing/invoices/{invoice}', [TenantBillingInvoiceController::class, 'show'])->name('billing.invoices.show');
        Route::get('/billing/invoices/{invoice}/pdf', [TenantBillingInvoiceController::class, 'pdf'])
            ->middleware('throttle:heavy-io')
            ->name('billing.invoices.pdf');
        Route::get('/billing/overview', [TenantBillingInvoiceController::class, 'overview'])->name('billing.overview');
    });

    Route::middleware('tenant.permission:company.settings.manage')->group(function (): void {
        Route::post('/billing/plan-change-requests', [TenantBillingInvoiceController::class, 'storePlanChangeRequest'])
            ->name('billing.plan-change-requests.store');
        Route::post('/billing/plan-change-requests/{planChangeRequest}/cancel', [TenantBillingInvoiceController::class, 'cancelPlanChangeRequest'])
            ->name('billing.plan-change-requests.cancel');
        Route::post('/billing/invoices/{invoice}/pay', [TenantBillingInvoiceController::class, 'pay'])
            ->middleware('throttle:heavy-io')
            ->name('billing.invoices.pay');
        Route::post('/billing/invoices/{invoice}/bank-receipt', [TenantBillingInvoiceController::class, 'uploadBankReceipt'])
            ->middleware('throttle:heavy-io')
            ->name('billing.invoices.bank-receipt');
    });
});
