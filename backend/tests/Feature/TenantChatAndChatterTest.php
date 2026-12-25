<?php

use App\Core\Tenancy\TenantContext;
use App\Events\ChatMessageSent;
use App\Events\ChatReactionToggled;
use App\Events\TenantNotificationCreated;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\TenantRole;
use App\Models\User;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;

it('gates internal chat by feature flag and supports DMs, groups, replies, mentions, attachments, reactions, notifications, Reverb events, and RLS chatter isolation', function (): void {
    Event::fake([
        ChatMessageSent::class,
        ChatReactionToggled::class,
        TenantNotificationCreated::class,
    ]);

    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);

    // Tenant with internal_chat DISABLED -> 403 on chat endpoints
    $disabledTenant = Tenant::query()->create([
        'name' => 'No Chat Co',
        'slug' => 'no-chat-co',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => ['accounting_core' => true, 'internal_chat' => false],
    ]);
    $disabledOwner = $context->runForTenant($disabledTenant, static function () use ($rbac, $disabledTenant): User {
        $u = User::query()->create(['name' => 'Disabled Owner', 'email' => 'owner@nochat.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($disabledTenant, $u);

        return $u;
    });
    $disabledToken = $disabledOwner->createToken('nc', ['guard:tenant', 'tenant:'.$disabledTenant->id])->plainTextToken;
    $this->getJson('/api/v1/tenant/chat/channels', [
        'X-Tenant-Slug' => 'no-chat-co',
        'Authorization' => 'Bearer '.$disabledToken,
    ])->assertForbidden();

    // Tenant A (internal_chat enabled) with Owner + Colleague, and Tenant B for cross-tenant RLS verification
    $tenantA = Tenant::query()->create([
        'name' => 'Chat Alpha',
        'slug' => 'chat-alpha',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => ['accounting_core' => true, 'internal_chat' => true],
    ]);
    $tenantB = Tenant::query()->create([
        'name' => 'Chat Beta',
        'slug' => 'chat-beta',
        'status' => Tenant::STATUS_ACTIVE,
        'features' => ['accounting_core' => true, 'internal_chat' => true],
    ]);

    $setupA = $context->runForTenant($tenantA, static function () use ($rbac, $tenantA): array {
        $owner = User::query()->create(['name' => 'Owner A', 'email' => 'owner@chata.test', 'password' => 'Password123!']);
        $prov = $rbac->provisionDefaultsForCurrentTenant($tenantA, $owner);

        $colleague = User::query()->create(['name' => 'Accountant A', 'email' => 'acc@chata.test', 'password' => 'Password123!']);
        $accRole = TenantRole::query()->where('code', 'accountant')->firstOrFail();
        $rbac->syncUserRoles($tenantA, $colleague, [$accRole->id]);

        return ['owner' => $owner, 'colleague' => $colleague, 'branch' => $prov['main_branch']];
    });

    $ownerB = $context->runForTenant($tenantB, static function () use ($rbac, $tenantB): User {
        $u = User::query()->create(['name' => 'Owner B', 'email' => 'owner@chatb.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantB, $u);

        return $u;
    });

    /** @var User $ownerA */
    $ownerA = $setupA['owner'];
    /** @var User $colleagueA */
    $colleagueA = $setupA['colleague'];
    /** @var Branch $branchA */
    $branchA = $setupA['branch'];

    $headersOwnerA = [
        'X-Tenant-Slug' => 'chat-alpha',
        'Authorization' => 'Bearer '.$ownerA->createToken('oa', ['guard:tenant', 'tenant:'.$tenantA->id])->plainTextToken,
    ];
    $headersColleagueA = [
        'X-Tenant-Slug' => 'chat-alpha',
        'Authorization' => 'Bearer '.$colleagueA->createToken('ca', ['guard:tenant', 'tenant:'.$tenantA->id])->plainTextToken,
    ];
    $headersOwnerB = [
        'X-Tenant-Slug' => 'chat-beta',
        'Authorization' => 'Bearer '.$ownerB->createToken('ob', ['guard:tenant', 'tenant:'.$tenantB->id])->plainTextToken,
    ];

    // 1. 1:1 Direct Message deduplication + Group channel creation
    $dm1 = $this->postJson('/api/v1/tenant/chat/channels', [
        'type' => 'direct',
        'member_ids' => [$colleagueA->id],
    ], $headersOwnerA)->assertCreated();

    $dm2 = $this->postJson('/api/v1/tenant/chat/channels', [
        'type' => 'direct',
        'member_ids' => [$colleagueA->id],
    ], $headersOwnerA)->assertCreated();

    expect($dm1->json('data.channel.id'))->toBe($dm2->json('data.channel.id'));

    $groupRes = $this->postJson('/api/v1/tenant/chat/channels', [
        'type' => 'group',
        'name' => 'Finance Desk',
        'description' => 'VAT & Closing discussions',
        'member_ids' => [$colleagueA->id],
    ], $headersOwnerA)->assertCreated();
    $groupChannelId = $groupRes->json('data.channel.id');

    // 2. Upload attachment & send message with smart #TKT mention
    $pdfUpload = $this->post('/api/v1/tenant/files', [
        'file' => UploadedFile::fake()->createWithContent('vat-summary.pdf', "%PDF-1.4\n%%EOF"),
        'category' => 'chat',
    ], array_merge($headersOwnerA, ['Accept' => 'application/json']))->assertCreated();
    $fileId = $pdfUpload->json('data.file.id');

    $msg1Res = $this->postJson("/api/v1/tenant/chat/channels/{$groupChannelId}/messages", [
        'body' => 'Please review #TKT-2026-0001 and #INV-2026-0042 asap.',
        'attachment_file_id' => $fileId,
    ], $headersOwnerA)->assertCreated();

    $msg1Id = $msg1Res->json('data.message.id');
    expect($msg1Res->json('data.message.mentions'))->toContain(['type' => 'support_ticket', 'ref' => '#TKT-2026-0001'])
        ->and($msg1Res->json('data.message.mentions'))->toContain(['type' => 'invoice', 'ref' => '#INV-2026-0042'])
        ->and($msg1Res->json('data.message.attachment.id'))->toBe($fileId)
        ->and($msg1Res->json('data.message.attachment.signed_url'))->not->toBeNull();

    Event::assertDispatched(ChatMessageSent::class, static fn (ChatMessageSent $e): bool => $e->channelId === $groupChannelId && $e->tenantId === $tenantA->id);

    // 3. Colleague replies to msg1 -> creates `chat_reply` notification for Owner A + dispatches Reverb event
    $replyRes = $this->postJson("/api/v1/tenant/chat/channels/{$groupChannelId}/messages", [
        'body' => 'Reviewed and confirmed!',
        'reply_to_message_id' => $msg1Id,
    ], $headersColleagueA)->assertCreated();

    expect($replyRes->json('data.message.reply_to.id'))->toBe($msg1Id)
        ->and($replyRes->json('data.message.reply_to.sender_name'))->toBe('Owner A');

    Event::assertDispatched(TenantNotificationCreated::class, static fn (TenantNotificationCreated $e): bool => $e->userId === $ownerA->id && $e->tenantId === $tenantA->id);

    // Owner A checks notifications -> unread_count === 1, then marks all read -> 0
    $notifRes = $this->getJson('/api/v1/tenant/notifications', $headersOwnerA)
        ->assertOk()
        ->assertJsonPath('data.unread_count', 1)
        ->assertJsonPath('data.notifications.0.type', 'chat_reply');

    $this->postJson('/api/v1/tenant/notifications/read-all', [], $headersOwnerA)->assertOk();
    $this->getJson('/api/v1/tenant/notifications', $headersOwnerA)
        ->assertOk()
        ->assertJsonPath('data.unread_count', 0);

    // 4. Toggle Emoji Reaction (add then remove)
    $this->postJson("/api/v1/tenant/chat/messages/{$msg1Id}/reactions", ['emoji' => '👍'], $headersColleagueA)
        ->assertOk()
        ->assertJsonPath('data.action', 'added')
        ->assertJsonPath('data.reactions.0.count', 1);

    $this->postJson("/api/v1/tenant/chat/messages/{$msg1Id}/reactions", ['emoji' => '👍'], $headersColleagueA)
        ->assertOk()
        ->assertJsonPath('data.action', 'removed')
        ->assertJsonCount(0, 'data.reactions');

    Event::assertDispatchedTimes(ChatReactionToggled::class, 2);

    // 5. Odoo DocumentChatter on Branch A (with attachment)
    $this->postJson("/api/v1/tenant/chatter/branch/{$branchA->id}", [
        'body' => 'Lease renewal approved for Main Branch.',
        'entry_type' => 'note',
        'attachment_file_id' => $fileId,
    ], $headersOwnerA)->assertCreated();

    $this->getJson("/api/v1/tenant/chatter/branch/{$branchA->id}", $headersOwnerA)
        ->assertOk()
        ->assertJsonPath('data.entries.0.body', 'Lease renewal approved for Main Branch.')
        ->assertJsonPath('data.entries.0.attachment.id', $fileId);

    // 6. Strict Cross-Tenant RLS Isolation on Chat & Chatter (API + raw SQL)
    $this->getJson("/api/v1/tenant/chat/channels/{$groupChannelId}/messages", $headersOwnerB)->assertNotFound();
    $this->postJson("/api/v1/tenant/chat/channels/{$groupChannelId}/messages", ['body' => 'Intruder'], $headersOwnerB)->assertNotFound();
    $this->getJson("/api/v1/tenant/chatter/branch/{$branchA->id}", $headersOwnerB)->assertNotFound();
    $this->postJson("/api/v1/tenant/chatter/branch/{$branchA->id}", ['body' => 'Intruder note'], $headersOwnerB)->assertNotFound();

    $context->setTenant($tenantB);
    expect(DB::connection('pgsql')->select('SELECT id FROM chat_channels'))->toHaveCount(0)
        ->and(DB::connection('pgsql')->select('SELECT id FROM chat_messages'))->toHaveCount(0)
        ->and(DB::connection('pgsql')->select('SELECT id FROM chatter_entries'))->toHaveCount(0);
});
