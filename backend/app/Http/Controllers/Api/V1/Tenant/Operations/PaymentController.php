<?php

namespace App\Http\Controllers\Api\V1\Tenant\Operations;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\PurchaseBill;
use App\Models\User;
use App\Services\Operations\PaymentService;
use App\Services\Tenancy\BranchScopeService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class PaymentController extends Controller
{
    public function __construct(
        private readonly PaymentService $paymentService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = Payment::query()
            ->with([
                'branch:id,code,name_ar,name_en',
                'contact:id,code,name_ar,name_en',
                'treasuryAccount:id,name_ar,name_en,type',
                'invoice:id,invoice_number,status',
                'expense:id,expense_number,status',
                'purchaseBill:id,bill_number,status',
                'journalEntry:id,entry_number,status',
            ])
            ->orderByDesc('payment_date')
            ->orderByDesc('created_at');

        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));

        if ($request->filled('direction')) {
            $query->where('direction', (string) $request->query('direction'));
        }

        if ($request->filled('payment_method')) {
            $query->where('payment_method', (string) $request->query('payment_method'));
        }

        if ($request->filled('contact_id')) {
            $query->where('contact_id', (string) $request->query('contact_id'));
        }

        if ($request->filled('search')) {
            $s = trim((string) $request->query('search'));
            $query->where(static function ($q) use ($s): void {
                $q->where('payment_number', 'ilike', "%{$s}%")
                    ->orWhere('reference', 'ilike', "%{$s}%")
                    ->orWhereHas('contact', static fn ($cq) => $cq->where('name_ar', 'ilike', "%{$s}%")->orWhere('name_en', 'ilike', "%{$s}%"));
            });
        }

        $summaryRows = (clone $query)
            ->reorder()
            ->select('direction', DB::raw('COALESCE(SUM(amount), 0) as total_amount'))
            ->groupBy('direction')
            ->pluck('total_amount', 'direction');

        $totalInbound = bcadd((string) ($summaryRows[Payment::DIRECTION_INBOUND] ?? '0'), '0', 4);
        $totalOutbound = bcadd((string) ($summaryRows[Payment::DIRECTION_OUTBOUND] ?? '0'), '0', 4);

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'payments' => $paged['items'],
            'meta' => $paged['meta'],
            'summary' => [
                'total_inbound' => $totalInbound,
                'total_outbound' => $totalOutbound,
                'net_flow' => bcsub($totalInbound, $totalOutbound, 4),
            ],
        ], 'Payments loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'direction' => ['required', 'string', Rule::in([Payment::DIRECTION_INBOUND, Payment::DIRECTION_OUTBOUND])],
            'contact_id' => ['nullable', 'uuid'],
            'treasury_account_id' => ['required', 'uuid'],
            'payment_method' => ['required', 'string', Rule::in(Payment::METHODS)],
            'payment_date' => ['required', 'date'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'reference' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'invoice_id' => ['nullable', 'uuid'],
            'expense_id' => ['nullable', 'uuid'],
            'purchase_bill_id' => ['nullable', 'uuid'],
            'idempotency_key' => ['nullable', 'string', 'max:100'],
        ]);

        if (empty($validated['invoice_id']) && empty($validated['expense_id']) && empty($validated['purchase_bill_id']) && empty($validated['contact_id'])) {
            return ApiResponse::error('contact_id, invoice_id, expense_id, or purchase_bill_id is required.', 422);
        }

        if (! empty($validated['invoice_id'])) {
            $linkedInv = Invoice::query()->find($validated['invoice_id']);
            if ($linkedInv !== null) {
                $this->branchScope->assertBranchAccess($actor, $linkedInv->branch_id);
                $validated['branch_id'] = $validated['branch_id'] ?? $linkedInv->branch_id;
            }
        }
        if (! empty($validated['expense_id'])) {
            $linkedExp = Expense::query()->find($validated['expense_id']);
            if ($linkedExp !== null) {
                $this->branchScope->assertBranchAccess($actor, $linkedExp->branch_id);
                $validated['branch_id'] = $validated['branch_id'] ?? $linkedExp->branch_id;
            }
        }
        if (! empty($validated['purchase_bill_id'])) {
            $linkedBill = PurchaseBill::query()->find($validated['purchase_bill_id']);
            if ($linkedBill !== null) {
                $this->branchScope->assertBranchAccess($actor, $linkedBill->branch_id);
                $validated['branch_id'] = $validated['branch_id'] ?? $linkedBill->branch_id;
            }
        }

        $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id'] ?? null);

        $payment = $this->paymentService->recordPayment($validated, $actor, $request);

        return ApiResponse::success(['payment' => $payment], 'Payment recorded and posted.', 201);
    }
}
