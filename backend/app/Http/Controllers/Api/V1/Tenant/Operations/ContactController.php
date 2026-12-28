<?php

namespace App\Http\Controllers\Api\V1\Tenant\Operations;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\ChatterEntry;
use App\Models\Contact;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Operations\ContactLedgerService;
use App\Services\Tenancy\BranchScopeService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ContactController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly ContactLedgerService $ledgerService,
        private readonly BranchScopeService $branchScope,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $requestedBranchId = $request->filled('branch_id') ? (string) $request->query('branch_id') : null;

        $query = Contact::query()->orderByDesc('is_walk_in')->orderBy('code');

        if ($request->filled('type')) {
            $type = (string) $request->query('type');
            if ($type === 'customer') {
                $query->whereIn('type', ['customer', 'both']);
            } elseif ($type === 'supplier') {
                $query->whereIn('type', ['supplier', 'both']);
            } else {
                $query->where('type', $type);
            }
        }

        if ($request->filled('search')) {
            $s = trim((string) $request->query('search'));
            $query->where(static function ($q) use ($s): void {
                $q->where('code', 'ilike', "%{$s}%")
                    ->orWhere('name_ar', 'ilike', "%{$s}%")
                    ->orWhere('name_en', 'ilike', "%{$s}%")
                    ->orWhere('phone', 'ilike', "%{$s}%")
                    ->orWhere('vat_number', 'ilike', "%{$s}%");
            });
        }

        $paged = ApiPaginator::paginate($query, $request);
        $contacts = $paged['items'];
        $contactIds = $contacts->pluck('id')->all();

        // Batch aggregate open balances without N+1 queries (scoped to current page + branch scope)
        if ($contactIds !== []) {
            $arQuery = Invoice::query()
                ->select('contact_id', DB::raw('COALESCE(SUM(balance_due), 0) as due'))
                ->where('document_type', Invoice::DOC_INVOICE)
                ->whereIn('status', [Invoice::STATUS_POSTED, Invoice::STATUS_PARTIALLY_PAID])
                ->whereIn('contact_id', $contactIds)
                ->groupBy('contact_id');
            $this->branchScope->scopeQuery($arQuery, $actor, 'branch_id', $requestedBranchId);
            $arMap = $arQuery->pluck('due', 'contact_id');

            $apQuery = Expense::query()
                ->select('contact_id', DB::raw('COALESCE(SUM(balance_due), 0) as due'))
                ->where('payment_source', Expense::SOURCE_PAYABLE)
                ->whereIn('status', [Expense::STATUS_POSTED, Expense::STATUS_PARTIALLY_PAID])
                ->whereIn('contact_id', $contactIds)
                ->groupBy('contact_id');
            $this->branchScope->scopeQuery($apQuery, $actor, 'branch_id', $requestedBranchId);
            $apMap = $apQuery->pluck('due', 'contact_id');
        } else {
            $arMap = collect();
            $apMap = collect();
        }

        $enriched = $contacts->map(static function (Contact $c) use ($arMap, $apMap): array {
            $arr = $c->toArray();
            $arr['receivable_due'] = bcadd((string) ($arMap[$c->id] ?? '0'), '0', 4);
            $arr['payable_due'] = bcadd((string) ($apMap[$c->id] ?? '0'), '0', 4);

            return $arr;
        })->values();

        return ApiResponse::success([
            'contacts' => $enriched,
            'meta' => $paged['meta'],
        ], 'Contacts loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'type' => ['required', 'string', Rule::in(Contact::TYPES)],
            'code' => [
                'nullable',
                'string',
                'max:40',
                Rule::unique('contacts', 'code')->where('tenant_id', $tenant->id)->whereNull('deleted_at'),
            ],
            'name_ar' => ['required', 'string', 'max:180'],
            'name_en' => ['nullable', 'string', 'max:180'],
            'contact_person' => ['nullable', 'string', 'max:120'],
            'email' => ['nullable', 'email', 'max:160'],
            'phone' => ['nullable', 'string', 'max:40'],
            'vat_number' => ['nullable', 'string', 'max:32'],
            'cr_number' => ['nullable', 'string', 'max:32'],
            'national_address' => ['nullable', 'array'],
            'payment_terms_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'receivable_account_id' => ['nullable', 'uuid'],
            'payable_account_id' => ['nullable', 'uuid'],
            'is_active' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $code = isset($validated['code']) && trim($validated['code']) !== ''
            ? strtoupper(trim($validated['code']))
            : $this->generateNextCode($validated['type']);

        /** @var Contact $contact */
        $contact = Contact::query()->create([
            'type' => $validated['type'],
            'code' => $code,
            'name_ar' => trim($validated['name_ar']),
            'name_en' => trim((string) ($validated['name_en'] ?? $validated['name_ar'])),
            'contact_person' => $validated['contact_person'] ?? null,
            'email' => $validated['email'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'vat_number' => $validated['vat_number'] ?? null,
            'cr_number' => $validated['cr_number'] ?? null,
            'national_address' => $validated['national_address'] ?? [],
            'payment_terms_days' => (int) ($validated['payment_terms_days'] ?? 0),
            'receivable_account_id' => $validated['receivable_account_id'] ?? null,
            'payable_account_id' => $validated['payable_account_id'] ?? null,
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'notes' => $validated['notes'] ?? null,
        ]);

        $this->auditLogger->record(
            event: 'operations.contact.created',
            actor: $actor,
            auditable: $contact,
            newValues: ['code' => $contact->code, 'type' => $contact->type, 'name_ar' => $contact->name_ar],
            request: $request,
            tenantId: $tenant->id,
        );

        return ApiResponse::success(['contact' => $contact], 'Contact created.', 201);
    }

    public function show(Contact $contact): JsonResponse
    {
        $chatterCount = ChatterEntry::query()
            ->where('entity_type', 'contact')
            ->where('entity_id', $contact->id)
            ->count();

        $arr = $contact->toArray();
        $arr['chatter_count'] = $chatterCount;

        return ApiResponse::success(['contact' => $arr], 'Contact loaded.');
    }

    public function update(Request $request, Contact $contact): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $validated = $request->validate([
            'type' => ['sometimes', 'string', Rule::in(Contact::TYPES)],
            'code' => [
                'sometimes',
                'string',
                'max:40',
                Rule::unique('contacts', 'code')->where('tenant_id', $tenant->id)->whereNull('deleted_at')->ignore($contact->id),
            ],
            'name_ar' => ['sometimes', 'string', 'max:180'],
            'name_en' => ['sometimes', 'string', 'max:180'],
            'contact_person' => ['nullable', 'string', 'max:120'],
            'email' => ['nullable', 'email', 'max:160'],
            'phone' => ['nullable', 'string', 'max:40'],
            'vat_number' => ['nullable', 'string', 'max:32'],
            'cr_number' => ['nullable', 'string', 'max:32'],
            'national_address' => ['nullable', 'array'],
            'payment_terms_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'is_active' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        if (isset($validated['code'])) {
            $validated['code'] = strtoupper(trim($validated['code']));
        }

        $contact->update($validated);

        return ApiResponse::success(['contact' => $contact->fresh()], 'Contact updated.');
    }

    public function destroy(Contact $contact): JsonResponse
    {
        if ($contact->is_walk_in) {
            return ApiResponse::error('لا يمكن حذف العميل النقدي الافتراضي | Cannot delete default walk-in customer.', 422);
        }

        if ($contact->invoices()->exists() || $contact->expenses()->exists() || $contact->payments()->exists()) {
            return ApiResponse::error('لا يمكن حذف جهة تعامل مرتبطة بمستندات مالية | Cannot delete contact with linked financial transactions.', 422);
        }

        $contact->delete();

        return ApiResponse::success(null, 'Contact deleted.');
    }

    public function statement(Request $request, Contact $contact): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $scope = $this->branchScope->resolveReportBranchFilter(
            $actor,
            $request->filled('branch_id') ? (string) $request->query('branch_id') : null
        );

        return ApiResponse::success(
            $this->ledgerService->getStatement($contact, $scope['branch_id'], $scope['allowed_branch_ids']),
            'Contact statement loaded.'
        );
    }

    public function aging(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'type' => ['nullable', 'string', Rule::in(['customer', 'supplier'])],
            'as_of_date' => ['nullable', 'date'],
            'branch_id' => ['nullable', 'string'],
        ]);

        $scope = $this->branchScope->resolveReportBranchFilter($actor, $validated['branch_id'] ?? null);

        $report = $this->ledgerService->getAgingReport(
            type: $validated['type'] ?? 'customer',
            asOfDate: $validated['as_of_date'] ?? null,
            branchId: $scope['branch_id'],
            allowedBranchIds: $scope['allowed_branch_ids'],
        );

        return ApiResponse::success($report, 'Aging report generated.');
    }

    private function generateNextCode(string $type): string
    {
        $prefix = match ($type) {
            'supplier' => 'SUPP-',
            'both' => 'CNT-',
            default => 'CUST-',
        };

        $latest = Contact::query()
            ->withTrashed()
            ->where('code', 'like', $prefix.'%')
            ->orderByDesc('code')
            ->value('code');

        $next = 1;
        if (is_string($latest) && preg_match('/^[A-Z]+-(\d+)$/', $latest, $m)) {
            $next = ((int) $m[1]) + 1;
        }

        return sprintf('%s%04d', $prefix, $next);
    }
}
