<?php

namespace App\Services\TenantHub;

use App\Core\Http\ApiResponse;
use App\Events\ChatMessageSent;
use App\Events\ChatReactionToggled;
use App\Events\TenantNotificationCreated;
use App\Models\ChatChannel;
use App\Models\ChatChannelMember;
use App\Models\ChatMessage;
use App\Models\ChatMessageReaction;
use App\Models\Tenant;
use App\Models\TenantFile;
use App\Models\TenantNotification;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;

class ChatService
{
    public function __construct(
        private readonly TenantFileService $fileService
    ) {}

    /**
     * Create a 1:1 direct channel (reusing existing direct channel between the same 2 members) or a group channel.
     *
     * @param  list<string>  $memberIds
     */
    public function createChannel(
        Tenant $tenant,
        User $creator,
        string $type,
        array $memberIds,
        ?string $name = null,
        ?string $description = null
    ): ChatChannel {
        $normalizedMembers = array_values(array_unique(array_merge([$creator->id], $memberIds)));

        // Verify every invited member belongs to the current tenant (also enforced by RLS on users)
        $validCount = User::query()->whereIn('id', $normalizedMembers)->count();
        if ($validCount !== count($normalizedMembers)) {
            throw new HttpResponseException(ApiResponse::error('One or more selected members do not exist in this company.', 422));
        }

        if ($type === ChatChannel::TYPE_DIRECT) {
            if (count($normalizedMembers) !== 2) {
                throw new HttpResponseException(ApiResponse::error('Direct channel must include exactly one colleague.', 422));
            }

            $existing = ChatChannel::query()
                ->where('type', ChatChannel::TYPE_DIRECT)
                ->whereHas('members', static fn ($q) => $q->where('user_id', $normalizedMembers[0]))
                ->whereHas('members', static fn ($q) => $q->where('user_id', $normalizedMembers[1]))
                ->first();

            if ($existing !== null) {
                return $existing->load(['members.user:id,name,email,job_title']);
            }
        }

        return DB::connection('pgsql')->transaction(function () use ($creator, $type, $normalizedMembers, $name, $description): ChatChannel {
            /** @var ChatChannel $channel */
            $channel = ChatChannel::query()->create([
                'type' => $type,
                'name' => $type === ChatChannel::TYPE_GROUP ? trim((string) $name) : null,
                'description' => $description !== null ? trim($description) : null,
                'created_by' => $creator->id,
                'last_message_at' => now(),
            ]);

            foreach ($normalizedMembers as $uid) {
                ChatChannelMember::query()->create([
                    'channel_id' => $channel->id,
                    'user_id' => $uid,
                    'role' => $uid === $creator->id ? 'admin' : 'member',
                    'last_read_at' => $uid === $creator->id ? now() : null,
                ]);
            }

            return $channel->load(['members.user:id,name,email,job_title']);
        });
    }

    public function assertChannelMember(ChatChannel $channel, User $user): ChatChannelMember
    {
        /** @var ChatChannelMember|null $member */
        $member = ChatChannelMember::query()
            ->where('channel_id', $channel->id)
            ->where('user_id', $user->id)
            ->first();

        if ($member === null) {
            throw new HttpResponseException(ApiResponse::error('You are not a member of this chat channel.', 403));
        }

        return $member;
    }

    /**
     * Extract document tags (#TKT-2026-0001, #INV-2026-0001, #EXP-0001) and email @mentions from message body.
     *
     * @return list<array{type: string, ref: string}>
     */
    public function extractMentions(?string $body): array
    {
        if (! is_string($body) || trim($body) === '') {
            return [];
        }

        $mentions = [];

        if (preg_match_all('/#([A-Z]{2,6}-\d{2,4}(?:-\d{1,6})?)/', $body, $docMatches)) {
            foreach (array_unique($docMatches[0]) as $tag) {
                $prefix = strtoupper(explode('-', ltrim($tag, '#'))[0] ?? 'DOC');
                $docType = match ($prefix) {
                    'TKT' => 'support_ticket',
                    'INV' => 'invoice',
                    'CN' => 'credit_note',
                    'QT' => 'quote',
                    'EXP' => 'expense',
                    'PAY' => 'payment',
                    'REC' => 'receipt',
                    'JE' => 'journal_entry',
                    'PO' => 'purchase_order',
                    'PB' => 'purchase_bill',
                    'PR' => 'purchase_return',
                    default => 'document',
                };
                $mentions[] = ['type' => $docType, 'ref' => $tag];
            }
        }

        if (preg_match_all('/@([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/', $body, $emailMatches)) {
            foreach (array_unique($emailMatches[1]) as $email) {
                $mentions[] = ['type' => 'user_email', 'ref' => strtolower($email)];
            }
        }

        return $mentions;
    }

