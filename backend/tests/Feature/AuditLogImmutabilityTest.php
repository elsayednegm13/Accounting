<?php

use App\Core\Audit\AuditLogger;
use App\Core\Tenancy\TenantContext;
use App\Models\AuditLog;
use App\Models\Tenant;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

it('prevents UPDATE and DELETE on audit_logs at the postgresql trigger level and enforces rls', function (): void {
    $context = app(TenantContext::class);
    $logger = app(AuditLogger::class);

    $tenantA = Tenant::query()->create([
        'name' => 'Audit A',
        'slug' => 'audit-a',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $tenantB = Tenant::query()->create([
        'name' => 'Audit B',
        'slug' => 'audit-b',
        'status' => Tenant::STATUS_ACTIVE,
    ]);

    $context->setTenant($tenantA);

    $log = $logger->record(
        event: 'tenant.test.created',
        newValues: ['amount' => '100.0000'],
        tenantId: $tenantA->id,
    );

    expect($log)->toBeInstanceOf(AuditLog::class)
        ->and(DB::connection('pgsql')->select('SELECT id FROM audit_logs'))->toHaveCount(1);

    // UPDATE via application role must fail from PostgreSQL trigger
    expect(static function () use ($log): void {
        DB::connection('pgsql')->update(
            "UPDATE audit_logs SET event = 'tampered' WHERE id = ?",
            [$log->id]
        );
    })->toThrow(QueryException::class, 'audit_logs is immutable');

    // DELETE via application role must fail from PostgreSQL trigger
    expect(static function () use ($log): void {
        DB::connection('pgsql')->delete(
            'DELETE FROM audit_logs WHERE id = ?',
            [$log->id]
        );
    })->toThrow(QueryException::class, 'audit_logs is immutable');

    // Even migrator/owner role cannot UPDATE or DELETE rows due to trigger
    expect(static function () use ($log): void {
        DB::connection('pgsql_migrator')->update(
            "UPDATE audit_logs SET event = 'tampered_by_owner' WHERE id = ?",
            [$log->id]
        );
    })->toThrow(QueryException::class, 'audit_logs is immutable');

    expect(static function () use ($log): void {
        DB::connection('pgsql_migrator')->delete(
            'DELETE FROM audit_logs WHERE id = ?',
            [$log->id]
        );
    })->toThrow(QueryException::class, 'audit_logs is immutable');

    // Cross-tenant RLS isolation on audit_logs
    $context->setTenant($tenantB);
    expect(DB::connection('pgsql')->select('SELECT id FROM audit_logs'))->toHaveCount(0);

    // Fail-closed when context is cleared
    $context->clear();
    expect(DB::connection('pgsql')->select('SELECT id FROM audit_logs'))->toHaveCount(0);
});
