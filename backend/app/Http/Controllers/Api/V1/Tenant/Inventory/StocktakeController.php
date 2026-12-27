<?php

namespace App\Http\Controllers\Api\V1\Tenant\Inventory;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\Stocktake;
use App\Models\User;
use App\Services\Inventory\StocktakeService;
use App\Services\Tenancy\BranchScopeService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class StocktakeController extends Controller
{
    public function __construct(
        private readonly StocktakeService $stocktakeService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = Stocktake::query()
            ->with([
                'branch:id,code,name_ar,name_en',
                'category:id,code,name_ar,name_en',
                'adjustmentJournal:id,entry_number,status',
            ])
            ->withCount('lines')
            ->orderByDesc('created_at');

        if ($request->filled('status')) {
            $query->where('status', (string) $request->query('status'));
        }
        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'stocktakes' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Stocktakes loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'scope' => ['nullable', 'string', Rule::in(Stocktake::VALID_SCOPES)],
            'category_id' => ['nullable', 'uuid'],
            'item_ids' => ['nullable', 'array'],
            'item_ids.*' => ['uuid'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id'] ?? null);

        $stocktake = $this->stocktakeService->startStocktake($validated, $actor, $request);

        return ApiResponse::success(['stocktake' => $stocktake], 'Stocktake session started.', 201);
    }

    public function show(Request $request, Stocktake $stocktake): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $stocktake->branch_id);

        $stocktake->load([
            'branch:id,code,name_ar,name_en',
            'category:id,code,name_ar,name_en',
            'lines.item:id,sku,barcode,name_ar,name_en,unit',
            'lines.batch:id,batch_number,expiry_date',
            'adjustmentJournal:id,entry_number,status,total_debit,total_credit',
            'creator:id,name,email',
        ]);

        $hydrated = $this->stocktakeService->hydrateLivePreview($stocktake);

        return ApiResponse::success(['stocktake' => $hydrated], 'Stocktake loaded.');
    }

    public function updateCounts(Request $request, Stocktake $stocktake): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $stocktake->branch_id);

        $validated = $request->validate([
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.line_id' => ['nullable', 'uuid'],
            'lines.*.item_id' => ['nullable', 'uuid'],
            'lines.*.batch_id' => ['nullable', 'uuid'],
            'lines.*.counted_qty' => ['required', 'numeric', 'min:0'],
            'lines.*.notes' => ['nullable', 'string', 'max:500'],
        ]);

        $updated = $this->stocktakeService->updateCounts($stocktake, $validated['lines'], $actor);

        return ApiResponse::success(['stocktake' => $updated], 'Stocktake counts saved.');
    }

    public function post(Request $request, Stocktake $stocktake): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $stocktake->branch_id);

        $posted = $this->stocktakeService->postStocktake($stocktake, $actor, $request);

        return ApiResponse::success(['stocktake' => $posted], 'Stocktake posted and adjustment journal created.');
    }
}
