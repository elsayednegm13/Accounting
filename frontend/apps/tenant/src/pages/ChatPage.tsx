import * as React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Download,
  Hash,
  MessageSquare,
  Paperclip,
  Plus,
  Reply,
  Send,
  SmilePlus,
  Users,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  PageHeader,
  cn,
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import {
  downloadSignedFile,
  fetchSignedFileBlobUrl,
  tenantApi,
  type ChatChannelDto,
  type ChatMessageDto,
  type ChatReactionSummaryDto,
  type TenantFileDto,
} from '../lib/api';

const QUICK_EMOJIS = ['👍', '❤️', '🎉', '✅', '👀', '🔥'] as const;
const SWIPE_THRESHOLD_PX = 48;

function PrivateImagePreview({ file }: { file: TenantFileDto }): React.JSX.Element {
  const [src, setSrc] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    void fetchSignedFileBlobUrl(file.signed_url)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setSrc(url);
      })
      .catch(() => {
        // Fallback to download card
      });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [file.signed_url]);

  if (!src) {
    return (
      <span className="text-xs text-ink-muted">{file.original_name}</span>
    );
  }

  return (
    <img
      src={src}
      alt={file.original_name}
      className="mt-2 max-h-48 rounded-brand border border-edge-subtle object-contain"
    />
  );
}

interface MessageBubbleProps {
  message: ChatMessageDto;
  isOwn: boolean;
  isAr: boolean;
  currentUserId: string;
  onReply: (message: ChatMessageDto) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onMentionClick: (ref: string) => void;
}

