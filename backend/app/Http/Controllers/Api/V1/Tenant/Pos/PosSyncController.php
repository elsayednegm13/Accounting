<?php

namespace App\Http\Controllers\Api\V1\Tenant\Pos;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\PosRegister;
use App\Models\PosSession;
use App\Models\User;
use App\Services\Pos\PosSyncService;
use App\Services\Tenancy\BranchScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PosSyncController extends Controller
{
    public function __construct(
        private readonly PosSyncService $syncService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function bootstrapSnapshot(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $register = $request->filled('register_id')
            ? PosRegister::query()->findOrFail((string) $request->query('register_id'))
            : null;

        return ApiResponse::success(
            $this->syncService->getBootstrapSnapshot($register, $actor),
            'POS offline snapshot loaded.'
        );
    }

    public function syncOrders(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'orders' => ['required', 'array', 'min:1', 'max:200'],
            'orders.*.session_id' => ['required', 'uuid'],
            'orders.*.client_uuid' => ['required', 'uuid'],
            'orders.*.idempotency_key' => ['required', 'string', 'max:100'],
            'orders.*.offline_created_at' => ['nullable', 'date'],
            'orders.*.contact_id' => ['nullable', 'uuid'],
            'orders.*.service_type' => ['nullable', 'string'],
            'orders.*.table_id' => ['nullable', 'uuid'],
            'orders.*.manager_pin' => ['nullable', 'string'],
            'orders.*.notes' => ['nullable', 'string', 'max:1000'],
            'orders.*.lines' => ['required', 'array', 'min:1'],
            'orders.*.payments' => ['required', 'array', 'min:1'],
        ]);

        // Verify branch access on every referenced POS session before syncing
        $sessionIds = array_values(array_unique(array_column($validated['orders'], 'session_id')));
        $sessions = PosSession::query()->whereIn('id', $sessionIds)->get(['id', 'branch_id']);
        foreach ($sessions as $sess) {
            $this->branchScope->assertBranchAccess($actor, $sess->branch_id);
        }

        $batchResult = $this->syncService->syncOfflineOrders($validated['orders'], $actor, $request);

        return ApiResponse::success($batchResult, 'Offline POS orders batch processed.');
    }
}
