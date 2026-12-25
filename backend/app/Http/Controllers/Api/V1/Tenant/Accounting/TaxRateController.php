<?php

namespace App\Http\Controllers\Api\V1\Tenant\Accounting;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class TaxRateController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(): JsonResponse
    {
        $rates = TaxRate::query()
            ->with([
                'outputAccount:id,code,name_ar,name_en',
                'inputAccount:id,code,name_ar,name_en',
            ])
            ->orderByDesc('is_default')
            ->orderByDesc('rate')
            ->orderBy('code')
            ->get();

        return ApiResponse::success(['tax_rates' => $rates], 'GCC tax rates fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'code' => [
                'required',
                'string',
                'max:32',
                Rule::unique('tax_rates', 'code')->where('tenant_id', $tenant->id),
            ],
            'name_ar' => ['required', 'string', 'max:120'],
            'name_en' => ['required', 'string', 'max:120'],
            'rate' => ['required', 'numeric', 'min:0', 'max:100'],
            'category' => ['required', 'string', Rule::in(TaxRate::CATEGORIES)],
            'zatca_code' => ['required', 'string', Rule::in(TaxRate::ZATCA_CODES)],
            'scope' => ['required', 'string', Rule::in(TaxRate::SCOPES)],
            'output_account_id' => ['nullable', 'uuid'],
            'input_account_id' => ['nullable', 'uuid'],
            'is_default' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        if (! empty($validated['output_account_id']) && ! Account::query()->whereKey($validated['output_account_id'])->where('is_group', false)->exists()) {
            return ApiResponse::error('Invalid output VAT account.', 422);
        }
        if (! empty($validated['input_account_id']) && ! Account::query()->whereKey($validated['input_account_id'])->where('is_group', false)->exists()) {
            return ApiResponse::error('Invalid input VAT account.', 422);
        }

        if (! empty($validated['is_default'])) {
            TaxRate::query()->where('is_default', true)->update(['is_default' => false]);
        }

        $taxRate = TaxRate::query()->create([
            'code' => strtoupper(trim($validated['code'])),
            'name_ar' => trim($validated['name_ar']),
            'name_en' => trim($validated['name_en']),
            'rate' => bcadd((string) $validated['rate'], '0', 4),
            'category' => $validated['category'],
            'zatca_code' => $validated['zatca_code'],
            'scope' => $validated['scope'],
            'output_account_id' => $validated['output_account_id'] ?? null,
            'input_account_id' => $validated['input_account_id'] ?? null,
            'is_default' => (bool) ($validated['is_default'] ?? false),
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        $this->auditLogger->record(
            event: 'accounting.tax_rate.created',
            actor: $actor,
            auditable: $taxRate,
            newValues: $taxRate->toArray(),
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(
            ['tax_rate' => $taxRate->load(['outputAccount:id,code,name_ar,name_en', 'inputAccount:id,code,name_ar,name_en'])],
            'Tax rate created.',
            201
        );
    }

    public function update(Request $request, TaxRate $taxRate): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'name_ar' => ['sometimes', 'string', 'max:120'],
            'name_en' => ['sometimes', 'string', 'max:120'],
            'rate' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'category' => ['sometimes', 'string', Rule::in(TaxRate::CATEGORIES)],
            'zatca_code' => ['sometimes', 'string', Rule::in(TaxRate::ZATCA_CODES)],
            'scope' => ['sometimes', 'string', Rule::in(TaxRate::SCOPES)],
            'output_account_id' => ['nullable', 'uuid'],
            'input_account_id' => ['nullable', 'uuid'],
            'is_default' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (isset($validated['rate'])) {
            $validated['rate'] = bcadd((string) $validated['rate'], '0', 4);
        }

        if (! empty($validated['is_default'])) {
            TaxRate::query()->whereKeyNot($taxRate->id)->where('is_default', true)->update(['is_default' => false]);
        }

        $oldValues = $taxRate->toArray();
        $taxRate->update($validated);

        $this->auditLogger->record(
            event: 'accounting.tax_rate.updated',
            actor: $actor,
            auditable: $taxRate,
            oldValues: $oldValues,
            newValues: $taxRate->fresh()->toArray(),
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(
            ['tax_rate' => $taxRate->fresh(['outputAccount:id,code,name_ar,name_en', 'inputAccount:id,code,name_ar,name_en'])],
            'Tax rate updated.'
        );
    }
}
