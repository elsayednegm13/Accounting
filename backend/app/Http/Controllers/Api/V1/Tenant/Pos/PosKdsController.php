<?php

namespace App\Http\Controllers\Api\V1\Tenant\Pos;

use App\Core\Http\ApiResponse;
use App\Events\PosKitchenTicketUpdated;
use App\Http\Controllers\Controller;
use App\Models\PosKitchenTicket;
use App\Models\User;
use App\Services\Tenancy\BranchScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PosKdsController extends Controller
{
    public function __construct(
        private readonly BranchScopeService $branchScope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = PosKitchenTicket::query()
            ->with(['order:id,order_number,service_type,notes'])
            ->orderBy('created_at');

        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));
        if ($request->filled('station') && $request->query('station') !== 'all') {
            $query->where('station', (string) $request->query('station'));
        }
        if ($request->filled('status')) {
            $statuses = array_filter(array_map('trim', explode(',', (string) $request->query('status'))));
            if ($statuses !== []) {
                $query->whereIn('status', $statuses);
            }
        } else {
            // Default active KDS board shows pending, preparing, ready
            $query->whereIn('status', ['pending', 'preparing', 'ready']);
        }

        return ApiResponse::success(['tickets' => $query->limit(100)->get()], 'KDS tickets loaded.');
    }

    public function updateStatus(Request $request, PosKitchenTicket $ticket): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $ticket->branch_id);

        $validated = $request->validate([
            'status' => ['required', 'string', Rule::in(PosKitchenTicket::STATUSES)],
        ]);

        $status = $validated['status'];
        $patch = ['status' => $status];

        if ($status === 'preparing' && $ticket->started_at === null) {
            $patch['started_at'] = now();
        } elseif ($status === 'ready') {
            $patch['started_at'] = $ticket->started_at ?? now();
            $patch['ready_at'] = now();
        } elseif ($status === 'served') {
            $patch['served_at'] = now();
        }

        $ticket->update($patch);
        $fresh = $ticket->fresh(['order:id,order_number,service_type,notes']);

        event(PosKitchenTicketUpdated::fromModel($fresh));

        return ApiResponse::success(['ticket' => $fresh], 'KDS ticket status updated.');
    }
}
