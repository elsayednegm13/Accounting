<?php

namespace App\Http\Controllers\Api\V1\Tenant\Pos;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\PosRegister;
use App\Models\PosSession;
use App\Models\User;
use App\Services\Pos\PosSessionService;
use App\Services\Tenancy\BranchScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PosSessionController extends Controller
{
    public function __construct(
        private readonly PosSessionService $sessionService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = PosSession::query()
            ->with([
                'register:id,code,name_ar,name_en,mode',
                'branch:id,code,name_ar,name_en',
                'opener:id,name',
                'closer:id,name',
                'closingJournalEntry:id,entry_number,status,total_debit,total_credit',
            ])
            ->orderByDesc('opened_at');

        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));

        if ($request->filled('register_id')) {
            $query->where('register_id', (string) $request->query('register_id'));
        }
        if ($request->filled('status')) {
            $query->where('status', (string) $request->query('status'));
        }

        return ApiResponse::success(['sessions' => $query->limit(100)->get()], 'POS sessions loaded.');
    }

    public function open(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'register_id' => ['required', 'uuid'],
            'opening_cash' => ['required', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        /** @var PosRegister $register */
        $register = PosRegister::query()->findOrFail($validated['register_id']);
        $this->branchScope->assertBranchAccess($actor, $register->branch_id);

        $session = $this->sessionService->openSession(
            register: $register,
            openingCash: (string) $validated['opening_cash'],
            actor: $actor,
            notes: $validated['notes'] ?? null,
            request: $request,
        );

        return ApiResponse::success(['session' => $session], 'POS session opened.', 201);
    }

    public function xReport(Request $request, PosSession $session): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $session->branch_id);

        return ApiResponse::success(
            ['x_report' => $this->sessionService->buildXReport($session)],
            'X-Report generated.'
        );
    }

    public function close(Request $request, PosSession $session): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $session->branch_id);

        $validated = $request->validate([
            'counted_cash' => ['required', 'numeric', 'min:0'],
            'pending_offline_count' => ['nullable', 'integer', 'min:0'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $closed = $this->sessionService->closeSession(
            session: $session,
            countedCash: (string) $validated['counted_cash'],
            notes: $validated['notes'] ?? null,
            pendingOfflineCount: (int) ($validated['pending_offline_count'] ?? 0),
            actor: $actor,
            request: $request,
        );

        return ApiResponse::success(['session' => $closed], 'POS session closed with Z-Report & aggregated journal.');
    }
}
