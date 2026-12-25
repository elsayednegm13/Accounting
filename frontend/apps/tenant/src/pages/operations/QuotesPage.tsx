import * as React from 'react';
import { ArrowRightLeft, Download, Eye, FileCheck2, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { GCC_TAX_PRESETS } from '@accounting/shared';
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  FinancialAmount,
  Input,
  Label,
  PageHeader,
  SectionCard,
  Sheet,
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
  const [issueDate, setIssueDate] = React.useState(() => new Date().toISOString().slice(0, 10));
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
      notify.error(err instanceof Error ? err.message : 'Failed to load quotes');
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
      notify.error(err instanceof Error ? err.message : 'Quick create failed');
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
      notify.error(err instanceof Error ? err.message : 'Failed to create quote');
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (q: QuoteDto): Promise<void> => {
    try {
      const res = await tenantApi.getQuote(q.id);
      setActiveQuote(res.quote);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load quote');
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
      notify.error(err instanceof Error ? err.message : 'Conversion failed');
    } finally {
      setConverting(false);
    }
  };

  const columns: DataTableColumn<QuoteDto>[] = [
    {
      key: 'number',
      header: isAr ? 'رقم العرض' : 'Quote #',
      accessor: (r) => r.quote_number,
      cell: (r) => <span className="font-mono text-xs font-semibold text-ink-primary">{r.quote_number}</span>,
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
      cell: (r) => <span className="text-xs tabular-nums">{r.issue_date}</span>,
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (r) => (
        <Badge
          variant={
            r.status === 'converted' || r.status === 'accepted'
              ? 'success'
              : r.status === 'rejected' || r.status === 'expired'
                ? 'danger'
                : 'info'
          }
        >
          {r.status}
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
      header: isAr ? 'عرض' : 'View',
      numeric: true,
      cell: (r) => (
        <Button size="sm" variant="outline" onClick={() => void openDetail(r)}>
          <Eye className="h-3.5 w-3.5" />
          <span>{isAr ? 'تفاصيل' : 'Inspect'}</span>
        </Button>
      ),
    },
  ];

  const customerOptions = contacts.map((c) => ({
    value: c.id,
    label: isAr ? c.name_ar : c.name_en,
    subtitle: `${c.code}${c.vat_number ? ` · VAT ${c.vat_number}` : ''}`,
  }));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={isAr ? 'عروض الأسعار' : 'Sales Quotes'}
        subtitle={
          isAr
            ? 'إنشاء عروض أسعار احترافية بحساب ضريبي فوري وتحويلها بضغطة زر إلى فاتورة ضريبية.'
            : 'Create precision quotes with instant VAT math and one-click conversion to tax invoices.'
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
          <DataTable data={quotes} columns={columns} getRowKey={(r) => r.id} loading={loading} />
        )}
      </SectionCard>

      {/* Create Quote Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إنشاء عرض سعر جديد' : 'New Sales Quote'}</DialogTitle>
            <DialogDescription>
              {isAr ? 'يمكنك إنشاء عميل جديد مباشرة من قائمة البحث.' : 'Search or quick-create a customer inline.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'العميل *' : 'Customer *'}</Label>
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
                  <Label>{isAr ? 'تاريخ الإصدار *' : 'Issue Date *'}</Label>
                  <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'صالح حتى' : 'Expiry Date'}</Label>
                  <Input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} dir="ltr" />
                </div>
              </div>

              {items.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-brand border border-edge-subtle bg-surface-muted/40 p-2.5 text-xs">
                  <span className="font-medium text-ink-secondary">{isAr ? 'إضافة سريعة من الكتالوج:' : 'Quick add from catalog:'}</span>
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
            </div>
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

      {/* Quote Detail Sheet */}
      <Sheet open={Boolean(activeQuote)} onOpenChange={(o) => !o && setActiveQuote(null)}>
        <SheetContent side="end" className="w-full sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>{activeQuote?.quote_number}</SheetTitle>
            <SheetDescription>
              {activeQuote?.contact ? (isAr ? activeQuote.contact.name_ar : activeQuote.contact.name_en) : ''}
            </SheetDescription>
          </SheetHeader>
          {activeQuote && (
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4">
              <StatusRibbon
                steps={[
                  { id: 'draft', label: isAr ? 'مسودة' : 'Draft' },
                  { id: 'sent', label: isAr ? 'مرسل' : 'Sent' },
                  { id: 'accepted', label: isAr ? 'مقبول' : 'Accepted' },
                  { id: 'converted', label: isAr ? 'محوّل لفاتورة' : 'Converted' },
                ]}
                currentStepId={activeQuote.status}
              />

              <div className="flex flex-wrap items-center gap-2">
                {canManage && activeQuote.status !== 'converted' && (
                  <>
                    <Button
                      size="sm"
                      loading={converting}
                      onClick={() => void handleConvert('b2b')}
                    >
                      <ArrowRightLeft className="h-4 w-4" />
                      <span>{isAr ? 'تحويل إلى فاتورة ضريبية (B2B)' : 'Convert to B2B Invoice'}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={converting}
                      onClick={() => void handleConvert('b2c')}
                    >
                      <span>{isAr ? 'تحويل إلى فاتورة مبسطة (B2C)' : 'Convert to B2C Invoice'}</span>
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
                        notify.success(isAr ? 'تم تنزيل عرض السعر بصيغة PDF' : 'Quote PDF downloaded')
                      )
                      .catch((err) =>
                        notify.error(err instanceof Error ? err.message : 'PDF download failed')
                      );
                  }}
                >
                  <Download className="h-4 w-4" />
                  <span>{isAr ? 'تحميل PDF' : 'Download PDF'}</span>
                </Button>
              </div>

              <div className="rounded-brand border border-edge-subtle bg-surface-card p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ink-secondary">{isAr ? 'الإجمالي النهائي' : 'Grand Total'}</span>
                  <FinancialAmount amount={activeQuote.total} currency={asGccCurrency(activeQuote.currency)} locale={locale} className="text-base font-bold" />
                </div>
              </div>

              <DocumentChatter
                entityType="quote"
                entityId={activeQuote.id}
                isReadOnly={isReadOnly}
                canUploadFiles={hasPermission('files.upload')}
              />
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
