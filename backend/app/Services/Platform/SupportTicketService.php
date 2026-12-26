<?php

namespace App\Services\Platform;

use App\Core\Audit\AuditLogger;
use App\Mail\SupportTicketReplyMail;
use App\Models\SuperAdmin;
use App\Models\SuperAdminNotification;
use App\Models\SupportTicket;
use App\Models\SupportTicketMessage;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class SupportTicketService
{
    public function __construct(
        private readonly AuditLogger $auditLogger
    ) {}

    public function generateTicketNumber(): string
    {
        $row = DB::connection('pgsql')->selectOne("SELECT nextval('support_ticket_number_seq') AS seq");
        $seq = (int) ($row->seq ?? 1);

        return sprintf('TKT-%s-%04d', now()->format('Y'), $seq);
    }

    /**
     * Create a public website support/contact ticket under strict Fail-Closed RLS.
     * Uses plain INSERT without RETURNING so anonymous callers never need SELECT access on support_tickets.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function createWebsiteTicket(array $data): array
    {
        return DB::connection('pgsql')->transaction(function () use ($data): array {
            $ticketId = Str::uuid7()->toString();
            $messageId = Str::uuid7()->toString();
            $ticketNumber = $this->generateTicketNumber();
            $now = now();

            DB::connection('pgsql')->table('support_tickets')->insert([
                'id' => $ticketId,
                'ticket_number' => $ticketNumber,
                'source' => SupportTicket::SOURCE_WEBSITE,
                'tenant_id' => null,
                'user_id' => null,
                'requester_name' => trim((string) $data['requester_name']),
                'requester_email' => strtolower(trim((string) $data['requester_email'])),
                'requester_phone' => isset($data['requester_phone']) && trim((string) $data['requester_phone']) !== ''
                    ? trim((string) $data['requester_phone'])
                    : null,
                'requester_company' => isset($data['requester_company']) && trim((string) $data['requester_company']) !== ''
                    ? trim((string) $data['requester_company'])
                    : null,
                'department' => (string) $data['department'],
                'priority' => (string) ($data['priority'] ?? 'medium'),
                'status' => 'open',
                'subject' => trim((string) $data['subject']),
                'assigned_to' => null,
                'last_reply_at' => $now,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            DB::connection('pgsql')->table('support_ticket_messages')->insert([
                'id' => $messageId,
                'ticket_id' => $ticketId,
                'tenant_id' => null,
                'sender_type' => SupportTicketMessage::SENDER_VISITOR,
                'sender_id' => null,
                'sender_name' => trim((string) $data['requester_name']),
                'body' => trim((string) $data['message']),
                'is_internal_note' => false,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            return [
                'id' => $ticketId,
                'ticket_number' => $ticketNumber,
                'source' => SupportTicket::SOURCE_WEBSITE,
                'department' => (string) $data['department'],
                'priority' => (string) ($data['priority'] ?? 'medium'),
                'status' => 'open',
                'subject' => trim((string) $data['subject']),
            ];
        });
    }

    /**
     * Create a ticket from an authenticated Tenant user (isolated by tenant RLS).
     *
     * @param  array<string, mixed>  $data
     */
    public function createTenantTicket(Tenant $tenant, User $user, array $data, ?Request $request = null): SupportTicket
    {
        return DB::connection('pgsql')->transaction(function () use ($tenant, $user, $data, $request): SupportTicket {
            $now = now();

            /** @var SupportTicket $ticket */
            $ticket = SupportTicket::query()->create([
                'ticket_number' => $this->generateTicketNumber(),
                'source' => SupportTicket::SOURCE_TENANT,
                'tenant_id' => $tenant->id,
                'user_id' => $user->id,
                'requester_name' => $user->name,
                'requester_email' => $user->email,
                'requester_phone' => $data['requester_phone'] ?? null,
                'requester_company' => $tenant->name,
                'department' => (string) $data['department'],
                'priority' => (string) ($data['priority'] ?? 'medium'),
                'status' => 'open',
                'subject' => trim((string) $data['subject']),
                'last_reply_at' => $now,
            ]);

            SupportTicketMessage::query()->create([
                'ticket_id' => $ticket->id,
                'tenant_id' => $tenant->id,
                'sender_type' => SupportTicketMessage::SENDER_TENANT_USER,
                'sender_id' => $user->id,
                'sender_name' => $user->name,
                'body' => trim((string) $data['message']),
                'is_internal_note' => false,
            ]);

            $this->auditLogger->record(
                event: 'tenant.support_ticket.created',
                actor: $user,
                auditable: $ticket,
                newValues: ['ticket_number' => $ticket->ticket_number, 'department' => $ticket->department],
                request: $request,
                tenantId: $tenant->id,
            );

            app(SuperAdminNotificationService::class)->notifyAllAdmins(
                type: SuperAdminNotification::TYPE_NEW_TICKET,
                titleAr: "تذكرة دعم جديدة من {$tenant->name} ({$ticket->ticket_number})",
                titleEn: "New Support Ticket from {$tenant->name} ({$ticket->ticket_number})",
                bodyAr: $ticket->subject,
                bodyEn: $ticket->subject,
                actionUrl: '/tickets',
                data: ['ticket_id' => $ticket->id, 'ticket_number' => $ticket->ticket_number, 'tenant_id' => $tenant->id],
            );

            return $ticket->load(['messages' => static fn ($q) => $q->where('is_internal_note', false)]);
        });
    }

    /**
     * Super Admin replies to any ticket (public customer reply queued via Mail, or internal note hidden from tenant).
     */
    public function replyAsSuperAdmin(
        SupportTicket $ticket,
        SuperAdmin $admin,
        string $body,
        bool $isInternalNote = false,
        ?string $newStatus = null,
        ?Request $request = null
    ): SupportTicketMessage {
        return DB::connection('pgsql')->transaction(function () use ($ticket, $admin, $body, $isInternalNote, $newStatus, $request): SupportTicketMessage {
            /** @var SupportTicketMessage $message */
            $message = SupportTicketMessage::query()->create([
                'ticket_id' => $ticket->id,
                'tenant_id' => $ticket->tenant_id,
                'sender_type' => SupportTicketMessage::SENDER_SUPER_ADMIN,
                'sender_id' => $admin->id,
                'sender_name' => $admin->name,
                'body' => trim($body),
                'is_internal_note' => $isInternalNote,
            ]);

            $updates = ['last_reply_at' => now()];
            if ($newStatus !== null) {
                $updates['status'] = $newStatus;
            } elseif (! $isInternalNote && $ticket->status === 'open') {
                $updates['status'] = 'waiting_customer';
            }
            if ($ticket->assigned_to === null) {
                $updates['assigned_to'] = $admin->id;
            }

            $ticket->forceFill($updates)->save();

            if (! $isInternalNote) {
                Mail::to($ticket->requester_email)->queue(new SupportTicketReplyMail(
                    ticketNumber: $ticket->ticket_number,
                    subjectLine: $ticket->subject,
                    requesterName: $ticket->requester_name,
                    responderName: $admin->name,
                    replyBody: $message->body,
                    ticketStatus: $ticket->status,
                ));
            }

            $this->auditLogger->record(
                event: $isInternalNote ? 'platform.support_ticket.internal_note' : 'platform.support_ticket.replied',
                actor: $admin,
                auditable: $ticket,
                newValues: [
                    'ticket_number' => $ticket->ticket_number,
                    'is_internal_note' => $isInternalNote,
                    'status' => $ticket->status,
                ],
                request: $request,
                tenantId: null,
            );

            return $message;
        });
    }

    /**
     * Authenticated Tenant user replies to their own ticket (always public, never internal note).
     */
    public function replyAsTenant(
        SupportTicket $ticket,
        Tenant $tenant,
        User $user,
        string $body,
        ?Request $request = null
    ): SupportTicketMessage {
        return DB::connection('pgsql')->transaction(function () use ($ticket, $tenant, $user, $body, $request): SupportTicketMessage {
            /** @var SupportTicketMessage $message */
            $message = SupportTicketMessage::query()->create([
                'ticket_id' => $ticket->id,
                'tenant_id' => $tenant->id,
                'sender_type' => SupportTicketMessage::SENDER_TENANT_USER,
                'sender_id' => $user->id,
                'sender_name' => $user->name,
                'body' => trim($body),
                'is_internal_note' => false,
            ]);

            $ticket->forceFill([
                'last_reply_at' => now(),
                'status' => $ticket->status === 'waiting_customer' ? 'open' : $ticket->status,
            ])->save();

            $this->auditLogger->record(
                event: 'tenant.support_ticket.replied',
                actor: $user,
                auditable: $ticket,
                newValues: ['ticket_number' => $ticket->ticket_number],
                request: $request,
                tenantId: $tenant->id,
            );

            return $message;
        });
    }
}
