<?php

namespace App\Http\Controllers\Api\V1\Tenant\Pos;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\PosRegister;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use App\Services\Tenancy\BranchScopeService;
use App\Services\TenantHub\TenantQuotaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PosRegisterController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantQuotaService $quotaService,
        private readonly BranchScopeService $branchScope,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = PosRegister::query()
            ->with([
                'branch:id,code,name_ar,name_en',
                'cashTreasury:id,name_ar,name_en,type',
                'madaTreasury:id,name_ar,name_en,type',
                'cardTreasury:id,name_ar,name_en,type',
                'openSession:id,register_id,session_number,opened_at,opening_cash',
            ])
            ->orderBy('code');

        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));
        $registers = $query->get();

        $treasuryQuery = TreasuryAccount::query()
            ->where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('name_ar');
        $this->branchScope->scopeQuery($treasuryQuery, $actor, 'branch_id', $request->query('branch_id'));
        $treasuryOptions = $treasuryQuery->get(['id', 'name_ar', 'name_en', 'type', 'currency', 'is_default']);

        return ApiResponse::success([
            'registers' => $registers,
            'treasury_options' => $treasuryOptions,
            'quotas' => $this->quotaService->summary($tenant),
        ], 'POS registers loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $this->quotaService->assertCanCreateRegister($tenant);

        $validated = $request->validate([
            'branch_id' => ['required', 'uuid'],
            'code' => [
                'required',
                'string',
                'max:32',
                Rule::unique('pos_registers', 'code')->where('tenant_id', $tenant->id)->whereNull('deleted_at'),
            ],
            'name_ar' => ['required', 'string', 'max:160'],
            'name_en' => ['nullable', 'string', 'max:160'],
            'mode' => ['required', 'string', Rule::in(PosRegister::MODES)],
            'cash_treasury_account_id' => ['required', 'uuid'],
            'mada_treasury_account_id' => ['nullable', 'uuid'],
            'card_treasury_account_id' => ['nullable', 'uuid'],
            'thermal_width_mm' => ['nullable', 'integer', Rule::in([58, 80])],
            'receipt_header_ar' => ['nullable', 'string', 'max:500'],
            'receipt_header_en' => ['nullable', 'string', 'max:500'],
            'receipt_footer_ar' => ['nullable', 'string', 'max:500'],
            'receipt_footer_en' => ['nullable', 'string', 'max:500'],
            'max_cashier_discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        if (! Branch::query()->whereKey($validated['branch_id'])->exists()) {
            return ApiResponse::error('Branch not found.', 422);
        }
        $this->branchScope->assertBranchAccess($actor, (string) $validated['branch_id']);
        $cashTreasury = TreasuryAccount::query()->find($validated['cash_treasury_account_id']);
        if ($cashTreasury === null) {
            return ApiResponse::error('Cash treasury account not found.', 422);
        }
        if ($cashTreasury->branch_id !== null) {
            $this->branchScope->assertBranchAccess($actor, $cashTreasury->branch_id);
        }

        /** @var PosRegister $register */
        $register = PosRegister::query()->create([
            'branch_id' => $validated['branch_id'],
            'code' => strtoupper(trim($validated['code'])),
            'name_ar' => trim($validated['name_ar']),
            'name_en' => trim((string) ($validated['name_en'] ?? $validated['name_ar'])),
            'mode' => $validated['mode'],
            'cash_treasury_account_id' => $validated['cash_treasury_account_id'],
            'mada_treasury_account_id' => $validated['mada_treasury_account_id'] ?? null,
            'card_treasury_account_id' => $validated['card_treasury_account_id'] ?? null,
            'thermal_width_mm' => (int) ($validated['thermal_width_mm'] ?? 80),
            'receipt_header_ar' => $validated['receipt_header_ar'] ?? null,
            'receipt_header_en' => $validated['receipt_header_en'] ?? null,
            'receipt_footer_ar' => $validated['receipt_footer_ar'] ?? null,
            'receipt_footer_en' => $validated['receipt_footer_en'] ?? null,
            'max_cashier_discount_percent' => (string) ($validated['max_cashier_discount_percent'] ?? '5.00'),
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        $this->auditLogger->record(
            event: 'pos.register.created',
            actor: $actor,
            auditable: $register,
            newValues: ['code' => $register->code, 'mode' => $register->mode],
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(
            ['register' => $register->load(['branch:id,code,name_ar,name_en', 'cashTreasury:id,name_ar,name_en,type'])],
            'POS register created.',
            201
        );
    }

    public function show(Request $request, PosRegister $register): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $register->branch_id);

        $register->load([
            'branch:id,code,name_ar,name_en',
            'cashTreasury:id,name_ar,name_en,type',
            'madaTreasury:id,name_ar,name_en,type',
            'cardTreasury:id,name_ar,name_en,type',
            'openSession',
        ]);

        return ApiResponse::success(['register' => $register], 'POS register loaded.');
    }

    public function update(Request $request, PosRegister $register): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $register->branch_id);

        $validated = $request->validate([
            'code' => [
                'sometimes',
                'string',
                'max:32',
                Rule::unique('pos_registers', 'code')->where('tenant_id', $tenant->id)->whereNull('deleted_at')->ignore($register->id),
            ],
            'name_ar' => ['sometimes', 'string', 'max:160'],
            'name_en' => ['sometimes', 'string', 'max:160'],
            'mode' => ['sometimes', 'string', Rule::in(PosRegister::MODES)],
            'cash_treasury_account_id' => ['sometimes', 'uuid'],
            'mada_treasury_account_id' => ['nullable', 'uuid'],
            'card_treasury_account_id' => ['nullable', 'uuid'],
            'thermal_width_mm' => ['sometimes', 'integer', Rule::in([58, 80])],
            'receipt_header_ar' => ['nullable', 'string', 'max:500'],
            'receipt_header_en' => ['nullable', 'string', 'max:500'],
            'receipt_footer_ar' => ['nullable', 'string', 'max:500'],
            'receipt_footer_en' => ['nullable', 'string', 'max:500'],
            'max_cashier_discount_percent' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (isset($validated['code'])) {
            $validated['code'] = strtoupper(trim($validated['code']));
        }

        $register->update($validated);

        return ApiResponse::success(['register' => $register->fresh(['branch', 'cashTreasury', 'madaTreasury', 'cardTreasury'])], 'POS register updated.');
    }

    public function destroy(Request $request, PosRegister $register): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $register->branch_id);

        if ($register->openSession()->exists()) {
            return ApiResponse::error('لا يمكن حذف جهاز كاشير عليه وردية مفتوحة | Cannot delete a register with an open session.', 422);
        }

        $register->delete();

        return ApiResponse::success(null, 'POS register deleted.');
    }
}
