import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpCircle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  HardDrive,
  MonitorSmartphone,
  Receipt,
  RefreshCw,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import { formatHumanDate, getTenantStatusLabel } from '@accounting/shared';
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
  EmptyState,
  FinancialAmount,
  FormField,
  KpiCard,
  PageHeader,
  SectionCard,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SwitchCard,
  Textarea,
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import {
  asGccCurrency,
  tenantApi,
  type AvailablePlanDto,
  type PlanChangeRequestDto,
  type QuotaConflictDto,
  type TenantBillingInvoiceDto,
  type TenantBillingOverviewDto,
  type TenantSubscriptionDto,
} from '../lib/api';

function invoiceStatusMeta(
  status: TenantBillingInvoiceDto['status'],
  isAr: boolean
): { label: string; variant: 'default' | 'info' | 'success' | 'warning' | 'danger' } {
  switch (status) {
    case 'paid':
      return { label: isAr ? 'مدفوعة' : 'Paid', variant: 'success' };
    case 'issued':
      return { label: isAr ? 'صادرة بانتظار السداد' : 'Issued', variant: 'info' };
    case 'overdue':
      return { label: isAr ? 'متأخرة السداد' : 'Overdue', variant: 'danger' };
    case 'void':
      return { label: isAr ? 'ملغاة' : 'Void', variant: 'default' };
    default:
      return { label: isAr ? 'مسودة' : 'Draft', variant: 'warning' };
  }
}

function requestStatusMeta(
  status: PlanChangeRequestDto['status'],
  isAr: boolean
): { label: string; variant: 'default' | 'info' | 'success' | 'warning' | 'danger' } {
  switch (status) {
    case 'pending':
      return { label: isAr ? 'قيد مراجعة فريق المنصة' : 'Pending Review', variant: 'warning' };
    case 'approved_awaiting_payment':
      return { label: isAr ? 'معتمد — بانتظار السداد' : 'Approved — Awaiting Payment', variant: 'info' };
    case 'completed':
      return { label: isAr ? 'مكتمل ومفعّل' : 'Completed', variant: 'success' };
    case 'rejected':
      return { label: isAr ? 'مرفوض' : 'Rejected', variant: 'danger' };
    default:
      return { label: isAr ? 'ملغى' : 'Cancelled', variant: 'default' };
  }
}

function formatConflictText(conflict: QuotaConflictDto, isAr: boolean): string {
  const metricNames: Record<string, [string, string]> = {
    users: ['عدد الموظفين الحالي', 'Active users'],
    branches: ['عدد الفروع الحالي', 'Active branches'],
    registers: ['عدد أجهزة نقاط البيع الحالي', 'Active registers'],
    storage_mb: ['مساحة التخزين المستخدمة (ميجابايت)', 'Used storage (MB)'],
  };
  const label = (metricNames[conflict.metric] ?? [conflict.metric, conflict.metric])[isAr ? 0 : 1];
  return isAr
    ? `${label} (${conflict.current}) يتجاوز حد الباقة المستهدفة (${conflict.target_limit})`
    : `${label} (${conflict.current}) exceeds target plan limit (${conflict.target_limit})`;
}

