import * as React from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  FileUp,
  Landmark,
  ShieldCheck,
} from 'lucide-react';
import { formatHumanDate, formatHumanDateTime } from '@accounting/shared';
import {
  Badge,
  Button,
  EmptyState,
  FinancialAmount,
  Grid,
  GridItem,
  PageHeader,
  SectionCard,
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import {
  asGccCurrency,
  tenantApi,
  type TenantBillingInvoiceDetailDto,
  type TenantBillingInvoiceDto,
} from '../lib/api';

function statusBadge(
  status: TenantBillingInvoiceDto['status'],
  isAr: boolean
): { label: string; variant: 'default' | 'info' | 'success' | 'warning' | 'danger' } {
  switch (status) {
    case 'paid':
      return { label: isAr ? 'مدفوعة ومفعّلة' : 'Paid & Active', variant: 'success' };
    case 'issued':
      return { label: isAr ? 'صادرة بانتظار السداد' : 'Awaiting Payment', variant: 'info' };
    case 'overdue':
      return { label: isAr ? 'متأخرة السداد' : 'Overdue', variant: 'danger' };
    case 'void':
      return { label: isAr ? 'ملغاة' : 'Void', variant: 'default' };
    default:
      return { label: isAr ? 'مسودة' : 'Draft', variant: 'warning' };
  }
}

export function InvoicePaymentPage(): React.JSX.Element {
  const { invoiceId } = useParams<{ invoiceId: string }>();
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const locale = isAr ? 'ar-SA' : 'en-US';
  const { refreshBootstrap } = useTenantAuth();

  const [detail, setDetail] = React.useState<TenantBillingInvoiceDetailDto | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [selectedGateway, setSelectedGateway] = React.useState<string>('');
  const [paying, setPaying] = React.useState(false);
  const [downloading, setDownloading] = React.useState(false);
  const [receiptFile, setReceiptFile] = React.useState<File | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = React.useState(false);

  const idempotencyKeyRef = React.useRef<string>(`pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  const loadDetail = React.useCallback(async () => {
    if (!invoiceId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await tenantApi.getBillingInvoice(invoiceId);
      setDetail(res);
      if (res.payment_gateways.length > 0) {
        setSelectedGateway((prev) => {
          if (prev && res.payment_gateways.some((g) => g.code === prev)) return prev;
          const def = res.payment_gateways.find((g) => g.is_default) ?? res.payment_gateways[0];
          return def?.code ?? '';
        });
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : isArRef.current
            ? 'تعذر تحميل تفاصيل الفاتورة'
            : 'Unable to load invoice details'
      );
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handlePayNow = async (): Promise<void> => {
    if (!detail || !selectedGateway) return;
    setPaying(true);
    try {
      const res = await tenantApi.payBillingInvoice(
        detail.invoice.id,
        { gateway_code: selectedGateway },
        idempotencyKeyRef.current
      );
      setDetail((prev) => (prev ? { ...prev, invoice: res.invoice } : prev));
      await refreshBootstrap();
      notify.success(
        isAr
          ? 'تم سداد الفاتورة وتفعيل اشتراك منشأتك بنجاح'
          : 'Invoice paid and subscription activated successfully'
      );
    } catch (err) {
      notify.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر إتمام السداد، يرجى المحاولة مرة أخرى'
            : 'Payment failed, please try again'
      );
    } finally {
      setPaying(false);
    }
  };

  const handleUploadReceipt = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!detail || !receiptFile) {
      notify.error(isAr ? 'يرجى اختيار ملف إيصال التحويل أولاً' : 'Please select a receipt file first');
      return;
    }

    setUploadingReceipt(true);
    try {
      const res = await tenantApi.uploadBillingInvoiceReceipt(detail.invoice.id, receiptFile);
      setDetail((prev) => (prev ? { ...prev, invoice: res.invoice } : prev));
      setReceiptFile(null);
      notify.success(
        isAr
          ? 'تم رفع إيصال التحويل البنكي بنجاح وهو الآن قيد المراجعة'
          : 'Bank transfer receipt uploaded for review'
      );
    } catch (err) {
      notify.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر رفع إيصال التحويل'
            : 'Failed to upload bank receipt'
      );
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleDownload = async (): Promise<void> => {
    if (!detail) return;
    setDownloading(true);
    try {
      await tenantApi.downloadBillingInvoicePdf(detail.invoice.id, detail.invoice.invoice_number);
      notify.success(isAr ? 'تم تحميل ملف الطباعة بنجاح' : 'Printable file downloaded');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل الملف' : 'Download failed');
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyIban = (iban: string): void => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(iban);
      notify.success(isAr ? 'تم نسخ رقم الآيبان بنجاح' : 'IBAN copied to clipboard');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-surface-muted/60" />
        <div className="h-64 animate-pulse rounded-2xl bg-surface-muted/60" />
      </div>
    );
  }

  if (loadError || !detail) {
    return (
      <SectionCard>
        <EmptyState
          icon={<AlertTriangle className="h-8 w-8 text-rose-500" />}
          title={isAr ? 'تعذر عرض الفاتورة' : 'Unable to load invoice'}
          description={loadError ?? (isAr ? 'الفاتورة غير متوفرة أو ليس لديك صلاحية لعرضها.' : 'Invoice unavailable or unauthorized.')}
          action={
            <Button asChild variant="outline">
              <Link to="/billing">{isAr ? 'العودة إلى الاشتراك والفواتير' : 'Back to Subscription & Invoices'}</Link>
            </Button>
          }
        />
      </SectionCard>
    );
  }

  const { invoice, payment_gateways: gateways } = detail;
  const badge = statusBadge(invoice.status, isAr);
  const currency = asGccCurrency(invoice.currency);
  const chosenGateway = gateways.find((g) => g.code === selectedGateway);
  const isBankTransfer = selectedGateway === 'bank_transfer';
  const canPay = invoice.status === 'issued' || invoice.status === 'overdue';

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? `سداد فاتورة الاشتراك ${invoice.invoice_number}` : `Pay Subscription Invoice ${invoice.invoice_number}`}
        subtitle={
          isAr
            ? 'راجع تفاصيل الفاتورة واختر وسيلة السداد المناسبة لتفعيل اشتراك منشأتك أو ترقيتها تلقائياً.'
            : 'Review invoice details and complete payment to activate or upgrade your subscription automatically.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/billing">
                {isAr ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
                <span>{isAr ? 'الاشتراك والفواتير' : 'Subscription & Invoices'}</span>
              </Link>
            </Button>
            <Button variant="outline" size="sm" loading={downloading} onClick={() => void handleDownload()}>
              <Download className="h-4 w-4" />
              <span>{isAr ? 'ملف الطباعة' : 'Printable Copy'}</span>
            </Button>
          </div>
        }
      />

      {/* Paid Confirmation Banner */}
      {invoice.status === 'paid' && (
        <div
          data-testid="invoice-paid-confirmation"
          className="flex flex-col gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-6 text-start dark:border-emerald-900/60 dark:bg-emerald-950/30 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-extrabold text-emerald-950 dark:text-emerald-200">
                {isAr
                  ? 'تم سداد هذه الفاتورة وتفعيل اشتراك منشأتك بنجاح'
                  : 'This invoice has been paid and your subscription is active'}
              </h2>
              <p className="text-xs text-emerald-800 dark:text-emerald-300">
                {invoice.paid_at
                  ? `${isAr ? 'تاريخ السداد:' : 'Paid on:'} ${formatHumanDateTime(invoice.paid_at, isAr ? 'ar' : 'en')}`
                  : ''}
                {invoice.payment_reference
                  ? ` · ${isAr ? 'المرجع المالي:' : 'Reference:'} ${invoice.payment_reference}`
                  : ''}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="primary" size="sm" data-testid="go-to-dashboard-after-pay-btn">
              <Link to="/">{isAr ? 'الانتقال إلى لوحة التحكم' : 'Go to Dashboard'}</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/billing">{isAr ? 'عرض تفاصيل الاشتراك' : 'View Subscription'}</Link>
            </Button>
          </div>
        </div>
      )}

      {/* Pending Bank Review Notice */}
      {canPay && invoice.bank_transfer_status === 'pending_review' && (
        <div
          data-testid="invoice-bank-pending-notice"
          className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-start dark:border-amber-900/60 dark:bg-amber-950/30"
        >
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="text-xs leading-relaxed">
            <p className="font-bold text-amber-950 dark:text-amber-200">
              {isAr
                ? 'تم استلام إيصال التحويل البنكي وهو قيد المراجعة'
                : 'Bank transfer receipt received and under review'}
            </p>
            <p className="mt-0.5 text-amber-800 dark:text-amber-300">
              {isAr
                ? 'بمجرد اعتماد الإيصال من فريق المنصة سيتم تفعيل اشتراك منشأتك وإرسال إشعار فوري إلى بريدك.'
                : 'Once verified by our team, your subscription will be activated automatically.'}
            </p>
          </div>
        </div>
      )}

      {/* Rejected Bank Receipt Notice */}
      {canPay && invoice.bank_transfer_status === 'rejected' && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-start dark:border-rose-900/60 dark:bg-rose-950/30">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div className="text-xs leading-relaxed">
            <p className="font-bold text-rose-950 dark:text-rose-200">
              {isAr ? 'تم رفض إيصال التحويل البنكي السابق' : 'Previous bank receipt was rejected'}
            </p>
            {invoice.bank_rejection_reason && (
              <p className="mt-0.5 text-rose-800 dark:text-rose-300">{invoice.bank_rejection_reason}</p>
            )}
          </div>
        </div>
      )}

      <Grid cols={12} gap="md">
        {/* Invoice Details Card */}
        <GridItem colSpan={12} lgColSpan={7}>
          <SectionCard
            title={isAr ? 'ملخص الفاتورة الضريبية' : 'Tax Invoice Summary'}
            headerAction={
              <Badge dot variant={badge.variant}>
                {badge.label}
              </Badge>
            }
          >
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-edge-subtle bg-surface-muted/35 p-4 text-xs sm:grid-cols-3">
                <div className="text-start">
                  <p className="text-ink-muted">{isAr ? 'رقم الفاتورة' : 'Invoice Number'}</p>
                  <p className="mt-1 font-bold text-ink-primary tabular-nums">{invoice.invoice_number}</p>
                </div>
                <div className="text-start">
                  <p className="text-ink-muted">{isAr ? 'تاريخ الإصدار' : 'Issue Date'}</p>
                  <p className="mt-1 font-semibold text-ink-primary">{formatHumanDate(invoice.issue_date, isAr ? 'ar' : 'en')}</p>
                </div>
                <div className="text-start">
                  <p className="text-ink-muted">{isAr ? 'تاريخ الاستحقاق' : 'Due Date'}</p>
                  <p className="mt-1 font-semibold text-ink-primary">{formatHumanDate(invoice.due_date, isAr ? 'ar' : 'en')}</p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-edge-subtle">
                <table className="w-full text-xs">
                  <thead className="bg-surface-muted/50 text-ink-muted">
                    <tr>
                      <th className="px-4 py-3 text-start font-semibold">{isAr ? 'البيان' : 'Description'}</th>
                      <th className="px-4 py-3 text-end font-semibold">{isAr ? 'الكمية' : 'Qty'}</th>
                      <th className="px-4 py-3 text-end font-semibold">{isAr ? 'السعر' : 'Unit Price'}</th>
                      <th className="px-4 py-3 text-end font-semibold">{isAr ? 'الإجمالي' : 'Amount'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-edge-subtle/70">
                    {(invoice.line_items ?? []).map((line, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-3 text-start font-medium text-ink-primary">
                          {isAr ? line.description_ar : line.description_en}
                        </td>
                        <td className="px-4 py-3 text-end tabular-nums">{Number(line.quantity).toFixed(0)}</td>
                        <td className="px-4 py-3 text-end">
                          <FinancialAmount amount={line.unit_price} currency={currency} locale={locale} />
                        </td>
                        <td className="px-4 py-3 text-end font-semibold">
                          <FinancialAmount amount={line.subtotal ?? line.unit_price} currency={currency} locale={locale} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-2 rounded-xl border border-edge-subtle bg-surface-muted/25 p-4 text-sm">
                <div className="flex items-center justify-between text-xs text-ink-secondary">
                  <span>{isAr ? 'المبلغ قبل الضريبة' : 'Taxable Subtotal'}</span>
                  <FinancialAmount amount={invoice.subtotal} currency={currency} locale={locale} />
                </div>
                <div className="flex items-center justify-between text-xs text-ink-secondary">
                  <span>
                    {isAr
                      ? `ضريبة القيمة المضافة (${Number(invoice.tax_rate)}%)`
                      : `Value Added Tax (${Number(invoice.tax_rate)}%)`}
                  </span>
                  <FinancialAmount amount={invoice.tax_amount} currency={currency} locale={locale} />
                </div>
                <div className="flex items-center justify-between border-t border-edge-subtle pt-2.5 text-base font-extrabold text-brand-primary">
                  <span>{isAr ? 'الإجمالي المستحق شامل الضريبة' : 'Total Due Including Tax'}</span>
                  <FinancialAmount amount={invoice.total} currency={currency} locale={locale} />
                </div>
              </div>
            </div>
          </SectionCard>
        </GridItem>

        {/* Payment Method & Checkout Card */}
        <GridItem colSpan={12} lgColSpan={5}>
          <SectionCard
            title={isAr ? 'إتمام السداد' : 'Complete Payment'}
            description={
              canPay
                ? isAr
                  ? 'اختر وسيلة الدفع المفعّلة لإتمام السداد والتفعيل التلقائي.'
                  : 'Select an enabled payment method for automatic activation.'
                : isAr
                  ? 'هذه الفاتورة مغلقة ولا تتطلب أي سداد إضافي.'
                  : 'This invoice requires no further payment.'
            }
          >
            {!canPay ? (
              <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
                <ShieldCheck className="h-10 w-10 text-emerald-600" />
                <p className="text-sm font-bold text-ink-primary">
                  {invoice.status === 'paid'
                    ? isAr
                      ? 'تم سداد الفاتورة بالكامل'
                      : 'Invoice Paid in Full'
                    : isAr
                      ? 'تم إلغاء هذه الفاتورة'
                      : 'This Invoice is Void'}
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Payment Methods Selector */}
                <div className="space-y-2.5">
                  {gateways.map((gw) => {
                    const active = selectedGateway === gw.code;
                    const isBank = gw.code === 'bank_transfer';
                    return (
                      <button
                        key={gw.code}
                        type="button"
                        data-testid={`pay-gateway-${gw.code}`}
                        onClick={() => setSelectedGateway(gw.code)}
                        className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-start transition-all cursor-pointer ${
                          active
                            ? 'border-brand-primary bg-brand-primary-soft/50 ring-2 ring-brand-primary/20'
                            : 'border-edge-subtle bg-surface-card hover:border-edge-strong'
                        }`}
                      >
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                          {isBank ? <Landmark className="h-4 w-4" /> : <CreditCard className="h-4 w-4" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-ink-primary">
                            {isAr ? gw.name_ar : gw.name_en}
                          </p>
                          {(gw.description_ar || gw.description_en) && (
                            <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
                              {isAr ? gw.description_ar : gw.description_en}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Bank Transfer Details & Private Receipt Upload */}
                {isBankTransfer && chosenGateway ? (
                  <form onSubmit={handleUploadReceipt} className="space-y-4 rounded-2xl border border-edge-subtle bg-surface-muted/35 p-4 text-start">
                    <div className="space-y-2 text-xs">
                      <p className="font-bold text-ink-primary">
                        {isAr ? 'بيانات الحساب البنكي للتحويل' : 'Corporate Bank Account Details'}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-ink-secondary">{isAr ? 'البنك:' : 'Bank:'}</span>
                        <span className="font-semibold text-ink-primary">
                          {String(
                            isAr
                              ? chosenGateway.public_config.bank_name_ar ?? ''
                              : chosenGateway.public_config.bank_name_en ?? ''
                          )}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-ink-secondary">{isAr ? 'اسم الحساب:' : 'Account Name:'}</span>
                        <span className="font-semibold text-ink-primary">
                          {String(
                            isAr
                              ? chosenGateway.public_config.account_name_ar ?? ''
                              : chosenGateway.public_config.account_name_en ?? ''
                          )}
                        </span>
                      </div>
                      {Boolean(chosenGateway.public_config.iban) && (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-edge-subtle bg-surface-card px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-[11px] text-ink-muted">{isAr ? 'رقم الآيبان' : 'IBAN'}</p>
                            <p className="font-mono text-xs font-bold text-ink-primary" dir="ltr">
                              {String(chosenGateway.public_config.iban)}
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => handleCopyIban(String(chosenGateway.public_config.iban))}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="invoice-receipt-file" className="block text-xs font-semibold text-ink-primary">
                        {isAr ? 'إرفاق صورة أو ملف إيصال التحويل (حتى 5 ميجابايت)' : 'Upload Bank Receipt (up to 5 MB)'}
                      </label>
                      <input
                        id="invoice-receipt-file"
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                        className="block w-full rounded-xl border border-edge-subtle bg-surface-card p-2 text-xs text-ink-secondary file:me-3 file:rounded-lg file:border-0 file:bg-brand-primary-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-primary"
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      className="w-full h-11"
                      loading={uploadingReceipt}
                      disabled={!receiptFile}
                      data-testid="upload-bank-receipt-btn"
                    >
                      <FileUp className="h-4 w-4" />
                      <span>{isAr ? 'إرسال إيصال التحويل للمراجعة' : 'Submit Bank Transfer Receipt'}</span>
                    </Button>
                  </form>
                ) : (
                  <div className="space-y-3">
                    <Button
                      type="button"
                      variant="primary"
                      className="w-full h-11 text-sm font-bold"
                      loading={paying}
                      disabled={!selectedGateway}
                      data-testid="confirm-instant-pay-btn"
                      onClick={() => void handlePayNow()}
                    >
                      <CreditCard className="h-4 w-4" />
                      <span>
                        {isAr ? 'إتمام السداد وتفعيل الاشتراك الآن' : 'Pay Now & Activate Immediately'}
                      </span>
                    </Button>
                    <p className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      <span>
                        {isAr
                          ? 'تفعيل وترقية فورية فور تأكيد السداد مع إيصال ضريبي على بريدك'
                          : 'Instant activation upon confirmation with an emailed tax receipt'}
                      </span>
                    </p>
                  </div>
                )}
              </div>
            )}
          </SectionCard>
        </GridItem>
      </Grid>
    </div>
  );
}
