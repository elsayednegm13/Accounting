<?php

namespace App\Services\Pos;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Rbac\TenantPermissions;
use App\Core\Tenancy\TenantContext;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Tenancy\BranchScopeService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class PosPinService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantRbacService $rbac,
        private readonly BranchScopeService $branchScope,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function setPin(User $targetUser, string $pin, User $actor, ?Request $request = null): void
    {
        if (! preg_match('/^\d{4,6}$/', $pin)) {
            throw new HttpResponseException(ApiResponse::error(
                'الرقم السري للمشرف يجب أن يتكون من 4 إلى 6 أرقام | Manager PIN must be 4 to 6 numeric digits.',
                422,
                ['pin' => ['PIN must be 4 to 6 numeric digits.']]
            ));
        }

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $targetUser->forceFill([
            'pos_pin_hash' => Hash::make($pin),
        ])->save();

        $this->auditLogger->record(
            event: 'pos.pin.updated',
            actor: $actor,
            auditable: $targetUser,
            newValues: ['target_user_id' => $targetUser->id],
            request: $request,
            tenantId: $tenant->id,
        );
    }

    /**
     * Verify a Manager PIN against active tenant users who hold `pos.override`
     * AND have branch access to the target register/session branch (when supplied).
     */
    public function verifyManagerPin(?string $pin, ?string $branchId = null): ?User
    {
        if (! is_string($pin) || ! preg_match('/^\d{4,6}$/', $pin)) {
            return null;
        }

        $tenant = $this->tenantContext->tenant();
        if ($tenant === null) {
            return null;
        }

        $candidates = User::query()
            ->where('is_active', true)
            ->whereNotNull('pos_pin_hash')
            ->get();

        foreach ($candidates as $candidate) {
            if (! is_string($candidate->pos_pin_hash) || $candidate->pos_pin_hash === '') {
                continue;
            }

            // Pre-check permission & branch scope BEFORE expensive Argon2id/Bcrypt Hash::check
            if (! $this->rbac->userHasPermission($tenant, $candidate, TenantPermissions::POS_OVERRIDE)) {
                continue;
            }

            if ($branchId !== null && $branchId !== '' && ! $this->branchScope->isUnrestricted($candidate)) {
                $allowed = $this->branchScope->allowedBranchIds($candidate) ?? [];
                if (! in_array($branchId, $allowed, true)) {
                    continue;
                }
            }

            if (Hash::check($pin, $candidate->pos_pin_hash)) {
                return $candidate;
            }
        }

        return null;
    }

    public function requireManagerPin(?string $pin, string $contextMessage, ?string $branchId = null): User
    {
        $manager = $this->verifyManagerPin($pin, $branchId);
        if ($manager === null) {
            throw new HttpResponseException(ApiResponse::error(
                "العملية تتطلب رقم سري صحيح لمشرف مخوّل على هذا الفرع (Manager PIN): {$contextMessage} | Valid authorized Manager PIN for this branch is required.",
                403,
                ['manager_pin' => ['Valid manager PIN with pos.override permission for this branch is required.']]
            ));
        }

        return $manager;
    }
}
