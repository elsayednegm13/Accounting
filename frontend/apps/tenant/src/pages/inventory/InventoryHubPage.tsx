import * as React from 'react';
import {
  AlertTriangle,
  Boxes,
  CalendarClock,
  CheckCircle2,
  Plus,
  RefreshCw,
  Truck,
  XCircle,
} from 'lucide-react';
import { formatHumanDate, formatLocalIsoDate } from '@accounting/shared';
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
  KpiCard,
  PageHeader,
  SectionCard,
  StaggerGrid,
  StyledSelect,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { useTenantAuth } from '../../context/TenantAuthContext';
import {
  asGccCurrency,
  tenantApi,
  type BranchItemStockDto,
  type InventoryOverviewDto,
  type ItemBatchDto,
  type ItemDto,
  type TenantBranch,
} from '../../lib/api';

type StockHealthFilter = 'all' | 'healthy' | 'low_stock' | 'out_of_stock';
type ExpiryRadarTab = 'expired' | '30' | '60' | '90';

export function InventoryHubPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const locale = isAr ? 'ar' : 'en';
  const amountLocale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap, activeBranchFilter, lockedBranchId, hasPermission, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const canManage = hasPermission('inventory.manage') && !isReadOnly;

  const [loading, setLoading] = React.useState(true);
  const [overview, setOverview] = React.useState<InventoryOverviewDto | null>(null);
  const [stocks, setStocks] = React.useState<BranchItemStockDto[]>([]);
  const [branches, setBranches] = React.useState<TenantBranch[]>([]);
  const [items, setItems] = React.useState<ItemDto[]>([]);

  const [branchFilter, setBranchFilter] = React.useState(activeBranchFilter ?? '');

  React.useEffect(() => {
    setBranchFilter(lockedBranchId ?? activeBranchFilter ?? '');
  }, [activeBranchFilter, lockedBranchId]);
  const [healthFilter, setHealthFilter] = React.useState<StockHealthFilter>('all');
  const [radarBucket, setRadarBucket] = React.useState<ExpiryRadarTab>('30');
  const [activeTab, setActiveTab] = React.useState('stocks');

  // Receive Batch Dialog
  const [batchDialogOpen, setBatchDialogOpen] = React.useState(false);
  const [savingBatch, setSavingBatch] = React.useState(false);
  const [batchForm, setBatchForm] = React.useState({
    item_id: '',
    branch_id: '',
    batch_number: '',
    manufacture_date: '',
    expiry_date: '',
    quantity: '10',
    unit_cost: '0',
    notes: '',
  });

  const loadAll = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const [ovRes, stRes, brRes, itRes] = await Promise.all([
        tenantApi.getInventoryOverview({ branch_id: branchFilter || undefined }),
        tenantApi.listBranchStocks({ branch_id: branchFilter || undefined }),
        tenantApi.listBranches().catch(() => ({ branches: [] })),
        tenantApi.listItems({ type: 'product' }).catch(() => ({ items: [] })),
      ]);
      setOverview(ovRes);
      setStocks(stRes.stocks);
      setBranches(brRes.branches);
      setItems(itRes.items.filter((i) => i.track_inventory && i.item_structure !== 'variable_parent'));
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل بيانات المخزون' : 'Failed to load inventory');
    } finally {
      setLoading(false);
    }
  }, [branchFilter]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const stockCounts = React.useMemo(() => {
    let healthy = 0;
    let low = 0;
    let out = 0;
    for (const row of stocks) {
      const qty = Number(row.quantity);
      const reorder = Number(row.reorder_level || row.item?.reorder_level || 0);
      if (qty <= 0) out += 1;
      else if (reorder > 0 && qty <= reorder) low += 1;
      else healthy += 1;
    }
    return { all: stocks.length, healthy, low, out };
  }, [stocks]);

  const filteredStocks = React.useMemo(() => {
    if (healthFilter === 'all') return stocks;
    return stocks.filter((row) => {
      const qty = Number(row.quantity);
      const reorder = Number(row.reorder_level || row.item?.reorder_level || 0);
      if (healthFilter === 'out_of_stock') return qty <= 0;
      if (healthFilter === 'low_stock') return qty > 0 && reorder > 0 && qty <= reorder;
      return qty > 0 && (reorder <= 0 || qty > reorder);
    });
  }, [stocks, healthFilter]);

  const radarBatches = React.useMemo((): ItemBatchDto[] => {
    if (!overview) return [];
    if (radarBucket === 'expired') return overview.expired_batches;
    if (radarBucket === '30') return overview.expiring_30;
    if (radarBucket === '60') return overview.expiring_60;
    return overview.expiring_90;
  }, [overview, radarBucket]);

  const openReceiveBatch = (): void => {
    const firstItem = items.find((i) => i.track_batch_expiry) ?? items[0];
    const mainBranch = branches.find((b) => b.is_main) ?? branches[0];
    setBatchForm({
      item_id: firstItem?.id ?? '',
      branch_id: branchFilter || mainBranch?.id || '',
      batch_number: `LOT-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 900))}`,
      manufacture_date: formatLocalIsoDate(),
      expiry_date: formatLocalIsoDate(new Date(Date.now() + 180 * 86_400_000)),
      quantity: '10',
      unit_cost: firstItem ? String(Number(firstItem.cost_price)) : '0',
      notes: '',
    });
    setBatchDialogOpen(true);
  };

  const handleSaveBatch = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSavingBatch(true);
    try {
      await tenantApi.createItemBatch({
        item_id: batchForm.item_id,
        branch_id: batchForm.branch_id || null,
        batch_number: batchForm.batch_number.trim(),
        manufacture_date: batchForm.manufacture_date || null,
        expiry_date: batchForm.expiry_date,
        quantity: batchForm.quantity,
        unit_cost: batchForm.unit_cost,
        notes: batchForm.notes || undefined,
      });
      notify.success(
        isAr
          ? 'تم استلام التشغيلة وتحديث متوسط التكلفة المرجح بنجاح'
          : 'Batch received and weighted average cost updated'
      );
      setBatchDialogOpen(false);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ التشغيلة' : 'Failed to receive batch');
    } finally {
      setSavingBatch(false);
    }
  };

  const stockColumns: DataTableColumn<BranchItemStockDto>[] = [
    {
      key: 'item',
      header: isAr ? 'المنتج ورمز الصنف' : 'Product & Code',
      cell: (row) => (
        <div className="text-start">
          <div className="font-semibold text-ink-primary">
            {isAr ? row.item?.name_ar ?? '—' : row.item?.name_en ?? '—'}
          </div>
          <div className="font-mono text-[11px] text-ink-muted">{row.item?.sku}</div>
        </div>
      ),
    },
    {
      key: 'branch',
      header: isAr ? 'الفرع / المستودع' : 'Branch',
      cell: (row) => (
        <span className="text-sm text-ink-secondary">
          {isAr ? row.branch?.name_ar ?? '—' : row.branch?.name_en ?? '—'}
        </span>
      ),
    },
    {
      key: 'quantity',
      header: isAr ? 'الكمية المتوفرة' : 'On Hand',
      cell: (row) => <span className="font-bold tabular-nums">{Number(row.quantity).toFixed(2)}</span>,
    },
    {
      key: 'avg_cost',
      header: isAr ? 'متوسط التكلفة' : 'Avg Cost',
      cell: (row) => (
        <FinancialAmount amount={row.avg_cost} currency={currency} locale={amountLocale} />
      ),
    },
    {
      key: 'value',
      header: isAr ? 'قيمة المخزون' : 'Stock Value',
      cell: (row) => {
        const val = Math.max(0, Number(row.quantity) * Number(row.avg_cost));
        return <FinancialAmount amount={val.toFixed(4)} currency={currency} locale={amountLocale} />;
      },
    },
    {
      key: 'health',
      header: isAr ? 'صحة المخزون' : 'Stock Health',
      cell: (row) => {
        const qty = Number(row.quantity);
        const reorder = Number(row.reorder_level || row.item?.reorder_level || 0);
        if (qty <= 0) {
          return (
            <Badge dot variant="danger">
              {isAr ? 'نافذ' : 'Out of Stock'}
            </Badge>
          );
        }
        if (reorder > 0 && qty <= reorder) {
          return (
            <Badge dot variant="warning">
              {isAr ? 'منخفض المخزون' : 'Low Stock'}
            </Badge>
          );
        }
        return (
          <Badge dot variant="success">
            {isAr ? 'متوفر' : 'Healthy'}
          </Badge>
        );
      },
    },
  ];

  const batchColumns: DataTableColumn<ItemBatchDto>[] = [
    {
      key: 'batch_number',
      header: isAr ? 'رقم التشغيلة' : 'Batch #',
      cell: (row) => <span className="font-mono font-semibold text-ink-primary">{row.batch_number}</span>,
    },
    {
      key: 'item',
      header: isAr ? 'المنتج' : 'Product',
      cell: (row) => (
        <div className="text-start">
          <div className="font-medium text-ink-primary">{isAr ? row.item?.name_ar : row.item?.name_en}</div>
          <div className="text-[11px] text-ink-muted">{isAr ? row.branch?.name_ar : row.branch?.name_en}</div>
        </div>
      ),
    },
    {
      key: 'quantity_remaining',
      header: isAr ? 'الكمية المتبقية' : 'Remaining',
      cell: (row) => <span className="font-semibold tabular-nums">{Number(row.quantity_remaining).toFixed(2)}</span>,
    },
    {
      key: 'expiry_date',
      header: isAr ? 'تاريخ الانتهاء' : 'Expiry Date',
      cell: (row) => (
        <span className="text-xs font-medium text-ink-secondary">
          {row.expiry_date ? formatHumanDate(row.expiry_date, locale) : '—'}
        </span>
      ),
    },
    {
      key: 'days_remaining',
      header: isAr ? 'الحالة المتبقية' : 'Status',
      cell: (row) => {
        const days = row.days_remaining ?? 0;
        if (days < 0 || row.status === 'expired') {
          return (
            <Badge dot variant="danger">
              {isAr ? 'منتهية الصلاحية' : 'Expired'}
            </Badge>
          );
        }
        if (days <= 30) {
          return (
            <Badge dot variant="warning">
              {isAr ? `متبقي ${days} يوماً` : `${days}d left`}
            </Badge>
          );
        }
        return (
          <Badge dot variant="info">
            {isAr ? `متبقي ${days} يوماً` : `${days}d left`}
          </Badge>
        );
      },
    },
  ];

  const sum = overview?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'مركز المخزون ورادار الصلاحية' : 'Inventory Hub & Expiry Radar'}
        subtitle={
          isAr
            ? 'رؤية شاملة لأرصدة كل فرع، متوسط التكلفة المرجح، الأصناف المنخفضة، والتشغيلات القريبة من الانتهاء.'
            : 'Real-time multi-branch stock balances, weighted average cost, low stock alerts, and expiry tracking.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StyledSelect
              size="sm"
              wrapperClassName="w-44"
              aria-label={isAr ? 'تصفية حسب الفرع' : 'Filter by branch'}
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
            >
              <option value="">{isAr ? 'جميع الفروع' : 'All Branches'}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {isAr ? b.name_ar : b.name_en}
                </option>
              ))}
            </StyledSelect>
            <Button variant="outline" size="sm" onClick={() => void loadAll()} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              {isAr ? 'تحديث' : 'Refresh'}
            </Button>
            {canManage && (
              <Button variant="primary" size="sm" onClick={openReceiveBatch}>
                <Plus className="h-4 w-4" />
                {isAr ? 'استلام تشغيلة ومخزون' : 'Receive Stock / Batch'}
              </Button>
            )}
          </div>
        }
      />

      <StaggerGrid className="grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title={isAr ? 'إجمالي قيمة المخزون' : 'Total Inventory Value'}
          value={
            <FinancialAmount
              amount={sum?.total_inventory_value ?? '0'}
              currency={currency}
              locale={amountLocale}
            />
          }
          subtitle={isAr ? 'محسوبة بمتوسط التكلفة المرجح' : 'Valued at Weighted Average Cost'}
          icon={<Boxes className="h-4 w-4" />}
          accentTone="emerald"
        />

        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setActiveTab('stocks');
            setHealthFilter('low_stock');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              setActiveTab('stocks');
              setHealthFilter('low_stock');
            }
          }}
          className="cursor-pointer text-start"
        >
          <KpiCard
            title={isAr ? 'أصناف منخفضة المخزون' : 'Low Stock Items'}
            value={sum?.low_stock_count ?? 0}
            subtitle={isAr ? `${sum?.out_of_stock_count ?? 0} أصناف نافذة` : `${sum?.out_of_stock_count ?? 0} out of stock`}
            icon={<AlertTriangle className="h-4 w-4" />}
            accentTone="amber"
          />
        </div>

        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setActiveTab('radar');
            setRadarBucket('30');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              setActiveTab('radar');
              setRadarBucket('30');
            }
          }}
          className="cursor-pointer text-start"
        >
          <KpiCard
            title={isAr ? 'تشغيلات قريبة الانتهاء' : 'Expiring Batches'}
            value={sum?.expiring_60_count ?? 0}
            subtitle={
              isAr
                ? `${sum?.expired_batches_count ?? 0} منتهية · ${sum?.expiring_30_count ?? 0} خلال 30 يوماً`
                : `${sum?.expired_batches_count ?? 0} expired · ${sum?.expiring_30_count ?? 0} within 30d`
            }
            icon={<CalendarClock className="h-4 w-4" />}
            accentTone="rose"
          />
        </div>

        <KpiCard
          title={isAr ? 'تحويلات في الطريق' : 'Transfers In Transit'}
          value={sum?.in_transit_transfers_count ?? 0}
          subtitle={isAr ? 'بضاعة مشحونة بانتظار الاستلام' : 'Shipped & awaiting receipt'}
          icon={<Truck className="h-4 w-4" />}
          accentTone="sky"
        />
      </StaggerGrid>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="stocks">
            <Boxes className="me-1.5 h-4 w-4" />
            {isAr ? 'أرصدة الفروع' : 'Branch Stock Matrix'}
          </TabsTrigger>
          <TabsTrigger value="radar">
            <CalendarClock className="me-1.5 h-4 w-4" />
            {isAr ? 'رادار الصلاحية والتشغيلات' : 'Expiry Radar & Batches'}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="stocks" className="mt-4">
          <SectionCard
            title={isAr ? 'مصفوفة المخزون حسب الفروع' : 'Multi-Branch Inventory Balances'}
            headerAction={
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', ar: 'الكل', en: 'All', count: stockCounts.all },
                    { id: 'healthy', ar: 'متوفر', en: 'Healthy', count: stockCounts.healthy },
                    { id: 'low_stock', ar: 'منخفض المخزون', en: 'Low Stock', count: stockCounts.low },
                    { id: 'out_of_stock', ar: 'نافذ', en: 'Out of Stock', count: stockCounts.out },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setHealthFilter(pill.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      healthFilter === pill.id
                        ? 'border-brand-primary bg-brand-primary-soft text-brand-primary-soft-foreground'
                        : 'border-edge-subtle bg-surface-card text-ink-secondary hover:bg-surface-muted'
                    }`}
                  >
                    <span>{isAr ? pill.ar : pill.en}</span>
                    <span className="tabular-nums font-bold">{pill.count}</span>
                  </button>
                ))}
              </div>
            }
          >
            <DataTable
              columns={stockColumns}
              data={filteredStocks}
              getRowKey={(r) => r.id}
              loading={loading}
              emptyTitle={isAr ? 'لا توجد أرصدة مخزنية مطابقة للفلتر' : 'No matching branch stock rows'}
            />
          </SectionCard>
        </TabsContent>

        <TabsContent value="radar" className="mt-4">
          <SectionCard
            title={isAr ? 'رادار انتهاء الصلاحية — الصرف تلقائياً للأقرب انتهاءً أولاً' : 'Expiry Radar — Earliest Expiry First'}
            headerAction={
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'expired', ar: 'منتهية', en: 'Expired', count: sum?.expired_batches_count ?? 0, icon: XCircle },
                    { id: '30', ar: 'خلال 30 يوماً', en: 'Within 30d', count: sum?.expiring_30_count ?? 0, icon: AlertTriangle },
                    { id: '60', ar: 'خلال 60 يوماً', en: 'Within 60d', count: sum?.expiring_60_count ?? 0, icon: CalendarClock },
                    { id: '90', ar: 'خلال 90 يوماً', en: 'Within 90d', count: sum?.expiring_90_count ?? 0, icon: CheckCircle2 },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRadarBucket(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      radarBucket === tab.id
                        ? 'border-brand-primary bg-brand-primary-soft text-brand-primary-soft-foreground'
                        : 'border-edge-subtle bg-surface-card text-ink-secondary hover:bg-surface-muted'
                    }`}
                  >
                    <span>{isAr ? tab.ar : tab.en}</span>
                    <span className="tabular-nums font-bold">{tab.count}</span>
                  </button>
                ))}
              </div>
            }
          >
            <DataTable
              columns={batchColumns}
              data={radarBatches}
              getRowKey={(r) => r.id}
              loading={loading}
              emptyTitle={isAr ? 'لا توجد تشغيلات ضمن هذه الفترة الزمنية' : 'No batches in this expiry window'}
            />
          </SectionCard>
        </TabsContent>
      </Tabs>

      {/* Receive New Stock Batch Dialog */}
      <Dialog open={batchDialogOpen} onOpenChange={setBatchDialogOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{isAr ? 'استلام تشغيلة ومخزون جديد' : 'Receive New Stock Batch'}</DialogTitle>
            <DialogDescription>
              {isAr
                ? 'يُحدّث النظام متوسط التكلفة المرجح تلقائياً للفرع المستلم بدقة محاسبية كاملة.'
                : 'Weighted average cost is recalculated automatically for the destination branch.'}
            </DialogDescription>
          </DialogHeader>
          <form
            id="inv-batch-form"
            onSubmit={(e) => void handleSaveBatch(e)}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <DialogBody>
              <Grid cols={12} gap="md">
                <GridItem colSpan={12}>
                  <FormField htmlFor="batch-item" required label={isAr ? 'المنتج' : 'Product'}>
                    <StyledSelect
                      id="batch-item"
                      required
                      value={batchForm.item_id}
                      onChange={(e) => setBatchForm((f) => ({ ...f, item_id: e.target.value }))}
                    >
                      <option value="">{isAr ? 'اختر المنتج...' : 'Select product...'}</option>
                      {items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {isAr ? it.name_ar : it.name_en} ({it.sku})
                        </option>
                      ))}
                    </StyledSelect>
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="batch-branch" label={isAr ? 'الفرع المستلم' : 'Branch'}>
                    <StyledSelect
                      id="batch-branch"
                      value={batchForm.branch_id}
                      onChange={(e) => setBatchForm((f) => ({ ...f, branch_id: e.target.value }))}
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {isAr ? b.name_ar : b.name_en}
                        </option>
                      ))}
                    </StyledSelect>
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="batch-number" required label={isAr ? 'رقم التشغيلة' : 'Batch Number'}>
                    <Input
                      id="batch-number"
                      required
                      dir="ltr"
                      value={batchForm.batch_number}
                      onChange={(e) => setBatchForm((f) => ({ ...f, batch_number: e.target.value }))}
                      className="font-mono"
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="batch-qty" required label={isAr ? 'الكمية المستلمة' : 'Quantity'}>
                    <Input
                      id="batch-qty"
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={batchForm.quantity}
                      onChange={(e) => setBatchForm((f) => ({ ...f, quantity: e.target.value }))}
                      className="tabular-nums"
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="batch-cost" required label={isAr ? 'تكلفة الوحدة' : 'Unit Cost'}>
                    <Input
                      id="batch-cost"
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={batchForm.unit_cost}
                      onChange={(e) => setBatchForm((f) => ({ ...f, unit_cost: e.target.value }))}
                      className="tabular-nums"
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="batch-mfg" label={isAr ? 'تاريخ الإنتاج' : 'Manufacture Date'}>
                    <Input
                      id="batch-mfg"
                      type="date"
                      value={batchForm.manufacture_date}
                      onChange={(e) => setBatchForm((f) => ({ ...f, manufacture_date: e.target.value }))}
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="batch-exp" required label={isAr ? 'تاريخ الانتهاء' : 'Expiry Date'}>
                    <Input
                      id="batch-exp"
                      type="date"
                      required
                      value={batchForm.expiry_date}
                      onChange={(e) => setBatchForm((f) => ({ ...f, expiry_date: e.target.value }))}
                    />
                  </FormField>
                </GridItem>
              </Grid>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBatchDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" loading={savingBatch}>
                {isAr ? 'تأكيد الاستلام' : 'Confirm Receipt'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
