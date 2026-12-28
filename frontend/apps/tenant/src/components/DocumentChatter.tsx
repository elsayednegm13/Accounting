import * as React from 'react';
import { Clock, Download, MessageSquarePlus, Paperclip, Send, Sparkles } from 'lucide-react';
import { formatHumanDateTime, normalizeAppLocale, tBusiness } from '@accounting/shared';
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
    | 'item'
    | 'stock_transfer'
    | 'stocktake'
    | 'purchase_order'
    | 'purchase_bill'
    | 'purchase_return';
  entityId: string;
  isReadOnly?: boolean;
  canUploadFiles?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ن';
  if (parts.length === 1) return parts[0]!.slice(0, 2);
  return `${parts[0]!.charAt(0)}${parts[1]!.charAt(0)}`;
}

/**
 * Refined Activity & Follow-up Timeline component for all tenant business records.
 * Uses clean business terminology (zero technical jargon) and human-formatted timestamps.
 */
export function DocumentChatter({
  entityType,
  entityId,
  isReadOnly = false,
  canUploadFiles = true,
}: DocumentChatterProps): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const appLocale = normalizeAppLocale(direction);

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
      notify.error(isArRef.current ? 'تعذر تحميل سجل المتابعة' : 'Failed to load activity log');
    } finally {
      setLoading(false);
    }
  }, [entityType, entityId]);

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
      notify.success(isAr ? 'تمت إضافة الملاحظة إلى سجل المتابعة' : 'Follow-up note recorded');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ الملاحظة' : 'Failed to save note');
    } finally {
      setSubmitting(false);
    }
  };

  const sectionTitle = tBusiness('activityLog', appLocale);

  return (
    <section
      aria-label={sectionTitle}
      className="flex flex-col gap-4 rounded-xl border border-edge-subtle/90 bg-surface-card p-5 shadow-[var(--shadow-card)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-edge-subtle/75 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-primary-soft text-brand-primary">
            <MessageSquarePlus className="h-4 w-4" />
          </span>
          <div className="text-start">
            <h3 className="text-sm font-bold text-ink-primary">{sectionTitle}</h3>
            <p className="text-[11px] text-ink-muted">
              {isAr ? 'الملاحظات الداخلية وتحديثات الحالة والمرفقات المرتبطة' : 'Internal notes, status milestones, and attached files'}
            </p>
          </div>
        </div>
        <Badge variant="brand" className="tabular-nums">
          {entries.length}
        </Badge>
      </div>

      {!isReadOnly && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 rounded-xl border border-edge-subtle bg-surface-muted/35 p-3.5">
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            placeholder={
              isAr
                ? 'أضف ملاحظة متابعة لفريق العمل حول هذا المستند...'
                : 'Add a follow-up note for your team on this record...'
            }
            aria-label={isAr ? 'نص ملاحظة السجل' : 'Activity note body'}
            className="bg-surface-card"
          />

          {pendingAttachment && (
            <div className="flex items-center justify-between rounded-lg border border-edge-subtle bg-surface-card px-3 py-1.5 text-xs">
              <span className="truncate font-medium text-ink-primary">{pendingAttachment.original_name}</span>
              <button
                type="button"
                onClick={() => setPendingAttachment(null)}
                className="ms-2 font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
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

      <div className="flex flex-col pt-1">
        {loading ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        ) : entries.length === 0 ? (
          <p className="py-6 text-center text-xs text-ink-muted">
            {isAr ? 'لا توجد ملاحظات أو حركات مسجلة في السجل بعد.' : 'No activity or notes recorded yet.'}
          </p>
        ) : (
          <ol className="relative space-y-4 border-s-2 border-edge-subtle/85 ps-5 ms-3.5">
            {entries.map((entry) => {
              const isSystem = entry.entry_type === 'system_log';
              const authorLabel = entry.author?.name ?? (isAr ? 'النظام الآلي' : 'System');
              return (
                <li key={entry.id} className="relative">
                  <span
                    aria-hidden="true"
                    className={
                      isSystem
                        ? 'absolute -start-[33px] top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface-card bg-surface-muted text-ink-secondary shadow-2xs'
                        : 'absolute -start-[33px] top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface-card bg-brand-primary text-[10px] font-bold text-brand-primary-foreground shadow-2xs'
                    }
                  >
                    {isSystem ? <Sparkles className="h-3 w-3" /> : getInitials(authorLabel)}
                  </span>

                  <article className="rounded-xl border border-edge-subtle/85 bg-surface-muted/25 p-3.5 text-start transition-colors hover:bg-surface-muted/45">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-ink-primary">{authorLabel}</span>
                        <Badge variant={isSystem ? 'default' : 'info'}>
                          {isSystem
                            ? isAr
                              ? 'تحديث تلقائي'
                              : 'System Event'
                            : isAr
                              ? 'ملاحظة داخلية'
                              : 'Internal Note'}
                        </Badge>
                      </div>
                      {entry.created_at && (
                        <time className="inline-flex items-center gap-1 text-[11px] text-ink-muted tabular-nums">
                          <Clock className="h-3 w-3 shrink-0" />
                          <span>{formatHumanDateTime(entry.created_at, appLocale)}</span>
                        </time>
                      )}
                    </div>

                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-primary">
                      {entry.body}
                    </p>

                    {entry.attachment && (
                      <div className="mt-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            void downloadSignedFile(
                              entry.attachment!.signed_url,
                              entry.attachment!.original_name
                            ).catch(() =>
                              notify.error(isAr ? 'تعذر تنزيل المرفق' : 'Could not download attachment')
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-edge-subtle bg-surface-card px-3 py-1.5 text-xs font-medium text-brand-primary shadow-2xs hover:bg-brand-primary-soft/50 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{entry.attachment.original_name}</span>
                        </button>
                      </div>
                    )}
                  </article>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
