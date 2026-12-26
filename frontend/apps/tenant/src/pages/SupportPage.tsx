import * as React from 'react';
import { LifeBuoy, Plus, Send } from 'lucide-react';
import { getTicketPriorityLabel, getTicketStatusLabel, normalizeAppLocale } from '@accounting/shared';
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  PageHeader,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Textarea,
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { DocumentChatter } from '../components/DocumentChatter';
import { useTenantAuth } from '../context/TenantAuthContext';
import { tenantApi, type TenantTicketDto } from '../lib/api';

const DEPARTMENTS: Array<{ value: TenantTicketDto['department']; ar: string; en: string }> = [
  { value: 'technical', ar: 'دعم فني', en: 'Technical' },
  { value: 'accounting_support', ar: 'دعم محاسبي وضريبي', en: 'Accounting & Tax Support' },
  { value: 'billing', ar: 'الفوترة والباقات', en: 'Billing' },
  { value: 'sales', ar: 'المبيعات', en: 'Sales' },
  { value: 'general', ar: 'عام', en: 'General' },
];

const PRIORITIES: Array<{ value: TenantTicketDto['priority']; ar: string; en: string }> = [
  { value: 'low', ar: 'منخفضة', en: 'Low' },
  { value: 'medium', ar: 'متوسطة', en: 'Medium' },
  { value: 'high', ar: 'مرتفعة', en: 'High' },
  { value: 'urgent', ar: 'عاجلة', en: 'Urgent' },
];

