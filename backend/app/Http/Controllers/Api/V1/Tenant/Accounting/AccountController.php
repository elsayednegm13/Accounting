<?php

namespace App\Http\Controllers\Api\V1\Tenant\Accounting;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\JournalEntryLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingBootstrapService;
use App\Services\Accounting\AccountingMetricsService;
use App\Services\Accounting\ChartOfAccountsTemplateService;
use App\Services\Tenancy\BranchScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AccountController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AccountingBootstrapService $bootstrapService,
        private readonly AccountingMetricsService $metricsService,
        private readonly BranchScopeService $branchScope,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $scope = $this->branchScope->resolveReportBranchFilter(
            $actor,
            $request->filled('branch_id') ? (string) $request->query('branch_id') : null
        );

        $query = Account::query()->orderBy('code');

        if ($request->filled('type') && in_array($request->query('type'), Account::TYPES, true)) {
            $query->where('type', $request->query('type'));
        }
        if ($request->boolean('postable_only')) {
            $query->where('is_group', false)->where('is_active', true);
        }

        $totalsMap = $this->metricsService->getPostedAccountTotalsMap(
            $scope['branch_id'],
            $scope['allowed_branch_ids']
        );
        $accounts = $query->get()->map(function (Account $account) use ($totalsMap): array {
            $balance = $account->is_group
                ? '0.0000'
                : $this->metricsService->computeAccountNetBalance($account->id, $account->normal_balance, $totalsMap);

            return array_merge($account->toArray(), [
                'balance' => $balance,
            ]);
        });

        return ApiResponse::success([
            'accounts' => $accounts,
            'templates' => ChartOfAccountsTemplateService::VALID_TEMPLATES,
        ], 'Chart of accounts fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'parent_id' => ['nullable', 'uuid'],
            'code' => [
                'required',
                'string',
                'max:32',
                'regex:/^[A-Za-z0-9._-]+$/',
                Rule::unique('accounts', 'code')->where('tenant_id', $tenant->id),
            ],
            'name_ar' => ['required', 'string', 'max:160'],
            'name_en' => ['required', 'string', 'max:160'],
            'type' => ['required', 'string', Rule::in(Account::TYPES)],
            'sub_type' => ['nullable', 'string', Rule::in(Account::SUB_TYPES)],
            'normal_balance' => ['nullable', 'string', Rule::in([Account::NORMAL_DEBIT, Account::NORMAL_CREDIT])],
            'is_group' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
            'currency' => ['nullable', 'string', 'size:3'],
            'description_ar' => ['nullable', 'string', 'max:1000'],
            'description_en' => ['nullable', 'string', 'max:1000'],
        ]);

        if (! empty($validated['parent_id'])) {
            $parent = Account::query()->whereKey($validated['parent_id'])->first();
            if ($parent === null) {
                return ApiResponse::error('Parent account not found in this company.', 422);
            }
            if (! $parent->is_group) {
                return ApiResponse::error('Parent account must be a group account.', 422);
            }
        }

        $account = Account::query()->create([
            'parent_id' => $validated['parent_id'] ?? null,
            'code' => strtoupper(trim($validated['code'])),
            'name_ar' => trim($validated['name_ar']),
            'name_en' => trim($validated['name_en']),
            'type' => $validated['type'],
            'sub_type' => $validated['sub_type'] ?? 'general',
            'normal_balance' => $validated['normal_balance'] ?? Account::defaultNormalBalanceForType($validated['type']),
            'is_group' => (bool) ($validated['is_group'] ?? false),
            'is_system' => false,
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'currency' => strtoupper($validated['currency'] ?? $tenant->currency ?? 'SAR'),
            'description_ar' => $validated['description_ar'] ?? null,
            'description_en' => $validated['description_en'] ?? null,
        ]);

        $this->metricsService->invalidateCache($tenant->id);

        $this->auditLogger->record(
            event: 'accounting.account.created',
            actor: $actor,
            auditable: $account,
            newValues: $account->toArray(),
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(['account' => $account], 'Account created successfully.', 201);
    }

    public function update(Request $request, Account $account): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'parent_id' => ['nullable', 'uuid'],
            'code' => [
                'sometimes',
                'string',
                'max:32',
                'regex:/^[A-Za-z0-9._-]+$/',
                Rule::unique('accounts', 'code')->where('tenant_id', $tenant->id)->ignore($account->id),
            ],
            'name_ar' => ['sometimes', 'string', 'max:160'],
            'name_en' => ['sometimes', 'string', 'max:160'],
            'sub_type' => ['sometimes', 'string', Rule::in(Account::SUB_TYPES)],
            'is_active' => ['sometimes', 'boolean'],
            'description_ar' => ['nullable', 'string', 'max:1000'],
            'description_en' => ['nullable', 'string', 'max:1000'],
        ]);

        if (isset($validated['parent_id']) && $validated['parent_id'] === $account->id) {
            return ApiResponse::error('An account cannot be its own parent.', 422);
        }

        if ($account->is_system) {
            unset($validated['code'], $validated['sub_type']);
        }

        $oldValues = $account->toArray();
        $account->update($validated);
        $this->metricsService->invalidateCache($tenant->id);

        $this->auditLogger->record(
            event: 'accounting.account.updated',
            actor: $actor,
            auditable: $account,
            oldValues: $oldValues,
            newValues: $account->fresh()->toArray(),
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(['account' => $account->fresh()], 'Account updated successfully.');
    }

    public function destroy(Request $request, Account $account): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        if ($account->is_system) {
            return ApiResponse::error('لا يمكن حذف حساب نظامي أساسي | System accounts cannot be deleted.', 422);
        }

        if ($account->children()->exists()) {
            return ApiResponse::error('لا يمكن حذف حساب يحتوي حسابات فرعية | Cannot delete an account with child accounts.', 422);
        }

        if (JournalEntryLine::query()->where('account_id', $account->id)->exists()) {
            return ApiResponse::error('لا يمكن حذف حساب عليه قيود محاسبية؛ يمكنك تعطيله بدلاً من ذلك | Cannot delete an account with journal entries.', 422);
        }

        $oldValues = $account->toArray();
        $account->delete();
        $this->metricsService->invalidateCache($tenant->id);

        $this->auditLogger->record(
            event: 'accounting.account.deleted',
            actor: $actor,
            auditable: $account,
            oldValues: $oldValues,
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(null, 'Account deleted successfully.');
    }

    public function applyTemplate(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'template' => ['required', 'string', Rule::in(ChartOfAccountsTemplateService::VALID_TEMPLATES)],
        ]);

        $stats = $this->bootstrapService->applyTemplate($tenant, $validated['template']);
        $this->metricsService->invalidateCache($tenant->id);

        $this->auditLogger->record(
            event: 'accounting.coa.template_applied',
            actor: $actor,
            auditable: $tenant,
            newValues: $stats,
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success($stats, 'Chart of accounts template applied cleanly.');
    }

    public function ledger(Request $request, Account $account): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'string'],
        ]);

        $scope = $this->branchScope->resolveReportBranchFilter(
            $actor,
            $validated['branch_id'] ?? null
        );

        $ledger = $this->metricsService->getAccountLedger(
            account: $account,
            fromDate: $validated['from_date'] ?? null,
            toDate: $validated['to_date'] ?? null,
            branchId: $scope['branch_id'],
            allowedBranchIds: $scope['allowed_branch_ids'],
        );

        return ApiResponse::success($ledger, 'Account ledger fetched.');
    }
}
