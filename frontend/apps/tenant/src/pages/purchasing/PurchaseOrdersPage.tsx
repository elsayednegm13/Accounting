import * as React from 'react';
import {
  ArrowRightLeft,
  Ban,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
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
  StatusRibbon,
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
  type CostCenterDto,
  type ItemDto,
  type PurchaseOrderDto,
  type TenantBranch,
} from '../../lib/api';

interface PoDraftLine {
  uid: string;
  item_id: string;
  description: string;
  quantity: string;
  unit_cost: string;
  tax_rate: string;
}

function poStatusMeta(
  status: PurchaseOrderDto['status'],
  isAr: boolean
): { label: string; variant: 'default' | 'info' | 'success' | 'warning' | 'danger' } {
  switch (status) {
    case 'approved':
      return { label: isAr ? 'معتمد' : 'Approved', variant: 'info' };
    case 'partially_received':
      return { label: isAr ? 'استلام جزئي' : 'Partially Received', variant: 'warning' };
    case 'received':
      return { label: isAr ? 'تم الاستلام' : 'Received', variant: 'success' };
    case 'cancelled':
      return { label: isAr ? 'ملغى' : 'Cancelled', variant: 'danger' };
    default:
      return { label: isAr ? 'مسودة' : 'Draft', variant: 'default' };
  }
}

