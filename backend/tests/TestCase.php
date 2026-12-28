<?php

namespace Tests;

use App\Core\Tenancy\TenantContext;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

abstract class TestCase extends BaseTestCase
{
    private static bool $databaseMigrated = false;

    protected function setUp(): void
    {
        parent::setUp();

        if (! self::$databaseMigrated) {
            Artisan::call('migrate:fresh', [
                '--database' => 'pgsql_migrator',
                '--force' => true,
            ]);

            self::$databaseMigrated = true;
        }

        $this->resetTestState();
    }

    protected function tearDown(): void
    {
        try {
            $this->app->make(TenantContext::class)->clear();
        } catch (\Throwable) {
            // Ignore cleanup issues if connection already closed.
        }

        parent::tearDown();
    }

    protected function resetTestState(): void
    {
        $this->app->make(TenantContext::class)->clear();

        DB::connection('pgsql_migrator')->statement(
            'TRUNCATE TABLE plan_change_requests, user_branches, pos_cash_movements, purchase_return_lines, purchase_returns, purchase_bill_lines, purchase_bills, purchase_order_lines, purchase_orders, cost_centers, stocktake_lines, stocktakes, stock_transfer_lines, stock_transfers, item_batches, branch_item_stocks, item_bundle_components, super_admin_notifications, contact_leads, email_delivery_logs, platform_mail_configs, tenant_handoff_tokens, checkout_sessions, payment_gateways, platform_invoices, platform_subscriptions, excel_import_jobs, print_templates, pos_kitchen_tickets, pos_order_payments, pos_order_lines, pos_orders, pos_tables, pos_dining_areas, pos_sessions, pos_registers, payments, expense_lines, expenses, invoice_lines, invoices, quote_lines, quotes, contacts, inventory_movements, item_modifier_group_item, item_modifiers, item_modifier_groups, items, item_categories, journal_entry_lines, journal_entries, company_partners, treasury_accounts, tax_rates, accounts, accounting_periods, fiscal_years, tenant_notifications, chatter_entries, chat_message_reactions, chat_messages, chat_channel_members, chat_channels, tenant_files, tenant_role_user, tenant_roles, branches, support_ticket_messages, support_tickets, email_campaigns, platform_settings, personal_access_tokens, password_reset_tokens, sessions, audit_logs, users, tenants, plans, super_admins, jobs, job_batches, failed_jobs RESTART IDENTITY CASCADE'
        );

        DB::connection('pgsql_migrator')->statement(
            'ALTER SEQUENCE support_ticket_number_seq RESTART WITH 1'
        );
        DB::connection('pgsql_migrator')->statement(
            'ALTER SEQUENCE platform_invoice_number_seq RESTART WITH 1'
        );
        DB::connection('pgsql_migrator')->statement(
            'ALTER SEQUENCE contact_lead_number_seq RESTART WITH 1'
        );
        DB::connection('pgsql_migrator')->statement(
            'ALTER SEQUENCE plan_change_request_number_seq RESTART WITH 1'
        );

        if (Storage::disk('local_private')->exists('tenants')) {
            Storage::disk('local_private')->deleteDirectory('tenants');
        }
        if (Storage::disk('local_private')->exists('platform')) {
            Storage::disk('local_private')->deleteDirectory('platform');
        }
        if (Storage::disk('public')->exists('cms-media')) {
            Storage::disk('public')->deleteDirectory('cms-media');
        }

        Cache::flush();
    }
}