function QuotaProgressBar({
  label,
  used,
  limit,
  unit = '',
  icon,
}: {
  label: string;
  used: number;
  limit: number;
  unit?: string;
  icon: React.ReactNode;
}): React.JSX.Element {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const barTone =
    pct >= 90 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-brand-primary';

  return (
    <div className="rounded-xl border border-edge-subtle bg-surface-card p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
          <span className="text-brand-primary">{icon}</span>
          <span>{label}</span>
        </span>
        <span className="font-bold text-ink-primary tabular-nums">
          {used} / {limit} {unit}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
        <div className={`h-full rounded-full transition-all ${barTone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function SubscriptionBillingPage(): React.JSX.Element {
  const navigate = useNavigate();
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const locale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap } = useTenantAuth();

  const [invoices, setInvoices] = React.useState<TenantBillingInvoiceDto[]>([]);
  const [subscription, setSubscription] = React.useState<TenantSubscriptionDto | null>(null);
  const [overview, setOverview] = React.useState<TenantBillingOverviewDto | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [selected, setSelected] = React.useState<TenantBillingInvoiceDto | null>(null);
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);

  // Hybrid Plan Change Dialog state
  const [planDialogOpen, setPlanDialogOpen] = React.useState(false);
  const [targetCycle, setTargetCycle] = React.useState<'monthly' | 'yearly'>('monthly');
  const [selectedPlanId, setSelectedPlanId] = React.useState<string>('');
  const [requestCustomQuote, setRequestCustomQuote] = React.useState(false);
  const [tenantNotes, setTenantNotes] = React.useState('');
  const [submittingChange, setSubmittingChange] = React.useState(false);
  const [cancellingId, setCancellingId] = React.useState<string | null>(null);

  const loadBilling = React.useCallback(async () => {
    setLoading(true);
    // Fetch overview asynchronously without blocking the primary invoices table render
    void tenantApi
      .getBillingOverview()
      .then((ovRes) => {
        setOverview(ovRes);
        if (ovRes.subscription) {
          setSubscription(ovRes.subscription);
        }
      })
      .catch(() => {
        // Overview is optional fallback when only invoices endpoint is available
      });

    try {
      const invRes = await tenantApi.listBillingInvoices();
      setInvoices(invRes.invoices);
      setSubscription((prev) => invRes.subscription ?? prev);
    } catch (err) {
      notify.error(
        err instanceof Error
          ? err.message
          : isArRef.current
            ? 'تعذر تحميل فواتير الاشتراك'
            : 'Failed to load subscription invoices'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  const handleDownloadPdf = async (inv: TenantBillingInvoiceDto): Promise<void> => {
    setDownloadingId(inv.id);
    try {
      await tenantApi.downloadBillingInvoicePdf(inv.id, inv.invoice_number);
      notify.success(isAr ? 'تم تحميل ملف الطباعة بنجاح' : 'Printable file downloaded');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل الملف' : 'Download failed');
    } finally {
      setDownloadingId(null);
    }
  };

  const openPlanChangeDialog = (): void => {
    const plans = overview?.available_plans ?? [];
    const firstNonCurrent = plans.find((p) => !p.is_current) ?? plans[0];
    setSelectedPlanId(firstNonCurrent?.id ?? '');
    setTargetCycle(subscription?.billing_cycle === 'yearly' ? 'yearly' : 'monthly');
    setRequestCustomQuote(false);
    setTenantNotes('');
    setPlanDialogOpen(true);
  };

  const selectedPlan: AvailablePlanDto | undefined = (overview?.available_plans ?? []).find(
    (p) => p.id === selectedPlanId
  );
  const selectedEval = selectedPlan
    ? targetCycle === 'yearly'
      ? selectedPlan.evaluation_yearly
      : selectedPlan.evaluation_monthly
    : null;
  const willSelfServe = Boolean(
    selectedEval && selectedEval.approval_mode === 'auto_self_serve' && !requestCustomQuote
  );

  const handleSubmitPlanChange = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!selectedPlanId) return;
    setSubmittingChange(true);
    try {
      const res = await tenantApi.submitPlanChangeRequest({
        requested_plan_id: selectedPlanId,
        billing_cycle: targetCycle,
        tenant_notes: tenantNotes.trim() || undefined,
        request_custom_quote: requestCustomQuote,
      });

      setPlanDialogOpen(false);
      if (res.immediate_payment_required && res.invoice) {
        notify.success(
          isAr
            ? 'تم إصدار فاتورة الترقية الفورية، جاري توجيهك لإتمام السداد...'
            : 'Upgrade invoice issued, redirecting to payment...'
        );
        navigate(`/billing/pay/${res.invoice.id}`);
        return;
      }

      notify.success(
        isAr
          ? `تم إرسال طلب تغيير الباقة رقم ${res.request.request_number} لمراجعة فريق المنصة`
          : `Plan change request ${res.request.request_number} submitted for review`
      );
      await loadBilling();
    } catch (err) {
      notify.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر إرسال طلب تغيير الباقة'
            : 'Failed to submit plan change request'
      );
    } finally {
      setSubmittingChange(false);
    }
  };

  const handleCancelRequest = async (reqId: string): Promise<void> => {
    setCancellingId(reqId);
    try {
      await tenantApi.cancelPlanChangeRequest(reqId);
      notify.success(isAr ? 'تم إلغاء طلب تغيير الباقة بنجاح' : 'Plan change request cancelled');
      await loadBilling();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إلغاء الطلب' : 'Failed to cancel request');
    } finally {
      setCancellingId(null);
    }
  };

  const planName = bootstrap?.tenant.plan
    ? isAr
      ? bootstrap.tenant.plan.name_ar
      : bootstrap.tenant.plan.name_en
    : isAr
      ? 'الباقة الأساسية'
      : 'Standard Plan';

  const statusLabel = getTenantStatusLabel(bootstrap?.tenant.status ?? 'active', isAr ? 'ar' : 'en');
  const expiryDate =
    overview?.expiry_date ??
    subscription?.ends_at ??
    bootstrap?.tenant.subscription_ends_at ??
    bootstrap?.tenant.trial_ends_at ??
    null;
  const daysRemaining = overview?.days_remaining ?? null;
  const quotas = overview?.quotas ?? bootstrap?.quotas;
  const openInvoices = invoices.filter((i) => i.status === 'issued' || i.status === 'overdue');
  const planRequests = overview?.plan_change_requests ?? [];

  const columns: DataTableColumn<TenantBillingInvoiceDto>[] = [
    {
      key: 'invoice_number',
      header: isAr ? 'رقم الفاتورة' : 'Invoice #',
      accessor: (r) => r.invoice_number,
      cell: (r) => (
        <button
          type="button"
          onClick={() => setSelected(r)}
          className="font-mono text-xs font-bold text-brand-primary hover:underline cursor-pointer tabular-nums"
        >
          {r.invoice_number}
        </button>
      ),
    },
    {
      key: 'plan',
      header: isAr ? 'الباقة' : 'Plan',
      cell: (r) => (
        <span className="text-xs font-medium text-ink-primary">
          {r.plan ? (isAr ? r.plan.name_ar : r.plan.name_en) : planName}
        </span>
      ),
    },
    {
      key: 'issue_date',
      header: isAr ? 'تاريخ الإصدار' : 'Issue Date',
      cell: (r) => <span className="text-xs text-ink-secondary">{formatHumanDate(r.issue_date, isAr ? 'ar' : 'en')}</span>,
    },
    {
      key: 'total',
      header: isAr ? 'الإجمالي شامل الضريبة' : 'Total',
      numeric: true,
      cell: (r) => (
        <FinancialAmount
          amount={r.total}
          currency={asGccCurrency(r.currency)}
          locale={locale}
          className="font-bold text-ink-primary"
        />
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (r) => {
        const meta = invoiceStatusMeta(r.status, isAr);
        return (
          <Badge dot variant={meta.variant}>
            {meta.label}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      header: isAr ? 'الإجراءات' : 'Actions',
      numeric: true,
      cell: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          {(r.status === 'issued' || r.status === 'overdue') && (
            <Button type="button" size="sm" variant="primary" asChild>
              <Link to={`/billing/pay/${r.id}`} data-testid={`billing-pay-${r.invoice_number}`}>
                <CreditCard className="h-3.5 w-3.5" />
                <span>{isAr ? 'ادفع الآن' : 'Pay Now'}</span>
              </Link>
            </Button>
          )}
          <Button type="button" size="sm" variant="ghost" onClick={() => setSelected(r)}>
            {isAr ? 'معاينة' : 'Preview'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            loading={downloadingId === r.id}
            data-testid={`billing-download-${r.invoice_number}`}
            onClick={() => void handleDownloadPdf(r)}
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isAr ? 'ملف الطباعة' : 'Download'}</span>
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'الاشتراك وفواتير المنشأة' : 'Subscription & Invoices'}
        subtitle={
          isAr
            ? 'تابع باقتك النشطة، استهلاك الموارد المتاحة، اطلب ترقية أو تغيير الباقة، واستعرض وسدّد فواتير الاشتراك.'
            : 'Monitor your active plan, resource quotas, request upgrades or plan changes, and pay subscription invoices.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void loadBilling()} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </Button>
            {(overview?.available_plans?.length ?? 0) > 0 && (
              <Button
                variant="primary"
                size="sm"
                data-testid="open-plan-change-dialog"
                onClick={openPlanChangeDialog}
              >
                <ArrowUpCircle className="h-4 w-4" />
                <span>{isAr ? 'تغيير أو ترقية الباقة' : 'Change or Upgrade Plan'}</span>
              </Button>
            )}
          </div>
        }
      />

      {/* Open Unpaid Invoices Alert Banner */}
      {openInvoices.length > 0 && (
        <div
          data-testid="unpaid-invoices-banner"
          className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/85 p-4 text-start dark:border-amber-900/60 dark:bg-amber-950/30 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold text-amber-950 dark:text-amber-200">
                {isAr
                  ? `لديك ${openInvoices.length} فاتورة اشتراك بانتظار السداد`
                  : `You have ${openInvoices.length} unpaid subscription invoice(s)`}
              </p>
              <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                {isAr
                  ? `الفاتورة ${openInvoices[0]!.invoice_number} بمبلغ مستحق قبل تاريخ ${formatHumanDate(openInvoices[0]!.due_date, 'ar')}.`
                  : `Invoice ${openInvoices[0]!.invoice_number} due by ${formatHumanDate(openInvoices[0]!.due_date, 'en')}.`}
              </p>
            </div>
          </div>
          <Button variant="primary" size="sm" asChild>
            <Link to={`/billing/pay/${openInvoices[0]!.id}`}>
              <CreditCard className="h-4 w-4" />
              <span>{isAr ? 'ادفع الآن' : 'Pay Now'}</span>
            </Link>
          </Button>
        </div>
      )}

      {/* Plan Summary KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title={isAr ? 'الباقة النشطة' : 'Active Plan'}
          value={planName}
          subtitle={
            subscription
              ? subscription.billing_cycle === 'yearly'
                ? isAr
                  ? 'دورة فوترة سنوية'
                  : 'Annual Billing'
                : isAr
                  ? 'دورة فوترة شهرية'
                  : 'Monthly Billing'
              : undefined
          }
          icon={<CreditCard className="h-5 w-5" />}
          accentTone="brand"
        />
        <KpiCard
          title={isAr ? 'حالة الاشتراك' : 'Subscription Status'}
          value={statusLabel}
          icon={<CheckCircle2 className="h-5 w-5" />}
          accentTone={bootstrap?.tenant.status === 'active' ? 'emerald' : 'amber'}
        />
        <KpiCard
          title={isAr ? 'تاريخ الانتهاء / التجديد' : 'Renewal / Expiry Date'}
          value={expiryDate ? formatHumanDate(expiryDate, isAr ? 'ar' : 'en') : isAr ? 'غير محدد' : 'Not set'}
          subtitle={
            daysRemaining !== null
              ? daysRemaining >= 0
                ? isAr
                  ? `متبقي ${daysRemaining} يوماً`
                  : `${daysRemaining} days remaining`
                : isAr
                  ? 'انتهت المدة المجدولة'
                  : 'Expired'
              : undefined
          }
          icon={<CalendarClock className="h-5 w-5" />}
          accentTone={daysRemaining !== null && daysRemaining <= 7 ? 'amber' : 'sky'}
        />
        <KpiCard
          title={isAr ? 'فواتير الاشتراك' : 'Subscription Invoices'}
          value={String(invoices.length)}
          icon={<Receipt className="h-5 w-5" />}
          accentTone="brand"
        />
      </div>

      {/* Resource Quotas Progress Bars */}
      {quotas && (
        <SectionCard
          title={isAr ? 'استهلاك موارد الباقة' : 'Plan Resource Usage'}
          description={
            isAr
              ? 'متابعة حية لاستهلاك المستخدمين والفروع وأجهزة نقاط البيع ومساحة التخزين.'
              : 'Live utilization across users, branches, Point of Sale terminals, and storage.'
          }
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <QuotaProgressBar
              label={isAr ? 'المستخدمون' : 'Team Users'}
              used={quotas.usage.users}
              limit={quotas.limits.max_users}
              icon={<Users className="h-4 w-4" />}
            />
            <QuotaProgressBar
              label={isAr ? 'الفروع' : 'Branches'}
              used={quotas.usage.branches}
              limit={quotas.limits.max_branches}
              icon={<Building2 className="h-4 w-4" />}
            />
            <QuotaProgressBar
              label={isAr ? 'أجهزة نقاط البيع' : 'POS Terminals'}
              used={quotas.usage.registers ?? 0}
              limit={quotas.limits.max_registers}
              icon={<MonitorSmartphone className="h-4 w-4" />}
            />
            <QuotaProgressBar
              label={isAr ? 'التخزين الآمن' : 'Private Storage'}
              used={Number(quotas.usage.storage_mb)}
              limit={quotas.limits.max_storage_mb}
              unit={isAr ? 'ميجابايت' : 'MB'}
              icon={<HardDrive className="h-4 w-4" />}
            />
          </div>
        </SectionCard>
      )}

      {/* Plan Change Request History */}
      {planRequests.length > 0 && (
        <SectionCard
          title={isAr ? 'سجل طلبات تغيير وترقية الباقة' : 'Plan Change Requests'}
          description={
            isAr
              ? 'متابعة حالة طلبات الترقية الفورية وطلبات التغيير المرسلة لفريق المنصة.'
              : 'Track your instant upgrade invoices and admin-reviewed plan change requests.'
          }
        >
          <div className="space-y-3">
            {planRequests.map((req) => {
              const st = requestStatusMeta(req.status, isAr);
              const isOpen = req.status === 'pending' || req.status === 'approved_awaiting_payment';
              return (
                <div
                  key={req.id}
                  data-testid={`plan-change-request-${req.request_number}`}
                  className="flex flex-col gap-3 rounded-xl border border-edge-subtle bg-surface-card p-4 text-start sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-brand-primary tabular-nums">
                        {req.request_number}
                      </span>
                      <Badge dot variant={st.variant}>
                        {st.label}
                      </Badge>
                      <Badge variant="outline">
                        {req.approval_mode === 'auto_self_serve'
                          ? isAr
                            ? 'ترقية فورية'
                            : 'Instant Self-Serve'
                          : isAr
                            ? 'مراجعة إدارية'
                            : 'Admin Review'}
                      </Badge>
                    </div>
                    <p className="text-sm font-semibold text-ink-primary">
                      {isAr
                        ? `التحويل إلى: ${req.requested_plan?.name_ar ?? 'الباقة المطلوبة'} (${req.billing_cycle === 'yearly' ? 'سنوي' : 'شهري'})`
                        : `Target Plan: ${req.requested_plan?.name_en ?? 'Target Plan'} (${req.billing_cycle})`}
                    </p>
                    {req.rejection_reason && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">
                        {isAr ? `سبب الرفض: ${req.rejection_reason}` : `Rejection reason: ${req.rejection_reason}`}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {req.status === 'approved_awaiting_payment' && req.platform_invoice_id && (
                      <Button size="sm" variant="primary" asChild>
                        <Link to={`/billing/pay/${req.platform_invoice_id}`}>
                          <CreditCard className="h-3.5 w-3.5" />
                          <span>{isAr ? 'ادفع فاتورة الترقية الآن' : 'Pay Upgrade Invoice'}</span>
                        </Link>
                      </Button>
                    )}
                    {isOpen && (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={cancellingId === req.id}
                        onClick={() => void handleCancelRequest(req.id)}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>{isAr ? 'إلغاء الطلب' : 'Cancel Request'}</span>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}

      {/* Company Subscription Invoices Table */}
      <SectionCard
        title={isAr ? 'فواتير اشتراك المنشأة' : 'Company Subscription Invoices'}
        description={
          isAr
            ? 'جميع فواتير الاشتراك الصادرة للمنشأة قابلة للمعاينة والسداد وتحميل ملف الطباعة الضريبي في أي وقت.'
            : 'All issued subscription invoices ready for preview, payment, and printable download.'
        }
      >
        {invoices.length === 0 && !loading ? (
          <EmptyState
            icon={<Receipt className="h-8 w-8" />}
            title={isAr ? 'لا توجد فواتير اشتراك بعد' : 'No subscription invoices yet'}
            description={
              isAr
                ? 'ستظهر هنا فواتير اشتراك منشأتك تلقائياً فور إصدارها أو سدادها.'
                : 'Your subscription invoices will appear here automatically once issued.'
            }
          />
        ) : (
          <DataTable
            data={invoices}
            columns={columns}
            getRowKey={(r) => r.id}
            loading={loading}
            searchPlaceholder={isAr ? 'ابحث برقم الفاتورة...' : 'Search by invoice number...'}
          />
        )}
      </SectionCard>

      {/* Hybrid Plan Change / Upgrade Dialog */}
      <Dialog open={planDialogOpen} onOpenChange={setPlanDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-brand-primary" />
              <span>{isAr ? 'تغيير أو ترقية باقة المنشأة' : 'Change or Upgrade Company Plan'}</span>
            </DialogTitle>
            <DialogDescription>
              {isAr
                ? 'اختر الباقة المناسبة لنشاطك؛ الترقيات المؤهلة تنقلك مباشرة للدفع والتفعيل الفوري، بينما تخضع حالات التخفيض والتسعير الخاص لمراجعة فريق المنصة.'
                : 'Choose your target plan; eligible upgrades route straight to instant payment, while downgrades and custom quotes are reviewed by our team.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitPlanChange} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="space-y-5">
              {/* Billing Cycle Toggle */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-edge-subtle bg-surface-muted/40 p-3">
                <span className="text-xs font-bold text-ink-primary">
                  {isAr ? 'دورة الفوترة المطلوبة' : 'Billing Cycle'}
                </span>
                <div className="inline-flex rounded-xl border border-edge-subtle bg-surface-card p-1">
                  <button
                    type="button"
                    onClick={() => setTargetCycle('monthly')}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      targetCycle === 'monthly'
                        ? 'bg-brand-primary text-brand-primary-foreground'
                        : 'text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    {isAr ? 'شهري' : 'Monthly'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetCycle('yearly')}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      targetCycle === 'yearly'
                        ? 'bg-brand-primary text-brand-primary-foreground'
                        : 'text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    {isAr ? 'سنوي' : 'Yearly'}
                  </button>
                </div>
              </div>

              {/* Selectable Plan Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(overview?.available_plans ?? []).map((plan) => {
                  const ev = targetCycle === 'yearly' ? plan.evaluation_yearly : plan.evaluation_monthly;
                  const active = selectedPlanId === plan.id;
                  const isInstant = ev.approval_mode === 'auto_self_serve' && !requestCustomQuote;
                  const price = targetCycle === 'yearly' ? plan.price_yearly : plan.price_monthly;

                  return (
                    <button
                      key={plan.id}
                      type="button"
                      data-testid={`select-plan-card-${plan.code}`}
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`flex flex-col gap-2.5 rounded-2xl border p-4 text-start transition-all cursor-pointer ${
                        active
                          ? 'border-brand-primary bg-brand-primary-soft/45 ring-2 ring-brand-primary/20'
                          : 'border-edge-subtle bg-surface-card hover:border-edge-strong'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-extrabold text-ink-primary">
                            {isAr ? plan.name_ar : plan.name_en}
                          </p>
                          {plan.is_current && (
                            <Badge variant="outline" className="mt-1">
                              {isAr ? 'باقتك الحالية' : 'Current Plan'}
                            </Badge>
                          )}
                        </div>
                        <div className="text-end">
                          <FinancialAmount
                            amount={price}
                            currency={asGccCurrency(plan.currency)}
                            locale={locale}
                            className="text-base font-extrabold text-brand-primary"
                          />
                          <p className="text-[11px] text-ink-muted">
                            {targetCycle === 'yearly' ? (isAr ? '/ سنوياً' : '/ year') : isAr ? '/ شهرياً' : '/ month'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 text-[11px] text-ink-secondary tabular-nums">
                        <span>{isAr ? `${plan.quotas.max_users ?? 0} مستخدم` : `${plan.quotas.max_users ?? 0} users`}</span>
                        <span>·</span>
                        <span>{isAr ? `${plan.quotas.max_branches ?? 0} فروع` : `${plan.quotas.max_branches ?? 0} branches`}</span>
                        <span>·</span>
                        <span>{isAr ? `${plan.quotas.max_registers ?? 0} كاشير` : `${plan.quotas.max_registers ?? 0} registers`}</span>
                      </div>

                      {!plan.is_current && (
                        <div className="pt-1">
                          {isInstant ? (
                            <Badge variant="success" dot>
                              {isAr ? 'ترقية فورية — الانتقال مباشرة للدفع' : 'Instant Upgrade — Direct Payment'}
                            </Badge>
                          ) : (
                            <Badge variant="warning" dot>
                              {isAr ? 'يتطلب مراجعة فريق المنصة' : 'Requires Platform Team Review'}
                            </Badge>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Quota Conflicts Warning Box */}
              {selectedEval && selectedEval.quota_conflicts.length > 0 && (
                <div
                  data-testid="plan-quota-conflicts-alert"
                  className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-start dark:border-rose-900/60 dark:bg-rose-950/30"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-rose-800 dark:text-rose-200">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      {isAr
                        ? 'تنبيه تعارض حدود الاستهلاك مع الباقة المختارة'
                        : 'Resource Quota Conflict Warning'}
                    </span>
                  </div>
                  <ul className="mt-2 list-disc space-y-1 ps-5 text-xs text-rose-700 dark:text-rose-300">
                    {selectedEval.quota_conflicts.map((c, idx) => (
                      <li key={idx}>{formatConflictText(c, isAr)}</li>
                    ))}
                  </ul>
                </div>
              )}

              <SwitchCard
                title={isAr ? 'طلب تسعير خاص أو تخصيص وحدات إضافية' : 'Request Custom Pricing or Module Customization'}
                description={
                  isAr
                    ? 'فعّل هذا الخيار لإرسال الطلب لفريق المنصة للحصول على عرض سعر مخصص قبل إصدار الفاتورة.'
                    : 'Enable this to route your request to our sales team for custom pricing before invoicing.'
                }
                checked={requestCustomQuote}
                onCheckedChange={setRequestCustomQuote}
              />

              <FormField
                htmlFor="plan-change-notes"
                label={isAr ? 'ملاحظات إضافية لفريق المنصة (اختياري)' : 'Additional Notes (Optional)'}
              >
                <Textarea
                  id="plan-change-notes"
                  rows={3}
                  value={tenantNotes}
                  onChange={(e) => setTenantNotes(e.target.value)}
                  placeholder={
                    isAr
                      ? 'اذكر أي احتياجات إضافية للفروع أو نقاط البيع أو الخصم السنوي...'
                      : 'Describe any extra branches, registers, or custom billing needs...'
                  }
                />
              </FormField>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPlanDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={submittingChange}
                disabled={!selectedPlanId}
                data-testid="submit-plan-change-btn"
              >
                {willSelfServe ? <CreditCard className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
                <span>
                  {willSelfServe
                    ? isAr
                      ? 'الانتقال مباشرة للدفع والترقية'
                      : 'Proceed Directly to Payment & Upgrade'
                    : isAr
                      ? 'إرسال طلب تغيير الباقة للمراجعة'
                      : 'Submit Plan Change for Review'}
                </span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Invoice Preview Sheet (size="xl") */}
      <Sheet open={selected !== null} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent size="xl">
          {selected && (
            <>
              <SheetHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <SheetTitle className="tabular-nums">{selected.invoice_number}</SheetTitle>
                    <SheetDescription>
                      {isAr ? 'تاريخ الإصدار: ' : 'Issued: '}
                      {formatHumanDate(selected.issue_date, isAr ? 'ar' : 'en')} · {isAr ? 'الاستحقاق: ' : 'Due: '}
                      {formatHumanDate(selected.due_date, isAr ? 'ar' : 'en')}
                    </SheetDescription>
                  </div>
                  <Badge dot variant={invoiceStatusMeta(selected.status, isAr).variant}>
                    {invoiceStatusMeta(selected.status, isAr).label}
                  </Badge>
                </div>
              </SheetHeader>

              <SheetBody className="space-y-5">
                <DocumentPreviewCard
                  itemsSection={
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-edge-subtle text-ink-muted">
                            <th className="py-2 text-start">{isAr ? 'البيان' : 'Description'}</th>
                            <th className="py-2 text-end">{isAr ? 'الكمية' : 'Qty'}</th>
                            <th className="py-2 text-end">{isAr ? 'السعر' : 'Unit Price'}</th>
                            <th className="py-2 text-end">{isAr ? 'المجموع' : 'Amount'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-edge-subtle/60">
                          {(selected.line_items ?? []).map((item, idx) => (
                            <tr key={idx}>
                              <td className="py-2 text-start font-medium text-ink-primary">
                                {isAr ? item.description_ar : item.description_en}
                              </td>
                              <td className="py-2 text-end tabular-nums">{Number(item.quantity).toFixed(0)}</td>
                              <td className="py-2 text-end">
                                <FinancialAmount amount={item.unit_price} currency={asGccCurrency(selected.currency)} locale={locale} />
                              </td>
                              <td className="py-2 text-end font-semibold">
                                <FinancialAmount
                                  amount={item.subtotal ?? item.unit_price}
                                  currency={asGccCurrency(selected.currency)}
                                  locale={locale}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  }
                  totalsSection={
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-ink-secondary">{isAr ? 'المبلغ الخاضع للضريبة' : 'Taxable Subtotal'}</span>
                        <FinancialAmount amount={selected.subtotal} currency={asGccCurrency(selected.currency)} locale={locale} />
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink-secondary">
                          {isAr ? `ضريبة القيمة المضافة (${Number(selected.tax_rate)}%)` : `VAT (${Number(selected.tax_rate)}%)`}
                        </span>
                        <FinancialAmount amount={selected.tax_amount} currency={asGccCurrency(selected.currency)} locale={locale} />
                      </div>
                      <div className="flex justify-between border-t border-edge-subtle pt-1.5 text-sm font-bold text-brand-primary">
                        <span>{isAr ? 'الإجمالي النهائي' : 'Grand Total'}</span>
                        <FinancialAmount amount={selected.total} currency={asGccCurrency(selected.currency)} locale={locale} />
                      </div>
                    </div>
                  }
                />
              </SheetBody>

              <SheetFooter className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {(selected.status === 'issued' || selected.status === 'overdue') && (
                    <Button type="button" variant="primary" asChild>
                      <Link to={`/billing/pay/${selected.id}`}>
                        <CreditCard className="h-4 w-4" />
                        <span>{isAr ? 'ادفع الآن' : 'Pay Now'}</span>
                      </Link>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    loading={downloadingId === selected.id}
                    data-testid="billing-sheet-download-btn"
                    onClick={() => void handleDownloadPdf(selected)}
                  >
                    <Download className="h-4 w-4" />
                    <span>{isAr ? 'تحميل ملف الطباعة' : 'Download Printable File'}</span>
                  </Button>
                </div>
                <Button type="button" variant="outline" onClick={() => setSelected(null)}>
                  {isAr ? 'إغلاق' : 'Close'}
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