function renderBodyWithSmartMentions(
  body: string,
  onMentionClick: (ref: string) => void
): React.ReactNode {
  const parts = body.split(/(#[A-Z]{2,6}-\d{2,4}(?:-\d{1,6})?)/g);
  return parts.map((part, idx) => {
    if (/^#[A-Z]{2,6}-\d{2,4}(?:-\d{1,6})?$/.test(part)) {
      return (
        <button
          key={`${part}-${idx}`}
          type="button"
          onClick={() => onMentionClick(part)}
          data-testid={`mention-badge-${part}`}
          className="mx-0.5 inline-flex items-center rounded bg-brand-primary-soft px-1.5 py-0.5 font-mono text-xs font-semibold text-brand-primary-soft-foreground hover:underline cursor-pointer"
        >
          {part}
        </button>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function ChatMessageBubble({
  message,
  isOwn,
  isAr,
  currentUserId,
  onReply,
  onToggleReaction,
  onMentionClick,
}: MessageBubbleProps): React.JSX.Element {
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [swipeOffset, setSwipeOffset] = React.useState(0);
  const swipeStartRef = React.useRef<{ x: number; y: number } | null>(null);

  const handleSwipeStart = (clientX: number, clientY: number): void => {
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) {
      return;
    }
    swipeStartRef.current = { x: clientX, y: clientY };
  };

  const handleSwipeMove = (clientX: number, clientY: number): void => {
    if (!swipeStartRef.current || !Number.isFinite(clientX) || !Number.isFinite(clientY)) {
      return;
    }
    const dx = clientX - swipeStartRef.current.x;
    const dy = clientY - swipeStartRef.current.y;
    if (Math.abs(dy) > Math.abs(dx) * 1.2) {
      return;
    }
    const directional = Math.max(-72, Math.min(72, dx));
    setSwipeOffset(directional);
  };

  const handleSwipeEnd = (clientX: number, clientY: number): void => {
    if (!swipeStartRef.current || !Number.isFinite(clientX) || !Number.isFinite(clientY)) {
      swipeStartRef.current = null;
      setSwipeOffset(0);
      return;
    }
    const dx = clientX - swipeStartRef.current.x;
    const dy = clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;
    setSwipeOffset(0);

    if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy)) {
      onReply(message);
    }
  };

  const isImage = Boolean(message.attachment?.mime_type.startsWith('image/'));

  return (
    <div
      data-testid={`chat-message-${message.id}`}
      onPointerDown={(e) => handleSwipeStart(e.clientX, e.clientY)}
      onPointerMove={(e) => handleSwipeMove(e.clientX, e.clientY)}
      onPointerUp={(e) => handleSwipeEnd(e.clientX, e.clientY)}
      onPointerCancel={() => {
        swipeStartRef.current = null;
        setSwipeOffset(0);
      }}
      onTouchStart={(e) => {
        const touch = e.touches[0];
        if (touch) {
          handleSwipeStart(touch.clientX, touch.clientY);
        }
      }}
      onTouchMove={(e) => {
        const touch = e.touches[0];
        if (touch) {
          handleSwipeMove(touch.clientX, touch.clientY);
        }
      }}
      onTouchEnd={(e) => {
        const touch = e.changedTouches[0];
        if (touch) {
          handleSwipeEnd(touch.clientX, touch.clientY);
        }
      }}
      style={{
        transform: swipeOffset !== 0 ? `translateX(${swipeOffset}px)` : undefined,
        touchAction: 'pan-y',
      }}
      className={cn(
        'group flex flex-col gap-1 transition-transform',
        isOwn ? 'items-end' : 'items-start'
      )}
    >
      <div
        className={cn(
          'max-w-[85%] rounded-brand border p-3 text-start sm:max-w-[75%]',
          isOwn
            ? 'border-brand-primary/30 bg-brand-primary-soft/60 text-ink-primary'
            : 'border-edge-subtle bg-surface-card text-ink-primary'
        )}
      >
        <div className="mb-1 flex items-center justify-between gap-4 text-[11px]">
          <span className="font-semibold text-ink-primary">
            {message.sender?.name ?? (isAr ? 'مستخدم' : 'Member')}
          </span>
          {message.created_at && (
            <span className="text-ink-muted tabular-nums">
              {new Date(message.created_at).toLocaleTimeString(isAr ? 'ar-SA' : 'en-US', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}
        </div>

        {/* Quoted Reply Snippet */}
        {message.reply_to && (
          <div className="mb-2 rounded border-s-2 border-brand-primary bg-surface-muted/70 px-2.5 py-1.5 text-xs">
            <p className="font-semibold text-brand-primary">{message.reply_to.sender_name}</p>
            <p className="line-clamp-2 text-ink-secondary">{message.reply_to.body}</p>
          </div>
        )}

        {/* Message Text with Interactive #DOC Mentions */}
        {message.body && (
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-primary">
            {renderBodyWithSmartMentions(message.body, onMentionClick)}
          </p>
        )}

        {/* Private Attachment */}
        {message.attachment && (
          <div className="mt-2">
            {isImage && <PrivateImagePreview file={message.attachment} />}
            <button
              type="button"
              onClick={() =>
                void downloadSignedFile(
                  message.attachment!.signed_url,
                  message.attachment!.original_name
                ).catch(() => notify.error(isAr ? 'تعذر تحميل الملف' : 'Failed to download file'))
              }
              className="mt-1.5 inline-flex items-center gap-1.5 rounded-brand border border-edge-subtle bg-surface-muted px-2.5 py-1 text-xs font-medium text-brand-primary hover:bg-brand-primary-soft cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{message.attachment.original_name}</span>
            </button>
          </div>
        )}

        {/* Action Strip (Reply + Emoji Reaction Picker) */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 pt-1 border-t border-edge-subtle/60">
          <button
            type="button"
            onClick={() => onReply(message)}
            aria-label={isAr ? 'رد على الرسالة' : 'Reply to message'}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink-secondary hover:bg-surface-muted hover:text-ink-primary cursor-pointer"
          >
            <Reply className="h-3 w-3" />
            <span>{isAr ? 'رد' : 'Reply'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            aria-label={isAr ? 'تفاعل بإيموجي' : 'Add emoji reaction'}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink-secondary hover:bg-surface-muted hover:text-ink-primary cursor-pointer"
          >
            <SmilePlus className="h-3 w-3" />
            <span>{isAr ? 'تفاعل' : 'React'}</span>
          </button>

          {pickerOpen && (
            <div className="flex items-center gap-1 rounded-full border border-edge-subtle bg-surface-card px-2 py-0.5 shadow-sm">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onToggleReaction(message.id, emoji);
                    setPickerOpen(false);
                  }}
                  className="text-sm hover:scale-125 transition-transform cursor-pointer"
                  aria-label={`React ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Reaction Pills */}
        {message.reactions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {message.reactions.map((r) => {
              const reactedByMe = r.user_ids.includes(currentUserId);
              return (
                <button
                  key={r.emoji}
                  type="button"
                  onClick={() => onToggleReaction(message.id, r.emoji)}
                  data-testid={`reaction-pill-${message.id}-${r.emoji}`}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs tabular-nums cursor-pointer transition-colors',
                    reactedByMe
                      ? 'border-brand-primary bg-brand-primary-soft text-brand-primary-soft-foreground font-semibold'
                      : 'border-edge-subtle bg-surface-muted/60 text-ink-primary hover:border-brand-primary/50'
                  )}
                >
                  <span>{r.emoji}</span>
                  <span>{r.count}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function ChatPage(): React.JSX.Element {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { direction } = useAccountingUi();
  const { bootstrap, echo, hasPermission, isReadOnly } = useTenantAuth();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;

  const currentUserId = bootstrap?.user.id ?? '';
  const tenantId = bootstrap?.tenant.id ?? '';
  const canUploadFiles = hasPermission('files.upload') && !isReadOnly;

  const [channels, setChannels] = React.useState<ChatChannelDto[]>([]);
  const [colleagues, setColleagues] = React.useState<
    Array<{ id: string; name: string; email: string; job_title?: string | null }>
  >([]);
  const [activeChannelId, setActiveChannelId] = React.useState<string | null>(
    () => searchParams.get('channel')
  );
  const [messages, setMessages] = React.useState<ChatMessageDto[]>([]);
  const [loadingChannels, setLoadingChannels] = React.useState(true);
  const [loadingMessages, setLoadingMessages] = React.useState(false);

  const [draftBody, setDraftBody] = React.useState('');
  const [replyingTo, setReplyingTo] = React.useState<ChatMessageDto | null>(null);
  const [pendingAttachment, setPendingAttachment] = React.useState<TenantFileDto | null>(null);
  const [sending, setSending] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // New Channel Dialog
  const [newDialogOpen, setNewDialogOpen] = React.useState(false);
  const [newType, setNewType] = React.useState<'direct' | 'group'>('direct');
  const [newGroupName, setNewGroupName] = React.useState('');
  const [selectedMembers, setSelectedMembers] = React.useState<string[]>([]);
  const [creatingChannel, setCreatingChannel] = React.useState(false);

  const loadChannels = React.useCallback(async () => {
    setLoadingChannels(true);
    try {
      const res = await tenantApi.listChatChannels();
      setChannels(res.channels);
      setColleagues(res.colleagues);
      setActiveChannelId((current) => {
        if (current && res.channels.some((c) => c.id === current)) {
          return current;
        }
        return res.channels[0]?.id ?? null;
      });
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل المحادثات' : 'Failed to load channels');
    } finally {
      setLoadingChannels(false);
    }
  }, []);

  React.useEffect(() => {
    void loadChannels();
  }, [loadChannels]);

  const loadMessages = React.useCallback(
    async (channelId: string) => {
      setLoadingMessages(true);
      try {
        const res = await tenantApi.listChatMessages(channelId);
        setMessages(res.messages);
        if (!isReadOnly) {
          void tenantApi.markChatChannelRead(channelId).catch(() => {});
        }
        setChannels((prev) =>
          prev.map((c) => (c.id === channelId ? { ...c, unread_count: 0 } : c))
        );
      } catch (err) {
        notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل الرسائل' : 'Failed to load messages');
      } finally {
        setLoadingMessages(false);
      }
    },
    [isAr, isReadOnly]
  );

  React.useEffect(() => {
    if (!activeChannelId) {
      setMessages([]);
      return;
    }
    void loadMessages(activeChannelId);
  }, [activeChannelId, loadMessages]);

  // Real-time Laravel Reverb channel subscription (with graceful fallback when Reverb is offline)
  React.useEffect(() => {
    if (!echo || !tenantId || !activeChannelId) {
      return;
    }
    const channelName = `tenant.${tenantId}.chat.${activeChannelId}`;
    try {
      const privateCh = echo.private(channelName);

      privateCh.listen('.chat.message.sent', (event: { message?: ChatMessageDto }) => {
        if (!event?.message) {
          return;
        }
        const incoming = event.message;
        setMessages((prev) =>
          prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
        );
      });

      privateCh.listen(
        '.chat.reaction.toggled',
        (event: { message_id?: string; reactions?: ChatReactionSummaryDto[] }) => {
          if (!event?.message_id || !Array.isArray(event.reactions)) {
            return;
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === event.message_id ? { ...m, reactions: event.reactions! } : m
            )
          );
        }
      );

      return () => {
        try {
          echo.leave(channelName);
        } catch {
          // Ignore teardown error
        }
      };
    } catch {
      return;
    }
  }, [echo, tenantId, activeChannelId]);

  const activeChannel = React.useMemo(
    () => channels.find((c) => c.id === activeChannelId) ?? null,
    [channels, activeChannelId]
  );

  const getChannelTitle = (ch: ChatChannelDto): string => {
    if (ch.type === 'group') {
      return ch.name || (isAr ? 'مجموعة بدون اسم' : 'Unnamed Group');
    }
    const other = ch.members.find((m) => m.user_id !== currentUserId);
    return other?.name || other?.email || (isAr ? 'محادثة مباشرة' : 'Direct Chat');
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    setUploading(true);
    try {
      const res = await tenantApi.uploadFile(file, 'chat');
      setPendingAttachment(res.file);
      notify.success(isAr ? 'تم رفع المرفق' : 'Attachment uploaded');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل الرفع' : 'Upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSendMessage = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!activeChannelId || isReadOnly) {
      return;
    }
    const body = draftBody.trim();
    if (!body && !pendingAttachment) {
      return;
    }

    setSending(true);
    try {
      const res = await tenantApi.sendChatMessage(activeChannelId, {
        body: body || undefined,
        reply_to_message_id: replyingTo?.id ?? null,
        attachment_file_id: pendingAttachment?.id ?? null,
      });
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setDraftBody('');
      setReplyingTo(null);
      setPendingAttachment(null);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إرسال الرسالة' : 'Send failed');
    } finally {
      setSending(false);
    }
  };

  const handleToggleReaction = async (messageId: string, emoji: string): Promise<void> => {
    if (isReadOnly) {
      return;
    }
    try {
      const res = await tenantApi.toggleChatReaction(messageId, emoji);
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions: res.reactions } : m))
      );
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحديث التفاعل' : 'Reaction failed');
    }
  };

  const handleCreateChannel = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (selectedMembers.length === 0) {
      notify.error(isAr ? 'اختر زميلاً واحداً على الأقل' : 'Select at least one colleague');
      return;
    }

    setCreatingChannel(true);
    try {
      const res = await tenantApi.createChatChannel({
        type: newType,
        name: newType === 'group' ? newGroupName.trim() : undefined,
        member_ids: newType === 'direct' ? [selectedMembers[0]!] : selectedMembers,
      });
      setNewDialogOpen(false);
      setNewGroupName('');
      setSelectedMembers([]);
      await loadChannels();
      setActiveChannelId(res.channel.id);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إنشاء المحادثة' : 'Could not create channel');
    } finally {
      setCreatingChannel(false);
    }
  };

  const handleMentionClick = (ref: string): void => {
    if (ref.startsWith('#TKT-')) {
      navigate(`/support?ref=${encodeURIComponent(ref)}`);
    } else {
      notify.info(isAr ? `إشارة للمستند ${ref}` : `Document reference ${ref}`, {
        description: isAr
          ? 'سيتم فتح المستند مباشرة عند تفعيل وحدة المحاسبة.'
          : 'Direct invoice preview links in Phase 5.',
      });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={isAr ? 'مركز التواصل الداخلي' : 'Internal Company Chat'}
        subtitle={
          isAr
            ? 'محادثات فورية معزولة لفريق منشأتك — اسحب أي رسالة للرد السريع وتفاعل بالرموز التعبيرية'
            : 'Tenant-isolated real-time messaging — swipe any message to reply and react'
        }
        actions={
          !isReadOnly && (
            <Button onClick={() => setNewDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'محادثة أو غرفة جديدة' : 'New Chat / Room'}</span>
            </Button>
          )
        }
      />

      <div className="grid h-[calc(100dvh-9.5rem)] min-h-[520px] grid-cols-1 overflow-hidden rounded-2xl border border-edge-subtle bg-surface-card md:grid-cols-12">
        {/* Channels Sidebar */}
        <aside className="flex min-h-0 flex-col border-b border-edge-subtle md:col-span-4 md:border-b-0 md:border-e">
          <div className="flex shrink-0 items-center justify-between border-b border-edge-subtle px-4 py-3">
            <span className="text-xs font-bold text-ink-secondary">
              {isAr ? 'القنوات والمحادثات' : 'Channels & Direct Chats'}
            </span>
            <Badge variant="default" className="tabular-nums">
              {channels.length}
            </Badge>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {loadingChannels ? (
              <p className="p-4 text-center text-xs text-ink-muted">
                {isAr ? 'جاري التحميل...' : 'Loading...'}
              </p>
            ) : channels.length === 0 ? (
              <p className="p-4 text-center text-xs text-ink-muted">
                {isAr ? 'لا توجد محادثات بعد. ابدأ محادثة جديدة!' : 'No channels yet. Start a new chat!'}
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {channels.map((ch) => {
                  const isActive = ch.id === activeChannelId;
                  return (
                    <li key={ch.id}>
                      <button
                        type="button"
                        onClick={() => setActiveChannelId(ch.id)}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-brand px-3 py-2.5 text-start transition-colors cursor-pointer',
                          isActive
                            ? 'bg-brand-primary-soft text-brand-primary-soft-foreground'
                            : 'text-ink-primary hover:bg-surface-muted'
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          {ch.type === 'group' ? (
                            <Hash className="h-4 w-4 shrink-0" />
                          ) : (
                            <Users className="h-4 w-4 shrink-0" />
                          )}
                          <span className="truncate text-sm font-medium">{getChannelTitle(ch)}</span>
                        </div>
                        {ch.unread_count > 0 && (
                          <Badge variant="info" className="tabular-nums">
                            {ch.unread_count}
                          </Badge>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Active Conversation Pane */}
        <section className="flex min-h-0 flex-col md:col-span-8">
          {activeChannel ? (
            <>
              <header className="flex shrink-0 items-center justify-between border-b border-edge-subtle px-4 py-3">
                <div className="min-w-0 text-start">
                  <h2 className="truncate text-sm font-bold text-ink-primary">
                    {getChannelTitle(activeChannel)}
                  </h2>
                  <p className="truncate text-xs text-ink-muted">
                    {activeChannel.members.map((m) => m.name).filter(Boolean).join(' • ')}
                  </p>
                </div>
                <Badge variant={echo ? 'success' : 'default'}>
                  {echo ? (isAr ? 'متصل لحظياً' : 'Live') : isAr ? 'قياسي' : 'Standard'}
                </Badge>
              </header>

              {/* Messages List */}
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                {loadingMessages ? (
                  <p className="py-10 text-center text-xs text-ink-muted">
                    {isAr ? 'جاري تحميل الرسائل...' : 'Loading messages...'}
                  </p>
                ) : messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-ink-muted">
                    <MessageSquare className="h-8 w-8 opacity-40" />
                    <p className="text-sm">
                      {isAr
                        ? 'ابدأ المحادثة الآن، ويمكنك الإشارة لزملائك أو كتابة رقم أي مستند للربط السريع.'
                        : 'Start the conversation. Mention teammates or reference a document number.'}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {messages.map((msg) => (
                      <ChatMessageBubble
                        key={msg.id}
                        message={msg}
                        isOwn={msg.sender_id === currentUserId}
                        isAr={isAr}
                        currentUserId={currentUserId}
                        onReply={setReplyingTo}
                        onToggleReaction={(id, emoji) => void handleToggleReaction(id, emoji)}
                        onMentionClick={handleMentionClick}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Composer */}
              {!isReadOnly && (
                <form
                  onSubmit={handleSendMessage}
                  className="flex shrink-0 flex-col gap-2 border-t border-edge-subtle bg-surface-muted/30 p-3"
                >
                  {replyingTo && (
                    <div
                      data-testid="reply-preview-banner"
                      className="flex items-center justify-between gap-2 rounded-brand border-s-2 border-brand-primary bg-surface-card px-3 py-1.5 text-xs"
                    >
                      <div className="min-w-0 text-start">
                        <p className="font-semibold text-brand-primary">
                          {isAr
                            ? `الرد على ${replyingTo.sender?.name ?? ''}`
                            : `Replying to ${replyingTo.sender?.name ?? ''}`}
                        </p>
                        <p className="truncate text-ink-secondary">{replyingTo.body}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyingTo(null)}
                        aria-label={isAr ? 'إلغاء الرد' : 'Cancel reply'}
                        className="text-ink-muted hover:text-ink-primary cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  {pendingAttachment && (
                    <div className="flex items-center justify-between rounded-brand border border-edge-subtle bg-surface-card px-3 py-1 text-xs">
                      <span className="truncate">{pendingAttachment.original_name}</span>
                      <button
                        type="button"
                        onClick={() => setPendingAttachment(null)}
                        className="ms-2 text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    {canUploadFiles && (
                      <>
                        <input
                          ref={fileInputRef}
                          type="file"
                          className="hidden"
                          onChange={handleUploadAttachment}
                          accept=".png,.jpg,.jpeg,.webp,.pdf,.xlsx,.xls,.csv,.docx,.txt"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          loading={uploading}
                          onClick={() => fileInputRef.current?.click()}
                          aria-label={isAr ? 'إرفاق ملف' : 'Attach file'}
                        >
                          <Paperclip className="h-4 w-4" />
                        </Button>
                      </>
                    )}

                    <Input
                      value={draftBody}
                      onChange={(e) => setDraftBody(e.target.value)}
                      placeholder={
                        isAr
                          ? 'اكتب رسالتك هنا... (يمكنك الإشارة لزملائك أو ربط رقم مستند)'
                          : 'Type a message... (mention teammates or reference a document)'
                      }
                      aria-label={isAr ? 'رسالة الشات' : 'Chat message input'}
                      className="flex-1"
                    />

                    <Button
                      type="submit"
                      size="sm"
                      loading={sending}
                      disabled={!draftBody.trim() && !pendingAttachment}
                    >
                      <Send className="h-4 w-4 rtl:rotate-180" />
                      <span>{isAr ? 'إرسال' : 'Send'}</span>
                    </Button>
                  </div>
                </form>
              )}
            </>
          ) : (
            <div className="flex h-full items-center justify-center p-8 text-sm text-ink-muted">
              {isAr ? 'اختر قناة أو ابدأ محادثة جديدة' : 'Select a channel or create a new chat'}
            </div>
          )}
        </section>
      </div>

      {/* Create Direct / Group Channel Dialog */}
      <Dialog open={newDialogOpen} onOpenChange={setNewDialogOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{isAr ? 'بدء محادثة أو غرفة جديدة' : 'Start New Chat or Group'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateChannel} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="flex flex-col gap-4">
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={newType === 'direct' ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => {
                    setNewType('direct');
                    setSelectedMembers((prev) => prev.slice(0, 1));
                  }}
                >
                  {isAr ? 'محادثة فردية (1:1)' : 'Direct Message'}
                </Button>
                <Button
                  type="button"
                  variant={newType === 'group' ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => setNewType('group')}
                >
                  {isAr ? 'غرفة جماعية' : 'Group Room'}
                </Button>
              </div>

              {newType === 'group' && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="ch-name" required>
                    {isAr ? 'اسم الغرفة' : 'Room Name'}
                  </Label>
                  <Input
                    id="ch-name"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder={isAr ? 'مثال: فريق المحاسبة' : 'e.g. Finance Team'}
                    required
                  />
                </div>
              )}

              <div className="flex flex-col gap-2">
                <Label required>{isAr ? 'اختر الأعضاء من شركتك' : 'Select Company Colleagues'}</Label>
                {colleagues.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    {isAr ? 'لا يوجد زملاء آخرون في الشركة بعد.' : 'No other active colleagues yet.'}
                  </p>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {colleagues.map((col) => (
                      <label
                        key={col.id}
                        className="flex items-center gap-2 rounded-brand border border-edge-subtle px-3 py-2 text-sm cursor-pointer"
                      >
                        <input
                          type={newType === 'direct' ? 'radio' : 'checkbox'}
                          name="chat-colleagues"
                          checked={selectedMembers.includes(col.id)}
                          onChange={() => {
                            if (newType === 'direct') {
                              setSelectedMembers([col.id]);
                            } else {
                              setSelectedMembers((prev) =>
                                prev.includes(col.id)
                                  ? prev.filter((id) => id !== col.id)
                                  : [...prev, col.id]
                              );
                            }
                          }}
                          className="h-4 w-4 accent-brand-primary"
                        />
                        <div className="min-w-0 text-start">
                          <p className="truncate font-medium text-ink-primary">{col.name}</p>
                          <p className="truncate text-xs text-ink-muted">{col.email}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={creatingChannel}>
                {isAr ? 'إنشاء' : 'Create'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
