import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { calculateDocumentTotals, formatHumanDate } from '@accounting/shared';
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
  DocumentPreviewCard,
  EmptyState,
  FinancialAmount,
  Grid,
  GridItem,
  Input,
  KpiCard,
  Label,
  PageHeader,
  SectionCard,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  StatusRibbon,
  Textarea,
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { DocumentChatter } from '../../components/DocumentChatter';
import { useTenantAuth } from '../../context/TenantAuthContext';
import {
  asGccCurrency,
  tenantApi,
  type CompanyPartnerDto,
  type ContactDto,
  type CostCenterDto,
  type ItemDto,
  type PaginationMeta,
  type PurchaseBillDto,
  type TenantBranch,
  type TreasuryAccountDto,
} from '../../lib/api';

interface BillLineDraft {
  uid: string;
  item_id: string;
  description: string;
  quantity: string;
  unit_cost: string;
  tax_rate: string;
  batch_number: string;
  expiry_date: string;
}

function billStatusMeta(
  status: PurchaseBillDto['status'],
  isAr: boolean
): { label: string; variant: 'default' | 'info' | 'success' | 'warning' | 'danger' } {
  switch (status) {
    case 'posted':
      return { label: isAr ? 'مرحّلة ومستلمة' : 'Posted', variant: 'info' };
    case 'partially_paid':
      return { label: isAr ? 'مسددة جزئياً' : 'Partially Paid', variant: 'warning' };
    case 'paid':
      return { label: isAr ? 'مسددة بالكامل' : 'Paid', variant: 'success' };
    case 'cancelled':
      return { label: isAr ? 'ملغاة' : 'Cancelled', variant: 'danger' };
    default:
      return { label: isAr ? 'مسودة' : 'Draft', variant: 'default' };
  }
}

