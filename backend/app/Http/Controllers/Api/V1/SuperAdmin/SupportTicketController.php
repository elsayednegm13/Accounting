<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\SuperAdmin;
use App\Models\SupportTicket;
use App\Models\SupportTicketMessage;
use App\Models\Tenant;
use App\Services\Platform\SupportTicketService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class SupportTicketController extends Controller
{
    public function __construct(
        private readonly SupportTicketService $ticketService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = SupportTicket::query()
            ->with(['tenant:id,name,slug', 'assignedAdmin:id,name,email'])
            ->withCount('messages');

        if ($source = trim((string) $request->query('source', ''))) {
            $query->where('source', $source);
        }

        if ($department = trim((string) $request->query('department', ''))) {
            $query->where('department', $department);
        }

        if ($priority = trim((string) $request->query('priority', ''))) {
            $query->where('priority', $priority);
        }

        if ($status = trim((string) $request->query('status', ''))) {
            $query->where('status', $status);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(static function ($q) use ($search): void {
                $q->where('ticket_number', 'ilike', "%{$search}%")
                    ->orWhere('subject', 'ilike', "%{$search}%")
                    ->orWhere('requester_name', 'ilike', "%{$search}%")
                    ->orWhere('requester_email', 'ilike', "%{$search}%");
            });
        }

        $paged = ApiPaginator::paginate($query->latest('created_at'), $request);

        return ApiResponse::success([
            'tickets' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Support tickets fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'source' => ['required', 'string', Rule::in(SupportTicket::SOURCES)],
            'tenant_id' => ['nullable', 'uuid', 'exists:tenants,id'],
            'requester_name' => ['required', 'string', 'max:150'],
            'requester_email' => ['required', 'string', 'email', 'max:190'],
            'requester_phone' => ['nullable', 'string', 'max:40'],
            'requester_company' => ['nullable', 'string', 'max:190'],
            'department' => ['required', 'string', Rule::in(SupportTicket::DEPARTMENTS)],
            'priority' => ['nullable', 'string', Rule::in(SupportTicket::PRIORITIES)],
            'subject' => ['required', 'string', 'max:200'],
            'message' => ['required', 'string', 'min:3', 'max:5000'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $ticket = DB::connection('pgsql')->transaction(function () use ($validated, $admin): SupportTicket {
            $tenantId = $validated['source'] === SupportTicket::SOURCE_TENANT ? ($validated['tenant_id'] ?? null) : null;
            $companyName = $validated['requester_company'] ?? ($tenantId ? Tenant::query()->find($tenantId)?->name : null);

            /** @var SupportTicket $created */
            $created = SupportTicket::query()->create([
                'ticket_number' => $this->ticketService->generateTicketNumber(),
                'source' => $validated['source'],
                'tenant_id' => $tenantId,
                'requester_name' => trim($validated['requester_name']),
                'requester_email' => strtolower(trim($validated['requester_email'])),
                'requester_phone' => $validated['requester_phone'] ?? null,
                'requester_company' => $companyName,
                'department' => $validated['department'],
                'priority' => $validated['priority'] ?? 'medium',
                'status' => 'open',
                'subject' => trim($validated['subject']),
                'assigned_to' => $admin->id,
                'last_reply_at' => now(),
            ]);

            SupportTicketMessage::query()->create([
                'ticket_id' => $created->id,
                'tenant_id' => $tenantId,
                'sender_type' => SupportTicketMessage::SENDER_SUPER_ADMIN,
                'sender_id' => $admin->id,
                'sender_name' => $admin->name,
                'body' => trim($validated['message']),
                'is_internal_note' => false,
            ]);

            return $created->load(['tenant:id,name,slug', 'messages']);
        });

        return ApiResponse::success(['ticket' => $ticket], 'Support ticket created.', 201);
    }

    public function show(SupportTicket $ticket): JsonResponse
    {
        return ApiResponse::success([
            'ticket' => $ticket->load(['tenant:id,name,slug', 'assignedAdmin:id,name,email', 'messages']),
        ], 'Support ticket fetched.');
    }

    public function update(Request $request, SupportTicket $ticket): JsonResponse
    {
        $validated = $request->validate([
            'department' => ['sometimes', 'string', Rule::in(SupportTicket::DEPARTMENTS)],
            'priority' => ['sometimes', 'string', Rule::in(SupportTicket::PRIORITIES)],
            'status' => ['sometimes', 'string', Rule::in(SupportTicket::STATUSES)],
            'assigned_to' => ['nullable', 'uuid', 'exists:super_admins,id'],
        ]);

        $oldValues = $ticket->only(['department', 'priority', 'status', 'assigned_to']);
        $ticket->update($validated);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $this->auditLogger->record(
            event: 'platform.support_ticket.updated',
            actor: $admin,
            auditable: $ticket,
            oldValues: $oldValues,
            newValues: $ticket->fresh()->only(['department', 'priority', 'status', 'assigned_to']),
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success([
            'ticket' => $ticket->fresh()->load(['tenant:id,name,slug', 'assignedAdmin:id,name,email', 'messages']),
        ], 'Support ticket updated.');
    }

    public function reply(Request $request, SupportTicket $ticket): JsonResponse
    {
        $validated = $request->validate([
            'body' => ['required', 'string', 'min:1', 'max:5000'],
            'is_internal_note' => ['nullable', 'boolean'],
            'status' => ['nullable', 'string', Rule::in(SupportTicket::STATUSES)],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $message = $this->ticketService->replyAsSuperAdmin(
            ticket: $ticket,
            admin: $admin,
            body: $validated['body'],
            isInternalNote: (bool) ($validated['is_internal_note'] ?? false),
            newStatus: $validated['status'] ?? null,
            request: $request,
        );

        return ApiResponse::success([
            'message' => $message,
            'ticket' => $ticket->fresh()->load(['tenant:id,name,slug', 'messages']),
        ], 'Reply posted successfully.', 201);
    }
}
