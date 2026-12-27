import * as React from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Download,
  Eye,
  FileMinus2,
  FileText,
  MessageSquare,
  Plus,
  QrCode,
  ReceiptText,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  decodeZatcaTlvQr,
  formatHumanDate,
  formatHumanDateTime,
  GCC_TAX_PRESETS,
  getInvoiceStatusLabel,
  getInvoiceTypeLabel,
  getPaymentMethodLabel,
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
  type CostCenterDto,
  type InvoiceDto,
  type ItemDto,
  type PaginationMeta,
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
  const appLocale = normalizeAppLocale(direction);
  const locale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap, activeBranchFilter, hasPermission, hasFeature, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);

  const canManage = hasPermission('operations.invoices.manage') && !isReadOnly;
  const canPost = hasPermission('operations.invoices.post') && !isReadOnly;
  const canPay = hasPermission('operations.payments.manage') && !isReadOnly;

  const [invoices, setInvoices] = React.useState<InvoiceDto[]>([]);
  const [meta, setMeta] = React.useState<PaginationMeta | null>(null);
  const [page, setPage] = React.useState(1);
  const [perPage, setPerPage] = React.useState(15);
  const [contacts, setContacts] = React.useState<ContactDto[]>([]);
  const [items, setItems] = React.useState<ItemDto[]>([]);
  const [treasuries, setTreasuries] = React.useState<TreasuryAccountDto[]>([]);
  const [costCenters, setCostCenters] = React.useState<CostCenterDto[]>([]);
  const [filterDocType, setFilterDocType] = React.useState<'all' | 'invoice' | 'credit_note'>('all');
  const [loading, setLoading] = React.useState(true);

  // Create Invoice Dialog
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [invoiceType, setInvoiceType] = React.useState<'b2b' | 'b2c'>('b2b');
  const [contactId, setContactId] = React.useState<string | null>(null);
  const [costCenterId, setCostCenterId] = React.useState('');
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
        tenantApi.listInvoices({
          document_type: filterDocType === 'all' ? undefined : filterDocType,
          branch_id: activeBranchFilter,
          page,
          per_page: perPage,
        }),
        tenantApi.listContacts({ type: 'customer' }),
        tenantApi.listItems(),
      ]);
      setInvoices(invRes.invoices);
      setMeta(invRes.meta ?? null);
      setContacts(contRes.contacts);
      setItems(itemRes.items);
      setLoading(false);

      if (hasPermission('accounting.view') && hasFeature('accounting_suite')) {
        void Promise.all([
          tenantApi.listTreasuries().catch(() => ({ treasuries: [] })),
          tenantApi.listCostCenters({ is_active: true }).catch(() => ({ cost_centers: [] })),
        ]).then(([trRes, ccRes]) => {
          setTreasuries(trRes.treasuries);
          setCostCenters(ccRes.cost_centers);
          if (trRes.treasuries[0]) {
            setPayTreasuryId((prev) => prev || trRes.treasuries[0]!.id);
          }
        });
      }
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل الفواتير' : 'Failed to load invoices');
      setLoading(false);
    }
  }, [activeBranchFilter, filterDocType, page, perPage, hasFeature, hasPermission, isAr]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Render scannable Tax Verification QR SVG whenever activeInvoice changes
  React.useEffect(() => {
    let cancelled = false;
    if (!activeInvoice?.zatca_qr_tlv) {
      setQrSvg('');
      return;
    }

    QRCode.toString(activeInvoice.zatca_qr_tlv, { type: 'svg', margin: 1, width: 128 })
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
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر الإنشاء السريع' : 'Quick create failed');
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
        ...(activeBranchFilter ? { branch_id: activeBranchFilter } : {}),
        contact_id: contactId,
        ...(costCenterId ? { cost_center_id: costCenterId } : {}),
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
            ? `تم اعتماد وترحيل الفاتورة الضريبية (${res.invoice.invoice_number}) وتوليد رمز الاستجابة الضريبي`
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
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إنشاء الفاتورة' : 'Failed to create invoice');
    } finally {
      setSaving(false);
    }
  };

  const openInvoiceDetail = async (inv: InvoiceDto): Promise<void> => {
    try {
      const res = await tenantApi.getInvoice(inv.id);
      setActiveInvoice(res.invoice);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل تفاصيل الفاتورة' : 'Failed to load invoice details');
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
          ? `تم اعتماد وترحيل الفاتورة (${res.invoice.invoice_number}) — التسلسل الضريبي #${res.invoice.zatca_icv}`
          : `Posted ${res.invoice.invoice_number} (Sequence #${res.invoice.zatca_icv})`
      );
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر ترحيل الفاتورة' : 'Post failed');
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
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تسجيل الدفعة' : 'Payment failed');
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
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إصدار الإشعار الدائن' : 'Credit note failed');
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
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs font-bold text-ink-primary">{r.invoice_number}</span>
          {r.document_type === 'credit_note' && (
            <Badge variant="warning">{tBusiness('creditNote', appLocale)}</Badge>
          )}
          <Badge variant="brand">{getInvoiceTypeLabel(r.invoice_type, appLocale)}</Badge>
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
            r.status === 'paid'
              ? 'success'
              : r.status === 'posted' || r.status === 'partially_paid'
                ? 'info'
                : r.status === 'credited'
                  ? 'warning'
                  : 'default'
          }
        >
          {getInvoiceStatusLabel(r.status, appLocale)}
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
        <Button
          size="sm"
          variant="outline"
          data-testid={`inspect-invoice-${r.id}`}
          onClick={(e) => {
            e.stopPropagation();
            void openInvoiceDetail(r);
          }}
        >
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

  const activePaidPct = React.useMemo(() => {
    if (!activeInvoice) return 0;
    const total = Number(activeInvoice.total || 0);
    const paid = Number(activeInvoice.paid_amount || 0);
    if (total <= 0) return 0;
    return Math.min(100, Math.max(0, Math.round((paid / total) * 100)));
  }, [activeInvoice]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={isAr ? 'الفواتير الضريبية والإشعارات الدائنة' : 'Tax Invoices & Credit Notes'}
        subtitle={
          isAr
            ? 'إصدار فواتير المنشآت والفواتير المبسطة المتوافقة مع الفوترة الإلكترونية المعتمدة مع الترحيل المحاسبي التلقائي.'
            : 'Issue certified business & simplified tax invoices with automated double-entry ledger posting.'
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
                  ? isAr
                    ? 'الكل'
                    : 'All'
                  : k === 'invoice'
                    ? isAr
                      ? 'الفواتير'
                      : 'Invoices'
                    : isAr
                      ? 'الإشعارات الدائنة'
                      : 'Credit Notes'}
              </Button>
            ))}
          </div>
        }
      >
        {filtered.length === 0 && !loading ? (
          <EmptyState
            icon={<ReceiptText className="h-8 w-8" />}
            title={isAr ? 'لا توجد فواتير ضريبية بعد' : 'No tax invoices yet'}
            description={
              isAr
                ? 'أنشئ أول فاتورة ضريبية متوافقة مع الفوترة الإلكترونية المعتمدة.'
                : 'Create your first certified tax invoice.'
            }
          />
        ) : (
          <DataTable
            data={filtered}
            columns={columns}
            getRowKey={(r) => r.id}
            loading={loading}
            searchPlaceholder={isAr ? 'ابحث برقم الفاتورة أو اسم العميل...' : 'Search by invoice # or customer...'}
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
            onRowClick={(r) => void openInvoiceDetail(r)}
          />
        )}
      </SectionCard>

      {/* Create Invoice Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent size="xl" className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إنشاء فاتورة ضريبية جديدة' : 'New Certified Tax Invoice'}</DialogTitle>
            <DialogDescription>
              {isAr
                ? 'حساب فوري ودقيق لضريبة القيمة المضافة والإجماليات دون أي أخطاء تقريب.'
                : 'Exact 4-decimal tax and line totals calculation.'}
            </DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'نوع الفاتورة' : 'Invoice Type'}</Label>
                  <select
                    aria-label={isAr ? 'نوع الفاتورة' : 'Invoice Type'}
                    value={invoiceType}
                    onChange={(e) => setInvoiceType(e.target.value as 'b2b' | 'b2c')}
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    <option value="b2b">
                      {isAr ? 'فاتورة منشآت — ضريبية قياسية' : 'Business Invoice — Standard Tax'}
                    </option>
                    <option value="b2c">
                      {isAr ? 'فاتورة مبسطة — للأفراد والمبيعات المباشرة' : 'Simplified Invoice — Consumer'}
                    </option>
                  </select>
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label required>{isAr ? 'العميل' : 'Customer'}</Label>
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
                  <Label required>{isAr ? 'تاريخ الإصدار' : 'Issue Date'}</Label>
                  <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required dir="ltr" />
                </div>
              </div>

              {items.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-edge-subtle bg-surface-muted/40 p-2.5 text-xs">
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

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'تاريخ الاستحقاق' : 'Due Date'}</Label>
                  <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'مركز التكلفة (اختياري)' : 'Cost Center (Optional)'}</Label>
                  <select
                    value={costCenterId}
                    onChange={(e) => setCostCenterId(e.target.value)}
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    <option value="">{isAr ? 'بدون مركز تكلفة' : 'None'}</option>
                    {costCenters.map((cc) => (
                      <option key={cc.id} value={cc.id}>
                        {cc.code} — {isAr ? cc.name_ar : cc.name_en}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'ملاحظات الفاتورة' : 'Invoice Notes'}</Label>
                  <Input value={notesAr} onChange={(e) => setNotesAr(e.target.value)} />
                </div>
              </div>
            </DialogBody>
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
                  <span>{isAr ? 'حفظ واعتماد الفاتورة' : 'Save & Post Invoice'}</span>
                </Button>
              )}
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Flagship 2XL Spacious Invoice Preview Sheet */}
      <Sheet open={Boolean(activeInvoice)} onOpenChange={(o) => !o && setActiveInvoice(null)}>
        <SheetContent side="end" size="2xl">
          <SheetHeader>
            <SheetTitle className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-lg">{activeInvoice?.invoice_number}</span>
              {activeInvoice?.document_type === 'credit_note' && (
                <Badge variant="warning">{tBusiness('creditNote', appLocale)}</Badge>
              )}
              {activeInvoice && (
                <>
                  <Badge variant="brand">
                    {getInvoiceTypeLabel(activeInvoice.invoice_type, appLocale)}
                  </Badge>
                  <Badge
                    dot
                    variant={
                      activeInvoice.status === 'paid'
                        ? 'success'
                        : activeInvoice.status === 'credited'
                          ? 'warning'
                          : activeInvoice.status === 'draft'
                            ? 'default'
                            : 'info'
                    }
                  >
                    {getInvoiceStatusLabel(activeInvoice.status, appLocale)}
                  </Badge>
                </>
              )}
            </SheetTitle>
            <SheetDescription>
              {activeInvoice?.contact ? (isAr ? activeInvoice.contact.name_ar : activeInvoice.contact.name_en) : ''}
              {activeInvoice?.contact?.vat_number
                ? ` · ${tBusiness('vatNumber', appLocale)}: ${activeInvoice.contact.vat_number}`
                : ''}
            </SheetDescription>
          </SheetHeader>

          {activeInvoice && (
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
                          {activeInvoice.contact
                            ? isAr
                              ? activeInvoice.contact.name_ar
                              : activeInvoice.contact.name_en
                            : '—'}
                        </p>
                        {activeInvoice.contact?.vat_number && (
                          <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                            {tBusiness('vatNumber', appLocale)}:{' '}
                            <span className="font-mono font-medium">{activeInvoice.contact.vat_number}</span>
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
                          {formatHumanDate(activeInvoice.issue_date, appLocale)}
                        </p>
                      </div>
                      {activeInvoice.due_date && (
                        <div className="rounded-xl border border-edge-subtle bg-surface-muted/35 px-3.5 py-2">
                          <span className="text-ink-muted">{isAr ? 'تاريخ الاستحقاق' : 'Due Date'}</span>
                          <p className="mt-0.5 font-semibold text-ink-primary tabular-nums">
                            {formatHumanDate(activeInvoice.due_date, appLocale)}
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
                    currentStepId={activeInvoice.status === 'credited' ? 'posted' : activeInvoice.status}
                  />
                }
                actions={
                  <>
                    {activeInvoice.status === 'draft' && canPost && (
                      <Button
                        size="sm"
                        loading={posting}
                        data-testid="post-active-invoice-btn"
                        onClick={() => void handlePostActive()}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{isAr ? 'اعتماد وترحيل الفاتورة' : 'Post & Certify Invoice'}</span>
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
                        value: activeInvoice.journal_entry?.entry_number ?? '—',
                        icon: <BookOpen className="h-4 w-4" />,
                      },
                      {
                        id: 'payments',
                        label: isAr ? 'الدفعات المسجّلة' : 'Payments',
                        value: activeInvoice.payments?.length ?? 0,
                        icon: <CreditCard className="h-4 w-4" />,
                      },
                      {
                        id: 'credits',
                        label: isAr ? 'الإشعارات الدائنة' : 'Credit Notes',
                        value: activeInvoice.credit_notes?.length ?? 0,
                        icon: <FileMinus2 className="h-4 w-4" />,
                      },
                      {
                        id: 'chatter',
                        label: isAr ? 'سجل المتابعة' : 'Follow-up Notes',
                        value: activeInvoice.chatter_count ?? 0,
                        icon: <MessageSquare className="h-4 w-4" />,
                      },
                    ]}
                  />
                }
                complianceSection={
                  activeInvoice.zatca_qr_tlv ? (
                    <section
                      data-testid="zatca-qr-card"
                      className="rounded-xl border border-emerald-500/25 bg-gradient-to-br from-emerald-50/60 via-surface-card to-brand-primary-soft/20 dark:from-emerald-950/25 dark:via-surface-card p-5 shadow-[var(--shadow-card)]"
                    >
                      <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-12">
                        {/* Crisp Scannable QR Container */}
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

                        {/* Clean Business Compliance Details */}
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
                            {activeInvoice.zatca_icv !== null && activeInvoice.zatca_icv !== undefined && (
                              <Badge variant="success" className="tabular-nums">
                                {tBusiness('taxSequence', appLocale)} #{activeInvoice.zatca_icv}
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

                          {/* Optional Collapsed Auditor Technical Details */}
                          {activeInvoice.zatca_uuid && (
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
                                    {activeInvoice.zatca_uuid}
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
                  activeInvoice.lines && activeInvoice.lines.length > 0 ? (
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
                            {activeInvoice.lines.map((line) => (
                              <tr key={line.id} className="hover:bg-surface-muted/30">
                                <td className="px-4 py-3 text-start font-medium text-ink-primary">{line.description}</td>
                                <td className="px-4 py-3 text-end tabular-nums">{Number(line.quantity).toFixed(2)}</td>
                                <td className="px-4 py-3 text-end">
                                  <FinancialAmount amount={line.unit_price} currency={asGccCurrency(activeInvoice.currency)} locale={locale} showSymbol={false} />
                                </td>
                                <td className="px-4 py-3 text-end text-ink-secondary">
                                  <FinancialAmount amount={line.tax_amount} currency={asGccCurrency(activeInvoice.currency)} locale={locale} showSymbol={false} />
                                </td>
                                <td className="px-4 py-3 text-end font-semibold text-ink-primary">
                                  <FinancialAmount amount={line.total} currency={asGccCurrency(activeInvoice.currency)} locale={locale} showSymbol={false} />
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
                    {/* Payment Settlement Progress Card */}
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
                            <FinancialAmount amount={activeInvoice.paid_amount} currency={asGccCurrency(activeInvoice.currency)} locale={locale} />
                          </strong>
                        </span>
                        <span>
                          {isAr ? 'المتبقي:' : 'Remaining:'}{' '}
                          <strong className="text-ink-primary">
                            <FinancialAmount amount={activeInvoice.balance_due} currency={asGccCurrency(activeInvoice.currency)} locale={locale} />
                          </strong>
                        </span>
                      </div>
                    </div>

                    {/* Financial Summary Box */}
                    <div className="lg:col-span-6 rounded-xl border border-edge-subtle bg-surface-muted/25 p-4 space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-ink-secondary">{isAr ? 'المبلغ الخاضع للضريبة' : 'Taxable Subtotal'}</span>
                        <FinancialAmount amount={activeInvoice.taxable_amount} currency={asGccCurrency(activeInvoice.currency)} locale={locale} />
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink-secondary">{tBusiness('vatLabel', appLocale)}</span>
                        <FinancialAmount amount={activeInvoice.tax_total} currency={asGccCurrency(activeInvoice.currency)} locale={locale} />
                      </div>
                      <div className="flex justify-between border-t border-edge-subtle pt-2.5 text-base font-bold">
                        <span className="text-ink-primary">{isAr ? 'الإجمالي النهائي' : 'Grand Total'}</span>
                        <FinancialAmount
                          amount={activeInvoice.total}
                          currency={asGccCurrency(activeInvoice.currency)}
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
                    entityId={activeInvoice.id}
                    isReadOnly={isReadOnly}
                    canUploadFiles={hasPermission('files.upload')}
                  />
                }
              />
            </SheetBody>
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
            <DialogBody className="space-y-3">
              <div className="space-y-1.5">
                <Label required>{isAr ? 'الخزينة / البنك' : 'Treasury Account'}</Label>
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
                    {(['bank_transfer', 'cash', 'mada', 'card', 'cheque'] as const).map((m) => (
                      <option key={m} value={m}>
                        {getPaymentMethodLabel(m, appLocale)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label required>{isAr ? 'التاريخ' : 'Date'}</Label>
                  <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} required dir="ltr" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label required>{isAr ? 'المبلغ المحصّل' : 'Amount'}</Label>
                <Input type="number" step="0.01" min="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required dir="ltr" />
              </div>
              <div className="space-y-1.5">
                <Label>{isAr ? 'المرجع البنكي (اختياري)' : 'Reference'}</Label>
                <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
              </div>
            </DialogBody>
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
            <DialogTitle>{isAr ? 'إصدار إشعار دائن' : 'Issue Credit Note'}</DialogTitle>
            <DialogDescription>
              {isAr
                ? 'سيتم عكس أثر الفاتورة ضريبياً ومحاسبياً ومخزنياً وفق الضوابط المعتمدة دون حذف الفاتورة الأصلية.'
                : 'Reverses revenue, tax, and stock immutably without deleting the original invoice.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleIssueCreditNote} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="space-y-3">
              <div className="space-y-1.5">
                <Label required>{isAr ? 'سبب الإشعار الدائن' : 'Credit Note Reason'}</Label>
                <Input
                  value={cnReason}
                  onChange={(e) => setCnReason(e.target.value)}
                  required
                  placeholder={isAr ? 'مرتجع مبيعات / تعديل سعر' : 'Sales return / price adjustment'}
                />
              </div>
            </DialogBody>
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
