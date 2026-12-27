<?php

namespace App\Http\Controllers\Api\V1\Tenant\Purchasing;

use App\Core\Http\ApiResponse;
use App\Core\Rbac\TenantPermissions;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\PurchaseBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Purchasing\PurchaseBillService;
use App\Services\Tenancy\BranchScopeService;
use App\Services\TenantHub\TenantRbacService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PurchaseBillController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly PurchaseBillService $billService,
        private readonly TenantRbacService $rbac,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = PurchaseBill::query()
            ->with([
                'branch:id,code,name_ar,name_en',
                'contact:id,code,name_ar,name_en,vat_number',
                'costCenter:id,code,name_ar,name_en',
                'purchaseOrder:id,po_number,status',
                'journalEntry:id,entry_number,status',
            ])
            ->withCount('lines')
            ->orderByDesc('bill_date')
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
            'bills' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Purchase bills loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'contact_id' => ['required', 'uuid'],
            'purchase_order_id' => ['nullable', 'uuid'],
            'cost_center_id' => ['nullable', 'uuid'],
            'supplier_invoice_number' => ['nullable', 'string', 'max:80'],
            'payment_source' => ['nullable', 'string', Rule::in(['payable', 'treasury', 'partner'])],
            'treasury_account_id' => ['nullable', 'uuid'],
            'partner_id' => ['nullable', 'uuid'],
            'bill_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'currency' => ['nullable', 'string', 'size:3'],
            'idempotency_key' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'post_immediately' => ['nullable', 'boolean'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.purchase_order_line_id' => ['nullable', 'uuid'],
            'lines.*.item_id' => ['required', 'uuid'],
            'lines.*.description' => ['nullable', 'string', 'max:500'],
            'lines.*.quantity' => ['required', 'numeric', 'gt:0'],
            'lines.*.unit_cost' => ['required', 'numeric', 'min:0'],
            'lines.*.discount_type' => ['nullable', 'string', Rule::in(['none', 'percent', 'percentage', 'fixed'])],
            'lines.*.discount_value' => ['nullable', 'numeric', 'min:0'],
            'lines.*.tax_rate_id' => ['nullable', 'uuid'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'lines.*.tax_inclusive' => ['nullable', 'boolean'],
            'lines.*.batch_number' => ['nullable', 'string', 'max:80'],
            'lines.*.manufacture_date' => ['nullable', 'date'],
            'lines.*.expiry_date' => ['nullable', 'date'],
        ]);

        $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id'] ?? null);

        $postNow = (bool) ($validated['post_immediately'] ?? false);
        if ($postNow && ! $this->rbac->userHasPermission($tenant, $actor, TenantPermissions::PURCHASING_POST)) {
            return ApiResponse::error('You do not have permission to post purchase bills.', 403);
        }

        $bill = $this->billService->createDraft($validated, $actor);
        if ($postNow && $bill->status === PurchaseBill::STATUS_DRAFT) {
            $bill = $this->billService->post($bill, $actor, $request);
        }

        return ApiResponse::success(
            ['bill' => $bill],
            $postNow ? 'Purchase bill posted and stock received.' : 'Purchase bill draft created.',
            201
        );
    }

    public function show(Request $request, PurchaseBill $bill): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $bill->branch_id);

        $bill->load([
            'branch:id,code,name_ar,name_en',
            'contact:id,code,name_ar,name_en,vat_number,phone',
            'costCenter:id,code,name_ar,name_en',
            'purchaseOrder:id,po_number,status',
            'treasuryAccount:id,name_ar,name_en,type',
            'partner:id,name_ar,name_en',
            'lines.item:id,sku,barcode,name_ar,name_en,unit,track_batch_expiry,cost_price',
            'lines.batch:id,batch_number,expiry_date,quantity_remaining',
            'journalEntry.lines.account:id,code,name_ar,name_en',
            'payments:id,purchase_bill_id,payment_number,payment_date,amount,payment_method',
            'returns:id,purchase_bill_id,return_number,return_date,status,total',
            'creator:id,name',
            'poster:id,name',
        ]);

        return ApiResponse::success(['bill' => $bill], 'Purchase bill loaded.');
    }

    public function update(Request $request, PurchaseBill $bill): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $bill->branch_id);

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'contact_id' => ['sometimes', 'uuid'],
            'cost_center_id' => ['nullable', 'uuid'],
            'supplier_invoice_number' => ['nullable', 'string', 'max:80'],
            'payment_source' => ['sometimes', 'string', Rule::in(['payable', 'treasury', 'partner'])],
            'treasury_account_id' => ['nullable', 'uuid'],
            'partner_id' => ['nullable', 'uuid'],
            'bill_date' => ['sometimes', 'date'],
            'due_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'lines' => ['sometimes', 'array', 'min:1'],
            'lines.*.purchase_order_line_id' => ['nullable', 'uuid'],
            'lines.*.item_id' => ['required_with:lines', 'uuid'],
            'lines.*.description' => ['nullable', 'string', 'max:500'],
            'lines.*.quantity' => ['required_with:lines', 'numeric', 'gt:0'],
            'lines.*.unit_cost' => ['required_with:lines', 'numeric', 'min:0'],
            'lines.*.discount_type' => ['nullable', 'string', Rule::in(['none', 'percent', 'percentage', 'fixed'])],
            'lines.*.discount_value' => ['nullable', 'numeric', 'min:0'],
            'lines.*.tax_rate_id' => ['nullable', 'uuid'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'lines.*.tax_inclusive' => ['nullable', 'boolean'],
            'lines.*.batch_number' => ['nullable', 'string', 'max:80'],
            'lines.*.manufacture_date' => ['nullable', 'date'],
            'lines.*.expiry_date' => ['nullable', 'date'],
        ]);

        if (array_key_exists('branch_id', $validated)) {
            $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id']);
        }

        $updated = $this->billService->updateDraft($bill, $validated);

        return ApiResponse::success(['bill' => $updated], 'Purchase bill draft updated.');
    }

    public function destroy(Request $request, PurchaseBill $bill): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $bill->branch_id);

        if ($bill->status !== PurchaseBill::STATUS_DRAFT) {
            return ApiResponse::error('Posted purchase bills cannot be deleted.', 422);
        }

        $bill->delete();

        return ApiResponse::success(null, 'Purchase bill draft deleted.');
    }

    public function post(Request $request, PurchaseBill $bill): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $bill->branch_id);
        $posted = $this->billService->post($bill, $actor, $request);

        return ApiResponse::success(['bill' => $posted], 'Purchase bill posted, inventory received, and journal created.');
    }

    public function cancel(Request $request, PurchaseBill $bill): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $bill->branch_id);
        $cancelled = $this->billService->cancelDraft($bill, $actor);

        return ApiResponse::success(['bill' => $cancelled], 'Purchase bill cancelled.');
    }
}