export function PurchaseOrdersPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const locale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap, activeBranchFilter, lockedBranchId, hasFeature, hasPermission, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const canManage = hasPermission('purchasing.manage') && !isReadOnly;

  const [orders, setOrders] = React.useState<PurchaseOrderDto[]>([]);
  const [branches, setBranches] = React.useState<TenantBranch[]>([]);
  const [suppliers, setSuppliers] = React.useState<ContactDto[]>([]);
  const [items, setItems] = React.useState<ItemDto[]>([]);
  const [costCenters, setCostCenters] = React.useState<CostCenterDto[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [statusFilter, setStatusFilter] = React.useState<string>('all');

  // Create Dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [branchId, setBranchId] = React.useState('');
  const [supplierId, setSupplierId] = React.useState('');
  const [costCenterId, setCostCenterId] = React.useState('');
  const [orderDate, setOrderDate] = React.useState(() => formatLocalIsoDate());
  const [expectedDate, setExpectedDate] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [lines, setLines] = React.useState<PoDraftLine[]>([
    { uid: 'l1', item_id: '', description: '', quantity: '1', unit_cost: '0', tax_rate: '15' },
  ]);
  const [saving, setSaving] = React.useState(false);

  // Detail Sheet
  const [selected, setSelected] = React.useState<PurchaseOrderDto | null>(null);
  const [acting, setActing] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [ordRes, brRes, contRes, itmRes, ccRes] = await Promise.all([
        tenantApi.listPurchaseOrders({ branch_id: activeBranchFilter }),
        tenantApi.listBranches().catch(() => ({ branches: [] })),
        tenantApi.listContacts().catch(() => ({ contacts: [] })),
        tenantApi.listItems({ type: 'product' }).catch(() => ({ items: [] })),
        hasFeature('accounting_suite')
          ? tenantApi.listCostCenters({ is_active: true }).catch(() => ({ cost_centers: [] }))
          : Promise.resolve({ cost_centers: [] }),
      ]);
      setOrders(ordRes.orders);
      setBranches(brRes.branches);
      const sups = contRes.contacts.filter((c) => c.type === 'supplier' || c.type === 'both');
      setSuppliers(sups);
      setItems(itmRes.items.filter((i) => i.item_structure !== 'variable_parent' && i.item_structure !== 'composite'));
      setCostCenters(ccRes.cost_centers);
      const defaultBr = lockedBranchId ?? activeBranchFilter ?? brRes.branches.find((b) => b.is_main)?.id ?? brRes.branches[0]?.id;
      if (defaultBr) setBranchId(defaultBr);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل أوامر الشراء' : 'Failed to load orders');
    } finally {
      setLoading(false);
    }
  }, [activeBranchFilter, hasFeature, lockedBranchId]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const counts = React.useMemo(() => {
    const c = { all: orders.length, draft: 0, approved: 0, partially_received: 0, received: 0 };
    for (const o of orders) {
      if (o.status === 'draft') c.draft += 1;
      else if (o.status === 'approved') c.approved += 1;
      else if (o.status === 'partially_received') c.partially_received += 1;
      else if (o.status === 'received') c.received += 1;
    }
    return c;
  }, [orders]);

  const filteredOrders = React.useMemo(
    () => (statusFilter === 'all' ? orders : orders.filter((o) => o.status === statusFilter)),
    [orders, statusFilter]
  );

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

  const openDetail = async (po: PurchaseOrderDto): Promise<void> => {
    setSelected(po);
    try {
      const res = await tenantApi.getPurchaseOrder(po.id);
      setSelected(res.order);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر فتح أمر الشراء' : 'Failed to load order');
    }
  };

  const handleCreate = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const validLines = lines.filter((l) => l.item_id && Number(l.quantity) > 0);
    if (!supplierId || validLines.length === 0) {
      notify.warning(isAr ? 'اختر المورد وأضف بنداً واحداً على الأقل' : 'Select a supplier and at least one item');
      return;
    }
    setSaving(true);
    try {
      const res = await tenantApi.createPurchaseOrder({
        branch_id: branchId || undefined,
        contact_id: supplierId,
        cost_center_id: costCenterId || null,
        order_date: orderDate,
        expected_date: expectedDate || null,
        notes: notes.trim() || null,
        lines: validLines.map((l) => ({
          item_id: l.item_id,
          description: l.description.trim() || undefined,
          quantity: l.quantity,
          unit_cost: l.unit_cost,
          tax_rate: l.tax_rate,
        })),
      });
      notify.success(isAr ? `تم إنشاء أمر الشراء (${res.order.po_number})` : `Order ${res.order.po_number} created`);
      setCreateOpen(false);
      setNotes('');
      setLines([{ uid: 'l1', item_id: '', description: '', quantity: '1', unit_cost: '0', tax_rate: '15' }]);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إنشاء أمر الشراء' : 'Failed to create order');
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (po: PurchaseOrderDto): Promise<void> => {
    setActing(true);
    try {
      const res = await tenantApi.approvePurchaseOrder(po.id);
      setSelected(res.order);
      notify.success(isAr ? 'تم اعتماد أمر الشراء بنجاح' : 'Purchase order approved');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر الاعتماد' : 'Approval failed');
    } finally {
      setActing(false);
    }
  };

  const handleConvert = async (po: PurchaseOrderDto): Promise<void> => {
    setActing(true);
    try {
      const res = await tenantApi.convertPurchaseOrderToBill(po.id);
      notify.success(
        isAr
          ? `تم تحويل أمر الشراء إلى مسودة فاتورة مشتريات (${res.bill.bill_number})`
          : `Converted to draft purchase bill ${res.bill.bill_number}`
      );
      await openDetail(po);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر التحويل' : 'Conversion failed');
    } finally {
      setActing(false);
    }
  };

  const handleCancel = async (po: PurchaseOrderDto): Promise<void> => {
    setActing(true);
    try {
      const res = await tenantApi.cancelPurchaseOrder(po.id);
      setSelected(res.order);
      notify.success(isAr ? 'تم إلغاء أمر الشراء' : 'Purchase order cancelled');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر الإلغاء' : 'Cancel failed');
    } finally {
      setActing(false);
    }
  };

  const columns: DataTableColumn<PurchaseOrderDto>[] = [
    {
      key: 'po_number',
      header: isAr ? 'رقم أمر الشراء' : 'Order #',
      accessor: (r) => r.po_number,
      cell: (r) => (
        <button
          type="button"
          onClick={() => void openDetail(r)}
          className="font-mono text-xs font-bold text-brand-primary hover:underline cursor-pointer tabular-nums"
        >
          {r.po_number}
        </button>
      ),
    },
    {
      key: 'supplier',
      header: isAr ? 'المورد' : 'Supplier',
      accessor: (r) => `${r.contact?.name_ar ?? ''} ${r.contact?.name_en ?? ''}`,
      cell: (r) => (
        <div className="text-start">
          <p className="font-medium text-ink-primary">{isAr ? r.contact?.name_ar : r.contact?.name_en}</p>
          <p className="text-xs text-ink-muted">{isAr ? r.branch?.name_ar : r.branch?.name_en}</p>
        </div>
      ),
    },
    {
      key: 'order_date',
      header: isAr ? 'تاريخ الأمر' : 'Order Date',
      cell: (r) => <span className="text-xs text-ink-secondary">{formatHumanDate(r.order_date, locale)}</span>,
    },
    {
      key: 'total',
      header: isAr ? 'الإجمالي شامل الضريبة' : 'Total',
      numeric: true,
      cell: (r) => <FinancialAmount amount={r.total} currency={currency} locale={locale} className="font-semibold" />,
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (r) => {
        const meta = poStatusMeta(r.status, isAr);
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
        title={isAr ? 'أوامر الشراء المخزنية' : 'Purchase Orders'}
        subtitle={
          isAr
            ? 'أصدر طلبات الشراء للموردين واعتمدها وحوّلها بضغطة زر إلى فواتير مشتريات واستلام مخزني.'
            : 'Issue supplier procurement orders, approve them, and convert remaining items into inventory bills.'
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void loadAll()} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </Button>
            {canManage && (
              <Button size="sm" data-testid="new-po-btn" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'أمر شراء جديد' : 'New Purchase Order'}</span>
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button type="button" onClick={() => setStatusFilter('all')} className="text-start cursor-pointer">
          <KpiCard title={isAr ? 'إجمالي أوامر الشراء' : 'Total Orders'} value={String(counts.all)} icon={<ShoppingBag className="h-5 w-5" />} accentTone="brand" />
        </button>
        <button type="button" onClick={() => setStatusFilter('approved')} className="text-start cursor-pointer">
          <KpiCard title={isAr ? 'معتمدة بانتظار الاستلام' : 'Approved'} value={String(counts.approved)} icon={<FileCheck2 className="h-5 w-5" />} accentTone="sky" />
        </button>
        <button type="button" onClick={() => setStatusFilter('partially_received')} className="text-start cursor-pointer">
          <KpiCard title={isAr ? 'استلام جزئي' : 'Partially Received'} value={String(counts.partially_received)} icon={<Clock className="h-5 w-5" />} accentTone="amber" />
        </button>
        <button type="button" onClick={() => setStatusFilter('received')} className="text-start cursor-pointer">
          <KpiCard title={isAr ? 'مكتملة الاستلام' : 'Fully Received'} value={String(counts.received)} icon={<CheckCircle2 className="h-5 w-5" />} accentTone="emerald" />
        </button>
      </div>

      {/* Smart Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: 'all', ar: 'الكل', en: 'All', count: counts.all },
            { key: 'draft', ar: 'مسودة', en: 'Draft', count: counts.draft },
            { key: 'approved', ar: 'معتمد', en: 'Approved', count: counts.approved },
            { key: 'partially_received', ar: 'استلام جزئي', en: 'Partial', count: counts.partially_received },
            { key: 'received', ar: 'تم الاستلام', en: 'Received', count: counts.received },
          ] as const
        ).map((pill) => {
          const active = statusFilter === pill.key;
          return (
            <button
              key={pill.key}
              type="button"
              onClick={() => setStatusFilter(pill.key)}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                active
                  ? 'border-brand-primary bg-brand-primary text-brand-primary-foreground'
                  : 'border-edge-subtle bg-surface-card text-ink-secondary hover:border-edge-strong'
              }`}
            >
              <span>{isAr ? pill.ar : pill.en}</span>
              <span className="rounded-full bg-surface-muted/80 px-1.5 py-0.5 text-[11px] font-bold text-ink-primary tabular-nums">
                {pill.count}
              </span>
            </button>
          );
        })}
      </div>

      <SectionCard title={isAr ? 'سجل أوامر الشراء' : 'Purchase Orders Directory'}>
        {filteredOrders.length === 0 && !loading ? (
          <EmptyState
            icon={<ShoppingBag className="h-8 w-8" />}
            title={isAr ? 'لا توجد أوامر شراء مطابقة' : 'No purchase orders found'}
            description={isAr ? 'أنشئ أول أمر شراء للموردين لبدء دورة التوريد المخزنية.' : 'Create your first purchase order.'}
          />
        ) : (
          <DataTable
            data={filteredOrders}
            columns={columns}
            getRowKey={(r) => r.id}
            loading={loading}
            searchPlaceholder={isAr ? 'ابحث برقم أمر الشراء أو اسم المورد...' : 'Search by order number or supplier...'}
          />
        )}
      </SectionCard>

      {/* Create Purchase Order Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إنشاء أمر شراء جديد' : 'Create Purchase Order'}</DialogTitle>
            <DialogDescription>
              {isAr ? 'حدد المورد والفرع المستلم والمنتجات المطلوبة مع حساب تلقائي لضريبة المدخلات.' : 'Select supplier, destination branch, and order lines.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreate(e)} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="space-y-4">
              <Grid cols={12} gap="sm">
                <GridItem colSpan={12} smColSpan={4}>
                  <Label htmlFor="po-supplier" required>{isAr ? 'المورد' : 'Supplier'}</Label>
                  <SmartCombobox
                    id="po-supplier"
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
                  <Label htmlFor="po-branch" required>{isAr ? 'الفرع المستلم' : 'Receiving Branch'}</Label>
                  <StyledSelect
                    id="po-branch"
                    wrapperClassName="mt-1"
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
                </GridItem>
                <GridItem colSpan={12} smColSpan={4}>
                  <Label htmlFor="po-cc">{isAr ? 'مركز التكلفة (اختياري)' : 'Cost Center'}</Label>
                  <SmartCombobox
                    id="po-cc"
                    className="mt-1"
                    placeholder={isAr ? 'بدون مركز تكلفة' : 'None'}
                    value={costCenterId}
                    options={costCenters.map((cc) => ({
                      value: cc.id,
                      label: `${cc.code} — ${isAr ? cc.name_ar : cc.name_en}`,
                      sublabel: cc.code,
                    }))}
                    onChange={(val) => setCostCenterId(val)}
                  />
                </GridItem>
              </Grid>

              <Grid cols={12} gap="sm">
                <GridItem colSpan={12} smColSpan={6}>
                  <Label htmlFor="po-date" required>{isAr ? 'تاريخ أمر الشراء' : 'Order Date'}</Label>
                  <Input id="po-date" type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} required dir="ltr" className="mt-1" />
                </GridItem>
                <GridItem colSpan={12} smColSpan={6}>
                  <Label htmlFor="po-expected">{isAr ? 'تاريخ التسليم المتوقع' : 'Expected Delivery'}</Label>
                  <Input id="po-expected" type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} dir="ltr" className="mt-1" />
                </GridItem>
              </Grid>

              <div className="space-y-2 rounded-xl border border-edge-subtle bg-surface-muted/35 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-ink-primary">{isAr ? 'بنود المنتجات المطلوبة' : 'Order Lines'}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        { uid: `l-${Date.now()}`, item_id: '', description: '', quantity: '1', unit_cost: '0', tax_rate: '15' },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isAr ? 'إضافة بند' : 'Add Line'}</span>
                  </Button>
                </div>

                {lines.map((line, idx) => (
                  <div key={line.uid} className="grid grid-cols-12 items-end gap-2">
                    <div className="col-span-5">
                      <Label className="text-[11px]">{isAr ? 'المنتج' : 'Product'}</Label>
                      <SmartCombobox
                        size="sm"
                        className="mt-1"
                        aria-label={`${isAr ? 'المنتج' : 'Product'} ${idx + 1}`}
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
                                  }
                                : row
                            )
                          );
                        }}
                      />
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
                      <Label className="text-[11px]">{isAr ? 'التكلفة' : 'Unit Cost'}</Label>
                      <Input
                        aria-label={`${isAr ? 'التكلفة' : 'Cost'} ${idx + 1}`}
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
                ))}

                <div className="flex flex-wrap items-center justify-end gap-6 border-t border-edge-subtle pt-3 text-xs">
                  <div>
                    <span className="text-ink-muted">{isAr ? 'الصافي:' : 'Taxable:'} </span>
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
                <Label htmlFor="po-notes">{isAr ? 'ملاحظات للمورد' : 'Notes'}</Label>
                <Textarea id="po-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1" />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" data-testid="submit-po-btn" loading={saving}>
                {isAr ? 'حفظ أمر الشراء' : 'Save Purchase Order'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Wide 2XL Order Detail Sheet */}
      <Sheet open={selected !== null} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent size="2xl">
          {selected && (
            <>
              <SheetHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <SheetTitle className="tabular-nums">{selected.po_number}</SheetTitle>
                    <SheetDescription>
                      {isAr ? selected.contact?.name_ar : selected.contact?.name_en} · {isAr ? selected.branch?.name_ar : selected.branch?.name_en}
                    </SheetDescription>
                  </div>
                  <Badge dot variant={poStatusMeta(selected.status, isAr).variant}>
                    {poStatusMeta(selected.status, isAr).label}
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
                        { id: 'approved', label: isAr ? 'معتمد' : 'Approved' },
                        { id: 'partially_received', label: isAr ? 'استلام جزئي' : 'Partial' },
                        { id: 'received', label: isAr ? 'تم الاستلام' : 'Received' },
                      ]}
                    />
                  }
                  itemsSection={
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-edge-subtle text-ink-muted">
                            <th className="py-2 text-start">{isAr ? 'المنتج' : 'Product'}</th>
                            <th className="py-2 text-end">{isAr ? 'المطلوب' : 'Ordered'}</th>
                            <th className="py-2 text-end">{isAr ? 'المستلم' : 'Received'}</th>
                            <th className="py-2 text-end">{isAr ? 'التكلفة' : 'Unit Cost'}</th>
                            <th className="py-2 text-end">{isAr ? 'الإجمالي' : 'Total'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-edge-subtle/60">
                          {(selected.lines ?? []).map((line) => (
                            <tr key={line.id}>
                              <td className="py-2 text-start font-medium text-ink-primary">{line.description}</td>
                              <td className="py-2 text-end tabular-nums">{Number(line.quantity).toFixed(2)}</td>
                              <td className="py-2 text-end tabular-nums text-emerald-600 font-semibold">
                                {Number(line.received_quantity).toFixed(2)}
                              </td>
                              <td className="py-2 text-end">
                                <FinancialAmount amount={line.unit_cost} currency={currency} locale={locale} />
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
                        <span className="text-ink-secondary">{isAr ? 'الخاضع للضريبة' : 'Taxable'}</span>
                        <FinancialAmount amount={selected.taxable_amount} currency={currency} locale={locale} />
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink-secondary">{isAr ? 'ضريبة القيمة المضافة' : 'Input Tax'}</span>
                        <FinancialAmount amount={selected.tax_total} currency={currency} locale={locale} />
                      </div>
                      <div className="flex justify-between border-t border-edge-subtle pt-1.5 text-sm font-bold text-brand-primary">
                        <span>{isAr ? 'الإجمالي النهائي' : 'Grand Total'}</span>
                        <FinancialAmount amount={selected.total} currency={currency} locale={locale} />
                      </div>
                    </div>
                  }
                />

                <DocumentChatter entityType="purchase_order" entityId={selected.id} isReadOnly={isReadOnly} />
              </SheetBody>

              <SheetFooter className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void tenantApi.downloadPurchaseOrderPdf(selected.id, selected.po_number)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isAr ? 'تحميل ملف الطباعة' : 'Download Printable File'}</span>
                  </Button>
                  {canManage && selected.status === 'draft' && (
                    <Button type="button" size="sm" loading={acting} onClick={() => void handleApprove(selected)}>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{isAr ? 'اعتماد الأمر' : 'Approve Order'}</span>
                    </Button>
                  )}
                  {canManage && (selected.status === 'approved' || selected.status === 'partially_received') && (
                    <Button type="button" size="sm" loading={acting} onClick={() => void handleConvert(selected)}>
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      <span>{isAr ? 'تحويل إلى فاتورة مشتريات' : 'Convert to Purchase Bill'}</span>
                    </Button>
                  )}
                  {canManage && (selected.status === 'draft' || selected.status === 'approved') && (
                    <Button type="button" size="sm" variant="outline" loading={acting} onClick={() => void handleCancel(selected)}>
                      <Ban className="h-3.5 w-3.5" />
                      <span>{isAr ? 'إلغاء الأمر' : 'Cancel'}</span>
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
