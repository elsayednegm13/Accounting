<?php

namespace App\Http\Controllers\Api\V1\Tenant\Operations;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Models\User;
use App\Services\Operations\PaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PaymentController extends Controller
{
    public function __construct(
        private readonly PaymentService $paymentService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = Payment::query()
            ->with([
                'contact:id,code,name_ar,name_en',
                'treasuryAccount:id,name_ar,name_en,type',
                'invoice:id,invoice_number,status',
                'expense:id,expense_number,status',
                'purchaseBill:id,bill_number,status',
                'journalEntry:id,entry_number,status',
            ])
            ->orderByDesc('payment_date')
            ->orderByDesc('created_at');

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

        $payments = $query->get();

        $totalInbound = '0.0000';
        $totalOutbound = '0.0000';
        foreach ($payments as $p) {
            if ($p->direction === Payment::DIRECTION_INBOUND) {
                $totalInbound = bcadd($totalInbound, (string) $p->amount, 4);
            } else {
                $totalOutbound = bcadd($totalOutbound, (string) $p->amount, 4);
            }
        }

        return ApiResponse::success([
            'payments' => $payments,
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

        $payment = $this->paymentService->recordPayment($validated, $actor, $request);

        return ApiResponse::success(['payment' => $payment], 'Payment recorded and posted.', 201);
    }
}
