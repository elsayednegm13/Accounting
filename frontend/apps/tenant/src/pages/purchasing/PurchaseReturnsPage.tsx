import * as React from 'react';
import {
  useSearchParams } from 'react-router-dom';
import { CheckCircle2, Plus, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { calculateDocumentTotals, formatHumanDate, formatLocalIsoDate } from '@accounting/shared';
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
  SmartCombobox,
  StyledSelect,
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
  type ContactDto,
  type ItemDto,
  type PurchaseBillDto,
  type PurchaseReturnDto,
  type TenantBranch,
  type TreasuryAccountDto,
} from '../../lib/api';

interface ReturnLineDraft {
  uid: string;
  purchase_bill_line_id: string;
  item_id: string;
  batch_id: string;
  description: string;
  quantity: string;
  unit_cost: string;
  tax_rate: string;
  current_avg_cost: string;
}

export function PurchaseReturnsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const locale = isAr ? 'ar-SA' : 'en-US';
  const [searchParams] = useSearchParams();
  const preselectedBillId = searchParams.get('bill_id') ?? '';
  const { bootstrap, hasPermission, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const canReturn = hasPermission('purchasing.return') && !isReadOnly;

  const [returns, setReturns] = React.useState<PurchaseReturnDto[]>([]);
  const [bills, setBills] = React.useState<PurchaseBillDto[]>([]);
  const [branches, setBranches] = React.useState<TenantBranch[]>([]);
  const [suppliers, setSuppliers] = React.useState<ContactDto[]>([]);
  const [items, setItems] = React.useState<ItemDto[]>([]);
  const [treasuries, setTreasuries] = React.useState<TreasuryAccountDto[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Create Dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [linkedBillId, setLinkedBillId] = React.useState('');
  const [branchId, setBranchId] = React.useState('');
  const [supplierId, setSupplierId] = React.useState('');
  const [settlementMode, setSettlementMode] = React.useState<'payable_credit' | 'treasury_refund'>('payable_credit');
  const [treasuryId, setTreasuryId] = React.useState('');
  const [returnDate, setReturnDate] = React.useState(() => formatLocalIsoDate());
  const [reason, setReason] = React.useState('');
  const [lines, setLines] = React.useState<ReturnLineDraft[]>([
    { uid: 'r1', purchase_bill_line_id: '', item_id: '', batch_id: '', description: '', quantity: '1', unit_cost: '0', tax_rate: '15', current_avg_cost: '0' },
  ]);
  const [saving, setSaving] = React.useState(false);

  // Detail Sheet
  const [selected, setSelected] = React.useState<PurchaseReturnDto | null>(null);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [retRes, billsRes, brRes, contRes, itmRes, trRes] = await Promise.all([
        tenantApi.listPurchaseReturns(),
        tenantApi.listPurchaseBills().catch(() => ({ bills: [] })),
        tenantApi.listBranches().catch(() => ({ branches: [] })),
        tenantApi.listContacts().catch(() => ({ contacts: [] })),
        tenantApi.listItems({ type: 'product' }).catch(() => ({ items: [] })),
        tenantApi.listTreasuries().catch(() => ({ treasuries: [] })),
      ]);
      setReturns(retRes.returns);
      setBills(billsRes.bills.filter((b) => b.status === 'posted' || b.status === 'partially_paid' || b.status === 'paid'));
      setBranches(brRes.branches);
      setSuppliers(contRes.contacts.filter((c) => c.type === 'supplier' || c.type === 'both'));
      setItems(itmRes.items.filter((i) => i.item_structure !== 'variable_parent' && i.item_structure !== 'composite'));
      setTreasuries(trRes.treasuries);
      const mainBranch = brRes.branches.find((b) => b.is_main) ?? brRes.branches[0];
      if (mainBranch) setBranchId((prev) => prev || mainBranch.id);
      if (trRes.treasuries[0]) setTreasuryId((prev) => prev || trRes.treasuries[0]!.id);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل مرتجعات المشتريات' : 'Failed to load returns');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const hydrateFromBill = React.useCallback(async (billId: string) => {
    setLinkedBillId(billId);
    if (!billId) return;
    try {
      const res = await tenantApi.getPurchaseBill(billId);
      const bill = res.bill;
      setBranchId(bill.branch_id);
      setSupplierId(bill.contact_id);
      const returnable = (bill.lines ?? [])
        .map((l) => {
          const rem = Number(l.quantity) - Number(l.returned_quantity);
          if (rem <= 0) return null;
          return {
            uid: l.id,
            purchase_bill_line_id: l.id,
            item_id: l.item_id,
            batch_id: l.batch_id ?? '',
            description: l.description,
            quantity: String(rem),
            unit_cost: String(Number(l.unit_cost)),
            tax_rate: String(Number(l.tax_rate)),
            current_avg_cost: String(Number(l.item?.cost_price ?? l.unit_cost)),
          };
        })
        .filter((x): x is ReturnLineDraft => x !== null);
      if (returnable.length > 0) setLines(returnable);
    } catch {
      // ignore
    }
  }, []);

  React.useEffect(() => {
    if (preselectedBillId && canReturn) {
      setCreateOpen(true);
      void hydrateFromBill(preselectedBillId);
    }
  }, [preselectedBillId, canReturn, hydrateFromBill]);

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

  const estimatedVariance = React.useMemo(() => {
    let estimatedWacOut = 0;
    for (const l of lines) {
      estimatedWacOut += (Number(l.quantity) || 0) * (Number(l.current_avg_cost) || 0);
    }
    return (Number(liveTotals.taxableAmount) - estimatedWacOut).toFixed(4);
  }, [lines, liveTotals.taxableAmount]);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const validLines = lines.filter((l) => l.item_id && Number(l.quantity) > 0);
    if (!supplierId || validLines.length === 0) {
      notify.warning(isAr ? 'اختر المورد وأضف بنداً واحداً على الأقل' : 'Select supplier and at least one line');
      return;
    }
    setSaving(true);
    try {
      const res = await tenantApi.createPurchaseReturn({
        branch_id: branchId || undefined,
        contact_id: supplierId,
        purchase_bill_id: linkedBillId || null,
        settlement_mode: settlementMode,
        treasury_account_id: settlementMode === 'treasury_refund' ? treasuryId : null,
        return_date: returnDate,
        reason: reason.trim() || (isAr ? 'مرتجع بضاعة للمورد' : 'Supplier goods return'),
        post_immediately: true,
        lines: validLines.map((l) => ({
          purchase_bill_line_id: l.purchase_bill_line_id || null,
          item_id: l.item_id,
          batch_id: l.batch_id || null,
          description: l.description || undefined,
          quantity: l.quantity,
          unit_cost: l.unit_cost,
          tax_rate: l.tax_rate,
        })),
      });
      notify.success(isAr ? `تم ترحيل مرتجع المشتريات (${res.return.return_number})` : `Return ${res.return.return_number} posted`);
      setCreateOpen(false);
      setLinkedBillId('');
      setReason('');
      await loadAll();
      setSelected(res.return);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر ترحيل المرتجع' : 'Failed to post return');
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (pr: PurchaseReturnDto): Promise<void> => {
    setSelected(pr);
    try {
      const res = await tenantApi.getPurchaseReturn(pr.id);
      setSelected(res.return);
    } catch {
      // keep summary
    }
  };

  const columns: DataTableColumn<PurchaseReturnDto>[] = [
    {
      key: 'return_number',
      header: isAr ? 'رقم المرتجع' : 'Return #',
      accessor: (r) => r.return_number,
      cell: (r) => (
        <button type="button" onClick={() => void openDetail(r)} className="font-mono text-xs font-bold text-brand-primary hover:underline cursor-pointer tabular-nums">
          {r.return_number}
        </button>
      ),
    },
    {
      key: 'supplier',
      header: isAr ? 'المورد' : 'Supplier',
      cell: (r) => <span className="font-medium text-ink-primary">{isAr ? r.contact?.name_ar : r.contact?.name_en}</span>,
    },
    {
      key: 'return_date',
      header: isAr ? 'التاريخ' : 'Date',
      cell: (r) => <span className="text-xs text-ink-secondary">{formatHumanDate(r.return_date, locale)}</span>,
    },
    {
      key: 'total',
      header: isAr ? 'إجمالي المرتجع' : 'Return Total',
      numeric: true,
      cell: (r) => <FinancialAmount amount={r.total} currency={currency} locale={locale} className="font-semibold" />,
    },
    {
      key: 'cost_variance_amount',
      header: isAr ? 'فارق التكلفة عن المتوسط' : 'Cost Variance',
      numeric: true,
      cell: (r) => (
        <FinancialAmount
          amount={r.cost_variance_amount}
          currency={currency}
          locale={locale}
          className={Number(r.cost_variance_amount) < 0 ? 'text-rose-600 font-semibold' : Number(r.cost_variance_amount) > 0 ? 'text-emerald-600 font-semibold' : 'text-ink-muted'}
        />
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (r) => (
        <Badge dot variant={r.status === 'posted' ? 'success' : r.status === 'cancelled' ? 'danger' : 'warning'}>
          {r.status === 'posted' ? (isAr ? 'مرحّل' : 'Posted') : r.status === 'cancelled' ? (isAr ? 'ملغى' : 'Cancelled') : isAr ? 'مسودة' : 'Draft'}
        </Badge>
      ),
    },
  ];

  const totalReturnedVal = React.useMemo(
    () => returns.filter((r) => r.status === 'posted').reduce((sum, r) => sum + Number(r.total), 0).toFixed(4),
    [returns]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'مرتجعات المشتريات للموردين' : 'Purchase Returns'}
        subtitle={
          isAr
            ? 'إرجاع البضاعة للموردين مع خصم تلقائي من رصيد الفرع والتشغيلة ومعالجة فوارق متوسط التكلفة وضريبة المدخلات.'
            : 'Return stock to suppliers with automatic branch/lot deduction, average-cost variance handling, and input tax reversal.'
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void loadAll()} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </Button>
            {canReturn && (
              <Button size="sm" data-testid="new-pr-btn" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'إصدار مرتجع مشتريات' : 'New Purchase Return'}</span>
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard title={isAr ? 'عدد المرتجعات' : 'Total Returns'} value={String(returns.length)} icon={<RotateCcw className="h-5 w-5" />} accentTone="brand" />
        <KpiCard
          title={isAr ? 'إجمالي قيمة المرتجعات المرحّلة' : 'Posted Return Value'}
          value={<FinancialAmount amount={totalReturnedVal} currency={currency} locale={locale} />}
          icon={<CheckCircle2 className="h-5 w-5" />}
          accentTone="emerald"
        />
      </div>

      <SectionCard title={isAr ? 'سجل مرتجعات المشتريات' : 'Purchase Returns Log'}>
        {returns.length === 0 && !loading ? (
          <EmptyState
            icon={<RotateCcw className="h-8 w-8" />}
            title={isAr ? 'لا توجد مرتجعات مشتريات بعد' : 'No purchase returns yet'}
            description={isAr ? 'يمكنك إصدار مرتجع مرتبط بفاتورة مشتريات مرحّلة أو مرتجع مستقل.' : 'Issue a return from a posted bill or standalone.'}
          />
        ) : (
          <DataTable data={returns} columns={columns} getRowKey={(r) => r.id} loading={loading} />
        )}
      </SectionCard>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إصدار وترحيل مرتجع مشتريات' : 'Issue & Post Purchase Return'}</DialogTitle>
            <DialogDescription>
              {isAr ? 'يُقارن سعر الإرجاع تلقائياً بمتوسط التكلفة الحالي ويُرحّل الفارق محاسبياً بدقة متوازنة.' : 'Automatically compares return price against current average cost and posts balanced variance entries.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="space-y-4">
              <Grid cols={12} gap="sm">
                <GridItem colSpan={12} smColSpan={6}>
                  <Label>{isAr ? 'فاتورة المشتريات المرجعية (اختياري)' : 'Reference Purchase Bill (Optional)'}</Label>
                  <SmartCombobox
                    className="mt-1"
                    placeholder={isAr ? 'مرتجع مستقل بدون ربط بفاتورة' : 'Standalone Return'}
                    value={linkedBillId}
                    options={bills.map((b) => ({
                      value: b.id,
                      label: `${b.bill_number} — ${isAr ? (b.contact?.name_ar ?? '') : (b.contact?.name_en ?? '')}`,
                      badge: b.total,
                    }))}
                    onChange={(val) => void hydrateFromBill(val)}
                  />
                </GridItem>
                <GridItem colSpan={12} smColSpan={6}>
                  <Label required>{isAr ? 'طريقة التسوية مع المورد' : 'Settlement Mode'}</Label>
                  <StyledSelect
                    wrapperClassName="mt-1"
                    value={settlementMode}
                    onChange={(e) => setSettlementMode(e.target.value as 'payable_credit' | 'treasury_refund')}
                  >
                    <option value="payable_credit">{isAr ? 'خصم من ذمم المورد' : 'Credit Supplier Payable'}</option>
                    <option value="treasury_refund">{isAr ? 'استرداد نقدي/بنكي للخزينة' : 'Cash / Bank Refund'}</option>
                  </StyledSelect>
                </GridItem>
              </Grid>

              <Grid cols={12} gap="sm">
                <GridItem colSpan={12} smColSpan={4}>
                  <Label required>{isAr ? 'المورد' : 'Supplier'}</Label>
                  <SmartCombobox
                    className="mt-1"
                    placeholder={isAr ? 'اختر المورد...' : 'Select supplier...'}
                    value={supplierId}
                    options={suppliers.map((s) => ({
                      value: s.id,
                      label: isAr ? s.name_ar : s.name_en,
                      sublabel: s.vat_number ?? s.code,
                    }))}
                    onSearch={async (q) => {
                      const res = await tenantApi.listContacts({ type: 'supplier', search: q, per_page: 25 });
                      return res.contacts.map((s) => ({
                        value: s.id,
                        label: isAr ? s.name_ar : s.name_en,
                        sublabel: s.vat_number ?? s.code,
                      }));
                    }}
                    onChange={(val) => setSupplierId(val)}
                  />
                </GridItem>
                <GridItem colSpan={12} smColSpan={4}>
                  <Label required>{isAr ? 'الفرع' : 'Branch'}</Label>
                  <StyledSelect
                    wrapperClassName="mt-1"
                    required
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{isAr ? b.name_ar : b.name_en}</option>
                    ))}
                  </StyledSelect>
                </GridItem>
                <GridItem colSpan={12} smColSpan={4}>
                  <Label required>{isAr ? 'تاريخ المرتجع' : 'Return Date'}</Label>
                  <Input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} dir="ltr" className="mt-1" />
                </GridItem>
              </Grid>

              {settlementMode === 'treasury_refund' && (
                <div>
                  <Label required>{isAr ? 'الخزينة / البنك المستلم للاسترداد' : 'Refund Treasury Account'}</Label>
                  <SmartCombobox
                    className="mt-1"
                    clearable={false}
                    value={treasuryId}
                    options={treasuries.map((t) => ({
                      value: t.id,
                      label: isAr ? t.name_ar : t.name_en,
                      sublabel: t.account?.code,
                    }))}
                    onChange={(val) => {
                      if (val) setTreasuryId(val);
                    }}
                  />
                </div>
              )}

              <div className="space-y-2 rounded-xl border border-edge-subtle bg-surface-muted/35 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-ink-primary">{isAr ? 'الأصناف المرتجعة' : 'Returned Items'}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        { uid: `r-${Date.now()}`, purchase_bill_line_id: '', item_id: '', batch_id: '', description: '', quantity: '1', unit_cost: '0', tax_rate: '15', current_avg_cost: '0' },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isAr ? 'إضافة صنف' : 'Add Line'}</span>
                  </Button>
                </div>

                {lines.map((line, idx) => (
                  <div key={line.uid} className="grid grid-cols-12 items-end gap-2">
                    <div className="col-span-5">
                      <Label className="text-[11px]">{isAr ? 'المنتج' : 'Product'}</Label>
                      <SmartCombobox
                        size="sm"
                        className="mt-1"
                        placeholder={isAr ? 'اختر منتجاً...' : 'Select product...'}
                        value={line.item_id}
                        options={items.map((it) => ({
                          value: it.id,
                          label: isAr ? it.name_ar : it.name_en,
                          sublabel: it.sku,
                        }))}
                        onSearch={async (q) => {
                          const res = await tenantApi.listItems({ search: q, per_page: 25 });
                          return res.items.map((it) => ({
                            value: it.id,
                            label: isAr ? it.name_ar : it.name_en,
                            sublabel: it.sku,
                          }));
                        }}
                        onChange={(val) => {
                          const picked = items.find((i) => i.id === val);
                          setLines((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    item_id: val,
                                    description: picked ? (isAr ? picked.name_ar : picked.name_en) : row.description,
                                    unit_cost: picked ? String(Number(picked.cost_price)) : row.unit_cost,
                                    current_avg_cost: picked ? String(Number(picked.cost_price)) : '0',
                                  }
                                : row
                            )
                          );
                        }}
                      />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-[11px]">{isAr ? 'الكمية' : 'Qty'}</Label>
                      <Input type="number" step="0.01" min="0.01" dir="ltr" className="mt-1 h-9 tabular-nums" value={line.quantity} onChange={(e) => setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))} />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-[11px]">{isAr ? 'سعر الإرجاع' : 'Return Cost'}</Label>
                      <Input type="number" step="0.01" min="0" dir="ltr" className="mt-1 h-9 tabular-nums" value={line.unit_cost} onChange={(e) => setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, unit_cost: e.target.value } : r)))} />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-[11px]">{isAr ? 'الضريبة %' : 'Tax %'}</Label>
                      <Input type="number" step="0.5" min="0" max="100" dir="ltr" className="mt-1 h-9 tabular-nums" value={line.tax_rate} onChange={(e) => setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, tax_rate: e.target.value } : r)))} />
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <Button type="button" size="icon" variant="ghost" disabled={lines.length === 1} onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}>
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    </div>
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-edge-subtle pt-3 text-xs">
                  <div>
                    <span className="text-ink-muted">{isAr ? 'فارق السعر المقدر عن متوسط التكلفة:' : 'Estimated Variance vs Avg Cost:'} </span>
                    <FinancialAmount
                      amount={estimatedVariance}
                      currency={currency}
                      locale={locale}
                      className={Number(estimatedVariance) < 0 ? 'font-bold text-rose-600' : 'font-bold text-emerald-600'}
                    />
                  </div>
                  <div className="text-sm font-bold text-brand-primary">
                    <span>{isAr ? 'إجمالي المرتجع:' : 'Return Total:'} </span>
                    <FinancialAmount amount={liveTotals.total} currency={currency} locale={locale} />
                  </div>
                </div>
              </div>

              <div>
                <Label>{isAr ? 'سبب الإرجاع' : 'Return Reason'}</Label>
                <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1" placeholder={isAr ? 'مثال: بضاعة تالفة أو غير مطابقة للمواصفات' : 'e.g., Damaged or non-conforming goods'} />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>
                <CheckCircle2 className="h-4 w-4" />
                <span>{isAr ? 'اعتماد وترحيل المرتجع' : 'Post Return'}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Sheet open={selected !== null} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent size="2xl">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle className="tabular-nums">{selected.return_number}</SheetTitle>
                <SheetDescription>
                  {isAr ? selected.contact?.name_ar : selected.contact?.name_en} · {formatHumanDate(selected.return_date, locale)}
                </SheetDescription>
              </SheetHeader>
              <SheetBody className="space-y-6">
                <DocumentPreviewCard
                  itemsSection={
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-edge-subtle text-ink-muted">
                          <th className="py-2 text-start">{isAr ? 'الصنف' : 'Item'}</th>
                          <th className="py-2 text-end">{isAr ? 'الكمية' : 'Qty'}</th>
                          <th className="py-2 text-end">{isAr ? 'سعر الإرجاع' : 'Return Cost'}</th>
                          <th className="py-2 text-end">{isAr ? 'متوسط التكلفة الخارج' : 'Avg Cost Out'}</th>
                          <th className="py-2 text-end">{isAr ? 'الإجمالي' : 'Total'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-edge-subtle/60">
                        {(selected.lines ?? []).map((l) => (
                          <tr key={l.id}>
                            <td className="py-2 text-start font-medium">{l.description}</td>
                            <td className="py-2 text-end tabular-nums">{Number(l.quantity).toFixed(2)}</td>
                            <td className="py-2 text-end"><FinancialAmount amount={l.unit_cost} currency={currency} locale={locale} /></td>
                            <td className="py-2 text-end"><FinancialAmount amount={l.wac_total} currency={currency} locale={locale} /></td>
                            <td className="py-2 text-end font-semibold"><FinancialAmount amount={l.total} currency={currency} locale={locale} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  }
                  totalsSection={
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-ink-secondary">{isAr ? 'تكلفة المخزون الخارجة' : 'Outgoing Inventory Cost'}</span>
                        <FinancialAmount amount={selected.wac_cost_total} currency={currency} locale={locale} />
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink-secondary">{isAr ? 'فارق التكلفة المرحّل' : 'Posted Cost Variance'}</span>
                        <FinancialAmount amount={selected.cost_variance_amount} currency={currency} locale={locale} className="font-bold" />
                      </div>
                      <div className="flex justify-between border-t border-edge-subtle pt-1.5 text-sm font-bold text-brand-primary">
                        <span>{isAr ? 'إجمالي المرتجع شامل الضريبة' : 'Grand Return Total'}</span>
                        <FinancialAmount amount={selected.total} currency={currency} locale={locale} />
                      </div>
                    </div>
                  }
                />
                <DocumentChatter entityType="purchase_return" entityId={selected.id} isReadOnly={isReadOnly} />
              </SheetBody>
              <SheetFooter>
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
