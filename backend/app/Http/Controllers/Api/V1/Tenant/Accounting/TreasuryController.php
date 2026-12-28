<?php

namespace App\Http\Controllers\Api\V1\Tenant\Accounting;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingMetricsService;
use App\Services\Accounting\TreasuryService;
use App\Services\Tenancy\BranchScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class TreasuryController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TreasuryService $treasuryService,
        private readonly AccountingMetricsService $metricsService,
        private readonly BranchScopeService $branchScope,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $requestedBranchId = $request->filled('branch_id') ? (string) $request->query('branch_id') : null;
        $scope = $this->branchScope->resolveReportBranchFilter($actor, $requestedBranchId);
        $totalsMap = $this->metricsService->getPostedAccountTotalsMap($scope['branch_id'], $scope['allowed_branch_ids']);

        $query = TreasuryAccount::query()
            ->with(['account:id,code,name_ar,name_en,normal_balance', 'branch:id,code,name_ar,name_en'])
            ->orderByDesc('is_default')
            ->orderBy('name_ar');

        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $requestedBranchId);

        $treasuries = $query
            ->get()
            ->map(function (TreasuryAccount $item) use ($totalsMap): array {
                $balance = $this->metricsService->computeAccountNetBalance(
                    $item->account_id,
                    'debit',
                    $totalsMap
                );

                return array_merge($item->toArray(), [
                    'balance' => $balance,
                ]);
            });

        return ApiResponse::success(['treasuries' => $treasuries], 'Treasury accounts fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'account_id' => ['nullable', 'uuid'],
            'type' => ['required', 'string', Rule::in(TreasuryAccount::TYPES)],
            'name_ar' => ['required', 'string', 'max:160'],
            'name_en' => ['required', 'string', 'max:160'],
            'bank_name' => ['nullable', 'string', 'max:140'],
            'iban' => ['nullable', 'string', 'max:40'],
            'account_number' => ['nullable', 'string', 'max:60'],
            'currency' => ['nullable', 'string', 'size:3'],
            'opening_balance' => ['nullable', 'numeric', 'min:0'],
            'opening_date' => ['nullable', 'date_format:Y-m-d'],
            'is_default' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id'] ?? null);

        $created = $this->treasuryService->createAccount($validated, $actor, $request);

        return ApiResponse::success($created, 'Treasury account created.', 201);
    }

    public function update(Request $request, TreasuryAccount $treasury): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $treasury->branch_id);

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'name_ar' => ['sometimes', 'string', 'max:160'],
            'name_en' => ['sometimes', 'string', 'max:160'],
            'bank_name' => ['nullable', 'string', 'max:140'],
            'iban' => ['nullable', 'string', 'max:40'],
            'account_number' => ['nullable', 'string', 'max:60'],
            'is_default' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (array_key_exists('branch_id', $validated)) {
            $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id']);
        }

        if (! empty($validated['is_default'])) {
            TreasuryAccount::query()->whereKeyNot($treasury->id)->where('is_default', true)->update(['is_default' => false]);
        }

        $oldValues = $treasury->toArray();
        $treasury->update($validated);
        $this->metricsService->invalidateCache($tenant->id);

        $this->auditLogger->record(
            event: 'accounting.treasury.updated',
            actor: $actor,
            auditable: $treasury,
            oldValues: $oldValues,
            newValues: $treasury->fresh()->toArray(),
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(
            ['treasury' => $treasury->fresh(['account:id,code,name_ar,name_en', 'branch:id,code,name_ar,name_en'])],
            'Treasury account updated.'
        );
    }

    public function transfer(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'from_treasury_id' => ['required', 'uuid'],
            'to_treasury_id' => ['required', 'uuid', 'different:from_treasury_id'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'entry_date' => ['required', 'date_format:Y-m-d'],
            'description' => ['nullable', 'string', 'max:500'],
            'idempotency_key' => ['nullable', 'string', 'max:100'],
        ]);

        /** @var TreasuryAccount $from */
        $from = TreasuryAccount::query()->findOrFail($validated['from_treasury_id']);
        /** @var TreasuryAccount $to */
        $to = TreasuryAccount::query()->findOrFail($validated['to_treasury_id']);

        $this->branchScope->assertBranchAccess($actor, $from->branch_id);
        $this->branchScope->assertBranchAccess($actor, $to->branch_id);

        $journal = $this->treasuryService->transfer(
            from: $from,
            to: $to,
            amount: (string) $validated['amount'],
            date: $validated['entry_date'],
            description: (string) ($validated['description'] ?? ''),
            actor: $actor,
            idempotencyKey: $validated['idempotency_key'] ?? null,
            request: $request,
        );

        return ApiResponse::success(['journal' => $journal], 'Treasury transfer posted successfully.', 201);
    }
}
