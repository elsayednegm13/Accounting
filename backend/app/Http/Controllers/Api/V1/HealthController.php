<?php

namespace App\Http\Controllers\Api\V1;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

class HealthController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return $this->ready();
    }

    /**
     * Ultra-lightweight Docker liveness probe (zero external I/O).
     */
    public function live(): JsonResponse
    {
        return ApiResponse::success([
            'status' => 'alive',
            'timestamp' => now()->toIso8601String(),
        ], 'Service is alive.');
    }

    /**
     * Full production readiness probe verifying PostgreSQL (accounting_app NOBYPASSRLS),
     * Redis, Gotenberg 8, and private local_private storage writability.
     */
    public function ready(): JsonResponse
    {
        $postgres = $this->checkPostgres();
        $redis = $this->checkRedis();
        $gotenberg = $this->checkGotenberg();
        $storage = $this->checkStorage();

        $allHealthy = $postgres['ok'] && $redis['ok'] && $gotenberg['ok'] && $storage['ok'];

        $payload = [
            'status' => $allHealthy ? 'healthy' : 'degraded',
            'timestamp' => now()->toIso8601String(),
            'services' => [
                'postgres' => $postgres,
                'redis' => $redis,
                'gotenberg' => $gotenberg,
                'storage' => $storage,
            ],
        ];

        if (! $allHealthy) {
            return ApiResponse::error('One or more core services are unhealthy.', 503, data: $payload);
        }

        return ApiResponse::success($payload, 'All core services are healthy.');
    }

    /**
     * @return array<string, mixed>
     */
    private function checkPostgres(): array
    {
        try {
            $row = DB::connection('pgsql')->selectOne(
                'SELECT current_user AS db_user, current_database() AS db_name, (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypass_rls'
            );

            $dbUser = (string) ($row->db_user ?? '');
            $bypassRls = (bool) ($row->bypass_rls ?? true);
            $expectedRole = $dbUser === 'accounting_app' && $bypassRls === false;

            return [
                'ok' => $expectedRole,
                'user' => $dbUser,
                'database' => (string) ($row->db_name ?? ''),
                'bypass_rls' => $bypassRls,
                'error' => $expectedRole ? null : 'Unexpected database role or BYPASSRLS is enabled.',
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'error' => $this->safeErrorMessage($e, 'PostgreSQL health check failed.'),
            ];
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function checkRedis(): array
    {
        try {
            $pong = Redis::connection()->ping();
            $ok = $pong === true || strtoupper((string) $pong) === 'PONG' || strtoupper((string) $pong) === '+PONG';

            return [
                'ok' => $ok,
                'client' => (string) config('database.redis.client'),
                'error' => $ok ? null : 'Unexpected Redis ping response.',
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'error' => $this->safeErrorMessage($e, 'Redis health check failed.'),
            ];
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function checkGotenberg(): array
    {
        $url = rtrim((string) config('services.gotenberg.url', 'http://127.0.0.1:3005'), '/').'/health';
        $timeout = min(3, max(1, (int) config('services.gotenberg.health_timeout', 3)));

        try {
            $response = Http::timeout($timeout)->acceptJson()->get($url);
            $ok = $response->successful();

            return [
                'ok' => $ok,
                'http_status' => $response->status(),
                'status' => $response->json('status'),
                'error' => $ok ? null : 'Gotenberg health check returned non-2xx status.',
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'error' => $this->safeErrorMessage($e, 'Gotenberg health check failed.'),
            ];
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function checkStorage(): array
    {
        try {
            $disk = Storage::disk('local_private');
            $probe = '.healthcheck-'.Str::uuid()->toString();
            $written = $disk->put($probe, 'ok');
            $deleted = $written ? $disk->delete($probe) : false;
            $ok = $written && $deleted;

            return [
                'ok' => $ok,
                'disk' => 'local_private',
                'error' => $ok ? null : 'Unable to write/delete probe file on local_private disk.',
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'disk' => 'local_private',
                'error' => $this->safeErrorMessage($e, 'Private storage health check failed.'),
            ];
        }
    }

    private function safeErrorMessage(Throwable $e, string $fallback): string
    {
        return (app()->isLocal() || (bool) config('app.debug', false)) ? $e->getMessage() : $fallback;
    }
}
