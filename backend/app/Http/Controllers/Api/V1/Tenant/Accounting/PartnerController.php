<?php

namespace App\Http\Controllers\Api\V1\Tenant\Accounting;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\CompanyPartner;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Accounting\AccountingMetricsService;
use App\Services\Accounting\PartnerCurrentAccountService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PartnerController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly PartnerCurrentAccountService $partnerService,
        private readonly AccountingMetricsService $metricsService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(): JsonResponse
    {
        $totalsMap = $this->metricsService->getPostedAccountTotalsMap();

        $partners = CompanyPartner::query()
            ->with('currentAccount:id,code,name_ar,name_en')
            ->orderBy('name_ar')
            ->get()
            ->map(function (CompanyPartner $partner) use ($totalsMap): array {
                $balance = $this->metricsService->computeAccountNetBalance(
                    $partner->current_account_id,
                    'credit',
                    $totalsMap
                );
                $cmp = bccomp($balance, '0.0000', 4);
                $position = $cmp > 0 ? 'owed_to_partner' : ($cmp < 0 ? 'owed_by_partner' : 'settled');

                return array_merge($partner->toArray(), [
                    'net_balance' => $balance,
                    'balance_position' => $position,
                ]);
            });

        return ApiResponse::success(['partners' => $partners], 'Company partners fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'name_ar' => ['required', 'string', 'max:160'],
            'name_en' => ['required', 'string', 'max:160'],
            'national_id' => ['nullable', 'string', 'max:40'],
            'ownership_percentage' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $partner = $this->partnerService->createPartner($validated, $actor, $request);

        return ApiResponse::success([
            'partner' => array_merge($partner->toArray(), [
                'net_balance' => '0.0000',
                'balance_position' => 'settled',
            ]),
        ], 'Partner created with dedicated current account.', 201);
    }

    public function update(Request $request, CompanyPartner $partner): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'name_ar' => ['sometimes', 'string', 'max:160'],
            'name_en' => ['sometimes', 'string', 'max:160'],
            'national_id' => ['nullable', 'string', 'max:40'],
            'ownership_percentage' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $oldValues = $partner->toArray();
        $partner->update($validated);
        $this->metricsService->invalidateCache($tenant->id);

        $this->auditLogger->record(
            event: 'accounting.partner.updated',
            actor: $actor,
            auditable: $partner,
            oldValues: $oldValues,
            newValues: $partner->fresh()->toArray(),
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(
            ['partner' => $partner->fresh('currentAccount:id,code,name_ar,name_en')],
            'Partner updated.'
        );
    }

    public function recordMovement(Request $request, CompanyPartner $partner): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'direction' => ['required', 'string', Rule::in([
                PartnerCurrentAccountService::DIRECTION_CONTRIBUTION,
                PartnerCurrentAccountService::DIRECTION_WITHDRAWAL,
            ])],
            'treasury_account_id' => ['required', 'uuid'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'entry_date' => ['required', 'date_format:Y-m-d'],
            'description' => ['nullable', 'string', 'max:500'],
            'idempotency_key' => ['nullable', 'string', 'max:100'],
        ]);

        /** @var TreasuryAccount $treasury */
        $treasury = TreasuryAccount::query()->findOrFail($validated['treasury_account_id']);

        $journal = $this->partnerService->recordMovement(
            partner: $partner,
            direction: $validated['direction'],
            treasury: $treasury,
            amount: (string) $validated['amount'],
            date: $validated['entry_date'],
            description: (string) ($validated['description'] ?? ''),
            actor: $actor,
            idempotencyKey: $validated['idempotency_key'] ?? null,
            request: $request,
        );

        $netBalance = $this->partnerService->getPartnerNetBalance($partner);

        return ApiResponse::success([
            'journal' => $journal,
            'net_balance' => $netBalance,
        ], 'Partner movement posted successfully.', 201);
    }
}
