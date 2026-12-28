<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\SupportTicket;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Platform\SupportTicketService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class SupportTicketController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly SupportTicketService $ticketService,
    ) {}

    public function index(): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $tickets = SupportTicket::query()
            ->where('tenant_id', $tenant->id)
            ->latest('created_at')
            ->get();

        return ApiResponse::success(['tickets' => $tickets], 'Tenant support tickets fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'department' => ['required', 'string', Rule::in(SupportTicket::DEPARTMENTS)],
            'priority' => ['nullable', 'string', Rule::in(SupportTicket::PRIORITIES)],
            'subject' => ['required', 'string', 'max:200'],
            'message' => ['required', 'string', 'min:5', 'max:5000'],
            'requester_phone' => ['nullable', 'string', 'max:40'],
        ]);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        /** @var User $user */
        $user = $request->user('tenant');

        $ticket = $this->ticketService->createTenantTicket($tenant, $user, $validated, $request);

        return ApiResponse::success(['ticket' => $ticket], 'Support ticket created.', 201);
    }

    public function show(string $ticketId): JsonResponse
    {
        if (! Str::isUuid($ticketId)) {
            return ApiResponse::error('Support ticket not found.', 404);
        }

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        /** @var SupportTicket|null $ticket */
        $ticket = SupportTicket::query()
            ->where('tenant_id', $tenant->id)
            ->whereKey($ticketId)
            ->with(['messages' => static fn ($q) => $q->where('is_internal_note', false)])
            ->first();

        if ($ticket === null) {
            return ApiResponse::error('Support ticket not found.', 404);
        }

        return ApiResponse::success(['ticket' => $ticket], 'Support ticket fetched.');
    }

    public function reply(Request $request, string $ticketId): JsonResponse
    {
        if (! Str::isUuid($ticketId)) {
            return ApiResponse::error('Support ticket not found.', 404);
        }

        $validated = $request->validate([
            'body' => ['required', 'string', 'min:1', 'max:5000'],
        ]);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        /** @var User $user */
        $user = $request->user('tenant');

        /** @var SupportTicket|null $ticket */
        $ticket = SupportTicket::query()
            ->where('tenant_id', $tenant->id)
            ->whereKey($ticketId)
            ->first();

        if ($ticket === null) {
            return ApiResponse::error('Support ticket not found.', 404);
        }

        $message = $this->ticketService->replyAsTenant($ticket, $tenant, $user, $validated['body'], $request);

        return ApiResponse::success([
            'message' => $message,
            'ticket' => $ticket->fresh()->load(['messages' => static fn ($q) => $q->where('is_internal_note', false)]),
        ], 'Reply added successfully.', 201);
    }
}
