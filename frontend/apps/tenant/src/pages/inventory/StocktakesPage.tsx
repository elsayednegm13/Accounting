import * as React from 'react';
import {
  Barcode,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RefreshCw,
  Save,
} from 'lucide-react';
import { formatHumanDateTime } from '@accounting/shared';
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
  FinancialAmount,
  FormField,
  Grid,
  GridItem,
  Input,
  PageHeader,
  SectionCard,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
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
  type ItemCategoryDto,
  type StocktakeDto,
  type TenantBranch,
} from '../../lib/api';

function stocktakeStatusLabel(status: StocktakeDto['status'], isAr: boolean): string {
  const map: Record<StocktakeDto['status'], [string, string]> = {
    draft: ['مسودة', 'Draft'],
    in_progress: ['قيد العد', 'In Progress'],
    posted: ['معتمد ومرحّل', 'Posted'],
    cancelled: ['ملغى', 'Cancelled'],
  };
  return (map[status] ?? [status, status])[isAr ? 0 : 1];
}

export function StocktakesPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const locale = isAr ? 'ar' : 'en';
  const amountLocale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap, activeBranchFilter, lockedBranchId, hasPermission, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const canManage = hasPermission('inventory.stocktake.manage') && !isReadOnly;
  const canPost = hasPermission('inventory.stocktake.post') && !isReadOnly;

  const [loading, setLoading] = React.useState(true);
  const [stocktakes, setStocktakes] = React.useState<StocktakeDto[]>([]);
  const [branches, setBranches] = React.useState<TenantBranch[]>([]);
  const [categories, setCategories] = React.useState<ItemCategoryDto[]>([]);

  // Start Stocktake Dialog
  const [startOpen, setStartOpen] = React.useState(false);
  const [starting, setStarting] = React.useState(false);
  const [branchId, setBranchId] = React.useState('');
  const [scope, setScope] = React.useState<'full' | 'category'>('full');
  const [categoryId, setCategoryId] = React.useState('');
  const [notes, setNotes] = React.useState('');

  // Counting Sheet
  const [activeStocktake, setActiveStocktake] = React.useState<StocktakeDto | null>(null);
  const [countedMap, setCountedMap] = React.useState<Record<string, string>>({});
  const [scanInput, setScanInput] = React.useState('');
  const [savingCounts, setSavingCounts] = React.useState(false);
  const [posting, setPosting] = React.useState(false);

  const loadAll = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const [stRes, brRes, catRes] = await Promise.all([
        tenantApi.listStocktakes({ branch_id: activeBranchFilter }),
        tenantApi.listBranches().catch(() => ({ branches: [] })),
        tenantApi.listItemCategories().catch(() => ({ categories: [] })),
      ]);
      setStocktakes(stRes.stocktakes);
      setBranches(brRes.branches);
      setCategories(catRes.categories);
      if (lockedBranchId ?? activeBranchFilter) {
        setBranchId(lockedBranchId ?? activeBranchFilter ?? '');
      }
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل جلسات الجرد' : 'Failed to load counts');
    } finally {
      setLoading(false);
    }
  }, [activeBranchFilter, lockedBranchId]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const hydrateCountingState = (st: StocktakeDto): void => {
    setActiveStocktake(st);
    const nextMap: Record<string, string> = {};
    for (const line of st.lines ?? []) {
      if (line.counted_qty !== null && line.counted_qty !== undefined) {
        nextMap[line.id] = String(Number(line.counted_qty));
      }
    }
    setCountedMap(nextMap);
    setScanInput('');
  };

  const openStocktakeDetail = async (st: StocktakeDto): Promise<void> => {
    try {
      const res = await tenantApi.getStocktake(st.id);
      hydrateCountingState(res.stocktake);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر فتح جلسة الجرد' : 'Failed to open count');
    }
  };

  const handleStart = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setStarting(true);
    try {
      const res = await tenantApi.startStocktake({
        branch_id: branchId || branches[0]?.id || '',
        scope,
        category_id: scope === 'category' ? categoryId || null : null,
        notes: notes || undefined,
      });
      notify.success(isAr ? `تم فتح جلسة الجرد (${res.stocktake.stocktake_number})` : `Started ${res.stocktake.stocktake_number}`);
      setStartOpen(false);
      await loadAll();
      hydrateCountingState(res.stocktake);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر بدء الجرد' : 'Failed to start count');
    } finally {
      setStarting(false);
    }
  };

  const handleBarcodeScan = (e: React.FormEvent): void => {
    e.preventDefault();
    const q = scanInput.trim().toLowerCase();
    if (!q || !activeStocktake) return;

    const matchedLine = (activeStocktake.lines ?? []).find(
      (line) =>
        line.item?.barcode?.toLowerCase() === q ||
        line.item?.sku?.toLowerCase() === q
    );

    if (!matchedLine) {
      notify.warning(isAr ? `لم يتم العثور على صنف بالرمز (${scanInput.trim()})` : `No item found for (${scanInput.trim()})`);
      setScanInput('');
      return;
    }

    setCountedMap((prev) => {
      const current = Number(prev[matchedLine.id] ?? 0);
      return { ...prev, [matchedLine.id]: String(current + 1) };
    });
    notify.success(
      isAr
        ? `تمت إضافة +1 إلى ${matchedLine.item?.name_ar ?? matchedLine.item?.sku}`
        : `Added +1 to ${matchedLine.item?.name_en ?? matchedLine.item?.sku}`
    );
    setScanInput('');
  };

  const liveSummary = React.useMemo(() => {
    let gainVal = 0;
    let lossVal = 0;
    let countedLines = 0;

    for (const line of activeStocktake?.lines ?? []) {
      const raw = countedMap[line.id];
      if (raw === undefined || raw === '') continue;
      countedLines += 1;
      const expected = Number(line.expected_qty_at_post);
      const counted = Number(raw);
      const diff = counted - expected;
      const val = diff * Number(line.unit_cost);
      if (val > 0) gainVal += val;
      if (val < 0) lossVal += Math.abs(val);
    }

    return {
      countedLines,
      gainVal: gainVal.toFixed(4),
      lossVal: lossVal.toFixed(4),
      netVal: (gainVal - lossVal).toFixed(4),
    };
  }, [activeStocktake, countedMap]);

  const handleSaveCounts = async (): Promise<void> => {
    if (!activeStocktake) return;
    const payloadLines = Object.entries(countedMap)
      .filter(([, val]) => val !== '' && !Number.isNaN(Number(val)))
      .map(([lineId, val]) => ({ line_id: lineId, counted_qty: val }));

    if (payloadLines.length === 0) {
      notify.warning(isAr ? 'أدخل كمية واحدة على الأقل للحفظ' : 'Enter at least one count to save');
      return;
    }

    setSavingCounts(true);
    try {
      const res = await tenantApi.updateStocktakeCounts(activeStocktake.id, payloadLines);
      hydrateCountingState(res.stocktake);
      notify.success(isAr ? 'تم حفظ الكميات المعدودة بنجاح' : 'Physical counts saved');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ الكميات' : 'Failed to save counts');
    } finally {
      setSavingCounts(false);
    }
  };

  const handlePostStocktake = async (): Promise<void> => {
    if (!activeStocktake) return;
    setPosting(true);
    try {
      const payloadLines = Object.entries(countedMap)
        .filter(([, val]) => val !== '' && !Number.isNaN(Number(val)))
        .map(([lineId, val]) => ({ line_id: lineId, counted_qty: val }));

      if (payloadLines.length > 0 && activeStocktake.status !== 'posted') {
        await tenantApi.updateStocktakeCounts(activeStocktake.id, payloadLines);
      }

      const res = await tenantApi.postStocktake(activeStocktake.id);
      hydrateCountingState(res.stocktake);
      notify.success(
        isAr
          ? `تم اعتماد الجرد وترحيل قيد التسوية (${res.stocktake.adjustment_journal?.entry_number ?? 'متوازن'})`
          : 'Stocktake posted and ledger adjusted'
      );
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر اعتماد الجرد' : 'Failed to post count');
    } finally {
      setPosting(false);
    }
  };

  const columns: DataTableColumn<StocktakeDto>[] = [
    {
      key: 'stocktake_number',
      header: isAr ? 'رقم الجرد' : 'Count #',
      cell: (row) => (
        <button
          type="button"
          onClick={() => void openStocktakeDetail(row)}
          className="font-semibold text-brand-primary hover:underline tabular-nums"
        >
          {row.stocktake_number}
        </button>
      ),
    },
    {
      key: 'branch',
      header: isAr ? 'الفرع' : 'Branch',
      cell: (row) => <span>{isAr ? row.branch?.name_ar : row.branch?.name_en}</span>,
    },
    {
      key: 'snapshot_taken_at',
      header: isAr ? 'وقت بداية الجرد' : 'Snapshot Time',
      cell: (row) => (
        <span className="text-xs text-ink-secondary">{formatHumanDateTime(row.snapshot_taken_at, locale)}</span>
      ),
    },
    {
      key: 'net_variance_value',
      header: isAr ? 'صافي أثر الفروقات' : 'Net Variance',
      cell: (row) => (
        <FinancialAmount amount={row.net_variance_value} currency={currency} locale={amountLocale} />
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => (
        <Badge
          dot
          variant={
            row.status === 'posted' ? 'success' : row.status === 'in_progress' ? 'info' : 'warning'
          }
        >
          {stocktakeStatusLabel(row.status, isAr)}
        </Badge>
      ),
    },
  ];

  const isEditable = activeStocktake !== null && (activeStocktake.status === 'draft' || activeStocktake.status === 'in_progress');

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'الجرد المخزني والتسويات الآلية' : 'Inventory Counts & Adjustments'}
        subtitle={
          isAr
            ? 'جرد دقيق يحتسب تلقائياً أي مبيعات أو حركات تتم أثناء العد، ويرحّل قيد تسوية العجز أو الزيادة بضغطة واحدة.'
            : 'Drift-safe counting that accounts for live sales during counting and posts balanced adjustment journals.'
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void loadAll()} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              {isAr ? 'تحديث' : 'Refresh'}
            </Button>
            {canManage && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setBranchId(branches[0]?.id ?? '');
                  setScope('full');
                  setCategoryId('');
                  setNotes('');
                  setStartOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                {isAr ? 'بدء جرد مخزني جديد' : 'Start New Count'}
              </Button>
            )}
          </div>
        }
      />

      <SectionCard title={isAr ? 'جلسات الجرد المخزني' : 'Inventory Count Sessions'}>
        <DataTable
          columns={columns}
          data={stocktakes}
          getRowKey={(r) => r.id}
          loading={loading}
          emptyTitle={isAr ? 'لا توجد جلسات جرد مسجلة بعد' : 'No inventory counts yet'}
        />
      </SectionCard>

      {/* Start Stocktake Dialog */}
      <Dialog open={startOpen} onOpenChange={setStartOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{isAr ? 'فتح جلسة جرد مخزني جديدة' : 'Start Inventory Count'}</DialogTitle>
            <DialogDescription>
              {isAr
                ? 'سيلتقط النظام رصيد بداية الجرد لحظياً ويحمي حساباتك من أي حركة بيع تتم أثناء الجرد.'
                : 'Captures exact starting balances and reconciles any live movements automatically.'}
            </DialogDescription>
          </DialogHeader>
          <form
            id="inv-start-stk"
            onSubmit={(e) => void handleStart(e)}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <DialogBody>
              <FormField htmlFor="stk-branch" required label={isAr ? 'الفرع / المستودع' : 'Branch'}>
                <StyledSelect
                  id="stk-branch"
                  required
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {isAr ? b.name_ar : b.name_en}
                    </option>
                  ))}
                </StyledSelect>
              </FormField>

              <FormField htmlFor="stk-scope" label={isAr ? 'نطاق الجرد' : 'Count Scope'}>
                <StyledSelect
                  id="stk-scope"
                  value={scope}
                  onChange={(e) => setScope(e.target.value as 'full' | 'category')}
                >
                  <option value="full">{isAr ? 'جرد شامل لجميع الأصناف' : 'Full Branch Count'}</option>
                  <option value="category">{isAr ? 'جرد تصنيف محدد' : 'Specific Category'}</option>
                </StyledSelect>
              </FormField>

              {scope === 'category' && (
                <FormField htmlFor="stk-cat" required label={isAr ? 'التصنيف' : 'Category'}>
                  <StyledSelect
                    id="stk-cat"
                    required
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                  >
                    <option value="">{isAr ? 'اختر التصنيف...' : 'Select category...'}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {isAr ? c.name_ar : c.name_en}
                      </option>
                    ))}
                  </StyledSelect>
                </FormField>
              )}

              <FormField htmlFor="stk-notes" label={isAr ? 'ملاحظات الجرد' : 'Notes'}>
                <Textarea id="stk-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </FormField>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStartOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" loading={starting}>
                <ClipboardCheck className="h-4 w-4" />
                {isAr ? 'بدء العد الآن' : 'Start Counting'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Wide 2XL Counting Sheet */}
      <Sheet open={activeStocktake !== null} onOpenChange={(open) => !open && setActiveStocktake(null)}>
        <SheetContent size="2xl">
          {activeStocktake && (
            <>
              <SheetHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <SheetTitle className="tabular-nums">{activeStocktake.stocktake_number}</SheetTitle>
                    <SheetDescription>
                      {isAr ? activeStocktake.branch?.name_ar : activeStocktake.branch?.name_en} •{' '}
                      {formatHumanDateTime(activeStocktake.snapshot_taken_at, locale)}
                    </SheetDescription>
                  </div>
                  <Badge dot variant={activeStocktake.status === 'posted' ? 'success' : 'info'}>
                    {stocktakeStatusLabel(activeStocktake.status, isAr)}
                  </Badge>
                </div>
              </SheetHeader>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4">
                {/* Fast Barcode Scanner Bar */}
                {isEditable && canManage && (
                  <form
                    onSubmit={handleBarcodeScan}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-brand-primary/30 bg-brand-primary-soft/30 p-3"
                  >
                    <Barcode className="h-5 w-5 text-brand-primary" />
                    <Input
                      aria-label={isAr ? 'امسح الباركود هنا لإضافة +1 فوراً' : 'Scan barcode here to add +1'}
                      placeholder={isAr ? 'امسح الباركود هنا لإضافة +1 فوراً...' : 'Scan barcode or item code to add +1...'}
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      className="flex-1 bg-surface-card"
                    />
                    <Button type="submit" variant="primary" size="sm">
                      {isAr ? 'إضافة +1' : 'Add +1'}
                    </Button>
                  </form>
                )}

                {/* Live Variance Summary Banner */}
                <Grid cols={12} gap="sm">
                  <GridItem colSpan={12} smColSpan={4}>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                        {isAr ? 'إجمالي الزيادات' : 'Total Gains'}
                      </div>
                      <div className="mt-1 text-base font-bold text-emerald-800 dark:text-emerald-200">
                        <FinancialAmount
                          amount={isEditable ? liveSummary.gainVal : activeStocktake.total_gain_value}
                          currency={currency}
                          locale={amountLocale}
                        />
                      </div>
                    </div>
                  </GridItem>
                  <GridItem colSpan={12} smColSpan={4}>
                    <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900 dark:bg-rose-950/30">
                      <div className="text-[11px] text-rose-700 dark:text-rose-300">
                        {isAr ? 'إجمالي العجز' : 'Total Shrinkage'}
                      </div>
                      <div className="mt-1 text-base font-bold text-rose-800 dark:text-rose-200">
                        <FinancialAmount
                          amount={isEditable ? liveSummary.lossVal : activeStocktake.total_loss_value}
                          currency={currency}
                          locale={amountLocale}
                        />
                      </div>
                    </div>
                  </GridItem>
                  <GridItem colSpan={12} smColSpan={4}>
                    <div className="rounded-xl border border-edge-subtle bg-surface-muted/50 p-3">
                      <div className="text-[11px] text-ink-muted">
                        {isAr ? 'صافي أثر الفروقات' : 'Net Variance Impact'}
                      </div>
                      <div className="mt-1 text-base font-bold text-ink-primary">
                        <FinancialAmount
                          amount={isEditable ? liveSummary.netVal : activeStocktake.net_variance_value}
                          currency={currency}
                          locale={amountLocale}
                        />
                      </div>
                    </div>
                  </GridItem>
                </Grid>

                {activeStocktake.adjustment_journal && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50/60 p-3 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                    {isAr ? 'تم ترحيل قيد التسوية المحاسبي رقم:' : 'Adjustment journal entry posted:'}{' '}
                    <span className="font-mono font-bold">{activeStocktake.adjustment_journal.entry_number}</span>
                  </div>
                )}

                {/* Drift-Safe Counting Table */}
                <div className="overflow-x-auto rounded-xl border border-edge-subtle bg-surface-card">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-edge-subtle bg-surface-muted/50 text-xs text-ink-muted">
                        <th className="px-3 py-2.5 text-start">{isAr ? 'المنتج' : 'Product'}</th>
                        <th className="px-3 py-2.5 text-end">{isAr ? 'رصيد بداية الجرد' : 'Snapshot'}</th>
                        <th className="px-3 py-2.5 text-end">{isAr ? 'الحركات أثناء الجرد' : 'Live Drift'}</th>
                        <th className="px-3 py-2.5 text-end">{isAr ? 'الرصيد المتوقع' : 'Expected'}</th>
                        <th className="px-3 py-2.5 text-end">{isAr ? 'الجرد الفعلي' : 'Actual Count'}</th>
                        <th className="px-3 py-2.5 text-end">{isAr ? 'الفارق' : 'Variance'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-edge-subtle/60">
                      {(activeStocktake.lines ?? []).map((line) => {
                        const expected = Number(line.expected_qty_at_post);
                        const rawVal = countedMap[line.id];
                        const hasCount = rawVal !== undefined && rawVal !== '';
                        const variance = isEditable
                          ? (hasCount ? Number(rawVal) - expected : 0)
                          : Number(line.variance_qty);
                        const varianceMoney = isEditable
                          ? variance * Number(line.unit_cost)
                          : Number(line.variance_value);

                        return (
                          <tr key={line.id}>
                            <td className="px-3 py-2.5 text-start">
                              <div className="font-medium text-ink-primary">
                                {isAr ? line.item?.name_ar : line.item?.name_en}
                              </div>
                              <div className="font-mono text-[11px] text-ink-muted">
                                {line.item?.sku}
                                {line.batch ? ` · ${line.batch.batch_number}` : ''}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-end tabular-nums">{Number(line.system_qty_snapshot).toFixed(2)}</td>
                            <td className="px-3 py-2.5 text-end tabular-nums text-sky-600">
                              {Number(line.movement_delta_during_count) > 0 ? '+' : ''}
                              {Number(line.movement_delta_during_count).toFixed(2)}
                            </td>
                            <td className="px-3 py-2.5 text-end font-semibold tabular-nums">{expected.toFixed(2)}</td>
                            <td className="px-3 py-2.5 text-end">
                              {isEditable && canManage ? (
                                <Input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  aria-label={`${isAr ? 'الكمية الفعلية لـ' : 'Actual count for'} ${line.item?.name_ar ?? line.item?.sku}`}
                                  value={countedMap[line.id] ?? ''}
                                  onChange={(e) =>
                                    setCountedMap((prev) => ({ ...prev, [line.id]: e.target.value }))
                                  }
                                  className="ms-auto h-8 w-24 text-end tabular-nums"
                                />
                              ) : (
                                <span className="font-semibold tabular-nums">
                                  {line.counted_qty !== null && line.counted_qty !== undefined
                                    ? Number(line.counted_qty).toFixed(2)
                                    : '—'}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-end tabular-nums">
                              {hasCount || !isEditable ? (
                                <div className="flex flex-col items-end">
                                  <span
                                    className={`font-bold ${
                                      variance < 0
                                        ? 'text-rose-600'
                                        : variance > 0
                                          ? 'text-emerald-600'
                                          : 'text-ink-muted'
                                    }`}
                                  >
                                    {variance > 0 ? '+' : ''}
                                    {variance.toFixed(2)}
                                  </span>
                                  <span className="text-[11px] text-ink-muted">
                                    <FinancialAmount
                                      amount={varianceMoney.toFixed(4)}
                                      currency={currency}
                                      locale={amountLocale}
                                    />
                                  </span>
                                </div>
                              ) : (
                                <span className="text-xs text-ink-muted">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <DocumentChatter entityType="stocktake" entityId={activeStocktake.id} />
              </div>

              <SheetFooter className="flex flex-wrap items-center justify-between gap-2">
                <Button variant="outline" onClick={() => setActiveStocktake(null)}>
                  {isAr ? 'إغلاق' : 'Close'}
                </Button>
                <div className="flex flex-wrap items-center gap-2">
                  {isEditable && canManage && (
                    <Button variant="outline" loading={savingCounts} onClick={() => void handleSaveCounts()}>
                      <Save className="h-4 w-4" />
                      {isAr ? 'حفظ الكميات المعدودة' : 'Save Counts'}
                    </Button>
                  )}
                  {isEditable && canPost && (
                    <Button variant="primary" loading={posting} onClick={() => void handlePostStocktake()}>
                      <CheckCircle2 className="h-4 w-4" />
                      {isAr ? 'اعتماد الجرد وترحيل قيد التسوية' : 'Post Count & Adjustment'}
                    </Button>
                  )}
                </div>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
