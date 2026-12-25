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
use App\Http\Controllers\Api\V1\Tenant\BootstrapController as TenantBootstrapController;
use App\Http\Controllers\Api\V1\Tenant\BranchController as TenantBranchController;
use App\Http\Controllers\Api\V1\Tenant\ChatController as TenantChatController;
use App\Http\Controllers\Api\V1\Tenant\ChatterController as TenantChatterController;
use App\Http\Controllers\Api\V1\Tenant\FileController as TenantFileController;
use App\Http\Controllers\Api\V1\Tenant\NotificationController as TenantNotificationController;
use App\Http\Controllers\Api\V1\Tenant\RoleController as TenantRoleController;
use App\Http\Controllers\Api\V1\Tenant\SettingsController as TenantSettingsController;
use App\Http\Controllers\Api\V1\Tenant\SupportTicketController as TenantSupportTicketController;
use App\Http\Controllers\Api\V1\Tenant\UserController as TenantUserController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Broadcast;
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
                // Broadcasting Auth (isolated to `tenant` guard + TenantContext)
                Route::post('/broadcasting/auth', static function (Request $request) {
                    $request->setUserResolver(static fn () => $request->user('tenant'));

                    return Broadcast::auth($request);
                })->name('broadcasting.auth');

                // Tenant Hub Bootstrap
                Route::get('/bootstrap', TenantBootstrapController::class)->name('bootstrap');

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
                    ->middleware('tenant.permission:files.upload')
                    ->name('files.store');
                Route::get('/files/{file}/signed-url', [TenantFileController::class, 'signedUrl'])
                    ->name('files.signed-url');
                Route::delete('/files/{file}', [TenantFileController::class, 'destroy'])
                    ->middleware('tenant.permission:files.delete')
                    ->name('files.destroy');

                // Internal Real-Time Chat (Feature-gated + Permission-gated + RLS-isolated)
                Route::prefix('chat')
                    ->name('chat.')
                    ->middleware(['tenant.feature:internal_chat', 'tenant.permission:chat.access'])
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

                // Tenant Support Tickets (Phase 3)
                Route::get('/tickets', [TenantSupportTicketController::class, 'index'])->name('tickets.index');
                Route::post('/tickets', [TenantSupportTicketController::class, 'store'])->name('tickets.store');
                Route::get('/tickets/{ticketId}', [TenantSupportTicketController::class, 'show'])->name('tickets.show');
                Route::post('/tickets/{ticketId}/replies', [TenantSupportTicketController::class, 'reply'])->name('tickets.reply');
            });
        });

    // Signed Private File Download Route (exact route name `api.v1.tenant.files.download`)
    Route::get('/tenant/files/{file}/download', [TenantFileController::class, 'download'])
        ->middleware(['tenant.resolve', 'tenant.guard', 'signed'])
        ->name('api.v1.tenant.files.download');
});
