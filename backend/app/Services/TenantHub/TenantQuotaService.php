<?php

namespace App\Services\TenantHub;

use App\Core\Http\ApiResponse;
use App\Models\Branch;
use App\Models\Plan;
use App\Models\PosRegister;
use App\Models\Tenant;
use App\Models\TenantFile;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;

class TenantQuotaService
{
    /**
     * @return array{
     *   limits: array{max_users: int, max_branches: int, max_registers: int, max_storage_mb: int},
     *   usage: array{users: int, branches: int, storage_bytes: int, storage_mb: string}
     * }
     */
    public function summary(Tenant $tenant): array
    {
        $planQuotas = is_array($tenant->plan?->quotas) ? $tenant->plan->quotas : Plan::DEFAULT_QUOTAS;

        $limits = [
            'max_users' => (int) ($planQuotas['max_users'] ?? Plan::DEFAULT_QUOTAS['max_users']),
            'max_branches' => (int) ($planQuotas['max_branches'] ?? Plan::DEFAULT_QUOTAS['max_branches']),
            'max_registers' => (int) ($planQuotas['max_registers'] ?? Plan::DEFAULT_QUOTAS['max_registers']),
            'max_storage_mb' => (int) ($planQuotas['max_storage_mb'] ?? Plan::DEFAULT_QUOTAS['max_storage_mb']),
        ];

        $usersCount = User::query()->count();
        $branchesCount = Branch::query()->count();
        $registersCount = PosRegister::query()->count();
        $storageBytes = (int) TenantFile::query()->sum('size_bytes');
        $storageMb = bcdiv((string) $storageBytes, '1048576', 2);

        return [
            'limits' => $limits,
            'usage' => [
                'users' => $usersCount,
                'branches' => $branchesCount,
                'registers' => $registersCount,
                'storage_bytes' => $storageBytes,
                'storage_mb' => $storageMb,
            ],
        ];
    }

    public function assertCanCreateUser(Tenant $tenant): void
    {
        $summary = $this->summary($tenant);
        $max = $summary['limits']['max_users'];

        if ($max > 0 && $summary['usage']['users'] >= $max) {
            throw new HttpResponseException(ApiResponse::error(
                "تم الوصول للحد الأقصى للموظفين في الباقة ({$max}) | Plan max users quota ({$max}) reached.",
                422,
                ['quota' => ["max_users limit ({$max}) exceeded."]]
            ));
        }
    }

    public function assertCanCreateBranch(Tenant $tenant): void
    {
        $summary = $this->summary($tenant);
        $max = $summary['limits']['max_branches'];

        if ($max > 0 && $summary['usage']['branches'] >= $max) {
            throw new HttpResponseException(ApiResponse::error(
                "تم الوصول للحد الأقصى للفروع في الباقة ({$max}) | Plan max branches quota ({$max}) reached.",
                422,
                ['quota' => ["max_branches limit ({$max}) exceeded."]]
            ));
        }
    }

    public function assertCanCreateRegister(Tenant $tenant): void
    {
        $summary = $this->summary($tenant);
        $max = $summary['limits']['max_registers'];

        if ($max > 0 && $summary['usage']['registers'] >= $max) {
            throw new HttpResponseException(ApiResponse::error(
                "تم الوصول للحد الأقصى لأجهزة الكاشير في الباقة ({$max}) | Plan max registers quota ({$max}) reached.",
                422,
                ['quota' => ["max_registers limit ({$max}) exceeded."]]
            ));
        }
    }

    public function assertCanStoreBytes(Tenant $tenant, int $incomingBytes): void
    {
        $summary = $this->summary($tenant);
        $maxMb = $summary['limits']['max_storage_mb'];
        if ($maxMb <= 0) {
            return;
        }

        $maxBytes = $maxMb * 1024 * 1024;
        if (($summary['usage']['storage_bytes'] + $incomingBytes) > $maxBytes) {
            throw new HttpResponseException(ApiResponse::error(
                "تم تجاوز المساحة التخزينية المتاحة في الباقة ({$maxMb} MB) | Plan storage quota ({$maxMb} MB) exceeded.",
                422,
                ['quota' => ["max_storage_mb limit ({$maxMb} MB) exceeded."]]
            ));
        }
    }
}
