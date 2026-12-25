import * as React from 'react';
import { Lock, MessageSquare, Send } from 'lucide-react';
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Grid,
  GridItem,
  Label,
  notify,
  PageHeader,
  SectionCard,
  Textarea,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { ApiError, superAdminApi, type SupportTicketRecord } from '../lib/api';

const DEPARTMENTS = ['sales', 'technical', 'billing', 'accounting_support', 'general'] as const;
const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
const STATUSES = ['open', 'in_progress', 'waiting_customer', 'resolved', 'closed'] as const;

export function TicketsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';

  const [tickets, setTickets] = React.useState<SupportTicketRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [filters, setFilters] = React.useState({
    source: '',
    department: '',
    priority: '',
    status: '',
  });

  const [selectedTicket, setSelectedTicket] = React.useState<SupportTicketRecord | null>(null);
  const [replyBody, setReplyBody] = React.useState('');
  const [isInternalNote, setIsInternalNote] = React.useState(false);
  const [sendingReply, setSendingReply] = React.useState(false);

  const loadTickets = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const res = await superAdminApi.listTickets(filters);
      setTickets(res.tickets);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load tickets');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  React.useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const openTicket = async (row: SupportTicketRecord): Promise<void> => {
    try {
      const res = await superAdminApi.getTicket(row.id);
      setSelectedTicket(res.ticket);
      setReplyBody('');
      setIsInternalNote(false);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to open ticket');
    }
  };

  const handleMetaUpdate = async (patch: Record<string, string>): Promise<void> => {
    if (!selectedTicket) return;
    try {
      const res = await superAdminApi.updateTicket(selectedTicket.id, patch);
      setSelectedTicket(res.ticket);
      notify.success(isAr ? 'تم تحديث التذكرة' : 'Ticket updated');
      await loadTickets();
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Update failed');
    }
  };

  const handleSendReply = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!selectedTicket || !replyBody.trim()) return;
    setSendingReply(true);
    try {
      const res = await superAdminApi.replyTicket(selectedTicket.id, {
        body: replyBody,
        is_internal_note: isInternalNote,
      });
      setSelectedTicket(res.ticket);
      setReplyBody('');
      notify.success(
        isInternalNote
          ? isAr ? 'تمت إضافة الملاحظة الداخلية (مخفية عن العميل)' : 'Internal note saved'
          : isAr ? 'تم إرسال الرد وإشعار العميل بالبريد عبر الطابور' : 'Reply sent & email queued'
      );
      await loadTickets();
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Reply failed');
    } finally {
      setSendingReply(false);
    }
  };

  const columns: DataTableColumn<SupportTicketRecord>[] = [
    {
      key: 'ticket_number',
      header: isAr ? 'الرقم' : 'Ticket #',
      sortable: true,
      cell: (row) => <span className="font-semibold tabular-nums">{row.ticket_number}</span>,
    },
    {
      key: 'source',
      header: isAr ? 'المصدر' : 'Source',
      sortable: true,
      cell: (row) => (
        <Badge variant={row.source === 'website' ? 'info' : 'brand'}>
          {row.source === 'website'
            ? isAr ? 'الموقع' : 'Website'
            : row.tenant?.slug ?? (isAr ? 'شركة' : 'Tenant')}
        </Badge>
      ),
    },
    { key: 'subject', header: isAr ? 'الموضوع' : 'Subject' },
    { key: 'requester_name', header: isAr ? 'مقدم الطلب' : 'Requester' },
    {
      key: 'department',
      header: isAr ? 'القسم' : 'Department',
      cell: (row) => <Badge variant="outline">{row.department}</Badge>,
    },
    {
      key: 'priority',
      header: isAr ? 'الأولوية' : 'Priority',
      cell: (row) => (
        <Badge
          variant={
            row.priority === 'urgent'
              ? 'danger'
              : row.priority === 'high'
                ? 'warning'
                : 'default'
          }
        >
          {row.priority}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => (
        <Badge variant={row.status === 'resolved' || row.status === 'closed' ? 'success' : 'brand'}>
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'open',
      header: '',
      cell: (row) => (
        <Button variant="outline" size="sm" onClick={() => void openTicket(row)}>
          <MessageSquare className="h-3.5 w-3.5" />
          {isAr ? 'فتح' : 'Open'}
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={isAr ? 'مركز الدعم الفني المقسّم' : 'Centralized Support Desk'}
        subtitle={
          isAr
            ? 'إدارة تذاكر الموقع التعريفي وبوابات الشركات مع الردود البريدية والملاحظات الداخلية المعزولة.'
            : 'Manage public website leads and tenant support tickets with queued email replies and internal notes.'
        }
      />

      <SectionCard>
        <Grid cols={12} gap="sm" className="mb-4">
          <GridItem colSpan={6} smColSpan={3}>
            <select
              value={filters.source}
              onChange={(e) => setFilters((p) => ({ ...p, source: e.target.value }))}
              aria-label="Filter by source"
              className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-xs"
            >
              <option value="">{isAr ? 'المصدر: الكل' : 'Source: All'}</option>
              <option value="website">{isAr ? 'الموقع التعريفي' : 'Website'}</option>
              <option value="tenant">{isAr ? 'الشركات' : 'Tenants'}</option>
            </select>
          </GridItem>
          <GridItem colSpan={6} smColSpan={3}>
            <select
              value={filters.department}
              onChange={(e) => setFilters((p) => ({ ...p, department: e.target.value }))}
              aria-label="Filter by department"
              className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-xs"
            >
              <option value="">{isAr ? 'القسم: الكل' : 'Department: All'}</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </GridItem>
          <GridItem colSpan={6} smColSpan={3}>
            <select
              value={filters.priority}
              onChange={(e) => setFilters((p) => ({ ...p, priority: e.target.value }))}
              aria-label="Filter by priority"
              className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-xs"
            >
              <option value="">{isAr ? 'الأولوية: الكل' : 'Priority: All'}</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </GridItem>
          <GridItem colSpan={6} smColSpan={3}>
            <select
              value={filters.status}
              onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
              aria-label="Filter by status"
              className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-xs"
            >
              <option value="">{isAr ? 'الحالة: الكل' : 'Status: All'}</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </GridItem>
        </Grid>

        <DataTable
          columns={columns}
          data={tickets}
          getRowKey={(r) => r.id}
          loading={loading}
          searchPlaceholder={isAr ? 'بحث برقم التذكرة أو البريد أو الموضوع...' : 'Search ticket #, email, subject...'}
          emptyTitle={isAr ? 'لا توجد تذاكر مطابقة' : 'No matching tickets'}
        />
      </SectionCard>

      {/* Ticket Detail & Conversation Dialog */}
      <Dialog open={Boolean(selectedTicket)} onOpenChange={(open) => !open && setSelectedTicket(null)}>
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <span className="tabular-nums">{selectedTicket?.ticket_number}</span>
              <span>—</span>
              <span>{selectedTicket?.subject}</span>
            </DialogTitle>
            <DialogDescription>
              {selectedTicket?.requester_name} ({selectedTicket?.requester_email})
              {selectedTicket?.requester_company ? ` • ${selectedTicket.requester_company}` : ''}
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="flex flex-col gap-4">
            {selectedTicket && (
              <Grid cols={12} gap="sm">
                <GridItem colSpan={12} smColSpan={4}>
                  <Label className="mb-1">{isAr ? 'الحالة' : 'Status'}</Label>
                  <select
                    value={selectedTicket.status}
                    onChange={(e) => void handleMetaUpdate({ status: e.target.value })}
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-xs"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </GridItem>
                <GridItem colSpan={12} smColSpan={4}>
                  <Label className="mb-1">{isAr ? 'القسم' : 'Department'}</Label>
                  <select
                    value={selectedTicket.department}
                    onChange={(e) => void handleMetaUpdate({ department: e.target.value })}
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-xs"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </GridItem>
                <GridItem colSpan={12} smColSpan={4}>
                  <Label className="mb-1">{isAr ? 'الأولوية' : 'Priority'}</Label>
                  <select
                    value={selectedTicket.priority}
                    onChange={(e) => void handleMetaUpdate({ priority: e.target.value })}
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-xs"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </GridItem>
              </Grid>
            )}

            <div className="flex flex-col gap-3">
              {(selectedTicket?.messages ?? []).map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-brand border p-3.5 text-start text-sm ${
                    msg.is_internal_note
                      ? 'border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/40'
                      : msg.sender_type === 'super_admin'
                        ? 'border-brand-primary/30 bg-brand-primary-soft/40'
                        : 'border-edge-subtle bg-surface-muted/40'
                  }`}
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-ink-primary">{msg.sender_name}</span>
                    <div className="flex items-center gap-1.5">
                      {msg.is_internal_note && (
                        <Badge variant="warning">
                          <Lock className="h-3 w-3" />
                          {isAr ? 'ملاحظة داخلية' : 'Internal Note'}
                        </Badge>
                      )}
                      <Badge variant="outline">{msg.sender_type}</Badge>
                    </div>
                  </div>
                  <p className="whitespace-pre-line text-ink-primary">{msg.body}</p>
                </div>
              ))}
            </div>

            <form id="ticket-reply-form" onSubmit={(e) => void handleSendReply(e)} className="flex flex-col gap-2.5 border-t border-edge-subtle pt-4">
              <Label htmlFor="ticket-reply-body">
                {isAr ? 'إضافة رد أو ملاحظة داخلية' : 'Post Reply or Internal Note'}
              </Label>
              <Textarea
                id="ticket-reply-body"
                required
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder={isAr ? 'اكتب ردك هنا...' : 'Write your response here...'}
              />
              <label className="inline-flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={isInternalNote}
                  onChange={(e) => setIsInternalNote(e.target.checked)}
                />
                <span>
                  {isAr
                    ? 'ملاحظة داخلية لفريق المنصة فقط (مخفية عن الشركة عبر RLS ولا تُرسل بالبريد)'
                    : 'Internal staff note (hidden from tenant via PostgreSQL RLS, no email sent)'}
                </span>
              </label>
            </form>
          </DialogBody>

          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedTicket(null)}>
              {isAr ? 'إغلاق' : 'Close'}
            </Button>
            <Button type="submit" form="ticket-reply-form" loading={sendingReply}>
              <Send className="h-3.5 w-3.5" />
              {isInternalNote
                ? isAr ? 'حفظ ملاحظة داخلية' : 'Save Internal Note'
                : isAr ? 'إرسال الرد للعميل' : 'Send Customer Reply'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
