import * as React from 'react';
import {
  BookOpen,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  FileMinus2,
  FileText,
  MessageSquare,
  Plus,
  QrCode,
  ReceiptText,
} from 'lucide-react';
import QRCode from 'qrcode';
import { decodeZatcaTlvQr, GCC_TAX_PRESETS } from '@accounting/shared';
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
  SmartStatButtons,
  StatusRibbon,
  createEmptyLineItem,
  notify,
  useAccountingUi,
  type DataTableColumn,
  type SmartLineItemRow,
} from '@accounting/ui';
import { DocumentChatter } from '../../components/DocumentChatter';
import { useTenantAuth } from '../../context/TenantAuthContext';
import {
  asGccCurrency,
  tenantApi,
  type ContactDto,
  type InvoiceDto,
  type ItemDto,
  type PaymentDto,
  type TreasuryAccountDto,
} from '../../lib/api';

function taxRateFromCode(code: string): string {
  const preset = GCC_TAX_PRESETS.find((p) => p.code === code);
  return preset ? String(preset.rate) : '0';
}

export function InvoicesPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap, hasPermission, hasFeature, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);

  const canManage = hasPermission('operations.invoices.manage') && !isReadOnly;
  const canPost = hasPermission('operations.invoices.post') && !isReadOnly;
  const canPay = hasPermission('operations.payments.manage') && !isReadOnly;

  const [invoices, setInvoices] = React.useState<InvoiceDto[]>([]);
  const [contacts, setContacts] = React.useState<ContactDto[]>([]);
  const [items, setItems] = React.useState<ItemDto[]>([]);
  const [treasuries, setTreasuries] = React.useState<TreasuryAccountDto[]>([]);
  const [filterDocType, setFilterDocType] = React.useState<'all' | 'invoice' | 'credit_note'>('all');
  const [loading, setLoading] = React.useState(true);

  // Create Invoice Dialog
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [invoiceType, setInvoiceType] = React.useState<'b2b' | 'b2c'>('b2b');
  const [contactId, setContactId] = React.useState<string | null>(null);
  const [issueDate, setIssueDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = React.useState('');
  const [notesAr, setNotesAr] = React.useState('');
  const [rows, setRows] = React.useState<SmartLineItemRow[]>([createEmptyLineItem('VAT_15')]);
  const [saving, setSaving] = React.useState(false);

  // Detail Sheet
  const [activeInvoice, setActiveInvoice] = React.useState<InvoiceDto | null>(null);
  const [qrSvg, setQrSvg] = React.useState<string>('');
  const [posting, setPosting] = React.useState(false);

  // Collect Payment Dialog
  const [payDialogOpen, setPayDialogOpen] = React.useState(false);
  const [payTreasuryId, setPayTreasuryId] = React.useState('');
  const [payMethod, setPayMethod] = React.useState<PaymentDto['payment_method']>('bank_transfer');
  const [payAmount, setPayAmount] = React.useState('');
  const [payDate, setPayDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [payRef, setPayRef] = React.useState('');

  // Credit Note Dialog
  const [cnDialogOpen, setCnDialogOpen] = React.useState(false);
  const [cnReason, setCnReason] = React.useState('');

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, contRes, itemRes] = await Promise.all([
        tenantApi.listInvoices(),
        tenantApi.listContacts({ type: 'customer' }),
        tenantApi.listItems(),
      ]);
      setInvoices(invRes.invoices);
      setContacts(contRes.contacts);
      setItems(itemRes.items);

      if (hasPermission('accounting.view') && hasFeature('accounting_core')) {
        const trRes = await tenantApi.listTreasuries().catch(() => ({ treasuries: [] }));
        setTreasuries(trRes.treasuries);
        if (trRes.treasuries[0]) {
          setPayTreasuryId((prev) => prev || trRes.treasuries[0]!.id);
        }
      }
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [hasFeature, hasPermission]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Render scannable ZATCA QR SVG whenever activeInvoice changes
  React.useEffect(() => {
    let cancelled = false;
    if (!activeInvoice?.zatca_qr_tlv) {
      setQrSvg('');
      return;
    }

    QRCode.toString(activeInvoice.zatca_qr_tlv, { type: 'svg', margin: 1, width: 152 })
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
  }, [activeInvoice?.zatca_qr_tlv]);

  const decodedZatca = React.useMemo(() => {
    if (!activeInvoice?.zatca_qr_tlv) return null;
    try {
      return decodeZatcaTlvQr(activeInvoice.zatca_qr_tlv);
    } catch {
      return null;
    }
  }, [activeInvoice?.zatca_qr_tlv]);

  const handleQuickCreateCustomer = async (query: string): Promise<void> => {
    try {
      const res = await tenantApi.createContact({ type: 'customer', name_ar: query });
      setContacts((prev) => [res.contact, ...prev]);
      setContactId(res.contact.id);
      notify.success(isAr ? `تم إنشاء العميل "${query}"` : `Created customer "${query}"`);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Quick create failed');
    }
  };

  const handleCreateInvoice = async (postImmediately: boolean): Promise<void> => {
    if (!contactId) {
      notify.warning(isAr ? 'اختر العميل أولاً' : 'Please select a customer');
      return;
    }
    const validLines = rows.filter((r) => r.description.trim() !== '');
    if (validLines.length === 0) {
      notify.warning(isAr ? 'أضف بنداً واحداً على الأقل' : 'Add at least one line item');
      return;
    }

    setSaving(true);
    try {
      const res = await tenantApi.createInvoice({
        contact_id: contactId,
        invoice_type: invoiceType,
        issue_date: issueDate,
        due_date: dueDate || undefined,
        notes_ar: notesAr.trim() || undefined,
        post_immediately: postImmediately,
        lines: validLines.map((r) => ({
          description: r.description.trim(),
          quantity: r.quantity || '1',
          unit_price: r.unitPrice || '0',
          discount_type: r.discountType,
          discount_value: r.discountValue || '0',
          tax_rate: taxRateFromCode(r.taxCode),
        })),
      });
      notify.success(
        postImmediately
          ? isAr
            ? `تم ترحيل الفاتورة الضريبية (${res.invoice.invoice_number}) وتوليد رمز ZATCA QR`
            : `Posted tax invoice ${res.invoice.invoice_number}`
          : isAr
            ? 'تم حفظ مسودة الفاتورة'
            : 'Invoice draft saved'
      );
      setDialogOpen(false);
      setRows([createEmptyLineItem('VAT_15')]);
      setNotesAr('');
      await loadAll();
      setActiveInvoice(res.invoice);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to create invoice');
    } finally {
      setSaving(false);
    }
  };

  const openInvoiceDetail = async (inv: InvoiceDto): Promise<void> => {
    try {
      const res = await tenantApi.getInvoice(inv.id);
      setActiveInvoice(res.invoice);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load invoice details');
    }
  };

  const handlePostActive = async (): Promise<void> => {
    if (!activeInvoice) return;
    setPosting(true);
    try {
      const res = await tenantApi.postInvoice(activeInvoice.id);
      setActiveInvoice(res.invoice);
      notify.success(
        isAr
          ? `تم ترحيل الفاتورة (${res.invoice.invoice_number}) — ZATCA ICV #${res.invoice.zatca_icv}`
          : `Posted ${res.invoice.invoice_number} (ICV #${res.invoice.zatca_icv})`
      );
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Post failed');
    } finally {
      setPosting(false);
    }
  };

  const handleCollectPayment = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!activeInvoice) return;
    setSaving(true);
    try {
      await tenantApi.recordPayment({
        direction: 'inbound',
        invoice_id: activeInvoice.id,
        treasury_account_id: payTreasuryId,
        payment_method: payMethod,
        payment_date: payDate,
        amount: payAmount,
        reference: payRef.trim() || undefined,
      });
      notify.success(isAr ? 'تم تسجيل دفعة التحصيل وترحيل القيد آلياً' : 'Payment collected & posted');
      setPayDialogOpen(false);
      const refreshed = await tenantApi.getInvoice(activeInvoice.id);
      setActiveInvoice(refreshed.invoice);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setSaving(false);
    }
  };

  const handleIssueCreditNote = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!activeInvoice) return;
    setSaving(true);
    try {
      const res = await tenantApi.issueCreditNote(activeInvoice.id, {
        reason: cnReason.trim(),
        post_immediately: canPost,
      });
      notify.success(
        isAr
          ? `تم إصدار الإشعار الدائن (${res.credit_note.invoice_number})`
          : `Credit note ${res.credit_note.invoice_number} issued`
      );
      setCnDialogOpen(false);
      setCnReason('');
      setActiveInvoice(res.credit_note);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Credit note failed');
    } finally {
      setSaving(false);
    }
  };

  const filtered = React.useMemo(
    () => (filterDocType === 'all' ? invoices : invoices.filter((i) => i.document_type === filterDocType)),
    [invoices, filterDocType]
  );

  const columns: DataTableColumn<InvoiceDto>[] = [
    {
      key: 'number',
      header: isAr ? 'رقم المستند' : 'Document #',
      accessor: (r) => r.invoice_number,
      cell: (r) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-xs font-semibold text-ink-primary">{r.invoice_number}</span>
          {r.document_type === 'credit_note' && (
            <Badge variant="warning">{isAr ? 'إشعار دائن' : 'CN'}</Badge>
          )}
          <Badge variant="default" className="uppercase text-[10px]">
            {r.invoice_type}
          </Badge>
        </div>
      ),
    },
    {
      key: 'contact',
      header: isAr ? 'العميل' : 'Customer',
      accessor: (r) => r.contact?.name_ar ?? '',
      cell: (r) => (r.contact ? (isAr ? r.contact.name_ar : r.contact.name_en) : '—'),
    },
    {
      key: 'date',
      header: isAr ? 'التاريخ' : 'Date',
      cell: (r) => <span className="text-xs tabular-nums">{r.issue_date}</span>,
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (r) => (
        <Badge
          variant={
            r.status === 'paid'
              ? 'success'
              : r.status === 'posted' || r.status === 'partially_paid'
                ? 'info'
                : r.status === 'credited'
                  ? 'warning'
                  : 'default'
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
      key: 'balance_due',
      header: isAr ? 'المتبقي' : 'Balance Due',
      numeric: true,
      cell: (r) => <FinancialAmount amount={r.balance_due} currency={asGccCurrency(r.currency)} locale={locale} />,
    },
    {
      key: 'actions',
      header: isAr ? 'عرض' : 'Inspect',
      numeric: true,
      cell: (r) => (
        <Button size="sm" variant="outline" data-testid={`inspect-invoice-${r.id}`} onClick={() => void openInvoiceDetail(r)}>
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
        title={isAr ? 'الفواتير الضريبية والإشعارات الدائنة (ZATCA)' : 'Tax Invoices & Credit Notes (ZATCA)'}
        subtitle={
          isAr
            ? 'إصدار فواتير B2B قياسية وB2C مبسطة برمز ZATCA TLV QR وتسلسل ICV وربط PIH وترحيل محاسبي تلقائي.'
            : 'Issue B2B standard & B2C simplified invoices with ZATCA TLV QR, ICV/PIH chaining, and automated double-entry posting.'
        }
        actions={
          canManage ? (
            <Button size="sm" data-testid="new-invoice-btn" onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'فاتورة ضريبية جديدة' : 'New Tax Invoice'}</span>
            </Button>
          ) : undefined
        }
      />

      <SectionCard
        title={isAr ? 'سجل الفواتير والإشعارات' : 'Invoices & Credit Notes'}
        headerAction={
          <div className="flex items-center gap-1.5">
            {(['all', 'invoice', 'credit_note'] as const).map((k) => (
              <Button
                key={k}
                size="sm"
                variant={filterDocType === k ? 'primary' : 'outline'}
                onClick={() => setFilterDocType(k)}
              >
                {k === 'all'
                  ? isAr ? 'الكل' : 'All'
                  : k === 'invoice'
                    ? isAr ? 'الفواتير' : 'Invoices'
                    : isAr ? 'الإشعارات الدائنة' : 'Credit Notes'}
              </Button>
            ))}
          </div>
        }
      >
        {filtered.length === 0 && !loading ? (
          <EmptyState
            icon={<ReceiptText className="h-8 w-8" />}
            title={isAr ? 'لا توجد فواتير ضريبية بعد' : 'No tax invoices yet'}
            description={isAr ? 'أنشئ أول فاتورة ضريبية متوافقة مع ZATCA.' : 'Create your first ZATCA-compliant invoice.'}
          />
        ) : (
          <DataTable data={filtered} columns={columns} getRowKey={(r) => r.id} loading={loading} />
        )}
      </SectionCard>

      {/* Create Invoice Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إنشاء فاتورة ضريبية جديدة' : 'New ZATCA Tax Invoice'}</DialogTitle>
            <DialogDescription>
              {isAr
                ? 'حساب فوري لضريبة القيمة المضافة بدقة 4 خانات عشرية دون أي أخطاء تقريب.'
                : 'Exact 4-decimal GCC VAT calculations powered by decimal.js.'}
            </DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'نوع الفاتورة (ZATCA)' : 'Invoice Type'}</Label>
                  <select
                    aria-label={isAr ? 'نوع الفاتورة' : 'Invoice Type'}
                    value={invoiceType}
                    onChange={(e) => setInvoiceType(e.target.value as 'b2b' | 'b2c')}
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    <option value="b2b">{isAr ? 'B2B — فاتورة ضريبية قياسية' : 'B2B — Standard Tax Invoice'}</option>
                    <option value="b2c">{isAr ? 'B2C — فاتورة ضريبية مبسطة' : 'B2C — Simplified Tax Invoice'}</option>
                  </select>
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label>{isAr ? 'العميل *' : 'Customer *'}</Label>
                  <SmartSelect
                    options={customerOptions}
                    value={contactId}
                    onChange={(val) => setContactId(val)}
                    onQuickCreate={handleQuickCreateCustomer}
                    placeholder={isAr ? 'اختر أو أنشئ عميلاً...' : 'Select or create customer...'}
                    aria-label={isAr ? 'اختيار العميل' : 'Select customer'}
                    quickCreateLabel={(q) => (isAr ? `+ إنشاء عميل "${q}"` : `+ Quick Create "${q}"`)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'تاريخ الإصدار *' : 'Issue Date *'}</Label>
                  <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required dir="ltr" />
                </div>
              </div>

              {items.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-brand border border-edge-subtle bg-surface-muted/40 p-2.5 text-xs">
                  <span className="font-medium text-ink-secondary">{isAr ? 'إضافة صنف:' : 'Quick add item:'}</span>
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

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'تاريخ الاستحقاق' : 'Due Date'}</Label>
                  <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'ملاحظات الفاتورة' : 'Invoice Notes'}</Label>
                  <Input value={notesAr} onChange={(e) => setNotesAr(e.target.value)} />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                loading={saving}
                data-testid="save-invoice-draft-btn"
                onClick={() => void handleCreateInvoice(false)}
              >
                {isAr ? 'حفظ كمسودة' : 'Save Draft'}
              </Button>
              {canPost && (
                <Button
                  type="button"
                  loading={saving}
                  data-testid="save-post-invoice-btn"
                  onClick={() => void handleCreateInvoice(true)}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{isAr ? 'حفظ وترحيل ZATCA' : 'Save & Post ZATCA'}</span>
                </Button>
              )}
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Invoice Detail Sheet */}
      <Sheet open={Boolean(activeInvoice)} onOpenChange={(o) => !o && setActiveInvoice(null)}>
        <SheetContent side="end" className="w-full sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <span className="font-mono">{activeInvoice?.invoice_number}</span>
              {activeInvoice?.document_type === 'credit_note' && (
                <Badge variant="warning">{isAr ? 'إشعار دائن' : 'Credit Note'}</Badge>
              )}
              <Badge variant="info" className="uppercase">{activeInvoice?.invoice_type}</Badge>
            </SheetTitle>
            <SheetDescription>
              {activeInvoice?.contact ? (isAr ? activeInvoice.contact.name_ar : activeInvoice.contact.name_en) : ''}
              {activeInvoice?.contact?.vat_number ? ` · VAT ${activeInvoice.contact.vat_number}` : ''}
            </SheetDescription>
          </SheetHeader>

          {activeInvoice && (
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4">
              <StatusRibbon
                steps={[
                  { id: 'draft', label: isAr ? 'مسودة' : 'Draft' },
                  { id: 'posted', label: isAr ? 'مرحّلة' : 'Posted' },
                  { id: 'partially_paid', label: isAr ? 'مدفوعة جزئياً' : 'Partial' },
                  { id: 'paid', label: isAr ? 'مدفوعة' : 'Paid' },
                ]}
                currentStepId={activeInvoice.status === 'credited' ? 'posted' : activeInvoice.status}
              />

              <SmartStatButtons
                items={[
                  {
                    id: 'journal',
                    label: isAr ? 'القيد المحاسبي' : 'Journal Entry',
                    value: activeInvoice.journal_entry?.entry_number ?? '—',
                    icon: <BookOpen className="h-4 w-4" />,
                  },
                  {
                    id: 'payments',
                    label: isAr ? 'الدفعات' : 'Payments',
                    value: activeInvoice.payments?.length ?? 0,
                    icon: <CreditCard className="h-4 w-4" />,
                  },
                  {
                    id: 'credits',
                    label: isAr ? 'إشعارات دائنة' : 'Credit Notes',
                    value: activeInvoice.credit_notes?.length ?? 0,
                    icon: <FileMinus2 className="h-4 w-4" />,
                  },
                  {
                    id: 'chatter',
                    label: isAr ? 'الملاحظات' : 'Notes',
                    value: activeInvoice.chatter_count ?? 0,
                    icon: <MessageSquare className="h-4 w-4" />,
                  },
                ]}
              />

              {/* Primary Lifecycle Actions */}
              <div className="flex flex-wrap items-center gap-2">
                {activeInvoice.status === 'draft' && canPost && (
                  <Button size="sm" loading={posting} data-testid="post-active-invoice-btn" onClick={() => void handlePostActive()}>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{isAr ? 'ترحيل الفاتورة وتوليد ZATCA QR' : 'Post & Generate ZATCA QR'}</span>
                  </Button>
                )}

                {canPay &&
                  activeInvoice.document_type === 'invoice' &&
                  (activeInvoice.status === 'posted' || activeInvoice.status === 'partially_paid') && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setPayAmount(activeInvoice.balance_due);
                        setPayDialogOpen(true);
                      }}
                    >
                      <CreditCard className="h-4 w-4" />
                      <span>{isAr ? 'تسجيل دفعة تحصيل' : 'Collect Payment'}</span>
                    </Button>
                  )}

                {canManage &&
                  activeInvoice.document_type === 'invoice' &&
                  activeInvoice.status !== 'draft' &&
                  activeInvoice.status !== 'credited' && (
                    <Button size="sm" variant="outline" onClick={() => setCnDialogOpen(true)}>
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
                      .downloadInvoicePdf(activeInvoice.id, activeInvoice.invoice_number)
                      .then(() =>
                        notify.success(isAr ? 'تم تنزيل الفاتورة بصيغة PDF بنجاح' : 'Invoice PDF downloaded')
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

              {/* ZATCA Phase 1 & 2 Visual QR + Decoded TLV Card */}
              {activeInvoice.zatca_qr_tlv && (
                <div
                  data-testid="zatca-qr-card"
                  className="grid grid-cols-1 gap-4 rounded-brand border border-brand-primary/30 bg-brand-primary-soft/20 p-4 sm:grid-cols-12"
                >
                  <div className="sm:col-span-4 flex flex-col items-center justify-center gap-2 rounded-brand bg-white p-3 border border-edge-subtle">
                    {qrSvg ? (
                      <div
                        data-testid="zatca-qr-svg"
                        className="h-36 w-36 [&>svg]:h-full [&>svg]:w-full"
                        dangerouslySetInnerHTML={{ __html: qrSvg }}
                      />
                    ) : (
                      <QrCode className="h-24 w-24 text-ink-primary" />
                    )}
                    <span className="font-mono text-[10px] text-neutral-600">ZATCA TLV QR</span>
                  </div>
                  <div className="sm:col-span-8 space-y-1.5 text-xs text-start">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-brand-primary">
                        {isAr ? 'بيانات الامتثال الإلكتروني (ZATCA Phase 1 & 2)' : 'ZATCA E-Invoicing Compliance'}
                      </span>
                      <Badge variant="success" className="tabular-nums">
                        ICV #{activeInvoice.zatca_icv}
                      </Badge>
                    </div>
                    {decodedZatca && (
                      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1">
                        <div>
                          <dt className="text-ink-muted">{isAr ? 'Tag 1 (البائع)' : 'Tag 1 (Seller)'}</dt>
                          <dd className="font-medium text-ink-primary" data-testid="zatca-tag-seller">{decodedZatca.sellerName}</dd>
                        </div>
                        <div>
                          <dt className="text-ink-muted">{isAr ? 'Tag 2 (الرقم الضريبي)' : 'Tag 2 (VAT #)'}</dt>
                          <dd className="font-mono text-ink-primary" data-testid="zatca-tag-vat">{decodedZatca.vatNumber}</dd>
                        </div>
                        <div>
                          <dt className="text-ink-muted">{isAr ? 'Tag 3 (الوقت ISO)' : 'Tag 3 (Timestamp)'}</dt>
                          <dd className="font-mono text-[11px] text-ink-primary">{decodedZatca.timestampIso}</dd>
                        </div>
                        <div>
                          <dt className="text-ink-muted">{isAr ? 'Tag 4 / 5 (الإجمالي / الضريبة)' : 'Tag 4 / 5 (Total / VAT)'}</dt>
                          <dd className="font-mono font-semibold text-ink-primary tabular-nums" data-testid="zatca-tag-totals">
                            {decodedZatca.totalWithVat} / {decodedZatca.vatTotal}
                          </dd>
                        </div>
                      </dl>
                    )}
                    <p className="truncate font-mono text-[10px] text-ink-muted pt-1" dir="ltr">
                      UUID: {activeInvoice.zatca_uuid}
                    </p>
                  </div>
                </div>
              )}

              {/* Totals Summary */}
              <div className="rounded-brand border border-edge-subtle bg-surface-card p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-ink-secondary">{isAr ? 'الخاضع للضريبة' : 'Taxable'}</span>
                  <FinancialAmount amount={activeInvoice.taxable_amount} currency={asGccCurrency(activeInvoice.currency)} locale={locale} />
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">{isAr ? 'ضريبة القيمة المضافة' : 'VAT'}</span>
                  <FinancialAmount amount={activeInvoice.tax_total} currency={asGccCurrency(activeInvoice.currency)} locale={locale} />
                </div>
                <div className="flex justify-between border-t border-edge-subtle pt-2 font-bold">
                  <span>{isAr ? 'الإجمالي النهائي' : 'Grand Total'}</span>
                  <FinancialAmount amount={activeInvoice.total} currency={asGccCurrency(activeInvoice.currency)} locale={locale} className="text-brand-primary font-bold" />
                </div>
                <div className="flex justify-between text-xs text-ink-secondary">
                  <span>{isAr ? 'المدفوع / المتبقي' : 'Paid / Balance Due'}</span>
                  <span className="tabular-nums">
                    <FinancialAmount amount={activeInvoice.paid_amount} currency={asGccCurrency(activeInvoice.currency)} locale={locale} showSymbol={false} />
                    {' / '}
                    <FinancialAmount amount={activeInvoice.balance_due} currency={asGccCurrency(activeInvoice.currency)} locale={locale} />
                  </span>
                </div>
              </div>

              {/* Lines */}
              {activeInvoice.lines && activeInvoice.lines.length > 0 && (
                <div className="overflow-x-auto rounded-brand border border-edge-subtle">
                  <table className="w-full text-xs">
                    <thead className="border-b border-edge-subtle bg-surface-muted text-ink-secondary">
                      <tr>
                        <th className="px-2.5 py-2 text-start">{isAr ? 'الوصف' : 'Description'}</th>
                        <th className="px-2.5 py-2 text-end">{isAr ? 'الكمية' : 'Qty'}</th>
                        <th className="px-2.5 py-2 text-end">{isAr ? 'السعر' : 'Price'}</th>
                        <th className="px-2.5 py-2 text-end">{isAr ? 'الضريبة' : 'VAT'}</th>
                        <th className="px-2.5 py-2 text-end">{isAr ? 'الإجمالي' : 'Total'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-edge-subtle">
                      {activeInvoice.lines.map((line) => (
                        <tr key={line.id}>
                          <td className="px-2.5 py-2 text-start font-medium">{line.description}</td>
                          <td className="px-2.5 py-2 text-end tabular-nums">{Number(line.quantity).toFixed(2)}</td>
                          <td className="px-2.5 py-2 text-end"><FinancialAmount amount={line.unit_price} currency={asGccCurrency(activeInvoice.currency)} locale={locale} showSymbol={false} /></td>
                          <td className="px-2.5 py-2 text-end"><FinancialAmount amount={line.tax_amount} currency={asGccCurrency(activeInvoice.currency)} locale={locale} showSymbol={false} /></td>
                          <td className="px-2.5 py-2 text-end font-semibold"><FinancialAmount amount={line.total} currency={asGccCurrency(activeInvoice.currency)} locale={locale} showSymbol={false} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <DocumentChatter
                entityType="invoice"
                entityId={activeInvoice.id}
                isReadOnly={isReadOnly}
                canUploadFiles={hasPermission('files.upload')}
              />
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Collect Payment Dialog */}
      <Dialog open={payDialogOpen} onOpenChange={setPayDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{isAr ? 'تسجيل دفعة تحصيل للفاتورة' : 'Collect Invoice Payment'}</DialogTitle>
            <DialogDescription>{activeInvoice?.invoice_number}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCollectPayment} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 py-4">
              <div className="space-y-1.5">
                <Label>{isAr ? 'الخزينة / البنك *' : 'Treasury Account *'}</Label>
                <select
                  value={payTreasuryId}
                  onChange={(e) => setPayTreasuryId(e.target.value)}
                  required
                  className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                >
                  {treasuries.map((t) => (
                    <option key={t.id} value={t.id}>
                      {isAr ? t.name_ar : t.name_en}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'طريقة الدفع' : 'Method'}</Label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentDto['payment_method'])}
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    <option value="bank_transfer">{isAr ? 'تحويل بنكي' : 'Bank Transfer'}</option>
                    <option value="cash">{isAr ? 'نقدي' : 'Cash'}</option>
                    <option value="mada">{isAr ? 'مدى' : 'Mada'}</option>
                    <option value="card">{isAr ? 'بطاقة ائتمان' : 'Card'}</option>
                    <option value="cheque">{isAr ? 'شيك' : 'Cheque'}</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'التاريخ *' : 'Date *'}</Label>
                  <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} required dir="ltr" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>{isAr ? 'المبلغ المحصّل *' : 'Amount *'}</Label>
                <Input type="number" step="0.01" min="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required dir="ltr" />
              </div>
              <div className="space-y-1.5">
                <Label>{isAr ? 'المرجع البنكي (اختياري)' : 'Reference'}</Label>
                <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPayDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>
                {isAr ? 'تأكيد التحصيل' : 'Record Receipt'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Credit Note Dialog */}
      <Dialog open={cnDialogOpen} onOpenChange={setCnDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إصدار إشعار دائن (Credit Note)' : 'Issue Credit Note'}</DialogTitle>
            <DialogDescription>
              {isAr
                ? 'سيتم عكس الفاتورة ضريبياً ومحاسبياً ومخزنياً وفق معيار ZATCA دون حذف الفاتورة الأصلية.'
                : 'Reverses revenue, VAT, and stock immutably per ZATCA compliance.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleIssueCreditNote} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 py-4">
              <div className="space-y-1.5">
                <Label>{isAr ? 'سبب الإشعار الدائن (إلزامي لـ ZATCA) *' : 'Credit Note Reason *'}</Label>
                <Input value={cnReason} onChange={(e) => setCnReason(e.target.value)} required placeholder={isAr ? 'مرتجع مبيعات / تعديل سعر' : 'Sales return / price adjustment'} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCnDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>
                <FileText className="h-4 w-4" />
                <span>{isAr ? 'إصدار الإشعار الدائن' : 'Issue Credit Note'}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
