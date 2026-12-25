import * as React from 'react';
import { Download, MessageSquarePlus, Paperclip, Send, StickyNote } from 'lucide-react';
import { Badge, Button, Skeleton, Textarea, notify, useAccountingUi } from '@accounting/ui';
import {
  downloadSignedFile,
  tenantApi,
  type ChatterEntryDto,
  type TenantFileDto,
} from '../lib/api';

export interface DocumentChatterProps {
  entityType:
    | 'branch'
    | 'support_ticket'
    | 'user'
    | 'invoice'
    | 'expense'
    | 'journal_entry'
    | 'company_partner'
    | 'quote'
    | 'contact'
    | 'item';
  entityId: string;
  isReadOnly?: boolean;
  canUploadFiles?: boolean;
}

/**
 * Reusable Odoo-Style Document Chatter component.
 * Displays chronological notes, system logs, and attachments for any tenant record.
 */
export function DocumentChatter({
  entityType,
  entityId,
  isReadOnly = false,
  canUploadFiles = true,
}: DocumentChatterProps): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';

  const [entries, setEntries] = React.useState<ChatterEntryDto[]>([]);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [body, setBody] = React.useState<string>('');
  const [submitting, setSubmitting] = React.useState<boolean>(false);
  const [uploading, setUploading] = React.useState<boolean>(false);
  const [pendingAttachment, setPendingAttachment] = React.useState<TenantFileDto | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const loadEntries = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await tenantApi.listChatter(entityType, entityId);
      setEntries(res.entries);
    } catch {
      notify.error(isAr ? 'تعذر تحميل سجل النشاط' : 'Failed to load chatter log');
    } finally {
      setLoading(false);
    }
  }, [entityType, entityId, isAr]);

  React.useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setUploading(true);
    try {
      const res = await tenantApi.uploadFile(file, 'chatter');
      setPendingAttachment(res.file);
      notify.success(isAr ? 'تم رفع المرفق بأمان' : 'Attachment uploaded securely');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل رفع الملف' : 'File upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) {
      return;
    }

    setSubmitting(true);
    try {
      const res = await tenantApi.addChatterEntry(entityType, entityId, {
        body: trimmed,
        entry_type: 'note',
        attachment_file_id: pendingAttachment?.id ?? null,
      });
      setEntries((prev) => [res.entry, ...prev]);
      setBody('');
      setPendingAttachment(null);
      notify.success(isAr ? 'تمت إضافة الملاحظة إلى السجل' : 'Chatter note recorded');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ الملاحظة' : 'Failed to save note');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label={isAr ? 'سجل المحادثات والنشاط (Chatter)' : 'Document Chatter'}
      className="flex flex-col gap-3 rounded-brand border border-edge-subtle bg-surface-muted/40 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquarePlus className="h-4 w-4 text-brand-primary" />
          <h3 className="text-sm font-semibold text-ink-primary">
            {isAr ? 'سجل الملاحظات والنشاط (Chatter)' : 'Activity & Internal Notes (Chatter)'}
          </h3>
        </div>
        <Badge variant="default" className="tabular-nums">
          {entries.length}
        </Badge>
      </div>

      {!isReadOnly && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-2">
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            placeholder={
              isAr
                ? 'أضف ملاحظة داخلية لفريق الشركة حول هذا السجل...'
                : 'Log an internal team note on this record...'
            }
            aria-label={isAr ? 'نص ملاحظة السجل' : 'Chatter note body'}
          />

          {pendingAttachment && (
            <div className="flex items-center justify-between rounded-brand border border-edge-subtle bg-surface-card px-3 py-1.5 text-xs">
              <span className="truncate text-ink-primary">{pendingAttachment.original_name}</span>
              <button
                type="button"
                onClick={() => setPendingAttachment(null)}
                className="ms-2 text-red-600 dark:text-red-400 hover:underline cursor-pointer"
              >
                {isAr ? 'إزالة' : 'Remove'}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {canUploadFiles && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={handleFileChange}
                    accept=".png,.jpg,.jpeg,.webp,.pdf,.xlsx,.xls,.csv,.docx,.txt"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={uploading}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>{isAr ? 'إرفاق ملف' : 'Attach File'}</span>
                  </Button>
                </>
              )}
            </div>

            <Button type="submit" size="sm" loading={submitting} disabled={!body.trim()}>
              <Send className="h-3.5 w-3.5 rtl:rotate-180" />
              <span>{isAr ? 'إضافة ملاحظة' : 'Post Note'}</span>
            </Button>
          </div>
        </form>
      )}

      <div className="flex flex-col gap-2 pt-1">
        {loading ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : entries.length === 0 ? (
          <p className="py-4 text-center text-xs text-ink-muted">
            {isAr ? 'لا توجد ملاحظات أو أنشطة مسجلة بعد.' : 'No chatter entries recorded yet.'}
          </p>
        ) : (
          entries.map((entry) => (
            <article
              key={entry.id}
              className="rounded-brand border border-edge-subtle bg-surface-card p-3 text-start"
            >
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <StickyNote className="h-3.5 w-3.5 text-brand-primary shrink-0" />
                  <span className="font-semibold text-ink-primary">
                    {entry.author?.name ?? (isAr ? 'النظام' : 'System')}
                  </span>
                  <Badge variant={entry.entry_type === 'system_log' ? 'default' : 'info'}>
                    {entry.entry_type === 'system_log'
                      ? isAr
                        ? 'سجل نظام'
                        : 'System'
                      : isAr
                        ? 'ملاحظة'
                        : 'Note'}
                  </Badge>
                </div>
                {entry.created_at && (
                  <time className="text-ink-muted tabular-nums">
                    {new Date(entry.created_at).toLocaleString(isAr ? 'ar-SA' : 'en-US')}
                  </time>
                )}
              </div>

              <p className="whitespace-pre-wrap text-sm text-ink-primary">{entry.body}</p>

              {entry.attachment && (
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() =>
                      void downloadSignedFile(
                        entry.attachment!.signed_url,
                        entry.attachment!.original_name
                      ).catch(() =>
                        notify.error(isAr ? 'تعذر تحميل المرفق' : 'Could not download attachment')
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-brand border border-edge-subtle bg-surface-muted px-2.5 py-1 text-xs font-medium text-brand-primary hover:bg-brand-primary-soft cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{entry.attachment.original_name}</span>
                  </button>
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
}
