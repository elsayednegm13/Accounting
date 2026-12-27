<?php

namespace App\Http\Controllers\Api\V1\Tenant\Purchasing;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\PurchaseOrder;
use App\Models\User;
use App\Services\Purchasing\PurchaseBillService;
use App\Services\Purchasing\PurchaseOrderService;
use App\Services\Tenancy\BranchScopeService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PurchaseOrderController extends Controller
{
    public function __construct(
        private readonly PurchaseOrderService $poService,
        private readonly PurchaseBillService $billService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = PurchaseOrder::query()
            ->with([
                'branch:id,code,name_ar,name_en',
                'contact:id,code,name_ar,name_en,vat_number',
                'costCenter:id,code,name_ar,name_en',
                'approver:id,name',
            ])
            ->withCount('lines')
            ->orderByDesc('order_date')
            ->orderByDesc('created_at');

        if ($request->filled('status')) {
            $query->where('status', (string) $request->query('status'));
        }
        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));
        if ($request->filled('contact_id')) {
            $query->where('contact_id', (string) $request->query('contact_id'));
        }

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'orders' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Purchase orders loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'contact_id' => ['required', 'uuid'],
            'cost_center_id' => ['nullable', 'uuid'],
            'order_date' => ['nullable', 'date'],
            'expected_date' => ['nullable', 'date'],
            'currency' => ['nullable', 'string', 'size:3'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.item_id' => ['required', 'uuid'],
            'lines.*.description' => ['nullable', 'string', 'max:500'],
            'lines.*.quantity' => ['required', 'numeric', 'gt:0'],
            'lines.*.unit_cost' => ['required', 'numeric', 'min:0'],
            'lines.*.discount_type' => ['nullable', 'string', Rule::in(['none', 'percent', 'percentage', 'fixed'])],
            'lines.*.discount_value' => ['nullable', 'numeric', 'min:0'],
            'lines.*.tax_rate_id' => ['nullable', 'uuid'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'lines.*.tax_inclusive' => ['nullable', 'boolean'],
        ]);

        $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id'] ?? null);

        $order = $this->poService->create($validated, $actor, $request);

        return ApiResponse::success(['order' => $order], 'Purchase order created.', 201);
    }

    public function show(Request $request, PurchaseOrder $order): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $order->branch_id);

        $order->load([
            'branch:id,code,name_ar,name_en',
            'contact:id,code,name_ar,name_en,vat_number,phone',
            'costCenter:id,code,name_ar,name_en',
            'lines.item:id,sku,barcode,name_ar,name_en,unit,track_batch_expiry',
            'purchaseBills:id,purchase_order_id,bill_number,status,total,bill_date',
            'creator:id,name',
            'approver:id,name',
        ]);

        return ApiResponse::success(['order' => $order], 'Purchase order loaded.');
    }

    public function update(Request $request, PurchaseOrder $order): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $order->branch_id);

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'contact_id' => ['sometimes', 'uuid'],
            'cost_center_id' => ['nullable', 'uuid'],
            'order_date' => ['sometimes', 'date'],
            'expected_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'lines' => ['sometimes', 'array', 'min:1'],
            'lines.*.item_id' => ['required_with:lines', 'uuid'],
            'lines.*.description' => ['nullable', 'string', 'max:500'],
            'lines.*.quantity' => ['required_with:lines', 'numeric', 'gt:0'],
            'lines.*.unit_cost' => ['required_with:lines', 'numeric', 'min:0'],
            'lines.*.discount_type' => ['nullable', 'string', Rule::in(['none', 'percent', 'percentage', 'fixed'])],
            'lines.*.discount_value' => ['nullable', 'numeric', 'min:0'],
            'lines.*.tax_rate_id' => ['nullable', 'uuid'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'lines.*.tax_inclusive' => ['nullable', 'boolean'],
        ]);

        if (array_key_exists('branch_id', $validated)) {
            $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id']);
        }

        $updated = $this->poService->updateDraft($order, $validated);

        return ApiResponse::success(['order' => $updated], 'Purchase order updated.');
    }

    public function destroy(Request $request, PurchaseOrder $order): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $order->branch_id);

        if ($order->status !== PurchaseOrder::STATUS_DRAFT) {
            return ApiResponse::error('Only draft purchase orders can be deleted.', 422);
        }

        $order->delete();

        return ApiResponse::success(null, 'Purchase order deleted.');
    }

    public function approve(Request $request, PurchaseOrder $order): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $order->branch_id);
        $approved = $this->poService->approve($order, $actor, $request);

        return ApiResponse::success(['order' => $approved], 'Purchase order approved.');
    }

    public function cancel(Request $request, PurchaseOrder $order): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $order->branch_id);
        $cancelled = $this->poService->cancel($order, $actor, $request);

        return ApiResponse::success(['order' => $cancelled], 'Purchase order cancelled.');
    }

    public function convertToBill(Request $request, PurchaseOrder $order): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $order->branch_id);

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'cost_center_id' => ['nullable', 'uuid'],
            'supplier_invoice_number' => ['nullable', 'string', 'max:80'],
            'payment_source' => ['nullable', 'string', Rule::in(['payable', 'treasury', 'partner'])],
            'treasury_account_id' => ['nullable', 'uuid'],
            'partner_id' => ['nullable', 'uuid'],
            'bill_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'lines' => ['nullable', 'array'],
            'lines.*.purchase_order_line_id' => ['nullable', 'uuid'],
            'lines.*.quantity' => ['nullable', 'numeric', 'gt:0'],
            'lines.*.unit_cost' => ['nullable', 'numeric', 'min:0'],
            'lines.*.batch_number' => ['nullable', 'string', 'max:80'],
            'lines.*.manufacture_date' => ['nullable', 'date'],
            'lines.*.expiry_date' => ['nullable', 'date'],
        ]);

        if (array_key_exists('branch_id', $validated)) {
            $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id']);
        }

        $bill = $this->poService->convertToPurchaseBill($order, $validated, $actor, $this->billService);

        return ApiResponse::success(['bill' => $bill], 'Purchase bill draft created from purchase order.', 201);
    }
}
