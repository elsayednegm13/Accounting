import * as React from 'react';
import {
  AlertTriangle,
  Ban,
  BellRing,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  Landmark,
  Mail,
  Play,
  Plus,
  Receipt,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  formatLocalIsoDate,
  calculateDocumentTotals,
  formatHumanDate,
  formatHumanDateTime,
} from '@accounting/shared';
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
  DocumentPreviewCard,
  FinancialAmount,
  FormField,
  Grid,
  GridItem,
  Input,
  KpiCard,
  Label,
  notify,
  PageHeader,
  SectionCard,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  StaggerGrid,
  StyledSelect,
  SwitchCard,
  Textarea,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import {
  asGccCurrency,
  superAdminApi,
  type BillingAutomationConfigRecord,
  type PaginationMeta,
  type PlanRecord,
  type PlatformInvoiceRecord,
  type PlatformInvoiceStatus,
  type PlatformInvoicesSummary,
  type TenantRecord,
} from '../lib/api';

function invoiceStatusLabel(status: PlatformInvoiceStatus, isAr: boolean): string {
  const map: Record<PlatformInvoiceStatus, [string, string]> = {
    draft: ['مسودة', 'Draft'],
    issued: ['صادرة بانتظار السداد', 'Issued'],
    paid: ['مدفوعة', 'Paid'],
    overdue: ['متأخرة السداد', 'Overdue'],
    void: ['ملغاة', 'Void'],
  };
  return (map[status] ?? [status, status])[isAr ? 0 : 1];
}

interface DraftLine {
  id: string;
  description_ar: string;
  description_en: string;
  quantity: string;
  unit_price: string;
}

