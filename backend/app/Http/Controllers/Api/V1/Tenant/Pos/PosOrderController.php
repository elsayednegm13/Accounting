<?php

namespace App\Http\Controllers\Api\V1\Tenant\Pos;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\PosOrder;
use App\Models\PosOrderPayment;
use App\Models\PosSession;
use App\Models\User;
use App\Services\Pos\PosOrderService;
use App\Services\Tenancy\BranchScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PosOrderController extends Controller
{
    public function __construct(
        private readonly PosOrderService $orderService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = PosOrder::query()
            ->with([
                'lines',
                'payments',
                'contact:id,code,name_ar,name_en',
                'cashier:id,name',
                'table:id,code,name_ar,name_en',
            ])
            ->orderByDesc('created_at');

        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));

        if ($request->filled('session_id')) {
            $query->where('session_id', (string) $request->query('session_id'));
        }
        if ($request->filled('status')) {
            $query->where('status', (string) $request->query('status'));
        }
        if ($request->filled('order_kind')) {
            $query->where('order_kind', (string) $request->query('order_kind'));
        }
        if ($request->filled('search')) {
            $s = trim((string) $request->query('search'));
            $query->where('order_number', 'ilike', "%{$s}%");
        }

        return ApiResponse::success(['orders' => $query->limit(150)->get()], 'POS orders loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $cashier */
        $cashier = $request->user('tenant');

        $validated = $request->validate([
            'session_id' => ['required', 'uuid'],
            'contact_id' => ['nullable', 'uuid'],
            'service_type' => ['nullable', 'string', Rule::in(PosOrder::SERVICE_TYPES)],
            'table_id' => ['nullable', 'uuid'],
            'hold' => ['nullable', 'boolean'],
            'client_uuid' => ['nullable', 'uuid'],
            'idempotency_key' => ['nullable', 'string', 'max:100'],
            'manager_pin' => ['nullable', 'string'],
            'override_reason' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.item_id' => ['nullable', 'uuid'],
            'lines.*.item_name' => ['nullable', 'string', 'max:200'],
            'lines.*.quantity' => ['required', 'numeric', 'gt:0'],
            'lines.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'lines.*.modifier_ids' => ['nullable', 'array'],
            'lines.*.modifier_ids.*' => ['uuid'],
            'lines.*.modifiers' => ['nullable', 'array'],
            'lines.*.discount_type' => ['nullable', 'string', Rule::in(['none', 'percent', 'percentage', 'fixed'])],
            'lines.*.discount_value' => ['nullable', 'numeric', 'min:0'],
            'lines.*.tax_rate_id' => ['nullable', 'uuid'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'lines.*.tax_inclusive' => ['nullable', 'boolean'],
            'lines.*.kitchen_station' => ['nullable', 'string', 'max:32'],
            'lines.*.notes' => ['nullable', 'string', 'max:500'],
            'payments' => ['nullable', 'array'],
            'payments.*.method' => ['required_with:payments', 'string', Rule::in(PosOrderPayment::METHODS)],
            'payments.*.amount' => ['required_with:payments', 'numeric', 'gt:0'],
            'payments.*.tendered_amount' => ['nullable', 'numeric', 'min:0'],
            'payments.*.reference' => ['nullable', 'string', 'max:80'],
        ]);

        /** @var PosSession $session */
        $session = PosSession::query()->findOrFail($validated['session_id']);
        $this->branchScope->assertBranchAccess($cashier, $session->branch_id);

        $outcome = $this->orderService->createOrder($validated, $cashier, false, $request);

        return ApiResponse::success(
            ['order' => $outcome['order'], 'duplicate' => $outcome['duplicate']],
            $outcome['duplicate'] ? 'Existing order returned (idempotent).' : 'POS order processed.',
            $outcome['duplicate'] ? 200 : 201
        );
    }

    public function completeHeld(Request $request, PosOrder $order): JsonResponse
    {
        /** @var User $cashier */
        $cashier = $request->user('tenant');
        $this->branchScope->assertBranchAccess($cashier, $order->branch_id);

        $validated = $request->validate([
            'payments' => ['required', 'array', 'min:1'],
            'payments.*.method' => ['required', 'string', Rule::in(PosOrderPayment::METHODS)],
            'payments.*.amount' => ['required', 'numeric', 'gt:0'],
            'payments.*.tendered_amount' => ['nullable', 'numeric', 'min:0'],
            'payments.*.reference' => ['nullable', 'string', 'max:80'],
        ]);

        $completed = $this->orderService->completeHeldOrder($order, $validated, $cashier, $request);

        return ApiResponse::success(['order' => $completed], 'Held order completed.');
    }

    public function void(Request $request, PosOrder $order): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $order->branch_id);

        $voided = $this->orderService->voidHeldOrder($order, $actor, $request);

        return ApiResponse::success(['order' => $voided], 'Held order voided.');
    }

    public function refund(Request $request, PosOrder $order): JsonResponse
    {
        /** @var User $cashier */
        $cashier = $request->user('tenant');
        $this->branchScope->assertBranchAccess($cashier, $order->branch_id);

        $validated = $request->validate([
            'manager_pin' => ['nullable', 'string'],
            'session_id' => ['nullable', 'uuid'],
            'refund_method' => ['nullable', 'string', Rule::in(PosOrderPayment::METHODS)],
            'reason' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        if (! empty($validated['session_id'])) {
            /** @var PosSession $targetSession */
            $targetSession = PosSession::query()->findOrFail($validated['session_id']);
            $this->branchScope->assertBranchAccess($cashier, $targetSession->branch_id);
        }

        $refundOrder = $this->orderService->refundOrder($order, $validated, $cashier, $request);

        return ApiResponse::success(['order' => $refundOrder], 'POS refund processed.', 201);
    }
}