export function PurchaseBillsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';
  const navigate = useNavigate();
  const { bootstrap, activeBranchFilter, lockedBranchId, hasFeature, hasPermission, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const canManage = hasPermission('purchasing.manage') && !isReadOnly;
  const canPost = hasPermission('purchasing.post') && !isReadOnly;
  const canReturn = hasPermission('purchasing.return') && !isReadOnly;
  const canPay = hasPermission('operations.payments.manage') && !isReadOnly;

  const [bills, setBills] = React.useState<PurchaseBillDto[]>([]);
  const [meta, setMeta] = React.useState<PaginationMeta | null>(null);
  const [page, setPage] = React.useState(1);
  const [perPage, setPerPage] = React.useState(15);
  const [branches, setBranches] = React.useState<TenantBranch[]>([]);
  const [suppliers, setSuppliers] = React.useState<ContactDto[]>([]);
  const [items, setItems] = React.useState<ItemDto[]>([]);
  const [treasuries, setTreasuries] = React.useState<TreasuryAccountDto[]>([]);
  const [partners, setPartners] = React.useState<CompanyPartnerDto[]>([]);
  const [costCenters, setCostCenters] = React.useState<CostCenterDto[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [statusFilter, setStatusFilter] = React.useState<string>('all');

  // Create Dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [branchId, setBranchId] = React.useState('');
  const [supplierId, setSupplierId] = React.useState('');
  const [costCenterId, setCostCenterId] = React.useState('');
  const [supplierInvNo, setSupplierInvNo] = React.useState('');
  const [billDate, setBillDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [paymentSource, setPaymentSource] = React.useState<'payable' | 'treasury' | 'partner'>('payable');
  const [treasuryId, setTreasuryId] = React.useState('');
  const [partnerId, setPartnerId] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [lines, setLines] = React.useState<BillLineDraft[]>([
    { uid: 'b1', item_id: '', description: '', quantity: '1', unit_cost: '0', tax_rate: '15', batch_number: '', expiry_date: '' },
  ]);
  const [saving, setSaving] = React.useState(false);

  // Detail Sheet
  const [selected, setSelected] = React.useState<PurchaseBillDto | null>(null);
  const [acting, setActing] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [billsRes, brRes, contRes, itmRes, trRes, partRes, ccRes] = await Promise.all([
        tenantApi.listPurchaseBills({
          status: statusFilter === 'all' ? undefined : statusFilter,
          branch_id: activeBranchFilter,
          page,
          per_page: perPage,
        }),
        tenantApi.listBranches().catch(() => ({ branches: [] })),
        tenantApi.listContacts().catch(() => ({ contacts: [] })),
        tenantApi.listItems({ type: 'product' }).catch(() => ({ items: [] })),
        hasFeature('accounting_suite')
          ? tenantApi.listTreasuries().catch(() => ({ treasuries: [] }))
          : Promise.resolve({ treasuries: [] }),
        hasFeature('accounting_suite')
          ? tenantApi.listPartners().catch(() => ({ partners: [] }))
          : Promise.resolve({ partners: [] }),
        hasFeature('accounting_suite')
          ? tenantApi.listCostCenters({ is_active: true }).catch(() => ({ cost_centers: [] }))
          : Promise.resolve({ cost_centers: [] }),
      ]);
      setBills(billsRes.bills);
      setMeta(billsRes.meta ?? null);
      setBranches(brRes.branches);
      setSuppliers(contRes.contacts.filter((c) => c.type === 'supplier' || c.type === 'both'));
      setItems(itmRes.items.filter((i) => i.item_structure !== 'variable_parent' && i.item_structure !== 'composite'));
      setTreasuries(trRes.treasuries);
      setPartners(partRes.partners);
      setCostCenters(ccRes.cost_centers);
      const defaultBr = lockedBranchId ?? activeBranchFilter ?? brRes.branches.find((b) => b.is_main)?.id ?? brRes.branches[0]?.id;
      if (defaultBr) setBranchId(defaultBr);
      if (trRes.treasuries[0]) setTreasuryId((prev) => prev || trRes.treasuries[0]!.id);
      if (partRes.partners[0]) setPartnerId((prev) => prev || partRes.partners[0]!.id);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل فواتير المشتريات' : 'Failed to load bills');
    } finally {
      setLoading(false);
    }
  }, [activeBranchFilter, hasFeature, lockedBranchId, statusFilter, page, perPage, isAr]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const counts = React.useMemo(() => {
    let draft = 0;
    let openPayable = 0;
    let paid = 0;
    let totalDue = 0;
    for (const b of bills) {
      if (b.status === 'draft') draft += 1;
      else if (b.status === 'posted' || b.status === 'partially_paid') {
        openPayable += 1;
        totalDue += Number(b.balance_due);
      } else if (b.status === 'paid') paid += 1;
    }
    return { all: bills.length, draft, openPayable, paid, totalDue: totalDue.toFixed(4) };
  }, [bills]);

  const filteredBills = React.useMemo(() => {
    if (statusFilter === 'all') return bills;
    if (statusFilter === 'open') return bills.filter((b) => b.status === 'posted' || b.status === 'partially_paid');
    return bills.filter((b) => b.status === statusFilter);
  }, [bills, statusFilter]);

  const liveTotals = React.useMemo(
    () =>
      calculateDocumentTotals(
        lines.map((l) => ({
          quantity: l.quantity || '0',
          unitPrice: l.unit_cost || '0',
          discountType: 'none' as const,
          discountValue: '0',
          taxRate: l.tax_rate || '0',
          taxInclusive: false,
        }))
      ),
    [lines]
  );

  const openDetail = async (bill: PurchaseBillDto): Promise<void> => {
    setSelected(bill);
    try {
      const res = await tenantApi.getPurchaseBill(bill.id);
      setSelected(res.bill);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر فتح الفاتورة' : 'Failed to load bill');
    }
  };

  const handleSave = async (postImmediately: boolean): Promise<void> => {
    const validLines = lines.filter((l) => l.item_id && Number(l.quantity) > 0);
    if (!supplierId || validLines.length === 0) {
      notify.warning(isAr ? 'اختر المورد وأضف بنداً واحداً على الأقل' : 'Select a supplier and at least one item');
      return;
    }
    setSaving(true);
    try {
      const res = await tenantApi.createPurchaseBill({
        branch_id: branchId || undefined,
        contact_id: supplierId,
        cost_center_id: costCenterId || null,
        supplier_invoice_number: supplierInvNo.trim() || null,
        payment_source: paymentSource,
        treasury_account_id: paymentSource === 'treasury' ? treasuryId : null,
        partner_id: paymentSource === 'partner' ? partnerId : null,
        bill_date: billDate,
        notes: notes.trim() || null,
        post_immediately: postImmediately,
        lines: validLines.map((l) => ({
          item_id: l.item_id,
          description: l.description.trim() || undefined,
          quantity: l.quantity,
          unit_cost: l.unit_cost,
          tax_rate: l.tax_rate,
          batch_number: l.batch_number.trim() || null,
          expiry_date: l.expiry_date || null,
        })),
      });
      notify.success(
        postImmediately
          ? isAr
            ? `تم ترحيل فاتورة المشتريات (${res.bill.bill_number}) واستلام المخزون بنجاح`
            : `Bill ${res.bill.bill_number} posted & stock received`
          : isAr
            ? 'تم حفظ مسودة فاتورة المشتريات'
            : 'Purchase bill draft saved'
      );
      setCreateOpen(false);
      setSupplierInvNo('');
      setNotes('');
      setLines([{ uid: 'b1', item_id: '', description: '', quantity: '1', unit_cost: '0', tax_rate: '15', batch_number: '', expiry_date: '' }]);
      await loadAll();
      setSelected(res.bill);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ فاتورة المشتريات' : 'Failed to save bill');
    } finally {
      setSaving(false);
    }
  };

  const handlePostSelected = async (): Promise<void> => {
    if (!selected) return;
    setActing(true);
    try {
      const res = await tenantApi.postPurchaseBill(selected.id);
      setSelected(res.bill);
      notify.success(isAr ? 'تم ترحيل الفاتورة واستلام المخزون وتحديث متوسط التكلفة' : 'Bill posted and stock received');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر الترحيل' : 'Posting failed');
    } finally {
      setActing(false);
    }
  };

  const columns: DataTableColumn<PurchaseBillDto>[] = [
    {
      key: 'bill_number',
      header: isAr ? 'رقم الفاتورة' : 'Bill #',
      accessor: (r) => `${r.bill_number} ${r.supplier_invoice_number ?? ''}`,
      cell: (r) => (
        <button
          type="button"
          onClick={() => void openDetail(r)}
          className="text-start cursor-pointer"
        >
          <p className="font-mono text-xs font-bold text-brand-primary hover:underline tabular-nums">{r.bill_number}</p>
          {r.supplier_invoice_number && <p className="text-[11px] text-ink-muted">{r.supplier_invoice_number}</p>}
        </button>
      ),
    },
    {
      key: 'supplier',
      header: isAr ? 'المورد والفرع' : 'Supplier & Branch',
      accessor: (r) => `${r.contact?.name_ar ?? ''} ${r.contact?.name_en ?? ''}`,
      cell: (r) => (
        <div className="text-start">
          <p className="font-medium text-ink-primary">{isAr ? r.contact?.name_ar : r.contact?.name_en}</p>
          <p className="text-xs text-ink-muted">{isAr ? r.branch?.name_ar : r.branch?.name_en}</p>
        </div>
      ),
    },
    {
      key: 'bill_date',
      header: isAr ? 'تاريخ الفاتورة' : 'Bill Date',
      cell: (r) => <span className="text-xs text-ink-secondary">{formatHumanDate(r.bill_date, locale)}</span>,
    },
    {
      key: 'total',
      header: isAr ? 'الإجمالي' : 'Total',
      numeric: true,
      cell: (r) => <FinancialAmount amount={r.total} currency={currency} locale={locale} className="font-semibold" />,
    },
    {
      key: 'balance_due',
      header: isAr ? 'المتبقي للسداد' : 'Balance Due',
      numeric: true,
      cell: (r) => (
        <FinancialAmount
          amount={r.balance_due}
          currency={currency}
          locale={locale}
          className={Number(r.balance_due) > 0 ? 'font-bold text-amber-600' : 'text-ink-muted'}
        />
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (r) => {
        const meta = billStatusMeta(r.status, isAr);
        return (
          <Badge dot variant={meta.variant}>
            {meta.label}
          </Badge>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'فواتير المشتريات المخزنية' : 'Inventory Purchase Bills'}
        subtitle={
          isAr
            ? 'استلام بضاعة الموردين وتحديث متوسط التكلفة المرجح وتسجيل التشغيلات وتواريخ الانتهاء والترحيل المحاسبي الآلي.'
            : 'Receive supplier goods, update weighted average cost, record expiry lots, and post automated ledger entries.'
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void loadAll()} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </Button>
            {canManage && (
              <Button size="sm" data-testid="new-pb-btn" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'فاتورة مشتريات جديدة' : 'New Purchase Bill'}</span>
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button type="button" onClick={() => setStatusFilter('all')} className="text-start cursor-pointer">
          <KpiCard title={isAr ? 'إجمالي فواتير المشتريات' : 'Total Bills'} value={String(counts.all)} icon={<PackageCheck className="h-5 w-5" />} accentTone="brand" />
        </button>
        <button type="button" onClick={() => setStatusFilter('open')} className="text-start cursor-pointer">
          <KpiCard
            title={isAr ? 'ذمم الموردين المستحقة' : 'Open Payables'}
            value={<FinancialAmount amount={counts.totalDue} currency={currency} locale={locale} />}
            icon={<Clock className="h-5 w-5" />}
            accentTone="amber"
            subtitle={`${counts.openPayable} ${isAr ? 'فواتير مفتوحة' : 'open bills'}`}
          />
        </button>
        <button type="button" onClick={() => setStatusFilter('paid')} className="text-start cursor-pointer">
          <KpiCard title={isAr ? 'مسددة بالكامل' : 'Fully Paid'} value={String(counts.paid)} icon={<CheckCircle2 className="h-5 w-5" />} accentTone="emerald" />
        </button>
        <button type="button" onClick={() => setStatusFilter('draft')} className="text-start cursor-pointer">
          <KpiCard title={isAr ? 'مسودات بانتظار الاستلام' : 'Pending Drafts'} value={String(counts.draft)} icon={<CalendarClock className="h-5 w-5" />} accentTone="sky" />
        </button>
      </div>

      <SectionCard title={isAr ? 'سجل فواتير المشتريات' : 'Purchase Bills Directory'}>
        {filteredBills.length === 0 && !loading ? (
          <EmptyState
            icon={<PackageCheck className="h-8 w-8" />}
            title={isAr ? 'لا توجد فواتير مشتريات بعد' : 'No purchase bills yet'}
            description={isAr ? 'أضف فاتورة مشتريات لاستلام البضاعة في مخزون الفرع وتحديث متوسط التكلفة.' : 'Create a bill to receive inventory.'}
          />
        ) : (
          <DataTable
            data={filteredBills}
            columns={columns}
            getRowKey={(r) => r.id}
            loading={loading}
            searchPlaceholder={isAr ? 'ابحث برقم الفاتورة أو المورد...' : 'Search by bill number or supplier...'}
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
        )}
      </SectionCard>

      {/* Create Purchase Bill Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إنشاء فاتورة مشتريات مخزنية' : 'Create Inventory Purchase Bill'}</DialogTitle>
            <DialogDescription>
              {isAr
                ? 'تظهر حقول رقم التشغيلة وتاريخ الانتهاء تلقائياً لأي منتج مفعّل عليه تتبع الصلاحية.'
                : 'Lot number and expiry fields appear automatically for expiry-tracked products.'}
            </DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <Grid cols={12} gap="sm">
                <GridItem colSpan={12} smColSpan={4}>
                  <Label htmlFor="pb-supplier" required>{isAr ? 'المورد' : 'Supplier'}</Label>
                  <select
                    id="pb-supplier"
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="mt-1 flex h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    <option value="">{isAr ? 'اختر المورد...' : 'Select supplier...'}</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {isAr ? s.name_ar : s.name_en}
                      </option>
                    ))}
                  </select>
                </GridItem>
                <GridItem colSpan={12} smColSpan={4}>
                  <Label htmlFor="pb-branch" required>{isAr ? 'الفرع المستلم' : 'Receiving Branch'}</Label>
                  <select
                    id="pb-branch"
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="mt-1 flex h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {isAr ? b.name_ar : b.name_en}
                      </option>
                    ))}
                  </select>
                </GridItem>
                <GridItem colSpan={12} smColSpan={4}>
                  <Label htmlFor="pb-cc">{isAr ? 'مركز التكلفة' : 'Cost Center'}</Label>
                  <select
                    id="pb-cc"
                    value={costCenterId}
                    onChange={(e) => setCostCenterId(e.target.value)}
                    className="mt-1 flex h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    <option value="">{isAr ? 'بدون مركز تكلفة' : 'None'}</option>
                    {costCenters.map((cc) => (
                      <option key={cc.id} value={cc.id}>
                        {cc.code} — {isAr ? cc.name_ar : cc.name_en}
                      </option>
                    ))}
                  </select>
                </GridItem>
              </Grid>

              <Grid cols={12} gap="sm">
                <GridItem colSpan={12} smColSpan={4}>
                  <Label htmlFor="pb-date" required>{isAr ? 'تاريخ الفاتورة' : 'Bill Date'}</Label>
                  <Input id="pb-date" type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} dir="ltr" className="mt-1" />
                </GridItem>
                <GridItem colSpan={12} smColSpan={4}>
                  <Label htmlFor="pb-ref">{isAr ? 'رقم فاتورة المورد' : 'Supplier Invoice #'}</Label>
                  <Input id="pb-ref" value={supplierInvNo} onChange={(e) => setSupplierInvNo(e.target.value)} dir="ltr" className="mt-1" placeholder="SUP-2026-01" />
                </GridItem>
                <GridItem colSpan={12} smColSpan={4}>
                  <Label>{isAr ? 'طريقة السداد' : 'Payment Source'}</Label>
                  <div className="mt-1 grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'payable', ar: 'آجل (ذمم)', en: 'Payable' },
                        { id: 'treasury', ar: 'خزينة/بنك', en: 'Treasury' },
                        { id: 'partner', ar: 'جاري شريك', en: 'Partner' },
                      ] as const
                    ).map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => setPaymentSource(src.id)}
                        className={`h-10 rounded-brand border text-xs font-semibold cursor-pointer ${
                          paymentSource === src.id
                            ? 'border-brand-primary bg-brand-primary text-brand-primary-foreground'
                            : 'border-edge-strong bg-surface-card text-ink-secondary'
                        }`}
                      >
                        {isAr ? src.ar : src.en}
                      </button>
                    ))}
                  </div>
                </GridItem>
              </Grid>

              {paymentSource === 'treasury' && (
                <div>
                  <Label>{isAr ? 'حساب الخزينة / البنك' : 'Treasury Account'}</Label>
                  <select
                    value={treasuryId}
                    onChange={(e) => setTreasuryId(e.target.value)}
                    className="mt-1 flex h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    {treasuries.map((t) => (
                      <option key={t.id} value={t.id}>
                        {isAr ? t.name_ar : t.name_en}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {paymentSource === 'partner' && (
                <div>
                  <Label>{isAr ? 'الشريك المسدّد' : 'Paying Partner'}</Label>
                  <select
                    value={partnerId}
                    onChange={(e) => setPartnerId(e.target.value)}
                    className="mt-1 flex h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    {partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {isAr ? p.name_ar : p.name_en}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Purchase Lines with Automatic Batch/Expiry Fields */}
              <div className="space-y-3 rounded-xl border border-edge-subtle bg-surface-muted/35 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-ink-primary">{isAr ? 'بنود البضاعة المستلمة' : 'Received Goods Lines'}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        { uid: `b-${Date.now()}`, item_id: '', description: '', quantity: '1', unit_cost: '0', tax_rate: '15', batch_number: '', expiry_date: '' },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isAr ? 'إضافة بند' : 'Add Line'}</span>
                  </Button>
                </div>

                {lines.map((line, idx) => {
                  const pickedItem = items.find((i) => i.id === line.item_id);
                  const needsBatch = Boolean(pickedItem?.track_batch_expiry);

                  return (
                    <div key={line.uid} className="space-y-2 rounded-lg border border-edge-subtle bg-surface-card p-3">
                      <div className="grid grid-cols-12 items-end gap-2">
                        <div className="col-span-5">
                          <Label className="text-[11px]">{isAr ? 'المنتج' : 'Product'}</Label>
                          <select
                            aria-label={`${isAr ? 'المنتج' : 'Product'} ${idx + 1}`}
                            value={line.item_id}
                            onChange={(e) => {
                              const picked = items.find((i) => i.id === e.target.value);
                              setLines((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? {
                                        ...row,
                                        item_id: e.target.value,
                                        description: picked ? (isAr ? picked.name_ar : picked.name_en) : row.description,
                                        unit_cost: picked ? String(Number(picked.cost_price)) : row.unit_cost,
                                      }
                                    : row
                                )
                              );
                            }}
                            className="mt-1 flex h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2 text-xs text-ink-primary"
                          >
                            <option value="">{isAr ? 'اختر منتجاً...' : 'Select product...'}</option>
                            {items.map((it) => (
                              <option key={it.id} value={it.id}>
                                {isAr ? it.name_ar : it.name_en} ({it.sku})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-span-2">
                          <Label className="text-[11px]">{isAr ? 'الكمية' : 'Qty'}</Label>
                          <Input
                            aria-label={`${isAr ? 'الكمية' : 'Quantity'} ${idx + 1}`}
                            type="number"
                            step="0.01"
                            min="0.01"
                            dir="ltr"
                            className="mt-1 h-9 tabular-nums"
                            value={line.quantity}
                            onChange={(e) => setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))}
                          />
                        </div>
                        <div className="col-span-2">
                          <Label className="text-[11px]">{isAr ? 'تكلفة الوحدة' : 'Unit Cost'}</Label>
                          <Input
                            aria-label={`${isAr ? 'تكلفة الوحدة' : 'Unit Cost'} ${idx + 1}`}
                            type="number"
                            step="0.01"
                            min="0"
                            dir="ltr"
                            className="mt-1 h-9 tabular-nums"
                            value={line.unit_cost}
                            onChange={(e) => setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, unit_cost: e.target.value } : r)))}
                          />
                        </div>
                        <div className="col-span-2">
                          <Label className="text-[11px]">{isAr ? 'الضريبة %' : 'Tax %'}</Label>
                          <Input
                            type="number"
                            step="0.5"
                            min="0"
                            max="100"
                            dir="ltr"
                            className="mt-1 h-9 tabular-nums"
                            value={line.tax_rate}
                            onChange={(e) => setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, tax_rate: e.target.value } : r)))}
                          />
                        </div>
                        <div className="col-span-1 flex justify-end">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={lines.length === 1}
                            onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                          </Button>
                        </div>
                      </div>

                      {/* Automatic Lot & Expiry fields when item tracks batch expiry */}
                      {needsBatch && (
                        <div
                          data-testid={`pb-batch-fields-${idx}`}
                          className="grid grid-cols-1 gap-3 rounded-lg border border-amber-500/35 bg-amber-500/5 p-2.5 sm:grid-cols-2"
                        >
                          <div>
                            <Label className="text-[11px] text-amber-800 dark:text-amber-300" required>
                              {isAr ? 'رقم التشغيلة (إلزامي للصنف)' : 'Lot Number (Required)'}
                            </Label>
                            <Input
                              aria-label={`${isAr ? 'رقم التشغيلة' : 'Lot Number'} ${idx + 1}`}
                              dir="ltr"
                              className="mt-1 h-8 bg-surface-card text-xs"
                              placeholder="LOT-2026-01"
                              value={line.batch_number}
                              onChange={(e) => setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, batch_number: e.target.value } : r)))}
                            />
                          </div>
                          <div>
                            <Label className="text-[11px] text-amber-800 dark:text-amber-300" required>
                              {isAr ? 'تاريخ انتهاء الصلاحية (إلزامي)' : 'Expiry Date (Required)'}
                            </Label>
                            <Input
                              aria-label={`${isAr ? 'تاريخ انتهاء الصلاحية' : 'Expiry Date'} ${idx + 1}`}
                              type="date"
                              dir="ltr"
                              className="mt-1 h-8 bg-surface-card text-xs"
                              value={line.expiry_date}
                              onChange={(e) => setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, expiry_date: e.target.value } : r)))}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                <div className="flex flex-wrap items-center justify-end gap-6 border-t border-edge-subtle pt-3 text-xs">
                  <div>
                    <span className="text-ink-muted">{isAr ? 'الخاضع للضريبة:' : 'Taxable:'} </span>
                    <FinancialAmount amount={liveTotals.taxableAmount} currency={currency} locale={locale} className="font-semibold" />
                  </div>
                  <div>
                    <span className="text-ink-muted">{isAr ? 'ضريبة المدخلات:' : 'Input Tax:'} </span>
                    <FinancialAmount amount={liveTotals.taxAmount} currency={currency} locale={locale} className="font-semibold" />
                  </div>
                  <div className="text-sm font-bold text-brand-primary">
                    <span>{isAr ? 'الإجمالي:' : 'Total:'} </span>
                    <FinancialAmount amount={liveTotals.total} currency={currency} locale={locale} />
                  </div>
                </div>
              </div>

              <div>
                <Label htmlFor="pb-notes">{isAr ? 'ملاحظات' : 'Notes'}</Label>
                <Textarea id="pb-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="button" variant="outline" loading={saving} onClick={() => void handleSave(false)}>
                {isAr ? 'حفظ كمسودة' : 'Save Draft'}
              </Button>
              {canPost && (
                <Button type="button" data-testid="save-post-pb-btn" loading={saving} onClick={() => void handleSave(true)}>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{isAr ? 'ترحيل واستلام المخزون' : 'Post & Receive Stock'}</span>
                </Button>
              )}
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Wide 2XL Purchase Bill Detail Sheet */}
      <Sheet open={selected !== null} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent size="2xl">
          {selected && (
            <>
              <SheetHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <SheetTitle className="tabular-nums">{selected.bill_number}</SheetTitle>
                    <SheetDescription>
                      {isAr ? selected.contact?.name_ar : selected.contact?.name_en} · {isAr ? selected.branch?.name_ar : selected.branch?.name_en}
                    </SheetDescription>
                  </div>
                  <Badge dot variant={billStatusMeta(selected.status, isAr).variant}>
                    {billStatusMeta(selected.status, isAr).label}
                  </Badge>
                </div>
              </SheetHeader>

              <SheetBody className="space-y-6">
                <DocumentPreviewCard
                  statusRibbon={
                    <StatusRibbon
                      currentStepId={selected.status}
                      steps={[
                        { id: 'draft', label: isAr ? 'مسودة' : 'Draft' },
                        { id: 'posted', label: isAr ? 'مرحّلة ومستلمة' : 'Posted' },
                        { id: 'partially_paid', label: isAr ? 'مسددة جزئياً' : 'Partial' },
                        { id: 'paid', label: isAr ? 'مسددة' : 'Paid' },
                      ]}
                    />
                  }
                  itemsSection={
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-edge-subtle text-ink-muted">
                            <th className="py-2 text-start">{isAr ? 'المنتج والتشغيلة' : 'Product & Lot'}</th>
                            <th className="py-2 text-end">{isAr ? 'الكمية' : 'Qty'}</th>
                            <th className="py-2 text-end">{isAr ? 'تكلفة الوحدة' : 'Cost'}</th>
                            <th className="py-2 text-end">{isAr ? 'الضريبة' : 'Tax'}</th>
                            <th className="py-2 text-end">{isAr ? 'الإجمالي' : 'Total'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-edge-subtle/60">
                          {(selected.lines ?? []).map((line) => (
                            <tr key={line.id}>
                              <td className="py-2 text-start">
                                <p className="font-medium text-ink-primary">{line.description}</p>
                                {line.batch_number && (
                                  <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                    {isAr ? 'التشغيلة:' : 'Lot:'} {line.batch_number}
                                    {line.expiry_date ? ` · ${formatHumanDate(line.expiry_date, locale)}` : ''}
                                  </p>
                                )}
                              </td>
                              <td className="py-2 text-end tabular-nums">{Number(line.quantity).toFixed(2)}</td>
                              <td className="py-2 text-end">
                                <FinancialAmount amount={line.unit_cost} currency={currency} locale={locale} />
                              </td>
                              <td className="py-2 text-end">
                                <FinancialAmount amount={line.tax_amount} currency={currency} locale={locale} />
                              </td>
                              <td className="py-2 text-end font-semibold">
                                <FinancialAmount amount={line.total} currency={currency} locale={locale} />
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
                        <span className="text-ink-secondary">{isAr ? 'قيمة المخزون المستلم' : 'Inventory Value'}</span>
                        <FinancialAmount amount={selected.taxable_amount} currency={currency} locale={locale} />
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink-secondary">{isAr ? 'ضريبة المدخلات' : 'Input Tax'}</span>
                        <FinancialAmount amount={selected.tax_total} currency={currency} locale={locale} />
                      </div>
                      <div className="flex justify-between border-t border-edge-subtle pt-1.5 text-sm font-bold text-brand-primary">
                        <span>{isAr ? 'الإجمالي النهائي' : 'Grand Total'}</span>
                        <FinancialAmount amount={selected.total} currency={currency} locale={locale} />
                      </div>
                      <div className="flex justify-between text-ink-secondary">
                        <span>{isAr ? 'المتبقي للسداد' : 'Balance Due'}</span>
                        <FinancialAmount amount={selected.balance_due} currency={currency} locale={locale} className="font-bold" />
                      </div>
                    </div>
                  }
                />

                <DocumentChatter entityType="purchase_bill" entityId={selected.id} isReadOnly={isReadOnly} />
              </SheetBody>

              <SheetFooter className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void tenantApi.downloadPurchaseBillPdf(selected.id, selected.bill_number)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isAr ? 'تحميل ملف الطباعة' : 'Download Printable File'}</span>
                  </Button>
                  {canPost && selected.status === 'draft' && (
                    <Button type="button" size="sm" loading={acting} onClick={() => void handlePostSelected()}>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{isAr ? 'ترحيل واستلام المخزون' : 'Post & Receive'}</span>
                    </Button>
                  )}
                  {canPay && (selected.status === 'posted' || selected.status === 'partially_paid') && Number(selected.balance_due) > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelected(null);
                        navigate(`/operations/payments?purchase_bill_id=${selected.id}`);
                      }}
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      <span>{isAr ? 'تسجيل دفعة للمورد' : 'Record Supplier Payment'}</span>
                    </Button>
                  )}
                  {canReturn && (selected.status === 'posted' || selected.status === 'partially_paid' || selected.status === 'paid') && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelected(null);
                        navigate(`/purchasing/returns?bill_id=${selected.id}`);
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{isAr ? 'إصدار مرتجع مشتريات' : 'Issue Purchase Return'}</span>
                    </Button>
                  )}
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => setSelected(null)}>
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