export function BillingInvoicesPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const locale = isAr ? 'ar' : 'en';
  const amountLocale = isAr ? 'ar-SA' : 'en-US';

  const [loading, setLoading] = React.useState(true);
  const [invoices, setInvoices] = React.useState<PlatformInvoiceRecord[]>([]);
  const [meta, setMeta] = React.useState<PaginationMeta | null>(null);
  const [page, setPage] = React.useState(1);
  const [perPage, setPerPage] = React.useState(15);
  const [summary, setSummary] = React.useState<PlatformInvoicesSummary | null>(null);
  const [tenants, setTenants] = React.useState<TenantRecord[]>([]);
  const [plans, setPlans] = React.useState<PlanRecord[]>([]);
  const [statusFilter, setStatusFilter] = React.useState('');

  // Create Invoice Dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [formTenantId, setFormTenantId] = React.useState('');
  const [formPlanId, setFormPlanId] = React.useState('');
  const [formRecipientEmail, setFormRecipientEmail] = React.useState('');
  const [formDueDate, setFormDueDate] = React.useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return formatLocalIsoDate(d);
  });
  const [formSendEmail, setFormSendEmail] = React.useState(true);
  const [formNotesAr, setFormNotesAr] = React.useState('شكراً لاشتراككم في منصتنا السحابية.');
  const [formLines, setFormLines] = React.useState<DraftLine[]>([
    { id: '1', description_ar: 'اشتراك الباقة السحابية', description_en: 'Cloud Plan Subscription', quantity: '1', unit_price: '449' },
  ]);

  // Invoice Preview Sheet
  const [selectedInvoice, setSelectedInvoice] = React.useState<PlatformInvoiceRecord | null>(null);
  const [actionLoading, setActionLoading] = React.useState<string | null>(null);

  // Mark Paid Dialog
  const [payDialogOpen, setPayDialogOpen] = React.useState(false);
  const [payMethod, setPayMethod] = React.useState('bank_transfer');
  const [payReference, setPayReference] = React.useState('');

  // Phase 17 — Billing Automation Settings Dialog, Reminders & Invoice Bank Receipt Review
  const [automationOpen, setAutomationOpen] = React.useState(false);
  const [savingAutomation, setSavingAutomation] = React.useState(false);
  const [runningCycle, setRunningCycle] = React.useState(false);
  const [remindingId, setRemindingId] = React.useState<string | null>(null);
  const [automationForm, setAutomationForm] = React.useState<BillingAutomationConfigRecord>({
    allow_self_serve_upgrades: true,
    auto_renewal_days_before: 7,
    reminder_schedule_days: [7, 3, 1],
    max_reminders_per_invoice: 5,
    auto_suspend_overdue_days: 0,
  });
  const [receiptBlob, setReceiptBlob] = React.useState<{ url: string; mimeType: string } | null>(null);
  const [rejectBankOpen, setRejectBankOpen] = React.useState(false);
  const [rejectBankReason, setRejectBankReason] = React.useState('');

  const loadAll = React.useCallback(async (bypassCache = false): Promise<void> => {
    setLoading(true);
    try {
      const [invRes, tenRes, planRes] = await Promise.all([
        superAdminApi.listInvoices({
          status: statusFilter || undefined,
          page,
          per_page: perPage,
          bypassCache,
        }),
        superAdminApi.listTenants({ per_page: 100 }),
        superAdminApi.listPlans(),
      ]);
      setInvoices(invRes.invoices);
      setMeta(invRes.meta ?? null);
      setSummary(invRes.summary);
      setTenants(tenRes.tenants);
      setPlans(planRes.plans);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل فواتير الشركات' : 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page, perPage]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const liveTotals = React.useMemo(() => {
    return calculateDocumentTotals(
      formLines.map((l) => ({
        quantity: l.quantity || '0',
        unitPrice: l.unit_price || '0',
        discountType: 'fixed',
        discountValue: '0',
        taxRate: '15',
        taxInclusive: false,
      }))
    );
  }, [formLines]);

  const openCreateDialog = (): void => {
    const firstTenant = tenants[0];
    const firstPlan = plans.find((p) => p.id === firstTenant?.plan_id) ?? plans[0];
    setFormTenantId(firstTenant?.id ?? '');
    setFormPlanId(firstPlan?.id ?? '');
    setFormRecipientEmail('');
    setFormSendEmail(true);
    setFormLines([
      {
        id: '1',
        description_ar: firstPlan ? `اشتراك ${firstPlan.name_ar}` : 'اشتراك الباقة السحابية',
        description_en: firstPlan ? `${firstPlan.name_en} Subscription` : 'Cloud Subscription',
        quantity: '1',
        unit_price: firstPlan ? String(Number(firstPlan.price_monthly)) : '449',
      },
    ]);
    setCreateOpen(true);
  };

  const handlePlanChange = (planId: string): void => {
    setFormPlanId(planId);
    const chosen = plans.find((p) => p.id === planId);
    if (chosen) {
      setFormLines([
        {
          id: '1',
          description_ar: `اشتراك ${chosen.name_ar}`,
          description_en: `${chosen.name_en} Subscription`,
          quantity: '1',
          unit_price: String(Number(chosen.price_monthly)),
        },
      ]);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await superAdminApi.createInvoice({
        tenant_id: formTenantId,
        plan_id: formPlanId || null,
        due_date: formDueDate,
        recipient_email: formRecipientEmail || undefined,
        tax_rate: '15.0000',
        notes_ar: formNotesAr,
        send_email: formSendEmail,
        line_items: formLines.map((l) => ({
          description_ar: l.description_ar,
          description_en: l.description_en || l.description_ar,
          quantity: l.quantity || '1',
          unit_price: l.unit_price || '0',
        })),
      });
      notify.success(
        isAr
          ? `تم إصدار الفاتورة ${res.invoice.invoice_number}${formSendEmail ? ' وإرسالها لبريد الشركة' : ''}`
          : `Invoice ${res.invoice.invoice_number} issued${formSendEmail ? ' and emailed' : ''}`
      );
      setCreateOpen(false);
      await loadAll();
      setSelectedInvoice(res.invoice);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إصدار الفاتورة' : 'Failed to issue invoice');
    } finally {
      setCreating(false);
    }
  };

  const handleDownloadPdf = async (invoice: PlatformInvoiceRecord): Promise<void> => {
    setActionLoading('pdf');
    try {
      const { url } = await superAdminApi.fetchInvoicePdfBlobUrl(invoice.id);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${invoice.invoice_number}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      notify.success(isAr ? 'تم تجهيز ملف الطباعة بنجاح' : 'Printable invoice ready');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر توليد ملف الطباعة' : 'Failed to generate printable file');
    } finally {
      setActionLoading(null);
    }
  };

  const handleSendEmail = async (invoice: PlatformInvoiceRecord): Promise<void> => {
    setActionLoading('email');
    try {
      const res = await superAdminApi.sendInvoiceEmail(invoice.id);
      setSelectedInvoice(res.invoice);
      notify.success(
        isAr
          ? `تم إرسال الفاتورة إلى ${res.invoice.recipient_email}`
          : `Invoice emailed to ${res.invoice.recipient_email}`
      );
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل إرسال الفاتورة بالبريد' : 'Email delivery failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleMarkPaid = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!selectedInvoice) return;
    setActionLoading('paid');
    try {
      const res = await superAdminApi.markInvoicePaid(selectedInvoice.id, {
        payment_gateway_code: payMethod,
        payment_reference: payReference || undefined,
      });
      setSelectedInvoice(res.invoice);
      setPayDialogOpen(false);
      setPayReference('');
      notify.success(isAr ? 'تم توثيق سداد الفاتورة وتفعيل اشتراك الشركة' : 'Invoice marked as paid');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل توثيق السداد' : 'Failed to record payment');
    } finally {
      setActionLoading(null);
    }
  };

  const handleVoidInvoice = async (invoice: PlatformInvoiceRecord): Promise<void> => {
    setActionLoading('void');
    try {
      const res = await superAdminApi.voidInvoice(invoice.id);
      setSelectedInvoice(res.invoice);
      notify.success(isAr ? 'تم إلغاء الفاتورة' : 'Invoice voided');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إلغاء الفاتورة' : 'Failed to void invoice');
    } finally {
      setActionLoading(null);
    }
  };

  const handleSendReminder = async (invoice: PlatformInvoiceRecord): Promise<void> => {
    setRemindingId(invoice.id);
    try {
      const res = await superAdminApi.sendInvoiceReminder(invoice.id);
      if (selectedInvoice?.id === invoice.id) {
        setSelectedInvoice(res.invoice);
      }
      notify.success(
        isAr
          ? `تم إرسال تذكير السداد مع رابط الدفع المباشر إلى ${res.invoice.recipient_email}`
          : `Payment reminder with direct link emailed to ${res.invoice.recipient_email}`
      );
      await loadAll(true);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل إرسال التذكير' : 'Failed to send reminder');
    } finally {
      setRemindingId(null);
    }
  };

  const openAutomationDialog = async (): Promise<void> => {
    setAutomationOpen(true);
    try {
      const res = await superAdminApi.getBillingAutomationSettings();
      setAutomationForm(res.config);
    } catch {
      // Keep defaults if settings endpoint unavailable
    }
  };

  const handleSaveAutomation = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSavingAutomation(true);
    try {
      const res = await superAdminApi.updateBillingAutomationSettings(automationForm);
      setAutomationForm(res.config);
      notify.success(isAr ? 'تم حفظ إعدادات أتمتة الفوترة والترقية الذاتية' : 'Billing automation settings saved');
      setAutomationOpen(false);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ الإعدادات' : 'Failed to save settings');
    } finally {
      setSavingAutomation(false);
    }
  };

  const handleRunBillingCycle = async (): Promise<void> => {
    setRunningCycle(true);
    try {
      const summaryRes = await superAdminApi.runBillingReminders();
      notify.success(
        isAr
          ? `اكتملت دورة التذكير والتجديد: متأخرة ${summaryRes.marked_overdue} · تجديدات ${summaryRes.renewal_invoices_created} · تذكيرات ${summaryRes.reminders_sent}`
          : `Automation cycle done: ${summaryRes.marked_overdue} overdue, ${summaryRes.renewal_invoices_created} renewals, ${summaryRes.reminders_sent} reminders`
      );
      await loadAll(true);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تشغيل دورة التذكير' : 'Automation cycle failed');
    } finally {
      setRunningCycle(false);
    }
  };

  const handlePreviewInvoiceReceipt = async (invoice: PlatformInvoiceRecord): Promise<void> => {
    setActionLoading('receipt');
    try {
      const res = await superAdminApi.fetchInvoiceReceiptBlobUrl(invoice.id);
      if (receiptBlob?.url) URL.revokeObjectURL(receiptBlob.url);
      setReceiptBlob(res);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر معاينة إيصال التحويل' : 'Failed to load receipt');
    } finally {
      setActionLoading(null);
    }
  };

  const handleApproveInvoiceBank = async (invoice: PlatformInvoiceRecord): Promise<void> => {
    setActionLoading('approve-bank');
    try {
      const res = await superAdminApi.approveInvoiceBank(invoice.id);
      setSelectedInvoice(res.invoice);
      setReceiptBlob(null);
      notify.success(isAr ? 'تم اعتماد التحويل البنكي وتفعيل اشتراك الشركة تلقائياً' : 'Bank transfer approved and tenant activated');
      await loadAll(true);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل اعتماد التحويل' : 'Bank approval failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectInvoiceBank = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!selectedInvoice) return;
    setActionLoading('reject-bank');
    try {
      const res = await superAdminApi.rejectInvoiceBank(selectedInvoice.id, rejectBankReason.trim());
      setSelectedInvoice(res.invoice);
      setRejectBankOpen(false);
      setRejectBankReason('');
      notify.success(isAr ? 'تم رفض إيصال التحويل البنكي' : 'Bank transfer receipt rejected');
      await loadAll(true);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر رفض الإيصال' : 'Rejection failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleCopyPayLink = (url: string): void => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(url);
      notify.success(isAr ? 'تم نسخ رابط السداد المباشر' : 'Direct payment link copied');
    }
  };

  const columns: DataTableColumn<PlatformInvoiceRecord>[] = [
    {
      key: 'invoice_number',
      header: isAr ? 'رقم الفاتورة' : 'Invoice #',
      sortable: true,
      cell: (row) => (
        <button
          type="button"
          onClick={() => setSelectedInvoice(row)}
          className="font-semibold text-brand-primary hover:underline tabular-nums"
        >
          {row.invoice_number}
        </button>
      ),
    },
    {
      key: 'tenant',
      header: isAr ? 'الشركة' : 'Company',
      cell: (row) => (
        <div className="text-start">
          <div className="font-medium text-ink-primary">{row.tenant?.name ?? '—'}</div>
          <div className="text-xs text-ink-muted">{row.recipient_email}</div>
        </div>
      ),
    },
    {
      key: 'issue_date',
      header: isAr ? 'تاريخ الإصدار' : 'Issue Date',
      cell: (row) => <span className="text-xs">{formatHumanDate(row.issue_date, locale)}</span>,
    },
    {
      key: 'total',
      header: isAr ? 'الإجمالي شامل الضريبة' : 'Total incl. Tax',
      cell: (row) => (
        <FinancialAmount
          amount={row.total}
          currency={asGccCurrency(row.currency)}
          locale={amountLocale}
        />
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            dot
            variant={
              row.status === 'paid'
                ? 'success'
                : row.status === 'issued'
                  ? 'info'
                  : row.status === 'overdue'
                    ? 'danger'
                    : 'outline'
            }
          >
            {invoiceStatusLabel(row.status, isAr)}
          </Badge>
          {row.bank_transfer_status === 'pending_review' && (
            <Badge variant="warning" dot>
              {isAr ? 'إيصال بانتظار المراجعة' : 'Receipt Pending'}
            </Badge>
          )}
          {(row.reminder_count ?? 0) > 0 && (
            <Badge variant="outline" className="tabular-nums">
              {isAr ? `تذكيرات: ${row.reminder_count}` : `Reminders: ${row.reminder_count}`}
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: isAr ? 'إجراءات' : 'Actions',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {(row.status === 'issued' || row.status === 'overdue') && (
            <Button
              variant="outline"
              size="sm"
              loading={remindingId === row.id}
              data-testid={`send-reminder-${row.invoice_number}`}
              onClick={() => void handleSendReminder(row)}
            >
              <BellRing className="h-3.5 w-3.5" />
              {isAr ? 'إرسال تذكير بالسداد' : 'Send Reminder'}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setSelectedInvoice(row)}>
            {isAr ? 'معاينة وإرسال' : 'Preview'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'فواتير اشتراكات الشركات' : 'Company Subscription Invoices'}
        subtitle={
          isAr
            ? 'إصدار الفواتير الضريبية للشركات، تحميل ملفات الطباعة، وإرسالها مباشرة لبريد الشركة المسجل.'
            : 'Issue company subscription invoices, download printable copies, and email billing contacts.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              data-testid="open-billing-automation-btn"
              onClick={() => void openAutomationDialog()}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {isAr ? 'إعدادات أتمتة الفوترة' : 'Automation Settings'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={runningCycle}
              data-testid="run-billing-reminders-btn"
              onClick={() => void handleRunBillingCycle()}
            >
              <Play className="h-3.5 w-3.5" />
              {isAr ? 'تشغيل دورة التذكير والتجديد' : 'Run Reminder Cycle'}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void loadAll(true)} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              {isAr ? 'تحديث' : 'Refresh'}
            </Button>
            <Button variant="primary" size="sm" onClick={openCreateDialog}>
              <Plus className="h-4 w-4" />
              {isAr ? 'إصدار فاتورة جديدة لشركة' : 'Issue New Invoice'}
            </Button>
          </div>
        }
      />

      <StaggerGrid className="grid-cols-1 gap-5 md:grid-cols-3">
        <KpiCard
          title={isAr ? 'الإيرادات المحصّلة' : 'Collected Revenue'}
          value={
            <FinancialAmount
              amount={summary?.collected_total ?? '0'}
              currency={asGccCurrency(summary?.currency)}
              locale={amountLocale}
            />
          }
          subtitle={isAr ? 'الفواتير المسددة بالكامل' : 'Fully paid company invoices'}
          icon={<CheckCircle2 className="h-4 w-4" />}
          accentTone="emerald"
        />
        <KpiCard
          title={isAr ? 'الفواتير المستحقة' : 'Outstanding Invoices'}
          value={
            <FinancialAmount
              amount={summary?.outstanding_total ?? '0'}
              currency={asGccCurrency(summary?.currency)}
              locale={amountLocale}
            />
          }
          subtitle={isAr ? 'بانتظار تأكيد السداد' : 'Awaiting payment confirmation'}
          icon={<Clock className="h-4 w-4" />}
          accentTone="sky"
        />
        <KpiCard
          title={isAr ? 'الفواتير المتأخرة' : 'Overdue Invoices'}
          value={
            <FinancialAmount
              amount={summary?.overdue_total ?? '0'}
              currency={asGccCurrency(summary?.currency)}
              locale={amountLocale}
            />
          }
          subtitle={isAr ? `${summary?.total_count ?? 0} إجمالي الفواتير` : `${summary?.total_count ?? 0} total invoices`}
          icon={<AlertTriangle className="h-4 w-4" />}
          accentTone="rose"
        />
      </StaggerGrid>

      <SectionCard
        title={isAr ? 'سجل فواتير المنصة' : 'Platform Billing Ledger'}
        headerAction={
          <StyledSelect
            size="sm"
            wrapperClassName="w-44"
            aria-label={isAr ? 'تصفية حسب الحالة' : 'Filter by status'}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">{isAr ? 'جميع الحالات' : 'All Statuses'}</option>
            <option value="issued">{isAr ? 'صادرة بانتظار السداد' : 'Issued'}</option>
            <option value="paid">{isAr ? 'مدفوعة' : 'Paid'}</option>
            <option value="overdue">{isAr ? 'متأخرة السداد' : 'Overdue'}</option>
            <option value="void">{isAr ? 'ملغاة' : 'Void'}</option>
          </StyledSelect>
        }
      >
        <DataTable
          columns={columns}
          data={invoices}
          getRowKey={(r) => r.id}
          loading={loading}
          emptyTitle={isAr ? 'لا توجد فواتير صادرة بعد' : 'No invoices issued yet'}
          serverPagination={
            meta
              ? {
                  page: meta.current_page,
                  perPage: meta.per_page,
                  total: meta.total,
                  lastPage: meta.last_page,
                  from: meta.from,
                  to: meta.to,
                  onPageChange: (next) => setPage(next),
                  onPerPageChange: (nextSize) => {
                    setPerPage(nextSize);
                    setPage(1);
                  },
                }
              : undefined
          }
        />
      </SectionCard>

      {/* Issue New Platform Invoice Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إصدار فاتورة جديدة لشركة' : 'Issue New Company Invoice'}</DialogTitle>
            <DialogDescription>
              {isAr
                ? 'تُحسب ضريبة القيمة المضافة 15% تلقائياً بدقة محاسبية كاملة ويمكن إرسالها فوراً بالبريد.'
                : '15% VAT is calculated automatically with exact decimal precision and optional instant email delivery.'}
            </DialogDescription>
          </DialogHeader>

          <form
            id="sa-create-invoice-form"
            onSubmit={(e) => void handleCreateInvoice(e)}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <DialogBody>
              <Grid cols={12} gap="md">
                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="inv-tenant" required label={isAr ? 'الشركة المستفيدة' : 'Target Company'}>
                    <StyledSelect
                      id="inv-tenant"
                      required
                      value={formTenantId}
                      onChange={(e) => setFormTenantId(e.target.value)}
                    >
                      <option value="">{isAr ? 'اختر الشركة...' : 'Select company...'}</option>
                      {tenants.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.slug})
                        </option>
                      ))}
                    </StyledSelect>
                  </FormField>
                </GridItem>

                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="inv-plan" label={isAr ? 'الباقة المرجعية (اختياري)' : 'Reference Plan (Optional)'}>
                    <StyledSelect
                      id="inv-plan"
                      value={formPlanId}
                      onChange={(e) => handlePlanChange(e.target.value)}
                    >
                      <option value="">{isAr ? 'بنود مخصصة' : 'Custom Line Items'}</option>
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {isAr ? p.name_ar : p.name_en}
                        </option>
                      ))}
                    </StyledSelect>
                  </FormField>
                </GridItem>

                <GridItem colSpan={12} smColSpan={6}>
                  <FormField
                    htmlFor="inv-email"
                    label={isAr ? 'البريد المستلم (اختياري)' : 'Recipient Email (Optional)'}
                    hint={isAr ? 'يُترك فارغاً لاستخدام بريد مالك الشركة' : 'Leave blank to use company owner email'}
                  >
                    <Input
                      id="inv-email"
                      type="email"
                      dir="ltr"
                      value={formRecipientEmail}
                      onChange={(e) => setFormRecipientEmail(e.target.value)}
                      placeholder="billing@company.com"
                    />
                  </FormField>
                </GridItem>

                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="inv-due" required label={isAr ? 'تاريخ الاستحقاق' : 'Due Date'}>
                    <Input
                      id="inv-due"
                      type="date"
                      required
                      value={formDueDate}
                      onChange={(e) => setFormDueDate(e.target.value)}
                    />
                  </FormField>
                </GridItem>
              </Grid>

              {/* Line Items */}
              <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-ink-primary">
                    {isAr ? 'بنود الفاتورة' : 'Invoice Line Items'}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setFormLines((prev) => [
                        ...prev,
                        {
                          id: String(Date.now()),
                          description_ar: '',
                          description_en: '',
                          quantity: '1',
                          unit_price: '0',
                        },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {isAr ? 'إضافة بند' : 'Add Line'}
                  </Button>
                </div>

                {formLines.map((line, index) => (
                  <div key={line.id} className="grid grid-cols-12 items-end gap-2">
                    <div className="col-span-6">
                      <Label className="text-[11px]">{isAr ? 'وصف البند' : 'Description'}</Label>
                      <Input
                        required
                        value={line.description_ar}
                        onChange={(e) =>
                          setFormLines((prev) =>
                            prev.map((l, i) =>
                              i === index
                                ? { ...l, description_ar: e.target.value, description_en: e.target.value }
                                : l
                            )
                          )
                        }
                        placeholder={isAr ? 'مثال: اشتراك باقة الأعمال' : 'e.g., Business Plan Subscription'}
                      />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-[11px]">{isAr ? 'الكمية' : 'Qty'}</Label>
                      <Input
                        type="number"
                        step="1"
                        min="1"
                        required
                        value={line.quantity}
                        onChange={(e) =>
                          setFormLines((prev) =>
                            prev.map((l, i) => (i === index ? { ...l, quantity: e.target.value } : l))
                          )
                        }
                        className="tabular-nums"
                      />
                    </div>
                    <div className="col-span-3">
                      <Label className="text-[11px]">{isAr ? 'السعر' : 'Unit Price'}</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={line.unit_price}
                        onChange={(e) =>
                          setFormLines((prev) =>
                            prev.map((l, i) => (i === index ? { ...l, unit_price: e.target.value } : l))
                          )
                        }
                        className="tabular-nums"
                      />
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={formLines.length === 1}
                        onClick={() => setFormLines((prev) => prev.filter((_, i) => i !== index))}
                        aria-label={isAr ? 'حذف البند' : 'Remove line'}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    </div>
                  </div>
                ))}

                {/* Exact live decimal.js summary */}
                <div className="mt-3 space-y-1.5 border-t border-slate-200/80 pt-3 text-xs dark:border-slate-800">
                  <div className="flex justify-between text-ink-secondary">
                    <span>{isAr ? 'المبلغ قبل الضريبة' : 'Subtotal'}</span>
                    <FinancialAmount amount={liveTotals.subtotal} currency="SAR" locale={amountLocale} />
                  </div>
                  <div className="flex justify-between text-ink-secondary">
                    <span>{isAr ? 'ضريبة القيمة المضافة (15%)' : 'VAT (15%)'}</span>
                    <FinancialAmount amount={liveTotals.taxAmount} currency="SAR" locale={amountLocale} />
                  </div>
                  <div className="flex justify-between text-sm font-bold text-ink-primary">
                    <span>{isAr ? 'الإجمالي المستحق' : 'Grand Total'}</span>
                    <FinancialAmount amount={liveTotals.total} currency="SAR" locale={amountLocale} />
                  </div>
                </div>
              </div>

              <FormField htmlFor="inv-notes" label={isAr ? 'ملاحظات الفاتورة' : 'Invoice Notes'}>
                <Textarea
                  id="inv-notes"
                  rows={2}
                  value={formNotesAr}
                  onChange={(e) => setFormNotesAr(e.target.value)}
                />
              </FormField>

              <SwitchCard
                icon={<Mail className="h-4 w-4" />}
                title={isAr ? 'إرسال فوري بالبريد الإلكتروني' : 'Email Invoice Immediately'}
                description={isAr ? 'إرسال نسخة من الفاتورة لبريد الشركة فور الإصدار' : 'Send invoice copy to company email upon issuance'}
                checked={formSendEmail}
                onCheckedChange={setFormSendEmail}
              />
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" loading={creating}>
                <Receipt className="h-4 w-4" />
                {isAr ? 'إصدار الفاتورة' : 'Issue Invoice'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Invoice Wide XL Preview Sheet */}
      <Sheet open={selectedInvoice !== null} onOpenChange={(open) => !open && setSelectedInvoice(null)}>
        <SheetContent size="xl">
          {selectedInvoice && (
            <>
              <SheetHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <SheetTitle className="tabular-nums">{selectedInvoice.invoice_number}</SheetTitle>
                    <SheetDescription>
                      {selectedInvoice.tenant?.name} • {selectedInvoice.recipient_email}
                    </SheetDescription>
                  </div>
                  <Badge
                    dot
                    variant={
                      selectedInvoice.status === 'paid'
                        ? 'success'
                        : selectedInvoice.status === 'issued'
                          ? 'info'
                          : selectedInvoice.status === 'overdue'
                            ? 'danger'
                            : 'outline'
                    }
                  >
                    {invoiceStatusLabel(selectedInvoice.status, isAr)}
                  </Badge>
                </div>
              </SheetHeader>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4">
                {selectedInvoice.bank_transfer_status === 'pending_review' && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/85 p-4 text-start space-y-3 dark:border-amber-900/60 dark:bg-amber-950/30">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                      <Landmark className="h-4 w-4 shrink-0" />
                      <span>{isAr ? 'إيصال تحويل بنكي بانتظار المراجعة والاعتماد' : 'Bank Transfer Receipt Pending Review'}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedInvoice.has_bank_receipt && (
                        <Button
                          size="sm"
                          variant="outline"
                          loading={actionLoading === 'receipt'}
                          onClick={() => void handlePreviewInvoiceReceipt(selectedInvoice)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {isAr ? 'معاينة الإيصال' : 'Preview Receipt'}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="primary"
                        loading={actionLoading === 'approve-bank'}
                        onClick={() => void handleApproveInvoiceBank(selectedInvoice)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isAr ? 'اعتماد وتفعيل تلقائي' : 'Approve & Auto-Activate'}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          setRejectBankReason('');
                          setRejectBankOpen(true);
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {isAr ? 'رفض الإيصال' : 'Reject Receipt'}
                      </Button>
                    </div>
                    {receiptBlob && (
                      <div className="overflow-hidden rounded-xl border border-edge-subtle bg-white p-2">
                        {receiptBlob.mimeType.includes('pdf') ? (
                          <iframe src={receiptBlob.url} title="Receipt" className="h-72 w-full rounded-lg" />
                        ) : (
                          <img src={receiptBlob.url} alt="Bank Receipt" className="max-h-72 w-full object-contain rounded-lg" />
                        )}
                      </div>
                    )}
                  </div>
                )}

                <DocumentPreviewCard
                  header={
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <h3 className="text-base font-bold text-ink-primary">
                          {isAr ? 'فاتورة اشتراك ضريبية' : 'Subscription Tax Invoice'}
                        </h3>
                        <p className="mt-1 text-xs text-ink-secondary">
                          {isAr
                            ? 'فاتورة رسمية صادرة من إدارة المنصة السحابية'
                            : 'Official invoice issued by Platform Management'}
                        </p>
                      </div>
                      <div className="text-end">
                        <div className="font-mono text-sm font-bold text-brand-primary tabular-nums">
                          {selectedInvoice.invoice_number}
                        </div>
                        <div className="mt-1 text-xs text-ink-muted">
                          {isAr ? 'تاريخ الإصدار:' : 'Issued:'} {formatHumanDate(selectedInvoice.issue_date, locale)}
                        </div>
                        <div className="text-xs text-ink-muted">
                          {isAr ? 'الاستحقاق:' : 'Due:'} {formatHumanDate(selectedInvoice.due_date, locale)}
                        </div>
                      </div>
                    </div>
                  }
                  complianceSection={
                    <div className="grid grid-cols-1 gap-3 rounded-xl border border-edge-subtle bg-surface-muted/40 p-4 sm:grid-cols-2">
                      <div>
                        <div className="text-[11px] text-ink-muted">{isAr ? 'الشركة العميلة' : 'Billed Company'}</div>
                        <div className="text-sm font-semibold text-ink-primary">{selectedInvoice.tenant?.name ?? '—'}</div>
                        <div className="text-xs text-ink-secondary">{selectedInvoice.recipient_email}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-ink-muted">{isAr ? 'حالة الإرسال والسداد' : 'Delivery & Settlement'}</div>
                        <div className="text-xs text-ink-secondary">
                          {isAr ? 'آخر إرسال بالبريد:' : 'Last emailed:'}{' '}
                          {selectedInvoice.last_emailed_at
                            ? formatHumanDateTime(selectedInvoice.last_emailed_at, locale)
                            : isAr ? 'لم تُرسل بعد' : 'Not emailed yet'}
                        </div>
                        {selectedInvoice.paid_at && (
                          <div className="text-xs font-medium text-emerald-600">
                            {isAr ? 'سُدّدت بتاريخ:' : 'Paid on:'}{' '}
                            {formatHumanDateTime(selectedInvoice.paid_at, locale)}
                          </div>
                        )}
                      </div>
                    </div>
                  }
                  itemsSection={
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-edge-subtle text-xs text-ink-muted">
                            <th className="py-2 text-start">{isAr ? 'البيان' : 'Description'}</th>
                            <th className="py-2 text-end">{isAr ? 'الكمية' : 'Qty'}</th>
                            <th className="py-2 text-end">{isAr ? 'السعر' : 'Unit Price'}</th>
                            <th className="py-2 text-end">{isAr ? 'الإجمالي' : 'Total'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-edge-subtle/60">
                          {(selectedInvoice.line_items ?? []).map((item, idx) => (
                            <tr key={idx}>
                              <td className="py-2.5 text-start font-medium text-ink-primary">
                                {isAr ? item.description_ar : item.description_en || item.description_ar}
                              </td>
                              <td className="py-2.5 text-end tabular-nums">{Number(item.quantity)}</td>
                              <td className="py-2.5 text-end tabular-nums">
                                <FinancialAmount
                                  amount={item.unit_price}
                                  currency={asGccCurrency(selectedInvoice.currency)}
                                  locale={amountLocale}
                                />
                              </td>
                              <td className="py-2.5 text-end font-semibold tabular-nums">
                                <FinancialAmount
                                  amount={item.total ?? item.subtotal ?? item.unit_price}
                                  currency={asGccCurrency(selectedInvoice.currency)}
                                  locale={amountLocale}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  }
                  totalsSection={
                    <div className="ms-auto w-full max-w-xs space-y-2 border-t border-edge-subtle pt-4 text-sm">
                      <div className="flex justify-between text-ink-secondary">
                        <span>{isAr ? 'المجموع قبل الضريبة' : 'Subtotal'}</span>
                        <FinancialAmount
                          amount={selectedInvoice.subtotal}
                          currency={asGccCurrency(selectedInvoice.currency)}
                          locale={amountLocale}
                        />
                      </div>
                      <div className="flex justify-between text-ink-secondary">
                        <span>
                          {isAr
                            ? `ضريبة القيمة المضافة (${Number(selectedInvoice.tax_rate)}%)`
                            : `VAT (${Number(selectedInvoice.tax_rate)}%)`}
                        </span>
                        <FinancialAmount
                          amount={selectedInvoice.tax_amount}
                          currency={asGccCurrency(selectedInvoice.currency)}
                          locale={amountLocale}
                        />
                      </div>
                      <div className="flex justify-between border-t border-edge-subtle pt-2 text-base font-bold text-ink-primary">
                        <span>{isAr ? 'الإجمالي المستحق' : 'Grand Total'}</span>
                        <FinancialAmount
                          amount={selectedInvoice.total}
                          currency={asGccCurrency(selectedInvoice.currency)}
                          locale={amountLocale}
                        />
                      </div>
                    </div>
                  }
                  footerSection={
                    (isAr ? selectedInvoice.notes_ar : selectedInvoice.notes_en) ? (
                      <div className="rounded-xl border border-edge-subtle bg-surface-muted/35 p-3 text-xs text-ink-secondary">
                        {isAr ? selectedInvoice.notes_ar : selectedInvoice.notes_en}
                      </div>
                    ) : undefined
                  }
                />
              </div>

              <SheetFooter className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    loading={actionLoading === 'pdf'}
                    onClick={() => void handleDownloadPdf(selectedInvoice)}
                  >
                    <Download className="h-4 w-4" />
                    {isAr ? 'تحميل ملف الطباعة' : 'Download Printable File'}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    loading={actionLoading === 'email'}
                    onClick={() => void handleSendEmail(selectedInvoice)}
                  >
                    <Mail className="h-4 w-4" />
                    {isAr ? 'إرسال لبريد الشركة' : 'Email to Company'}
                  </Button>
                  {selectedInvoice.payment_url && selectedInvoice.status !== 'paid' && selectedInvoice.status !== 'void' && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyPayLink(selectedInvoice.payment_url!)}
                    >
                      <Copy className="h-4 w-4" />
                      {isAr ? 'نسخ رابط السداد' : 'Copy Pay Link'}
                    </Button>
                  )}
                  {(selectedInvoice.status === 'issued' || selectedInvoice.status === 'overdue') && (
                    <Button
                      variant="outline"
                      size="sm"
                      loading={remindingId === selectedInvoice.id}
                      onClick={() => void handleSendReminder(selectedInvoice)}
                    >
                      <BellRing className="h-4 w-4" />
                      {isAr ? 'إرسال تذكير بالسداد' : 'Send Reminder'}
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedInvoice.status !== 'paid' && selectedInvoice.status !== 'void' && (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setPayDialogOpen(true)}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {isAr ? 'تسجيل السداد' : 'Record Payment'}
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        loading={actionLoading === 'void'}
                        onClick={() => void handleVoidInvoice(selectedInvoice)}
                      >
                        <Ban className="h-4 w-4" />
                        {isAr ? 'إلغاء الفاتورة' : 'Void'}
                      </Button>
                    </>
                  )}
                </div>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Mark Paid Dialog */}
      <Dialog open={payDialogOpen} onOpenChange={setPayDialogOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{isAr ? 'توثيق سداد الفاتورة' : 'Record Invoice Payment'}</DialogTitle>
            <DialogDescription>
              {selectedInvoice?.invoice_number}
            </DialogDescription>
          </DialogHeader>
          <form
            id="sa-mark-paid-form"
            onSubmit={(e) => void handleMarkPaid(e)}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <DialogBody>
              <FormField htmlFor="pay-method" label={isAr ? 'وسيلة التحصيل' : 'Payment Method'}>
                <StyledSelect
                  id="pay-method"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                >
                  <option value="bank_transfer">{isAr ? 'تحويل بنكي' : 'Bank Transfer'}</option>
                  <option value="moyasar">{isAr ? 'مُيسّر (مدى / بطاقة)' : 'Moyasar'}</option>
                  <option value="tap">{isAr ? 'تاب للمدفوعات' : 'Tap Payments'}</option>
                  <option value="stripe">{isAr ? 'سترايب' : 'Stripe'}</option>
                  <option value="paytabs">{isAr ? 'باي تابس' : 'PayTabs'}</option>
                </StyledSelect>
              </FormField>
              <FormField htmlFor="pay-ref" label={isAr ? 'رقم المرجع البنكي / العملية' : 'Payment Reference'}>
                <Input
                  id="pay-ref"
                  dir="ltr"
                  value={payReference}
                  onChange={(e) => setPayReference(e.target.value)}
                  placeholder="TRX-2026-8841"
                />
              </FormField>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPayDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" loading={actionLoading === 'paid'}>
                {isAr ? 'تأكيد السداد' : 'Confirm Payment'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Billing Automation Settings Dialog */}
      <Dialog open={automationOpen} onOpenChange={setAutomationOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إعدادات أتمتة الفوترة والترقية الذاتية' : 'Billing Automation & Upgrade Settings'}</DialogTitle>
            <DialogDescription>
              {isAr
                ? 'تحكم في تفعيل الترقية الذاتية الفورية للشركات وجدول التذكير والتجديد التلقائي.'
                : 'Control global self-serve upgrades, renewal lead time, reminder caps, and optional overdue suspension.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveAutomation(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <DialogBody>
              <SwitchCard
                data-testid="toggle-self-serve-upgrades"
                title={isAr ? 'السماح بالترقية الذاتية الفورية' : 'Allow Instant Self-Serve Upgrades'}
                description={
                  isAr
                    ? 'عند التفعيل تنقل الترقية الصافية العميل مباشرة للدفع والتفعيل التلقائي؛ وعند الإيقاف تتحول جميع الطلبات لمراجعة الإدارة.'
                    : 'When enabled, clean plan upgrades go straight to payment and auto-activation; otherwise all requests require admin review.'
                }
                checked={automationForm.allow_self_serve_upgrades}
                onCheckedChange={(checked) =>
                  setAutomationForm((prev) => ({ ...prev, allow_self_serve_upgrades: checked }))
                }
              />

              <Grid cols={12} gap="md">
                <GridItem colSpan={12} smColSpan={4}>
                  <FormField
                    htmlFor="auto-renew-days"
                    label={isAr ? 'إصدار فاتورة التجديد قبل (يوم)' : 'Renewal Invoice Lead Days'}
                  >
                    <Input
                      id="auto-renew-days"
                      type="number"
                      min="1"
                      max="60"
                      dir="ltr"
                      value={String(automationForm.auto_renewal_days_before)}
                      onChange={(e) =>
                        setAutomationForm((prev) => ({
                          ...prev,
                          auto_renewal_days_before: Math.max(1, Number(e.target.value) || 7),
                        }))
                      }
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} smColSpan={4}>
                  <FormField
                    htmlFor="max-reminders"
                    label={isAr ? 'أقصى تذكيرات لكل فاتورة' : 'Max Reminders / Invoice'}
                  >
                    <Input
                      id="max-reminders"
                      type="number"
                      min="1"
                      max="20"
                      dir="ltr"
                      value={String(automationForm.max_reminders_per_invoice)}
                      onChange={(e) =>
                        setAutomationForm((prev) => ({
                          ...prev,
                          max_reminders_per_invoice: Math.max(1, Number(e.target.value) || 5),
                        }))
                      }
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} smColSpan={4}>
                  <FormField
                    htmlFor="auto-suspend-days"
                    label={isAr ? 'التعليق التلقائي بعد التأخر (0 = معطّل)' : 'Auto-Suspend Overdue Days (0 = Off)'}
                  >
                    <Input
                      id="auto-suspend-days"
                      type="number"
                      min="0"
                      max="180"
                      dir="ltr"
                      value={String(automationForm.auto_suspend_overdue_days)}
                      onChange={(e) =>
                        setAutomationForm((prev) => ({
                          ...prev,
                          auto_suspend_overdue_days: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                    />
                  </FormField>
                </GridItem>
              </Grid>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAutomationOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={savingAutomation}
                data-testid="save-billing-automation-btn"
              >
                {isAr ? 'حفظ الإعدادات' : 'Save Settings'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reject Invoice Bank Receipt Dialog */}
      <Dialog open={rejectBankOpen} onOpenChange={setRejectBankOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{isAr ? 'رفض إيصال التحويل البنكي' : 'Reject Bank Transfer Receipt'}</DialogTitle>
            <DialogDescription>{selectedInvoice?.invoice_number}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleRejectInvoiceBank(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <DialogBody>
              <FormField htmlFor="inv-bank-reject-reason" required label={isAr ? 'سبب الرفض' : 'Rejection Reason'}>
                <Textarea
                  id="inv-bank-reject-reason"
                  required
                  rows={3}
                  value={rejectBankReason}
                  onChange={(e) => setRejectBankReason(e.target.value)}
                />
              </FormField>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRejectBankOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" variant="destructive" loading={actionLoading === 'reject-bank'}>
                {isAr ? 'تأكيد الرفض' : 'Confirm Rejection'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
