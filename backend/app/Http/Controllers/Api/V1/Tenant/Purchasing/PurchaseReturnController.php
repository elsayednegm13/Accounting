<?php

namespace App\Http\Controllers\Api\V1\Tenant\Purchasing;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\PurchaseBill;
use App\Models\PurchaseReturn;
use App\Models\User;
use App\Services\Purchasing\PurchaseReturnService;
use App\Services\Tenancy\BranchScopeService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PurchaseReturnController extends Controller
{
    public function __construct(
        private readonly PurchaseReturnService $returnService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = PurchaseReturn::query()
            ->with([
                'branch:id,code,name_ar,name_en',
                'contact:id,code,name_ar,name_en',
                'purchaseBill:id,bill_number,status',
                'costCenter:id,code,name_ar,name_en',
                'journalEntry:id,entry_number,status',
            ])
            ->withCount('lines')
            ->orderByDesc('return_date')
            ->orderByDesc('created_at');

        if ($request->filled('status')) {
            $query->where('status', (string) $request->query('status'));
        }
        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'returns' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Purchase returns loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'contact_id' => ['nullable', 'uuid'],
            'purchase_bill_id' => ['nullable', 'uuid'],
            'cost_center_id' => ['nullable', 'uuid'],
            'settlement_mode' => ['nullable', 'string', Rule::in(['payable_credit', 'treasury_refund'])],
            'treasury_account_id' => ['nullable', 'uuid'],
            'return_date' => ['nullable', 'date'],
            'currency' => ['nullable', 'string', 'size:3'],
            'reason' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'post_immediately' => ['nullable', 'boolean'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.purchase_bill_line_id' => ['nullable', 'uuid'],
            'lines.*.item_id' => ['nullable', 'uuid'],
            'lines.*.batch_id' => ['nullable', 'uuid'],
            'lines.*.description' => ['nullable', 'string', 'max:500'],
            'lines.*.quantity' => ['required', 'numeric', 'gt:0'],
            'lines.*.unit_cost' => ['nullable', 'numeric', 'min:0'],
            'lines.*.tax_rate_id' => ['nullable', 'uuid'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'lines.*.tax_inclusive' => ['nullable', 'boolean'],
        ]);

        if (! empty($validated['purchase_bill_id'])) {
            $linkedBill = PurchaseBill::query()->find($validated['purchase_bill_id']);
            if ($linkedBill !== null) {
                $this->branchScope->assertBranchAccess($actor, $linkedBill->branch_id);
                $validated['branch_id'] = $validated['branch_id'] ?? $linkedBill->branch_id;
            }
        }
        $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id'] ?? null);

        $return = $this->returnService->createDraft($validated, $actor);

        if (! empty($validated['post_immediately'])) {
            $return = $this->returnService->post($return, $actor, $request);
        }

        return ApiResponse::success(
            ['return' => $return],
            ! empty($validated['post_immediately']) ? 'Purchase return posted.' : 'Purchase return draft created.',
            201
        );
    }

    public function show(Request $request, PurchaseReturn $return): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $return->branch_id);

        $return->load([
            'branch:id,code,name_ar,name_en',
            'contact:id,code,name_ar,name_en,vat_number',
            'purchaseBill:id,bill_number,status,total,balance_due',
            'costCenter:id,code,name_ar,name_en',
            'treasuryAccount:id,name_ar,name_en,type',
            'lines.item:id,sku,name_ar,name_en,cost_price',
            'lines.batch:id,batch_number,expiry_date',
            'journalEntry.lines.account:id,code,name_ar,name_en',
            'creator:id,name',
            'poster:id,name',
        ]);

        return ApiResponse::success(['return' => $return], 'Purchase return loaded.');
    }

    public function post(Request $request, PurchaseReturn $return): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $return->branch_id);
        $posted = $this->returnService->post($return, $actor, $request);

        return ApiResponse::success(['return' => $posted], 'Purchase return posted and journal created.');
    }

    public function cancel(Request $request, PurchaseReturn $return): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $return->branch_id);
        $cancelled = $this->returnService->cancelDraft($return, $actor);

        return ApiResponse::success(['return' => $cancelled], 'Purchase return cancelled.');
    }
}
