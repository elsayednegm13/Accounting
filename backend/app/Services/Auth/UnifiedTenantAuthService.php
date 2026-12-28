<?php

namespace App\Services\Auth;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\PlatformInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Platform\TenantFeatureService;
use App\Services\Profile\SessionManagementService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class UnifiedTenantAuthService
{
    public const SELECTION_TTL_SECONDS = 300;

    public const ABILITY_BILLING_RECOVERY = 'billing-recovery';

    private const UNIFIED_INVALID_MESSAGE = 'البريد الإلكتروني أو كلمة المرور غير صحيحة | Invalid email or password.';

    /**
     * Dynamically generated dummy hash matching the active configured hashing driver (Argon2id / Bcrypt)
     * so constant-time anti-enumeration verification never triggers a driver mismatch exception.
     */
    private static ?string $dummyHash = null;

    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantFeatureService $featureService,
        private readonly SessionManagementService $sessionService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Authenticate a user using email + password only via the minimal SECURITY DEFINER
     * lookup function (`public.auth_resolve_tenants_by_email`), preserving strict FORCE RLS.
     *
     * @return array<string, mixed>
     */
    public function attemptUnifiedLogin(
        string $email,
        string $password,
        string $portal = 'tenant',
        ?string $tenantSlug = null,
        ?string $deviceName = null,
        ?Request $request = null,
    ): array {
        $normalizedEmail = strtolower(trim($email));
        $normalizedPortal = $portal === 'pos' ? 'pos' : 'tenant';
        $preferredSlug = is_string($tenantSlug) && trim($tenantSlug) !== ''
            ? strtolower(trim($tenantSlug))
            : null;

        /** @var list<object{tenant_id: string, user_id: string}> $candidates */
        $candidates = DB::connection('pgsql')->select(
            'SELECT tenant_id, user_id FROM public.auth_resolve_tenants_by_email(?)',
            [$normalizedEmail]
        );

        if ($candidates === []) {
            Hash::check($password, $this->dummyHash());
            $this->abortInvalidCredentials();
        }

        $tenantIds = array_values(array_unique(array_map(
            static fn (object $row): string => (string) $row->tenant_id,
            $candidates
        )));

        $tenantsById = Tenant::query()
            ->with('plan:id,code,preset_type,features,quotas')
            ->whereIn('id', $tenantIds)
            ->get()
            ->keyBy('id');

        /** @var list<array{tenant: Tenant, user: User}> $verifiedMatches */
        $verifiedMatches = [];
        $hashCheckedAtLeastOnce = false;

        foreach ($candidates as $candidate) {
            /** @var Tenant|null $tenant */
            $tenant = $tenantsById->get((string) $candidate->tenant_id);
            if ($tenant === null) {
                continue;
            }

            if ($normalizedPortal === 'pos') {
                if ($tenant->isSuspended()) {
                    continue;
                }
                $hasPos = $this->featureService->hasFeature($tenant, 'pos_retail')
                    || $this->featureService->hasFeature($tenant, 'pos_fnb');
                if (! $hasPos) {
                    continue;
                }
            }

            /** @var User|null $verifiedUser */
            $verifiedUser = $this->tenantContext->runForTenant($tenant, function () use ($candidate, $password, &$hashCheckedAtLeastOnce): ?User {
                /** @var User|null $user */
                $user = User::query()->find((string) $candidate->user_id);
                if ($user === null || ! $user->is_active) {
                    return null;
                }

                $hashCheckedAtLeastOnce = true;

                return Hash::check($password, $user->password) ? $user : null;
            });

            if ($verifiedUser !== null) {
                $verifiedMatches[] = [
                    'tenant' => $tenant,
                    'user' => $verifiedUser,
                ];
            }
        }

        if ($verifiedMatches === []) {
            if (! $hashCheckedAtLeastOnce) {
                Hash::check($password, $this->dummyHash());
            }
            $this->abortInvalidCredentials();
        }

        $resolvedDevice = trim((string) ($deviceName ?: ($normalizedPortal === 'pos' ? 'pos-pwa' : 'tenant-portal')));

        // If caller explicitly passed a preferred tenant_slug that is among verified matches, sign in directly
        if ($preferredSlug !== null) {
            foreach ($verifiedMatches as $match) {
                if (strtolower($match['tenant']->slug) === $preferredSlug) {
                    return $this->issueTenantLoginPayload(
                        tenant: $match['tenant'],
                        user: $match['user'],
                        deviceName: $resolvedDevice,
                        request: $request,
                    );
                }
            }
        }

        // Single verified workspace -> authenticate directly
        if (count($verifiedMatches) === 1) {
            return $this->issueTenantLoginPayload(
                tenant: $verifiedMatches[0]['tenant'],
                user: $verifiedMatches[0]['user'],
                deviceName: $resolvedDevice,
                request: $request,
            );
        }

        // Multiple verified workspaces -> issue single-use 5-minute SHA-256 selection token
        $selectionToken = Str::random(64);
        $cacheKey = $this->selectionCacheKey($selectionToken);

        $matchMap = [];
        $workspaces = [];
        foreach ($verifiedMatches as $match) {
            /** @var Tenant $t */
            $t = $match['tenant'];
            /** @var User $u */
            $u = $match['user'];

            $matchMap[$t->id] = $u->id;
            $workspaces[] = $this->serializeWorkspaceSummary($t);
        }

        Cache::put($cacheKey, [
            'email_normalized' => $normalizedEmail,
            'portal' => $normalizedPortal,
            'matches' => $matchMap,
        ], now()->addSeconds(self::SELECTION_TTL_SECONDS));

        return [
            'mode' => 'select_workspace',
            'selection_token' => $selectionToken,
            'expires_in_seconds' => self::SELECTION_TTL_SECONDS,
            'workspaces' => $workspaces,
        ];
    }

    /**
     * Atomically consume a single-use workspace selection token and issue the Sanctum token
     * for the selected authorized tenant workspace.
     *
     * @return array<string, mixed>
     */
    public function selectWorkspace(
        string $selectionToken,
        string $tenantSlug,
        ?string $deviceName = null,
        ?Request $request = null,
    ): array {
        $cacheKey = $this->selectionCacheKey($selectionToken);

        /** @var mixed $cached */
        $cached = Cache::pull($cacheKey);

        if (! is_array($cached) || ! is_array($cached['matches'] ?? null)) {
            throw new HttpResponseException(ApiResponse::error(
                'انتهت صلاحية جلسة اختيار المنشأة، يرجى تسجيل الدخول مجدداً | Workspace selection expired, please sign in again.',
                401
            ));
        }

        $normalizedSlug = strtolower(trim($tenantSlug));

        /** @var Tenant|null $tenant */
        $tenant = Tenant::query()
            ->where('slug', $normalizedSlug)
            ->first();

        $matches = $cached['matches'];
        if ($tenant === null || ! isset($matches[$tenant->id])) {
            throw new HttpResponseException(ApiResponse::error(
                'غير مصرح لك بالدخول إلى هذه المنشأة | You are not authorized to access this workspace.',
                403
            ));
        }

        $portal = ($cached['portal'] ?? 'tenant') === 'pos' ? 'pos' : 'tenant';
        if ($portal === 'pos' && $tenant->isSuspended()) {
            throw new HttpResponseException(ApiResponse::error(
                'حساب المنشأة معلّق مؤقتاً ولا يمكن استخدام نقاط البيع لحين سداد الفاتورة | Tenant account is suspended.',
                403
            ));
        }

        $userId = (string) $matches[$tenant->id];

        /** @var User|null $user */
        $user = $this->tenantContext->runForTenant($tenant, static function () use ($userId): ?User {
            return User::query()->find($userId);
        });

        if ($user === null || ! $user->is_active) {
            throw new HttpResponseException(ApiResponse::error('User account is inactive.', 403));
        }

        $resolvedDevice = trim((string) ($deviceName ?: ($portal === 'pos' ? 'pos-pwa' : 'tenant-portal')));

        return $this->issueTenantLoginPayload(
            tenant: $tenant,
            user: $user,
            deviceName: $resolvedDevice,
            request: $request,
        );
    }

    /**
     * Issue a scoped Sanctum token (full or restricted `billing-recovery` for suspended tenants),
     * record session metadata & audit entry, and build the unified auth response payload.
     *
     * @return array<string, mixed>
     */
    public function issueTenantLoginPayload(
        Tenant $tenant,
        User $user,
        string $deviceName = 'tenant-api',
        ?Request $request = null,
    ): array {
        $billingOnly = $tenant->isSuspended();
        $isReadOnly = $tenant->isReadOnly();

        $abilities = $billingOnly
            ? ['guard:tenant', 'tenant:'.$tenant->id, self::ABILITY_BILLING_RECOVERY]
            : ['guard:tenant', 'tenant:'.$tenant->id, '*'];

        $plainTextToken = $this->sessionService->issueToken(
            $user,
            $deviceName,
            $abilities,
            $request
        )->plainTextToken;

        $unpaidInvoiceId = $this->findLatestUnpaidInvoiceId($tenant);

        $this->tenantContext->runForTenant($tenant, function () use ($user, $tenant, $request, $billingOnly): void {
            $this->auditLogger->record(
                event: $billingOnly ? 'tenant.auth.billing_recovery_login' : 'tenant.auth.login',
                actor: $user,
                auditable: $user,
                newValues: ['billing_only' => $billingOnly],
                request: $request,
                tenantId: $tenant->id,
            );
        });

        $nameAr = (string) (data_get($tenant->settings, 'name_ar') ?: $tenant->name);
        $nameEn = (string) (data_get($tenant->settings, 'name_en') ?: $tenant->name);

        return [
            'mode' => 'authenticated',
            'token_type' => 'Bearer',
            'token' => $plainTextToken,
            'billing_only' => $billingOnly,
            'is_readonly' => $isReadOnly,
            'unpaid_invoice_id' => $unpaidInvoiceId,
            'tenant' => [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'name_ar' => $nameAr,
                'name_en' => $nameEn,
                'slug' => $tenant->slug,
                'status' => $tenant->status,
                'locale' => $tenant->locale,
                'currency' => $tenant->currency,
                'timezone' => $tenant->timezone,
                'billing_only' => $billingOnly,
                'is_readonly' => $isReadOnly,
                'unpaid_invoice_id' => $unpaidInvoiceId,
            ],
            'user' => [
                'id' => $user->id,
                'tenant_id' => $user->tenant_id,
                'name' => $user->name,
                'email' => $user->email,
                'locale' => $user->locale,
                'is_active' => $user->is_active,
                'email_verified_at' => $user->email_verified_at?->toIso8601String(),
            ],
        ];
    }

    /**
     * Resolve the most urgent open (issued/overdue) platform billing invoice for a tenant.
     */
    public function findLatestUnpaidInvoiceId(Tenant $tenant): ?string
    {
        $id = PlatformInvoice::query()
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', [PlatformInvoice::STATUS_ISSUED, PlatformInvoice::STATUS_OVERDUE])
            ->orderBy('due_date')
            ->orderByDesc('created_at')
            ->value('id');

        return is_string($id) && $id !== '' ? $id : null;
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeWorkspaceSummary(Tenant $tenant): array
    {
        $nameAr = (string) (data_get($tenant->settings, 'name_ar') ?: $tenant->name);
        $nameEn = (string) (data_get($tenant->settings, 'name_en') ?: $tenant->name);

        return [
            'id' => $tenant->id,
            'slug' => $tenant->slug,
            'name' => $tenant->name,
            'name_ar' => $nameAr,
            'name_en' => $nameEn,
            'status' => $tenant->status,
            'billing_only' => $tenant->isSuspended(),
            'is_readonly' => $tenant->isReadOnly(),
        ];
    }

    private function selectionCacheKey(string $selectionToken): string
    {
        return 'auth:workspace_selection:'.hash('sha256', trim($selectionToken));
    }

    private function dummyHash(): string
    {
        return self::$dummyHash ??= Hash::make('__anti_enumeration_dummy_secret__');
    }

    private function abortInvalidCredentials(): never
    {
        throw new HttpResponseException(
            ApiResponse::error(self::UNIFIED_INVALID_MESSAGE, 401)
        );
    }
}
