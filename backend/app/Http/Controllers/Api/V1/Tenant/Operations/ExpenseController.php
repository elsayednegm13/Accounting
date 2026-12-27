<?php

namespace App\Http\Controllers\Api\V1\Tenant\Operations;

use App\Core\Http\ApiResponse;
use App\Core\Rbac\TenantPermissions;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\ChatterEntry;
use App\Models\Expense;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Operations\ExpenseService;
use App\Services\Tenancy\BranchScopeService;
use App\Services\TenantHub\TenantFileService;
use App\Services\TenantHub\TenantRbacService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ExpenseController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly ExpenseService $expenseService,
        private readonly TenantFileService $fileService,
        private readonly TenantRbacService $rbac,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = Expense::query()
            ->with([
                'branch:id,code,name_ar,name_en',
                'contact:id,code,name_ar,name_en',
                'costCenter:id,code,name_ar,name_en',
                'treasuryAccount:id,name_ar,name_en,type',
                'partner:id,name_ar,name_en',
                'journalEntry:id,entry_number,status',
            ])
            ->orderByDesc('expense_date')
            ->orderByDesc('created_at');

        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));

        if ($request->filled('expense_type')) {
            $query->where('expense_type', (string) $request->query('expense_type'));
        }

        if ($request->filled('payment_source')) {
            $query->where('payment_source', (string) $request->query('payment_source'));
        }

        if ($request->filled('status')) {
            $query->where('status', (string) $request->query('status'));
        }

        if ($request->filled('contact_id')) {
            $query->where('contact_id', (string) $request->query('contact_id'));
        }

        if ($request->filled('search')) {
            $s = trim((string) $request->query('search'));
            $query->where(static function ($q) use ($s): void {
                $q->where('expense_number', 'ilike', "%{$s}%")
                    ->orWhere('vendor_invoice_number', 'ilike', "%{$s}%")
                    ->orWhere('notes', 'ilike', "%{$s}%");
            });
        }

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'expenses' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Expenses loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'cost_center_id' => ['nullable', 'uuid'],
            'contact_id' => ['nullable', 'uuid'],
            'expense_type' => ['required', 'string', Rule::in([Expense::TYPE_DIRECT, Expense::TYPE_SUPPLIER_BILL])],
            'vendor_invoice_number' => ['nullable', 'string', 'max:80'],
            'expense_date' => ['required', 'date'],
            'due_date' => ['nullable', 'date'],
            'payment_source' => ['required', 'string', Rule::in([Expense::SOURCE_PAYABLE, Expense::SOURCE_TREASURY, Expense::SOURCE_PARTNER])],
            'treasury_account_id' => ['nullable', 'uuid'],
            'company_partner_id' => ['nullable', 'uuid'],
            'receipt_file_id' => ['nullable', 'uuid'],
            'currency' => ['nullable', 'string', 'size:3'],
            'exchange_rate' => ['nullable', 'numeric', 'gt:0'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'idempotency_key' => ['nullable', 'string', 'max:100'],
            'post_immediately' => ['nullable', 'boolean'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.account_id' => ['required', 'uuid'],
            'lines.*.description' => ['required', 'string', 'max:255'],
            'lines.*.quantity' => ['nullable', 'numeric', 'gt:0'],
            'lines.*.unit_price' => ['required', 'numeric', 'gt:0'],
            'lines.*.tax_rate_id' => ['nullable', 'uuid'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'lines.*.tax_inclusive' => ['nullable', 'boolean'],
        ]);

        $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id'] ?? null);

        $postImmediately = (bool) ($validated['post_immediately'] ?? false);
        if ($postImmediately && ! $this->rbac->userHasPermission($tenant, $actor, TenantPermissions::OPERATIONS_EXPENSES_POST)) {
            return ApiResponse::error('You do not have permission to post expenses.', 403);
        }

        $expense = $this->expenseService->createDraft($validated, $actor);

        if ($postImmediately) {
            $expense = $this->expenseService->post($expense, $actor, $request);
        }

        return ApiResponse::success(
            ['expense' => $this->formatDetailedExpense($tenant, $expense)],
            $postImmediately ? 'Expense recorded and posted.' : 'Expense draft created.',
            201
        );
    }

    public function show(Request $request, Expense $expense): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $expense->branch_id);

        $expense->load([
            'contact',
            'treasuryAccount',
            'partner',
            'receiptFile',
            'lines.account:id,code,name_ar,name_en',
            'journalEntry:id,entry_number,status,total_debit,total_credit,entry_date',
            'payments.treasuryAccount:id,name_ar,name_en,type',
        ]);

        return ApiResponse::success(
            ['expense' => $this->formatDetailedExpense($tenant, $expense)],
            'Expense loaded.'
        );
    }

    public function destroy(Request $request, Expense $expense): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $expense->branch_id);

        $this->expenseService->deleteDraft($expense);

        return ApiResponse::success(null, 'Expense draft deleted.');
    }

    public function post(Request $request, Expense $expense): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $expense->branch_id);

        $posted = $this->expenseService->post($expense, $actor, $request);

        return ApiResponse::success(
            ['expense' => $this->formatDetailedExpense($tenant, $posted)],
            'Expense posted with automated journal entry.'
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function formatDetailedExpense(Tenant $tenant, Expense $expense): array
    {
        $arr = $expense->toArray();
        $arr['chatter_count'] = ChatterEntry::query()
            ->where('entity_type', 'expense')
            ->where('entity_id', $expense->id)
            ->count();

        if ($expense->receiptFile !== null) {
            $arr['receipt_file'] = [
                'id' => $expense->receiptFile->id,
                'original_name' => $expense->receiptFile->original_name,
                'mime_type' => $expense->receiptFile->mime_type,
                'size_bytes' => $expense->receiptFile->size_bytes,
                'signed_url' => $this->fileService->generateSignedDownloadUrl($tenant, $expense->receiptFile),
            ];
        } else {
            $arr['receipt_file'] = null;
        }

        return $arr;
    }
}