    /**
     * Send a chat message with optional reply quote, file attachment, smart mentions, Reverb broadcast, and notifications.
     *
     * @return array<string, mixed>
     */
    public function sendMessage(
        Tenant $tenant,
        ChatChannel $channel,
        User $sender,
        ?string $body,
        ?string $replyToMessageId = null,
        ?string $attachmentFileId = null
    ): array {
        $this->assertChannelMember($channel, $sender);

        $trimmedBody = $body !== null ? trim($body) : null;
        if (($trimmedBody === null || $trimmedBody === '') && $attachmentFileId === null) {
            throw new HttpResponseException(ApiResponse::error('Message body or attachment is required.', 422));
        }

        /** @var ChatMessage|null $replyTarget */
        $replyTarget = null;
        if ($replyToMessageId !== null) {
            $replyTarget = ChatMessage::query()
                ->where('channel_id', $channel->id)
                ->whereKey($replyToMessageId)
                ->first();

            if ($replyTarget === null) {
                throw new HttpResponseException(ApiResponse::error('Replied message not found in this channel.', 422));
            }
        }

        if ($attachmentFileId !== null) {
            $fileExists = TenantFile::query()->whereKey($attachmentFileId)->exists();
            if (! $fileExists) {
                throw new HttpResponseException(ApiResponse::error('Attachment file not found in this company.', 422));
            }
        }

        $mentions = $this->extractMentions($trimmedBody);

        /** @var ChatMessage $message */
        $message = DB::connection('pgsql')->transaction(function () use (
            $channel,
            $sender,
            $replyTarget,
            $trimmedBody,
            $mentions,
            $attachmentFileId
        ): ChatMessage {
            $created = ChatMessage::query()->create([
                'channel_id' => $channel->id,
                'sender_id' => $sender->id,
                'reply_to_message_id' => $replyTarget?->id,
                'body' => $trimmedBody,
                'mentions' => $mentions,
                'attachment_file_id' => $attachmentFileId,
            ]);

            $channel->forceFill(['last_message_at' => now()])->save();

            ChatChannelMember::query()
                ->where('channel_id', $channel->id)
                ->where('user_id', $sender->id)
                ->update(['last_read_at' => now()]);

            return $created;
        });

        $payload = $this->formatMessage($tenant, $message->load([
            'sender:id,name,email,job_title',
            'replyTo.sender:id,name,email',
            'attachment',
            'reactions',
        ]));

        event(ChatMessageSent::fromModel($message, $payload));

        // Notify replied message author if replying to a colleague
        if ($replyTarget !== null && $replyTarget->sender_id !== $sender->id) {
            $notif = TenantNotification::query()->create([
                'user_id' => $replyTarget->sender_id,
                'type' => 'chat_reply',
                'title_ar' => "رد {$sender->name} على رسالتك",
                'title_en' => "{$sender->name} replied to your message",
                'body_ar' => $trimmedBody ?? 'مرفق جديد',
                'body_en' => $trimmedBody ?? 'New attachment',
                'action_url' => "/chat?channel={$channel->id}",
                'data' => [
                    'channel_id' => $channel->id,
                    'message_id' => $message->id,
                    'reply_to_message_id' => $replyTarget->id,
                ],
            ]);

            event(TenantNotificationCreated::fromModel($notif));
        }

        // Notify explicitly @email mentioned colleagues in the same tenant
        $mentionedEmails = collect($mentions)
            ->where('type', 'user_email')
            ->pluck('ref')
            ->unique()
            ->all();

        if ($mentionedEmails !== []) {
            // Strictly restrict @mention notifications to verified members of THIS channel
            // so private/direct room messages never leak to non-members.
            $channelMemberIds = ChatChannelMember::query()
                ->where('channel_id', $channel->id)
                ->pluck('user_id')
                ->all();

            $mentionedUsers = $channelMemberIds !== []
                ? User::query()
                    ->whereIn('email', $mentionedEmails)
                    ->whereIn('id', $channelMemberIds)
                    ->where('id', '!=', $sender->id)
                    ->get(['id'])
                : collect();

            foreach ($mentionedUsers as $mentioned) {
                if ($replyTarget !== null && $mentioned->id === $replyTarget->sender_id) {
                    continue;
                }

                $notif = TenantNotification::query()->create([
                    'user_id' => $mentioned->id,
                    'type' => 'chat_mention',
                    'title_ar' => "أشار إليك {$sender->name} في المحادثة",
                    'title_en' => "{$sender->name} mentioned you in chat",
                    'body_ar' => $trimmedBody ?? '',
                    'body_en' => $trimmedBody ?? '',
                    'action_url' => "/chat?channel={$channel->id}",
                    'data' => [
                        'channel_id' => $channel->id,
                        'message_id' => $message->id,
                    ],
                ]);

                event(TenantNotificationCreated::fromModel($notif));
            }
        }

        return $payload;
    }

