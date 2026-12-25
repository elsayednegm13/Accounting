<?php

use App\Core\Tenancy\TenantContext;
use App\Mail\SupportTicketReplyMail;
use App\Models\SuperAdmin;
use App\Models\SupportTicket;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

it('enforces strict PostgreSQL RLS isolation on support tickets and hides internal notes from tenants', function (): void {
    Mail::fake();

    $context = app(TenantContext::class);

    // 1. Public website visitor submits contact ticket (Fail-Closed SELECT remains intact)
    $websiteRes = $this->postJson('/api/v1/public/contact', [
        'requester_name' => 'Omar Visitor',
        'requester_email' => 'omar@visitor.test',
        'requester_phone' => '+966550001122',
        'requester_company' => 'Oasis Foods',
        'department' => 'sales',
        'priority' => 'high',
        'subject' => 'Requesting POS demo for 4 branches',
        'message' => 'We need offline POS and KDS for our restaurants.',
    ]);

    $websiteRes->assertCreated()
        ->assertJsonPath('success', true)
        ->assertJsonPath('data.ticket.source', SupportTicket::SOURCE_WEBSITE)
        ->assertJsonPath('data.ticket.department', 'sales');

    $websiteTicketId = $websiteRes->json('data.ticket.id');
    expect($websiteRes->json('data.ticket.ticket_number'))->toStartWith('TKT-');

    // Anonymous / cleared context MUST see 0 rows in support_tickets and support_ticket_messages
    $context->clear();
    expect(DB::connection('pgsql')->select('SELECT id FROM support_tickets'))->toHaveCount(0)
        ->and(DB::connection('pgsql')->select('SELECT id FROM support_ticket_messages'))->toHaveCount(0);

    // 2. Create Tenant A & Tenant B + users + tokens
    $tenantA = Tenant::query()->create(['name' => 'Tenant Alpha', 'slug' => 'ticket-alpha', 'status' => Tenant::STATUS_ACTIVE]);
    $tenantB = Tenant::query()->create(['name' => 'Tenant Beta', 'slug' => 'ticket-beta', 'status' => Tenant::STATUS_ACTIVE]);

    $userA = $context->runForTenant($tenantA, static fn (): User => User::query()->create([
        'name' => 'Alpha User',
        'email' => 'alpha@tenant.test',
        'password' => 'Password123!',
    ]));

    $userB = $context->runForTenant($tenantB, static fn (): User => User::query()->create([
        'name' => 'Beta User',
        'email' => 'beta@tenant.test',
        'password' => 'Password123!',
    ]));

    $tokenA = $userA->createToken('t-a', ['guard:tenant', 'tenant:'.$tenantA->id])->plainTextToken;
    $tokenB = $userB->createToken('t-b', ['guard:tenant', 'tenant:'.$tenantB->id])->plainTextToken;

    $headersA = ['X-Tenant-Slug' => 'ticket-alpha', 'Authorization' => 'Bearer '.$tokenA];
    $headersB = ['X-Tenant-Slug' => 'ticket-beta', 'Authorization' => 'Bearer '.$tokenB];

    // Tenant A opens ticket
    $ticketARes = $this->postJson('/api/v1/tenant/tickets', [
        'department' => 'technical',
        'priority' => 'urgent',
        'subject' => 'Alpha printer integration',
        'message' => 'Thermal printer 80mm question from Alpha.',
    ], $headersA)->assertCreated();
    $ticketAId = $ticketARes->json('data.ticket.id');

    // Tenant B opens ticket
    $ticketBRes = $this->postJson('/api/v1/tenant/tickets', [
        'department' => 'billing',
        'priority' => 'medium',
        'subject' => 'Beta invoice receipt',
        'message' => 'Need copy of subscription invoice for Beta.',
    ], $headersB)->assertCreated();
    $ticketBId = $ticketBRes->json('data.ticket.id');

    // 3. Super Admin logs in, sees ALL 3 tickets (website + Tenant A + Tenant B), replies publicly + adds internal note
    $superAdmin = SuperAdmin::query()->create([
        'name' => 'Support Lead',
        'email' => 'lead@platform.test',
        'password' => 'AdminPass123!',
        'is_active' => true,
    ]);
    $saToken = $superAdmin->createToken('sa', ['guard:super_admin'])->plainTextToken;
    $saHeaders = ['Authorization' => 'Bearer '.$saToken];

    $this->getJson('/api/v1/super-admin/tickets', $saHeaders)
        ->assertOk()
        ->assertJsonCount(3, 'data.tickets');

    // Filter by source=website
    $this->getJson('/api/v1/super-admin/tickets?source=website', $saHeaders)
        ->assertOk()
        ->assertJsonCount(1, 'data.tickets')
        ->assertJsonPath('data.tickets.0.id', $websiteTicketId);

    // Super Admin posts public reply to Tenant A -> queues SupportTicketReplyMail
    $this->postJson("/api/v1/super-admin/tickets/{$ticketAId}/replies", [
        'body' => 'Public answer: please enable 80mm thermal profile.',
        'is_internal_note' => false,
    ], $saHeaders)->assertCreated();

    Mail::assertQueued(SupportTicketReplyMail::class, static fn (SupportTicketReplyMail $mail): bool => $mail->hasTo('alpha@tenant.test'));

    // Super Admin posts INTERNAL note on Tenant A -> MUST NOT queue customer email
    $this->postJson("/api/v1/super-admin/tickets/{$ticketAId}/replies", [
        'body' => 'INTERNAL ONLY: check VIP SLA escalation.',
        'is_internal_note' => true,
    ], $saHeaders)->assertCreated();

    Mail::assertQueuedCount(1);

    // Super Admin sees all 3 messages (original + public reply + internal note)
    $this->getJson("/api/v1/super-admin/tickets/{$ticketAId}", $saHeaders)
        ->assertOk()
        ->assertJsonCount(3, 'data.ticket.messages');

    // 4. Tenant A isolation verification via API AND direct PostgreSQL raw SQL under RLS
    $this->getJson('/api/v1/tenant/tickets', $headersA)
        ->assertOk()
        ->assertJsonCount(1, 'data.tickets')
        ->assertJsonPath('data.tickets.0.id', $ticketAId);

    // Tenant A CANNOT access Tenant B's ticket or website ticket
    $this->getJson("/api/v1/tenant/tickets/{$ticketBId}", $headersA)->assertNotFound();
    $this->getJson("/api/v1/tenant/tickets/{$websiteTicketId}", $headersA)->assertNotFound();

    // Tenant A sees ONLY the 2 non-internal messages (internal note completely hidden)
    $showARes = $this->getJson("/api/v1/tenant/tickets/{$ticketAId}", $headersA)
        ->assertOk()
        ->assertJsonCount(2, 'data.ticket.messages');

    $bodiesA = collect($showARes->json('data.ticket.messages'))->pluck('body')->all();
    expect($bodiesA)->not->toContain('INTERNAL ONLY: check VIP SLA escalation.');

    // Direct PostgreSQL RLS raw query under Tenant A context proves DB-level isolation & internal note hiding
    $context->setTenant($tenantA);
    $rawTicketsA = DB::connection('pgsql')->select('SELECT id FROM support_tickets');
    $rawMessagesA = DB::connection('pgsql')->select('SELECT body, is_internal_note FROM support_ticket_messages');

    expect($rawTicketsA)->toHaveCount(1)
        ->and($rawTicketsA[0]->id)->toBe($ticketAId)
        ->and($rawMessagesA)->toHaveCount(2)
        ->and(collect($rawMessagesA)->every(static fn (object $m): bool => ! (bool) $m->is_internal_note))->toBeTrue();

    // Tenant A can post a follow-up reply to its own ticket
    $this->postJson("/api/v1/tenant/tickets/{$ticketAId}/replies", [
        'body' => 'Thanks, that resolved our printer issue!',
    ], $headersA)
        ->assertCreated()
        ->assertJsonCount(3, 'data.ticket.messages');
});
