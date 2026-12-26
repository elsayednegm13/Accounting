import * as React from 'react';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Download,
  HardDrive,
  MonitorSmartphone,
  Receipt,
  RefreshCw,
  Users,
} from 'lucide-react';
import { formatHumanDate, getTenantStatusLabel } from '@accounting/shared';
import {
  Badge,
  Button,
  DataTable,
  DocumentPreviewCard,
  EmptyState,
  FinancialAmount,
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
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import {
  asGccCurrency,
  tenantApi,
  type TenantBillingInvoiceDto,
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
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap } = useTenantAuth();

  const [invoices, setInvoices] = React.useState<TenantBillingInvoiceDto[]>([]);
  const [subscription, setSubscription] = React.useState<TenantSubscriptionDto | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [selected, setSelected] = React.useState<TenantBillingInvoiceDto | null>(null);
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);

  const loadBilling = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await tenantApi.listBillingInvoices();
      setInvoices(res.invoices);
      setSubscription(res.subscription ?? null);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل فواتير الاشتراك' : 'Failed to load subscription invoices');
    } finally {
      setLoading(false);
    }
  }, [isAr]);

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

  const planName = bootstrap?.tenant.plan
    ? isAr
      ? bootstrap.tenant.plan.name_ar
      : bootstrap.tenant.plan.name_en
    : isAr
      ? 'الباقة الأساسية'
      : 'Standard Plan';

  const statusLabel = getTenantStatusLabel(bootstrap?.tenant.status ?? 'active', isAr ? 'ar' : 'en');
  const expiryDate = subscription?.ends_at ?? bootstrap?.tenant.subscription_ends_at ?? bootstrap?.tenant.trial_ends_at ?? null;
  const quotas = bootstrap?.quotas;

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
      cell: (r) => <span className="text-xs text-ink-secondary">{formatHumanDate(r.issue_date, locale)}</span>,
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
            ? 'تابع باقتك النشطة، استهلاك الموارد المتاحة، واستعرض وحمّل جميع فواتير اشتراك المنشأة.'
            : 'Monitor your active plan, resource quotas, and preview or download company subscription invoices.'
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadBilling()} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </Button>
        }
      />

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
          value={expiryDate ? formatHumanDate(expiryDate, locale) : isAr ? 'غير محدد' : 'Not set'}
          icon={<CalendarClock className="h-5 w-5" />}
          accentTone="sky"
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

      {/* Company Subscription Invoices Table */}
      <SectionCard
        title={isAr ? 'فواتير اشتراك المنشأة' : 'Company Subscription Invoices'}
        description={
          isAr
            ? 'جميع فواتير الاشتراك الصادرة للمنشأة قابلة للمعاينة وتحميل ملف الطباعة الضريبي في أي وقت.'
            : 'All issued subscription invoices ready for preview and printable download.'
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
                      {formatHumanDate(selected.issue_date, locale)} · {isAr ? 'الاستحقاق: ' : 'Due: '}
                      {formatHumanDate(selected.due_date, locale)}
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

              <SheetFooter className="flex items-center justify-between gap-2">
                <Button
                  type="button"
                  loading={downloadingId === selected.id}
                  data-testid="billing-sheet-download-btn"
                  onClick={() => void handleDownloadPdf(selected)}
                >
                  <Download className="h-4 w-4" />
                  <span>{isAr ? 'تحميل ملف الطباعة' : 'Download Printable File'}</span>
                </Button>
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
