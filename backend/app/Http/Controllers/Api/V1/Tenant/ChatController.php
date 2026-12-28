<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\ChatChannel;
use App\Models\ChatChannelMember;
use App\Models\ChatMessage;
use App\Models\Tenant;
use App\Models\User;
use App\Services\TenantHub\ChatService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ChatController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly ChatService $chatService,
    ) {}

    public function channels(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user('tenant');

        $channelModels = ChatChannel::query()
            ->whereHas('members', static fn ($q) => $q->where('user_id', $user->id))
            ->with(['members.user:id,name,email,job_title'])
            ->orderByDesc('last_message_at')
            ->get();

        // Single batched SQL query for unread counts across all user channels (eliminates N+1)
        $channelIds = $channelModels->pluck('id')->all();
        $unreadByChannel = $channelIds !== []
            ? DB::connection('pgsql')
                ->table('chat_messages as cm')
                ->join('chat_channel_members as m', static function ($join) use ($user): void {
                    $join->on('m.channel_id', '=', 'cm.channel_id')
                        ->where('m.user_id', '=', $user->id);
                })
                ->whereIn('cm.channel_id', $channelIds)
                ->where('cm.sender_id', '!=', $user->id)
                ->where(static function ($q): void {
                    $q->whereNull('m.last_read_at')
                        ->orWhereColumn('cm.created_at', '>', 'm.last_read_at');
                })
                ->selectRaw('cm.channel_id, COUNT(*) as unread_count')
                ->groupBy('cm.channel_id')
                ->pluck('unread_count', 'cm.channel_id')
                ->map(static fn ($v): int => (int) $v)
                ->all()
            : [];

        $channels = $channelModels->map(static function (ChatChannel $channel) use ($unreadByChannel): array {
            return [
                'id' => $channel->id,
                'type' => $channel->type,
                'name' => $channel->name,
                'description' => $channel->description,
                'last_message_at' => $channel->last_message_at?->toIso8601String(),
                'unread_count' => $unreadByChannel[$channel->id] ?? 0,
                'members' => $channel->members->map(static fn (ChatChannelMember $m): array => [
                    'user_id' => $m->user_id,
                    'role' => $m->role,
                    'name' => $m->user?->name,
                    'email' => $m->user?->email,
                    'job_title' => $m->user?->job_title,
                ])->values(),
            ];
        });

        $colleagues = User::query()
            ->where('is_active', true)
            ->where('id', '!=', $user->id)
            ->orderBy('name')
            ->get(['id', 'name', 'email', 'job_title']);

        return ApiResponse::success([
            'channels' => $channels,
            'colleagues' => $colleagues,
        ], 'Chat channels fetched.');
    }

    public function storeChannel(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'string', Rule::in([ChatChannel::TYPE_DIRECT, ChatChannel::TYPE_GROUP])],
            'name' => ['nullable', 'required_if:type,group', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'member_ids' => ['required', 'array', 'min:1'],
            'member_ids.*' => ['uuid'],
        ]);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        $channel = $this->chatService->createChannel(
            tenant: $tenant,
            creator: $user,
            type: $validated['type'],
            memberIds: $validated['member_ids'],
            name: $validated['name'] ?? null,
            description: $validated['description'] ?? null,
        );

        return ApiResponse::success(['channel' => $channel], 'Chat channel ready.', 201);
    }

    public function messages(Request $request, ChatChannel $channel): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        $this->chatService->assertChannelMember($channel, $user);

        $perPage = min(100, max(10, (int) $request->query('per_page', 50)));

        $paginator = ChatMessage::query()
            ->where('channel_id', $channel->id)
            ->with(['sender:id,name,email,job_title', 'replyTo.sender:id,name,email', 'attachment', 'reactions'])
            ->orderBy('created_at')
            ->paginate($perPage);

        $items = collect($paginator->items())
            ->map(fn (ChatMessage $msg): array => $this->chatService->formatMessage($tenant, $msg))
            ->values();

        return ApiResponse::success([
            'messages' => $items,
            'pagination' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'total' => $paginator->total(),
            ],
        ], 'Channel messages fetched.');
    }

    public function storeMessage(Request $request, ChatChannel $channel): JsonResponse
    {
        $validated = $request->validate([
            'body' => ['nullable', 'string', 'max:5000'],
            'reply_to_message_id' => ['nullable', 'uuid'],
            'attachment_file_id' => ['nullable', 'uuid'],
        ]);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        $message = $this->chatService->sendMessage(
            tenant: $tenant,
            channel: $channel,
            sender: $user,
            body: $validated['body'] ?? null,
            replyToMessageId: $validated['reply_to_message_id'] ?? null,
            attachmentFileId: $validated['attachment_file_id'] ?? null,
        );

        return ApiResponse::success(['message' => $message], 'Message sent.', 201);
    }

    public function markRead(Request $request, ChatChannel $channel): JsonResponse
    {
        /** @var User $user */
        $user = $request->user('tenant');

        $member = $this->chatService->assertChannelMember($channel, $user);
        $member->forceFill(['last_read_at' => now()])->save();

        return ApiResponse::success(['last_read_at' => $member->last_read_at?->toIso8601String()], 'Channel marked as read.');
    }

    public function toggleReaction(Request $request, ChatMessage $message): JsonResponse
    {
        $validated = $request->validate([
            'emoji' => ['required', 'string', 'max:32'],
        ]);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        $result = $this->chatService->toggleReaction($tenant, $message, $user, $validated['emoji']);

        return ApiResponse::success($result, 'Reaction updated.');
    }
}
