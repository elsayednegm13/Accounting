import * as React from 'react';
import {
  ArrowRightLeft, CalendarDays, Download, Eye, FileCheck2, Plus, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  formatLocalIsoDate,
  formatHumanDate,
  GCC_TAX_PRESETS,
  getQuoteStatusLabel,
  normalizeAppLocale,
  tBusiness,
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
  EmptyState,
  FinancialAmount,
  Input,
  Label,
  PageHeader,
  SectionCard,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SmartLineItemsGrid,
  SmartSelect,
  StatusRibbon,
  createEmptyLineItem,
  notify,
  useAccountingUi,
  type DataTableColumn,
  type SmartLineItemRow,
} from '@accounting/ui';
import { DocumentChatter } from '../../components/DocumentChatter';
import { useTenantAuth } from '../../context/TenantAuthContext';
import { asGccCurrency, tenantApi, type ContactDto, type ItemDto, type QuoteDto } from '../../lib/api';

function taxRateFromCode(code: string): string {
  const preset = GCC_TAX_PRESETS.find((p) => p.code === code);
  return preset ? String(preset.rate) : '0';
}

export function QuotesPage(): React.JSX.Element {
  const navigate = useNavigate();
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const appLocale = normalizeAppLocale(direction);
  const locale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap, hasPermission, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const canManage = hasPermission('operations.quotes.manage') && !isReadOnly;

  const [quotes, setQuotes] = React.useState<QuoteDto[]>([]);
  const [contacts, setContacts] = React.useState<ContactDto[]>([]);
  const [items, setItems] = React.useState<ItemDto[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Create Dialog
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [contactId, setContactId] = React.useState<string | null>(null);
  const [issueDate, setIssueDate] = React.useState(() => formatLocalIsoDate());
  const [expiryDate, setExpiryDate] = React.useState('');
  const [notesAr, setNotesAr] = React.useState('');
  const [rows, setRows] = React.useState<SmartLineItemRow[]>([createEmptyLineItem('VAT_15')]);
  const [saving, setSaving] = React.useState(false);

  // Detail Sheet
  const [activeQuote, setActiveQuote] = React.useState<QuoteDto | null>(null);
  const [converting, setConverting] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [qRes, cRes, iRes] = await Promise.all([
        tenantApi.listQuotes(),
        tenantApi.listContacts({ type: 'customer' }),
        tenantApi.listItems(),
      ]);
      setQuotes(qRes.quotes);
      setContacts(cRes.contacts);
      setItems(iRes.items);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل عروض الأسعار' : 'Failed to load quotes');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleQuickCreateCustomer = async (query: string): Promise<void> => {
    try {
      const res = await tenantApi.createContact({ type: 'customer', name_ar: query });
      setContacts((prev) => [res.contact, ...prev]);
      setContactId(res.contact.id);
      notify.success(isAr ? `تم إنشاء العميل "${query}" وتحديده فوراً` : `Customer "${query}" created`);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر الإنشاء السريع' : 'Quick create failed');
    }
  };

  const handleCreate = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!contactId) {
      notify.warning(isAr ? 'يرجى اختيار العميل أولاً' : 'Select a customer first');
      return;
    }
    setSaving(true);
    try {
      await tenantApi.createQuote({
        contact_id: contactId,
        issue_date: issueDate,
        expiry_date: expiryDate || undefined,
        notes_ar: notesAr.trim() || undefined,
        lines: rows
          .filter((r) => r.description.trim() !== '')
          .map((r) => ({
            description: r.description.trim(),
            quantity: r.quantity || '1',
            unit_price: r.unitPrice || '0',
            discount_type: r.discountType,
            discount_value: r.discountValue || '0',
            tax_rate: taxRateFromCode(r.taxCode),
          })),
      });
      notify.success(isAr ? 'تم إنشاء عرض السعر بنجاح' : 'Quote created');
      setDialogOpen(false);
      setRows([createEmptyLineItem('VAT_15')]);
      setNotesAr('');
      await loadData();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إنشاء عرض السعر' : 'Failed to create quote');
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (q: QuoteDto): Promise<void> => {
    try {
      const res = await tenantApi.getQuote(q.id);
      setActiveQuote(res.quote);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر فتح تفاصيل عرض السعر' : 'Failed to load quote');
    }
  };

  const handleConvert = async (invoiceType: 'b2b' | 'b2c'): Promise<void> => {
    if (!activeQuote) return;
    setConverting(true);
    try {
      const res = await tenantApi.convertQuoteToInvoice(activeQuote.id, invoiceType);
      notify.success(
        isAr
          ? `تم تحويل العرض إلى مسودة فاتورة (${res.invoice.invoice_number})`
          : `Converted to draft invoice (${res.invoice.invoice_number})`
      );
      setActiveQuote(res.quote);
      await loadData();
      navigate('/operations/invoices');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر التحويل إلى فاتورة' : 'Conversion failed');
    } finally {
      setConverting(false);
    }
  };

  const columns: DataTableColumn<QuoteDto>[] = [
    {
      key: 'number',
      header: isAr ? 'رقم العرض' : 'Quote #',
      accessor: (r) => r.quote_number,
      cell: (r) => <span className="font-mono text-xs font-bold text-ink-primary">{r.quote_number}</span>,
    },
    {
      key: 'contact',
      header: isAr ? 'العميل' : 'Customer',
      accessor: (r) => r.contact?.name_ar ?? '',
      cell: (r) => (r.contact ? (isAr ? r.contact.name_ar : r.contact.name_en) : '—'),
    },
    {
      key: 'dates',
      header: isAr ? 'تاريخ الإصدار' : 'Issue Date',
      cell: (r) => (
        <span className="text-xs text-ink-secondary tabular-nums">
          {formatHumanDate(r.issue_date, appLocale)}
        </span>
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (r) => (
        <Badge
          dot
          variant={
            r.status === 'converted' || r.status === 'accepted'
              ? 'success'
              : r.status === 'rejected' || r.status === 'expired'
                ? 'danger'
                : 'info'
          }
        >
          {getQuoteStatusLabel(r.status, appLocale)}
        </Badge>
      ),
    },
    {
      key: 'total',
      header: isAr ? 'الإجمالي' : 'Total',
      numeric: true,
      cell: (r) => <FinancialAmount amount={r.total} currency={asGccCurrency(r.currency)} locale={locale} />,
    },
    {
      key: 'actions',
      header: isAr ? 'عرض' : 'Inspect',
      numeric: true,
      cell: (r) => (
        <Button size="sm" variant="outline" onClick={() => void openDetail(r)}>
          <Eye className="h-3.5 w-3.5" />
          <span>{isAr ? 'التفاصيل' : 'Inspect'}</span>
        </Button>
      ),
    },
  ];

  const customerOptions = contacts.map((c) => ({
    value: c.id,
    label: isAr ? c.name_ar : c.name_en,
    subtitle: `${c.code}${c.vat_number ? ` · ${tBusiness('vatNumber', appLocale)} ${c.vat_number}` : ''}`,
  }));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={isAr ? 'عروض الأسعار' : 'Sales Quotes'}
        subtitle={
          isAr
            ? 'إنشاء عروض أسعار احترافية بحساب ضريبي فوري وتحويلها بضغطة زر إلى فاتورة ضريبية.'
            : 'Create precision quotes with instant tax math and one-click conversion to tax invoices.'
        }
        actions={
          canManage ? (
            <Button size="sm" data-testid="new-quote-btn" onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'عرض سعر جديد' : 'New Quote'}</span>
            </Button>
          ) : undefined
        }
      />

      <SectionCard title={isAr ? 'سجل عروض الأسعار' : 'Quotes List'}>
        {quotes.length === 0 && !loading ? (
          <EmptyState
            icon={<FileCheck2 className="h-8 w-8" />}
            title={isAr ? 'لا توجد عروض أسعار بعد' : 'No quotes yet'}
            description={isAr ? 'أنشئ أول عرض سعر للعميل.' : 'Create your first customer quote.'}
          />
        ) : (
          <DataTable
            data={quotes}
            columns={columns}
            getRowKey={(r) => r.id}
            loading={loading}
            searchPlaceholder={isAr ? 'ابحث برقم العرض أو اسم العميل...' : 'Search quotes...'}
            onRowClick={(r) => void openDetail(r)}
          />
        )}
      </SectionCard>

      {/* Create Quote Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent size="xl" className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إنشاء عرض سعر جديد' : 'New Sales Quote'}</DialogTitle>
            <DialogDescription>
              {isAr ? 'يمكنك إنشاء عميل جديد مباشرة من قائمة البحث.' : 'Search or quick-create a customer inline.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label required>{isAr ? 'العميل' : 'Customer'}</Label>
                  <SmartSelect
                    options={customerOptions}
                    value={contactId}
                    onChange={(val) => setContactId(val)}
                    onQuickCreate={handleQuickCreateCustomer}
                    placeholder={isAr ? 'ابحث أو أضف عميلاً...' : 'Search or create customer...'}
                    quickCreateLabel={(q) => (isAr ? `+ إنشاء عميل سريع "${q}"` : `+ Quick Create "${q}"`)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label required>{isAr ? 'تاريخ الإصدار' : 'Issue Date'}</Label>
                  <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'صالح حتى' : 'Expiry Date'}</Label>
                  <Input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} dir="ltr" />
                </div>
              </div>

              {items.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-edge-subtle bg-surface-muted/40 p-2.5 text-xs">
                  <span className="font-medium text-ink-secondary">
                    {isAr ? 'إضافة سريعة من قائمة الأصناف:' : 'Quick add from catalog:'}
                  </span>
                  {items.slice(0, 6).map((item) => (
                    <Button
                      key={item.id}
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setRows((prev) => [
                          ...prev.filter((r) => r.description.trim() !== ''),
                          {
                            ...createEmptyLineItem('VAT_15'),
                            description: isAr ? item.name_ar : item.name_en,
                            unitPrice: item.sale_price,
                          },
                        ])
                      }
                    >
                      + {isAr ? item.name_ar : item.name_en}
                    </Button>
                  ))}
                </div>
              )}

              <SmartLineItemsGrid rows={rows} onChange={setRows} currency={currency} locale={locale} />

              <div className="space-y-1.5">
                <Label>{isAr ? 'ملاحظات وشروط' : 'Notes & Terms'}</Label>
                <Input value={notesAr} onChange={(e) => setNotesAr(e.target.value)} />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>
                {isAr ? 'حفظ عرض السعر' : 'Save Quote'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Spacious 2XL Quote Detail Sheet */}
      <Sheet open={Boolean(activeQuote)} onOpenChange={(o) => !o && setActiveQuote(null)}>
        <SheetContent side="end" size="2xl">
          <SheetHeader>
            <SheetTitle className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-lg">{activeQuote?.quote_number}</span>
              {activeQuote && (
                <Badge variant={activeQuote.status === 'converted' ? 'success' : 'info'} dot>
                  {getQuoteStatusLabel(activeQuote.status, appLocale)}
                </Badge>
              )}
            </SheetTitle>
            <SheetDescription>
              {activeQuote?.contact ? (isAr ? activeQuote.contact.name_ar : activeQuote.contact.name_en) : ''}
              {activeQuote?.issue_date ? ` · ${formatHumanDate(activeQuote.issue_date, appLocale)}` : ''}
            </SheetDescription>
          </SheetHeader>

          {activeQuote && (
            <SheetBody>
              <DocumentPreviewCard
                header={
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3 text-start">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                        <UserRound className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-xs font-medium text-ink-muted">{isAr ? 'العميل' : 'Customer'}</p>
                        <p className="text-base font-bold text-ink-primary">
                          {activeQuote.contact ? (isAr ? activeQuote.contact.name_ar : activeQuote.contact.name_en) : '—'}
                        </p>
                        {activeQuote.contact?.vat_number && (
                          <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                            {tBusiness('vatNumber', appLocale)}: <span className="font-mono">{activeQuote.contact.vat_number}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-start">
                      <div className="rounded-xl border border-edge-subtle bg-surface-muted/35 px-3.5 py-2">
                        <span className="flex items-center gap-1 text-ink-muted">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {isAr ? 'تاريخ الإصدار' : 'Issue Date'}
                        </span>
                        <p className="mt-0.5 font-semibold text-ink-primary tabular-nums">
                          {formatHumanDate(activeQuote.issue_date, appLocale)}
                        </p>
                      </div>
                      {activeQuote.expiry_date && (
                        <div className="rounded-xl border border-edge-subtle bg-surface-muted/35 px-3.5 py-2">
                          <span className="text-ink-muted">{isAr ? 'صالح حتى' : 'Valid Until'}</span>
                          <p className="mt-0.5 font-semibold text-ink-primary tabular-nums">
                            {formatHumanDate(activeQuote.expiry_date, appLocale)}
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
                      { id: 'sent', label: isAr ? 'مُرسل للعميل' : 'Sent' },
                      { id: 'accepted', label: isAr ? 'مقبول' : 'Accepted' },
                      { id: 'converted', label: isAr ? 'محوّل لفاتورة' : 'Converted' },
                    ]}
                    currentStepId={activeQuote.status}
                  />
                }
                actions={
                  <>
                    {canManage && activeQuote.status !== 'converted' && (
                      <>
                        <Button size="sm" loading={converting} onClick={() => void handleConvert('b2b')}>
                          <ArrowRightLeft className="h-4 w-4" />
                          <span>
                            {isAr
                              ? `تحويل إلى ${tBusiness('invoiceTypeB2B', 'ar')}`
                              : `Convert to ${tBusiness('invoiceTypeB2B', 'en')}`}
                          </span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          loading={converting}
                          onClick={() => void handleConvert('b2c')}
                        >
                          <span>
                            {isAr
                              ? `تحويل إلى ${tBusiness('invoiceTypeB2C', 'ar')}`
                              : `Convert to ${tBusiness('invoiceTypeB2C', 'en')}`}
                          </span>
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      data-testid="download-quote-pdf-btn"
                      onClick={() => {
                        void tenantApi
                          .downloadQuotePdf(activeQuote.id, activeQuote.quote_number)
                          .then(() =>
                            notify.success(
                              isAr ? 'تم تنزيل عرض السعر للطباعة بنجاح' : 'Printable quote downloaded'
                            )
                          )
                          .catch((err) =>
                            notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تنزيل الملف' : 'Download failed')
                          );
                      }}
                    >
                      <Download className="h-4 w-4" />
                      <span>{tBusiness('downloadQuote', appLocale)}</span>
                    </Button>
                  </>
                }
                itemsSection={
                  activeQuote.lines && activeQuote.lines.length > 0 ? (
                    <div className="overflow-x-auto rounded-xl border border-edge-subtle">
                      <table className="w-full text-sm">
                        <thead className="border-b border-edge-subtle bg-surface-muted/70 text-xs font-semibold text-ink-secondary">
                          <tr>
                            <th className="px-4 py-3 text-start">{isAr ? 'الوصف' : 'Description'}</th>
                            <th className="px-4 py-3 text-end">{isAr ? 'الكمية' : 'Qty'}</th>
                            <th className="px-4 py-3 text-end">{isAr ? 'سعر الوحدة' : 'Unit Price'}</th>
                            <th className="px-4 py-3 text-end">{isAr ? 'الضريبة' : 'Tax'}</th>
                            <th className="px-4 py-3 text-end">{isAr ? 'الإجمالي' : 'Total'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-edge-subtle/80">
                          {activeQuote.lines.map((line) => (
                            <tr key={line.id}>
                              <td className="px-4 py-3 text-start font-medium text-ink-primary">{line.description}</td>
                              <td className="px-4 py-3 text-end tabular-nums">{Number(line.quantity).toFixed(2)}</td>
                              <td className="px-4 py-3 text-end">
                                <FinancialAmount amount={line.unit_price} currency={asGccCurrency(activeQuote.currency)} locale={locale} showSymbol={false} />
                              </td>
                              <td className="px-4 py-3 text-end">
                                <FinancialAmount amount={line.tax_amount} currency={asGccCurrency(activeQuote.currency)} locale={locale} showSymbol={false} />
                              </td>
                              <td className="px-4 py-3 text-end font-semibold">
                                <FinancialAmount amount={line.total} currency={asGccCurrency(activeQuote.currency)} locale={locale} showSymbol={false} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : undefined
                }
                totalsSection={
                  <div className="flex justify-end">
                    <div className="w-full max-w-sm space-y-2 rounded-xl border border-edge-subtle bg-surface-muted/30 p-4 text-sm">
                      <div className="flex justify-between">
                        <span className="text-ink-secondary">{isAr ? 'المبلغ الخاضع للضريبة' : 'Taxable Subtotal'}</span>
                        <FinancialAmount amount={activeQuote.taxable_amount} currency={asGccCurrency(activeQuote.currency)} locale={locale} />
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink-secondary">{tBusiness('vatLabel', appLocale)}</span>
                        <FinancialAmount amount={activeQuote.tax_total} currency={asGccCurrency(activeQuote.currency)} locale={locale} />
                      </div>
                      <div className="flex justify-between border-t border-edge-subtle pt-2.5 text-base font-bold">
                        <span>{isAr ? 'الإجمالي النهائي' : 'Grand Total'}</span>
                        <FinancialAmount amount={activeQuote.total} currency={asGccCurrency(activeQuote.currency)} locale={locale} className="text-brand-primary font-bold" />
                      </div>
                    </div>
                  </div>
                }
                footerSection={
                  <DocumentChatter
                    entityType="quote"
                    entityId={activeQuote.id}
                    isReadOnly={isReadOnly}
                    canUploadFiles={hasPermission('files.upload')}
                  />
                }
              />
            </SheetBody>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