export function SupportPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const { hasPermission, isReadOnly } = useTenantAuth();
  const isAr = direction === 'rtl';
  const appLocale = normalizeAppLocale(direction);

  const [tickets, setTickets] = React.useState<TenantTicketDto[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [selectedTicket, setSelectedTicket] = React.useState<TenantTicketDto | null>(null);
  const [replyBody, setReplyBody] = React.useState('');
  const [replying, setReplying] = React.useState(false);

  // Create Ticket Dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [department, setDepartment] = React.useState<TenantTicketDto['department']>('technical');
  const [priority, setPriority] = React.useState<TenantTicketDto['priority']>('medium');
  const [subject, setSubject] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [creating, setCreating] = React.useState(false);

  const loadTickets = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await tenantApi.listTickets();
      setTickets(res.tickets);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل التذاكر' : 'Failed to load tickets');
    } finally {
      setLoading(false);
    }
  }, [isAr]);

  React.useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const openTicketDetails = async (ticket: TenantTicketDto): Promise<void> => {
    try {
      const res = await tenantApi.getTicket(ticket.id);
      setSelectedTicket(res.ticket);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر فتح التذكرة' : 'Failed to open ticket');
    }
  };

  const handleCreate = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await tenantApi.createTicket({
        department,
        priority,
        subject: subject.trim(),
        message: message.trim(),
      });
      notify.success(
        isAr
          ? `تم فتح التذكرة ${res.ticket.ticket_number} بنجاح`
          : `Ticket ${res.ticket.ticket_number} created`
      );
      setCreateOpen(false);
      setSubject('');
      setMessage('');
      await loadTickets();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر فتح التذكرة' : 'Creation failed');
    } finally {
      setCreating(false);
    }
  };

  const handleReply = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!selectedTicket || !replyBody.trim()) {
      return;
    }
    setReplying(true);
    try {
      const res = await tenantApi.replyTicket(selectedTicket.id, replyBody.trim());
      setSelectedTicket(res.ticket);
      setReplyBody('');
      notify.success(isAr ? 'تم إرسال ردك للدعم الفني' : 'Reply sent to support');
      await loadTickets();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إرسال الرد' : 'Reply failed');
    } finally {
      setReplying(false);
    }
  };

  const columns: Array<DataTableColumn<TenantTicketDto>> = [
    {
      key: 'ticket_number',
      header: isAr ? 'رقم التذكرة' : 'Ticket #',
      sortable: true,
      cell: (row) => <span className="font-mono text-xs font-semibold">{row.ticket_number}</span>,
    },
    {
      key: 'subject',
      header: isAr ? 'الموضوع' : 'Subject',
      sortable: true,
    },
    {
      key: 'department',
      header: isAr ? 'القسم' : 'Department',
      cell: (row) => {
        const dep = DEPARTMENTS.find((d) => d.value === row.department);
        return <Badge variant="default">{dep ? (isAr ? dep.ar : dep.en) : row.department}</Badge>;
      },
    },
    {
      key: 'priority',
      header: isAr ? 'الأولوية' : 'Priority',
      cell: (row) => (
        <Badge variant={row.priority === 'urgent' || row.priority === 'high' ? 'danger' : 'info'}>
          {getTicketPriorityLabel(row.priority, appLocale)}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => (
        <Badge dot variant={row.status === 'resolved' || row.status === 'closed' ? 'success' : 'warning'}>
          {getTicketStatusLabel(row.status, appLocale)}
        </Badge>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={isAr ? 'الدعم الفني للشركة' : 'Company Support Tickets'}
        subtitle={
          isAr
            ? 'إدارة تذاكر الدعم الفني لمنشأتك مع سجل ملاحظات داخلية خاص بفريق العمل'
            : 'Manage company support tickets with an internal team follow-up log'
        }
        actions={
          !isReadOnly && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'فتح تذكرة جديدة' : 'Open New Ticket'}</span>
            </Button>
          )
        }
      />

      <DataTable
        columns={columns}
        data={tickets}
        getRowKey={(t) => t.id}
        loading={loading}
        searchPlaceholder={isAr ? 'ابحث برقم أو موضوع التذكرة...' : 'Search tickets...'}
        emptyTitle={isAr ? 'لا توجد تذاكر دعم فني بعد' : 'No support tickets yet'}
        onRowClick={(row) => void openTicketDetails(row)}
      />

      {/* Create Ticket Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{isAr ? 'فتح تذكرة دعم فني جديدة' : 'Open Support Ticket'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="tk-dept">{isAr ? 'القسم المختص' : 'Department'}</Label>
                  <select
                    id="tk-dept"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value as TenantTicketDto['department'])}
                    className="h-10 rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {isAr ? d.ar : d.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="tk-prio">{isAr ? 'الأولوية' : 'Priority'}</Label>
                  <select
                    id="tk-prio"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TenantTicketDto['priority'])}
                    className="h-10 rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>
                        {isAr ? p.ar : p.en}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tk-subject" required>
                  {isAr ? 'موضوع التذكرة' : 'Subject'}
                </Label>
                <Input id="tk-subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tk-message" required>
                  {isAr ? 'التفاصيل' : 'Message Details'}
                </Label>
                <Textarea
                  id="tk-message"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={creating}>
                <LifeBuoy className="h-4 w-4" />
                <span>{isAr ? 'إرسال التذكرة' : 'Submit Ticket'}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Ticket Detail Sheet (Support Replies + Embedded Internal DocumentChatter) */}
      <Sheet open={selectedTicket !== null} onOpenChange={(open) => !open && setSelectedTicket(null)}>
        <SheetContent side="end" size="xl">
          {selectedTicket && (
            <>
              <SheetHeader>
                <SheetTitle>{selectedTicket.subject}</SheetTitle>
                <SheetDescription>
                  {selectedTicket.ticket_number} •{' '}
                  {DEPARTMENTS.find((d) => d.value === selectedTicket.department)?.[appLocale] ?? selectedTicket.department} •{' '}
                  {getTicketStatusLabel(selectedTicket.status, appLocale)}
                </SheetDescription>
              </SheetHeader>

              <SheetBody className="flex flex-col gap-5">
                {/* Support Conversation with Platform Team */}
                <div className="flex flex-col gap-3">
                  <h3 className="text-sm font-semibold text-ink-primary text-start">
                    {isAr ? 'محادثة الدعم الفني مع المنصة' : 'Conversation with Platform Support'}
                  </h3>

                  <div className="flex flex-col gap-2">
                    {(selectedTicket.messages ?? []).map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-brand border border-edge-subtle bg-surface-card p-3 text-start"
                      >
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-semibold text-ink-primary">{msg.sender_name}</span>
                          <Badge variant={msg.sender_type === 'super_admin' ? 'info' : 'default'}>
                            {msg.sender_type === 'super_admin'
                              ? isAr
                                ? 'فريق المنصة'
                                : 'Platform Support'
                              : isAr
                                ? 'فريق شركتك'
                                : 'Your Team'}
                          </Badge>
                        </div>
                        <p className="whitespace-pre-wrap text-sm text-ink-primary">{msg.body}</p>
                      </div>
                    ))}
                  </div>

                  {!isReadOnly && (
                    <form onSubmit={handleReply} className="flex flex-col gap-2">
                      <Textarea
                        rows={2}
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        placeholder={isAr ? 'اكتب ردك لفريق الدعم...' : 'Write a reply to support...'}
                      />
                      <div className="flex justify-end">
                        <Button type="submit" size="sm" loading={replying} disabled={!replyBody.trim()}>
                          <Send className="h-3.5 w-3.5 rtl:rotate-180" />
                          <span>{isAr ? 'إرسال الرد' : 'Send Reply'}</span>
                        </Button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Internal Company-Only Odoo DocumentChatter */}
                <DocumentChatter
                  entityType="support_ticket"
                  entityId={selectedTicket.id}
                  isReadOnly={isReadOnly}
                  canUploadFiles={hasPermission('files.upload')}
                />
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
