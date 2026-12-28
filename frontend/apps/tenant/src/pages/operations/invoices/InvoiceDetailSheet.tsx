import * as React from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Download,
  FileMinus2,
  MessageSquare,
  QrCode,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  asGccCurrency,
  decodeZatcaTlvQr,
  formatHumanDate,
  formatHumanDateTime,
  getInvoiceStatusLabel,
  getInvoiceTypeLabel,
  tBusiness,
  type AppLocale,
} from '@accounting/shared';
import {
  Badge,
  Button,
  DocumentPreviewCard,
  FinancialAmount,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SmartStatButtons,
  StatusRibbon,
  notify,
} from '@accounting/ui';
import { DocumentChatter } from '../../../components/DocumentChatter';
import { tenantApi, type InvoiceDto } from '../../../lib/api';

export interface InvoiceDetailSheetProps {
  invoice: InvoiceDto | null;
  onClose: () => void;
  locale: string;
  appLocale: AppLocale;
  isAr: boolean;
  canPost: boolean;
  canPay: boolean;
  canManage: boolean;
  isReadOnly: boolean;
  canUploadFiles: boolean;
  posting: boolean;
  onPost: () => Promise<void> | void;
  onOpenPay: (invoice: InvoiceDto) => void;
  onOpenCreditNote: () => void;
}