    /**
     * Toggle an emoji reaction on a chat message (adds if absent, removes if present).
     *
     * @return array{action: string, reactions: list<array{emoji: string, count: int, user_ids: list<string>}>}
     */
    public function toggleReaction(Tenant $tenant, ChatMessage $message, User $user, string $emoji): array
    {
        $channel = ChatChannel::query()->findOrFail($message->channel_id);
        $this->assertChannelMember($channel, $user);

        $normalizedEmoji = trim($emoji);

        $existing = ChatMessageReaction::query()
            ->where('message_id', $message->id)
            ->where('user_id', $user->id)
            ->where('emoji', $normalizedEmoji)
            ->first();

        if ($existing !== null) {
            $existing->delete();
            $action = 'removed';
        } else {
            ChatMessageReaction::query()->create([
                'message_id' => $message->id,
                'user_id' => $user->id,
                'emoji' => $normalizedEmoji,
            ]);
            $action = 'added';
        }

        $summary = $this->summarizeReactions($message->reactions()->get());

        event(new ChatReactionToggled(
            tenantId: $tenant->id,
            channelId: $channel->id,
            messageId: $message->id,
            userId: $user->id,
            emoji: $normalizedEmoji,
            action: $action,
            reactionsSummary: $summary,
        ));

        return [
            'action' => $action,
            'reactions' => $summary,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function formatMessage(Tenant $tenant, ChatMessage $message): array
    {
        $attachment = null;
        if ($message->attachment !== null) {
            $attachment = [
                'id' => $message->attachment->id,
                'original_name' => $message->attachment->original_name,
                'mime_type' => $message->attachment->mime_type,
                'size_bytes' => $message->attachment->size_bytes,
                'signed_url' => $this->fileService->generateSignedDownloadUrl($tenant, $message->attachment),
            ];
        }

        return [
            'id' => $message->id,
            'channel_id' => $message->channel_id,
            'sender_id' => $message->sender_id,
            'sender' => $message->sender ? [
                'id' => $message->sender->id,
                'name' => $message->sender->name,
                'email' => $message->sender->email,
                'job_title' => $message->sender->job_title,
            ] : null,
            'reply_to_message_id' => $message->reply_to_message_id,
            'reply_to' => $message->replyTo ? [
                'id' => $message->replyTo->id,
                'body' => $message->replyTo->body,
                'sender_name' => $message->replyTo->sender?->name,
            ] : null,
            'body' => $message->body,
            'mentions' => $message->mentions ?? [],
            'attachment' => $attachment,
            'reactions' => $this->summarizeReactions($message->reactions),
            'created_at' => $message->created_at?->toIso8601String(),
        ];
    }

    /**
     * @param  iterable<ChatMessageReaction>  $reactions
     * @return list<array{emoji: string, count: int, user_ids: list<string>}>
     */
    public function summarizeReactions(iterable $reactions): array
    {
        $grouped = [];
        foreach ($reactions as $reaction) {
            $emoji = $reaction->emoji;
            if (! isset($grouped[$emoji])) {
                $grouped[$emoji] = [
                    'emoji' => $emoji,
                    'count' => 0,
                    'user_ids' => [],
                ];
            }
            $grouped[$emoji]['count']++;
            $grouped[$emoji]['user_ids'][] = $reaction->user_id;
        }

        return array_values($grouped);
    }
}
