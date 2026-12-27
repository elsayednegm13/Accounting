<?php

namespace App\Http\Controllers\Api\V1\Tenant\Pos;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\PosCashMovement;
use App\Models\PosSession;
use App\Models\User;
use App\Services\Pos\PosCashMovementService;
use App\Services\Tenancy\BranchScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PosCashMovementController extends Controller
{
    public function __construct(
        private readonly PosCashMovementService $cashMovementService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function index(Request $request, PosSession $session): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $session->branch_id);

        $movements = PosCashMovement::query()
            ->where('session_id', $session->id)
            ->with([
                'counterAccount:id,code,name_ar,name_en',
                'creator:id,name',
                'approver:id,name',
                'journalEntry:id,entry_number,status',
            ])
            ->orderByDesc('created_at')
            ->get();

        return ApiResponse::success([
            'movements' => $movements,
            'cash_in_total' => (string) $session->cash_in_total,
            'cash_out_total' => (string) $session->cash_out_total,
        ], 'POS cash movements loaded.');
    }

    public function store(Request $request, PosSession $session): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $session->branch_id);

        $validated = $request->validate([
            'movement_type' => ['required', 'string', Rule::in(PosCashMovement::VALID_TYPES)],
            'amount' => ['required', 'numeric', 'gt:0'],
            'reason' => ['required', 'string', 'min:2', 'max:255'],
            'counter_account_id' => ['required', 'uuid'],
            'manager_pin' => ['nullable', 'string', 'max:10'],
        ]);

        $movement = $this->cashMovementService->record($session, $validated, $actor, $request);

        return ApiResponse::success([
            'movement' => $movement,
            'session' => $session->fresh(),
        ], 'POS cash movement recorded and posted.', 201);
    }
}