export function InvoiceDetailSheet({
  invoice,
  onClose,
  locale,
  appLocale,
  isAr,
  canPost,
  canPay,
  canManage,
  isReadOnly,
  canUploadFiles,
  posting,
  onPost,
  onOpenPay,
  onOpenCreditNote,
}: InvoiceDetailSheetProps): React.JSX.Element {
  const [qrSvg, setQrSvg] = React.useState<string>('');

  React.useEffect(() => {
    let cancelled = false;
    if (!invoice?.zatca_qr_tlv) {
      setQrSvg('');
      return;
    }

    QRCode.toString(invoice.zatca_qr_tlv, { type: 'svg', margin: 1, width: 128 })
      .then((svg) => {
        if (!cancelled) {
          setQrSvg(svg);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrSvg('');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [invoice?.zatca_qr_tlv]);

  const decodedZatca = React.useMemo(() => {
    if (!invoice?.zatca_qr_tlv) return null;
    try {
      return decodeZatcaTlvQr(invoice.zatca_qr_tlv);
    } catch {
      return null;
    }
  }, [invoice?.zatca_qr_tlv]);

  const activePaidPct = React.useMemo(() => {
    if (!invoice) return 0;
    const total = Number(invoice.total || 0);
    const paid = Number(invoice.paid_amount || 0);
    if (total <= 0) return 0;
    return Math.min(100, Math.max(0, Math.round((paid / total) * 100)));
  }, [invoice]);

  return (
    <Sheet open={Boolean(invoice)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="end" size="2xl">
        <SheetHeader>
          <SheetTitle className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-lg">{invoice?.invoice_number}</span>
            {invoice?.document_type === 'credit_note' && (
              <Badge variant="warning">{tBusiness('creditNote', appLocale)}</Badge>
            )}
            {invoice && (
              <>
                <Badge variant="brand">{getInvoiceTypeLabel(invoice.invoice_type, appLocale)}</Badge>
                <Badge
                  dot
                  variant={
                    invoice.status === 'paid'
                      ? 'success'
                      : invoice.status === 'credited'
                        ? 'warning'
                        : invoice.status === 'draft'
                          ? 'default'
                          : 'info'
                  }
                >
                  {getInvoiceStatusLabel(invoice.status, appLocale)}
                </Badge>
              </>
            )}
          </SheetTitle>
          <SheetDescription>
            {invoice?.contact ? (isAr ? invoice.contact.name_ar : invoice.contact.name_en) : ''}
            {invoice?.contact?.vat_number
              ? ` · ${tBusiness('vatNumber', appLocale)}: ${invoice.contact.vat_number}`
              : ''}
          </SheetDescription>
        </SheetHeader>

        {invoice && (
          <SheetBody>
            <DocumentPreviewCard
              header={
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3 text-start">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                      <UserRound className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-medium text-ink-muted">{isAr ? 'بيانات العميل' : 'Customer'}</p>
                      <p className="text-base font-bold text-ink-primary">
                        {invoice.contact ? (isAr ? invoice.contact.name_ar : invoice.contact.name_en) : '—'}
                      </p>
                      {invoice.contact?.vat_number && (
                        <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                          {tBusiness('vatNumber', appLocale)}:{' '}
                          <span className="font-mono font-medium">{invoice.contact.vat_number}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-start">
                    <div className="rounded-xl border border-edge-subtle bg-surface-muted/35 px-3.5 py-2">
                      <span className="flex items-center gap-1 text-ink-muted">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {isAr ? 'تاريخ الإصدار' : 'Issue Date'}
                      </span>
                      <p className="mt-0.5 font-semibold text-ink-primary tabular-nums">
                        {formatHumanDate(invoice.issue_date, appLocale)}
                      </p>
                    </div>
                    {invoice.due_date && (
                      <div className="rounded-xl border border-edge-subtle bg-surface-muted/35 px-3.5 py-2">
                        <span className="text-ink-muted">{isAr ? 'تاريخ الاستحقاق' : 'Due Date'}</span>
                        <p className="mt-0.5 font-semibold text-ink-primary tabular-nums">
                          {formatHumanDate(invoice.due_date, appLocale)}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              }
              statusRibbon={
                <StatusRibbon
                  steps={[
                    { id: 'draft', label: isAr ? 'مسودة' : 'Draft' },
                    { id: 'posted', label: isAr ? 'مرحّلة' : 'Posted' },
                    { id: 'partially_paid', label: isAr ? 'مدفوعة جزئياً' : 'Partially Paid' },
                    { id: 'paid', label: isAr ? 'مدفوعة بالكامل' : 'Paid' },
                  ]}
                  currentStepId={invoice.status === 'credited' ? 'posted' : invoice.status}
                />
              }
              actions={
                <>
                  {invoice.status === 'draft' && canPost && (
                    <Button
                      size="sm"
                      loading={posting}
                      data-testid="post-active-invoice-btn"
                      onClick={() => void onPost()}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{isAr ? 'اعتماد وترحيل الفاتورة' : 'Post & Certify Invoice'}</span>
                    </Button>
                  )}

                  {canPay &&
                    invoice.document_type === 'invoice' &&
                    (invoice.status === 'posted' || invoice.status === 'partially_paid') && (
                      <Button size="sm" variant="secondary" onClick={() => onOpenPay(invoice)}>
                        <CreditCard className="h-4 w-4" />
                        <span>{isAr ? 'تسجيل دفعة تحصيل' : 'Collect Payment'}</span>
                      </Button>
                    )}

                  {canManage &&
                    invoice.document_type === 'invoice' &&
                    invoice.status !== 'draft' &&
                    invoice.status !== 'credited' && (
                      <Button size="sm" variant="outline" onClick={onOpenCreditNote}>
                        <FileMinus2 className="h-4 w-4" />
                        <span>{isAr ? 'إصدار إشعار دائن' : 'Issue Credit Note'}</span>
                      </Button>
                    )}

                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="download-invoice-pdf-btn"
                    onClick={() => {
                      void tenantApi
                        .downloadInvoicePdf(invoice.id, invoice.invoice_number)
                        .then(() =>
                          notify.success(
                            isAr ? 'تم تنزيل الفاتورة للطباعة بنجاح' : 'Printable invoice downloaded'
                          )
                        )
                        .catch((err) =>
                          notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تنزيل الفاتورة' : 'Download failed')
                        );
                    }}
                  >
                    <Download className="h-4 w-4" />
                    <span>{tBusiness('downloadInvoice', appLocale)}</span>
                  </Button>
                </>
              }
              statButtons={
                <SmartStatButtons
                  items={[
                    {
                      id: 'journal',
                      label: isAr ? 'القيد المحاسبي' : 'Journal Entry',
                      value: invoice.journal_entry?.entry_number ?? '—',
                      icon: <BookOpen className="h-4 w-4" />,
                    },
                    {
                      id: 'payments',
                      label: isAr ? 'الدفعات المسجّلة' : 'Payments',
                      value: invoice.payments?.length ?? 0,
                      icon: <CreditCard className="h-4 w-4" />,
                    },
                    {
                      id: 'credits',
                      label: isAr ? 'الإشعارات الدائنة' : 'Credit Notes',
                      value: invoice.credit_notes?.length ?? 0,
                      icon: <FileMinus2 className="h-4 w-4" />,
                    },
                    {
                      id: 'chatter',
                      label: isAr ? 'سجل المتابعة' : 'Follow-up Notes',
                      value: invoice.chatter_count ?? 0,
                      icon: <MessageSquare className="h-4 w-4" />,
                    },
                  ]}
                />
              }
              complianceSection={
                invoice.zatca_qr_tlv ? (
                  <section
                    data-testid="zatca-qr-card"
                    className="rounded-xl border border-emerald-500/25 bg-gradient-to-br from-emerald-50/60 via-surface-card to-brand-primary-soft/20 dark:from-emerald-950/25 dark:via-surface-card p-5 shadow-[var(--shadow-card)]"
                  >
                    <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-12">
                      <div className="md:col-span-4 lg:col-span-3 flex flex-col items-center justify-center gap-2 rounded-xl border border-edge-subtle bg-white p-3.5 shadow-xs">
                        {qrSvg ? (
                          <div
                            data-testid="zatca-qr-svg"
                            className="h-32 w-32 [&>svg]:h-full [&>svg]:w-full"
                            dangerouslySetInnerHTML={{ __html: qrSvg }}
                          />
                        ) : (
                          <QrCode className="h-24 w-24 text-slate-900" />
                        )}
                        <span className="text-[11px] font-semibold text-slate-600 text-center">
                          {tBusiness('eInvoicingQrLabel', appLocale)}
                        </span>
                      </div>

                      <div className="md:col-span-8 lg:col-span-9 flex flex-col gap-3.5 text-start">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge-subtle/75 pb-2.5">
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                              <ShieldCheck className="h-4 w-4" />
                            </span>
                            <span className="text-sm font-bold text-ink-primary">
                              {tBusiness('eInvoicingTitle', appLocale)}
                            </span>
                          </div>
                          {invoice.zatca_icv !== null && invoice.zatca_icv !== undefined && (
                            <Badge variant="success" className="tabular-nums">
                              {tBusiness('taxSequence', appLocale)} #{invoice.zatca_icv}
                            </Badge>
                          )}
                        </div>

                        {decodedZatca && (
                          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-xs sm:grid-cols-2">
                            <div className="space-y-0.5">
                              <dt className="text-ink-muted">{tBusiness('sellerName', appLocale)}</dt>
                              <dd className="text-sm font-semibold text-ink-primary" data-testid="zatca-tag-seller">
                                {decodedZatca.sellerName}
                              </dd>
                            </div>
                            <div className="space-y-0.5">
                              <dt className="text-ink-muted">{tBusiness('vatNumber', appLocale)}</dt>
                              <dd className="font-mono text-sm font-semibold text-ink-primary tabular-nums" data-testid="zatca-tag-vat">
                                {decodedZatca.vatNumber}
                              </dd>
                            </div>
                            <div className="space-y-0.5">
                              <dt className="text-ink-muted">{tBusiness('issuedAt', appLocale)}</dt>
                              <dd className="text-sm font-medium text-ink-primary tabular-nums" data-testid="zatca-issued-at">
                                {formatHumanDateTime(decodedZatca.timestampIso, appLocale)}
                              </dd>
                            </div>
                            <div className="space-y-0.5">
                              <dt className="text-ink-muted">
                                {isAr ? 'الإجمالي شامل الضريبة / الضريبة' : 'Total Incl. Tax / Tax'}
                              </dt>
                              <dd
                                className="font-mono text-sm font-bold text-brand-primary tabular-nums"
                                data-testid="zatca-tag-totals"
                                dir="ltr"
                              >
                                {decodedZatca.totalWithVat} / {decodedZatca.vatTotal}
                              </dd>
                            </div>
                          </dl>
                        )}

                        {invoice.zatca_uuid && (
                          <details className="group rounded-lg border border-edge-subtle/80 bg-surface-muted/35 px-3 py-2 text-xs">
                            <summary className="flex cursor-pointer list-none items-center justify-between font-medium text-ink-secondary hover:text-ink-primary">
                              <span>{tBusiness('auditorTechnicalDetails', appLocale)}</span>
                              <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                            </summary>
                            <div className="mt-2 space-y-1 border-t border-edge-subtle/70 pt-2 text-[11px] text-ink-muted">
                              <p>
                                <span className="font-medium text-ink-secondary">
                                  {isAr ? 'المعرّف المرجعي للمستند:' : 'Document Reference ID:'}
                                </span>{' '}
                                <span className="font-mono" dir="ltr">
                                  {invoice.zatca_uuid}
                                </span>
                              </p>
                            </div>
                          </details>
                        )}
                      </div>
                    </div>
                  </section>
                ) : undefined
              }
              itemsSection={
                invoice.lines && invoice.lines.length > 0 ? (
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-bold text-ink-primary text-start">
                      {isAr ? 'تفاصيل البنود والخدمات' : 'Line Items'}
                    </h3>
                    <div className="overflow-x-auto rounded-xl border border-edge-subtle">
                      <table className="w-full text-sm">
                        <thead className="border-b border-edge-subtle bg-surface-muted/75 text-xs font-semibold text-ink-secondary">
                          <tr>
                            <th className="px-4 py-3 text-start">{isAr ? 'الوصف' : 'Description'}</th>
                            <th className="px-4 py-3 text-end whitespace-nowrap">{isAr ? 'الكمية' : 'Qty'}</th>
                            <th className="px-4 py-3 text-end whitespace-nowrap">{isAr ? 'سعر الوحدة' : 'Unit Price'}</th>
                            <th className="px-4 py-3 text-end whitespace-nowrap">{isAr ? 'الضريبة' : 'Tax'}</th>
                            <th className="px-4 py-3 text-end whitespace-nowrap">{isAr ? 'الإجمالي' : 'Total'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-edge-subtle/80">
                          {invoice.lines.map((line) => (
                            <tr key={line.id} className="hover:bg-surface-muted/30">
                              <td className="px-4 py-3 text-start font-medium text-ink-primary">{line.description}</td>
                              <td className="px-4 py-3 text-end tabular-nums">{Number(line.quantity).toFixed(2)}</td>
                              <td className="px-4 py-3 text-end">
                                <FinancialAmount amount={line.unit_price} currency={asGccCurrency(invoice.currency)} locale={locale} showSymbol={false} />
                              </td>
                              <td className="px-4 py-3 text-end text-ink-secondary">
                                <FinancialAmount amount={line.tax_amount} currency={asGccCurrency(invoice.currency)} locale={locale} showSymbol={false} />
                              </td>
                              <td className="px-4 py-3 text-end font-semibold text-ink-primary">
                                <FinancialAmount amount={line.total} currency={asGccCurrency(invoice.currency)} locale={locale} showSymbol={false} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : undefined
              }
              totalsSection={
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-end">
                  <div className="lg:col-span-6 rounded-xl border border-edge-subtle bg-surface-muted/30 p-4 text-start space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink-primary">
                        {isAr ? 'حالة التحصيل والسداد' : 'Payment Collection Progress'}
                      </span>
                      <span className="font-bold text-brand-primary tabular-nums">{activePaidPct}%</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${activePaidPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-ink-secondary">
                      <span>
                        {isAr ? 'المدفوع:' : 'Paid:'}{' '}
                        <strong className="text-emerald-700 dark:text-emerald-400">
                          <FinancialAmount amount={invoice.paid_amount} currency={asGccCurrency(invoice.currency)} locale={locale} />
                        </strong>
                      </span>
                      <span>
                        {isAr ? 'المتبقي:' : 'Remaining:'}{' '}
                        <strong className="text-ink-primary">
                          <FinancialAmount amount={invoice.balance_due} currency={asGccCurrency(invoice.currency)} locale={locale} />
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="lg:col-span-6 rounded-xl border border-edge-subtle bg-surface-muted/25 p-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-ink-secondary">{isAr ? 'المبلغ الخاضع للضريبة' : 'Taxable Subtotal'}</span>
                      <FinancialAmount amount={invoice.taxable_amount} currency={asGccCurrency(invoice.currency)} locale={locale} />
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-secondary">{tBusiness('vatLabel', appLocale)}</span>
                      <FinancialAmount amount={invoice.tax_total} currency={asGccCurrency(invoice.currency)} locale={locale} />
                    </div>
                    <div className="flex justify-between border-t border-edge-subtle pt-2.5 text-base font-bold">
                      <span className="text-ink-primary">{isAr ? 'الإجمالي النهائي' : 'Grand Total'}</span>
                      <FinancialAmount
                        amount={invoice.total}
                        currency={asGccCurrency(invoice.currency)}
                        locale={locale}
                        className="text-lg font-bold text-brand-primary"
                      />
                    </div>
                  </div>
                </div>
              }
              footerSection={
                <DocumentChatter
                  entityType="invoice"
                  entityId={invoice.id}
                  isReadOnly={isReadOnly}
                  canUploadFiles={canUploadFiles}
                />
              }
            />
          </SheetBody>
        )}
      </SheetContent>
    </Sheet>
  );
}
