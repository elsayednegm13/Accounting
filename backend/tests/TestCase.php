<?php

namespace Tests;

use App\Core\Tenancy\TenantContext;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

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
            'TRUNCATE TABLE support_ticket_messages, support_tickets, email_campaigns, platform_settings, personal_access_tokens, password_reset_tokens, sessions, audit_logs, users, tenants, plans, super_admins, jobs, job_batches, failed_jobs RESTART IDENTITY CASCADE'
        );

        DB::connection('pgsql_migrator')->statement(
            'ALTER SEQUENCE support_ticket_number_seq RESTART WITH 1'
        );

        Cache::flush();
    }
}
