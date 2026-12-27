<?php

namespace App\Http\Controllers\Api\V1\Tenant\Inventory;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\StockTransfer;
use App\Models\User;
use App\Services\Inventory\StockTransferService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class StockTransferController extends Controller
{
    public function __construct(
        private readonly StockTransferService $transferService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = StockTransfer::query()
            ->with([
                'fromBranch:id,code,name_ar,name_en',
                'toBranch:id,code,name_ar,name_en',
                'lines.item:id,sku,barcode,name_ar,name_en',
                'shippingJournal:id,entry_number,status',
                'receivingJournal:id,entry_number,status',
            ])
            ->orderByDesc('created_at');

        if ($request->filled('status')) {
            $query->where('status', (string) $request->query('status'));
        }
        if ($request->filled('branch_id')) {
            $branchId = (string) $request->query('branch_id');
            $query->where(static function ($q) use ($branchId): void {
                $q->where('from_branch_id', $branchId)->orWhere('to_branch_id', $branchId);
            });
        }

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'transfers' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Stock transfers loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'from_branch_id' => ['required', 'uuid'],
            'to_branch_id' => ['required', 'uuid', 'different:from_branch_id'],
            'transfer_mode' => ['nullable', 'string', Rule::in(StockTransfer::VALID_MODES)],
            'auto_execute' => ['nullable', 'boolean'],
            'transfer_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.item_id' => ['required', 'uuid'],
            'lines.*.source_batch_id' => ['nullable', 'uuid'],
            'lines.*.quantity' => ['required', 'numeric', 'gt:0'],
            'lines.*.notes' => ['nullable', 'string', 'max:500'],
        ]);

        $transfer = $this->transferService->create($validated, $actor, $request);

        return ApiResponse::success(['transfer' => $transfer], 'Stock transfer created.', 201);
    }

    public function show(StockTransfer $transfer): JsonResponse
    {
        $transfer->load([
            'fromBranch:id,code,name_ar,name_en',
            'toBranch:id,code,name_ar,name_en',
            'lines.item:id,sku,barcode,name_ar,name_en,unit',
            'lines.sourceBatch:id,batch_number,expiry_date',
            'shippingJournal:id,entry_number,status,total_debit,total_credit',
            'receivingJournal:id,entry_number,status,total_debit,total_credit',
            'creator:id,name,email',
        ]);

        return ApiResponse::success(['transfer' => $transfer], 'Stock transfer loaded.');
    }

    public function ship(Request $request, StockTransfer $transfer): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $updated = $this->transferService->ship($transfer, $actor, $request);

        return ApiResponse::success(['transfer' => $updated], 'Stock transfer shipped.');
    }

    public function receive(Request $request, StockTransfer $transfer): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $updated = $this->transferService->receive($transfer, $actor, $request);

        return ApiResponse::success(['transfer' => $updated], 'Stock transfer received.');
    }

    public function cancel(Request $request, StockTransfer $transfer): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $updated = $this->transferService->cancel($transfer, $actor, $request);

        return ApiResponse::success(['transfer' => $updated], 'Stock transfer cancelled.');
    }
}
