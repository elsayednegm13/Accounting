import * as React from 'react';
import {
  ArrowLeftRight,
  Ban,
  CheckCircle2,
  PackageCheck,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Truck,
  Zap,
} from 'lucide-react';
import { formatHumanDate } from '@accounting/shared';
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
  FinancialAmount,
  FormField,
  Grid,
  GridItem,
  Input,
  Label,
  PageHeader,
  SectionCard,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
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
  type ItemDto,
  type StockTransferDto,
  type TenantBranch,
} from '../../lib/api';

function transferStatusLabel(status: StockTransferDto['status'], isAr: boolean): string {
  const map: Record<StockTransferDto['status'], [string, string]> = {
    draft: ['مسودة', 'Draft'],
    in_transit: ['بضاعة في الطريق', 'In Transit'],
    received: ['تم الاستلام', 'Received'],
    cancelled: ['ملغى', 'Cancelled'],
  };
  return (map[status] ?? [status, status])[isAr ? 0 : 1];
}

export function StockTransfersPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const locale = isAr ? 'ar' : 'en';
  const amountLocale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap, activeBranchFilter, lockedBranchId, hasPermission, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const canManage = hasPermission('inventory.transfers.manage') && !isReadOnly;

  const [loading, setLoading] = React.useState(true);
  const [transfers, setTransfers] = React.useState<StockTransferDto[]>([]);
  const [branches, setBranches] = React.useState<TenantBranch[]>([]);
  const [items, setItems] = React.useState<ItemDto[]>([]);
  const [statusFilter, setStatusFilter] = React.useState('');

  // Create Transfer Dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [transferMode, setTransferMode] = React.useState<'two_step' | 'instant'>('two_step');
  const [fromBranchId, setFromBranchId] = React.useState('');
  const [toBranchId, setToBranchId] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [draftLines, setDraftLines] = React.useState<Array<{ id: string; item_id: string; quantity: string }>>([
    { id: '1', item_id: '', quantity: '1' },
  ]);

  // Detail Sheet
  const [selected, setSelected] = React.useState<StockTransferDto | null>(null);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);

  const loadAll = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const [trRes, brRes, itRes] = await Promise.all([
        tenantApi.listStockTransfers({
          status: statusFilter || undefined,
          branch_id: activeBranchFilter,
        }),
        tenantApi.listBranches().catch(() => ({ branches: [] })),
        tenantApi.listItems({ type: 'product' }).catch(() => ({ items: [] })),
      ]);
      setTransfers(trRes.transfers);
      setBranches(brRes.branches);
      setItems(itRes.items.filter((i) => i.track_inventory && i.item_structure !== 'variable_parent'));
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل التحويلات' : 'Failed to load transfers');
    } finally {
      setLoading(false);
    }
  }, [activeBranchFilter, statusFilter]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreate = (): void => {
    setTransferMode('two_step');
    const defaultFrom = lockedBranchId ?? activeBranchFilter ?? branches[0]?.id ?? '';
    setFromBranchId(defaultFrom);
    setToBranchId(branches.find((b) => b.id !== defaultFrom)?.id ?? '');
    setNotes('');
    setDraftLines([{ id: '1', item_id: items[0]?.id ?? '', quantity: '1' }]);
    setCreateOpen(true);
  };

  const handleCreate = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!fromBranchId || !toBranchId || fromBranchId === toBranchId) {
      notify.error(isAr ? 'اختر فرع إرسال وفرع استلام مختلفين' : 'Select two distinct branches');
      return;
    }
    setSaving(true);
    try {
      const res = await tenantApi.createStockTransfer({
        from_branch_id: fromBranchId,
        to_branch_id: toBranchId,
        transfer_mode: transferMode,
        auto_execute: transferMode === 'instant',
        notes: notes || undefined,
        lines: draftLines
          .filter((l) => l.item_id)
          .map((l) => ({ item_id: l.item_id, quantity: l.quantity || '1' })),
      });
      notify.success(
        transferMode === 'instant'
          ? isAr ? `تم التحويل والاستلام الفوري (${res.transfer.transfer_number})` : `Instant transfer completed (${res.transfer.transfer_number})`
          : isAr ? `تم إنشاء مسودة التحويل (${res.transfer.transfer_number})` : `Transfer draft created (${res.transfer.transfer_number})`
      );
      setCreateOpen(false);
      await loadAll();
      setSelected(res.transfer);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إنشاء التحويل' : 'Failed to create transfer');
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (action: 'ship' | 'receive' | 'cancel', transfer: StockTransferDto): Promise<void> => {
    setBusyAction(action);
    try {
      const res =
        action === 'ship'
          ? await tenantApi.shipStockTransfer(transfer.id)
          : action === 'receive'
            ? await tenantApi.receiveStockTransfer(transfer.id)
            : await tenantApi.cancelStockTransfer(transfer.id);
      setSelected(res.transfer);
      notify.success(
        action === 'ship'
          ? isAr ? 'تم تأكيد الشحن وإثبات البضاعة في الطريق' : 'Transfer shipped (In Transit)'
          : action === 'receive'
            ? isAr ? 'تم تأكيد الاستلام وتحديث أرصدة الفرع المستلم' : 'Transfer received cleanly'
            : isAr ? 'تم إلغاء التحويل المخزني' : 'Transfer cancelled'
      );
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تنفيذ الإجراء' : 'Action failed');
    } finally {
      setBusyAction(null);
    }
  };

  const columns: DataTableColumn<StockTransferDto>[] = [
    {
      key: 'transfer_number',
      header: isAr ? 'رقم التحويل' : 'Transfer #',
      cell: (row) => (
        <button
          type="button"
          onClick={() => setSelected(row)}
          className="font-semibold text-brand-primary hover:underline tabular-nums"
        >
          {row.transfer_number}
        </button>
      ),
    },
    {
      key: 'route',
      header: isAr ? 'مسار التحويل' : 'Route',
      cell: (row) => (
        <div className="flex items-center gap-1.5 text-sm">
          <span className="font-medium text-ink-primary">{isAr ? row.from_branch?.name_ar : row.from_branch?.name_en}</span>
          <ArrowLeftRight className="h-3.5 w-3.5 text-ink-muted" />
          <span className="font-medium text-ink-primary">{isAr ? row.to_branch?.name_ar : row.to_branch?.name_en}</span>
        </div>
      ),
    },
    {
      key: 'transfer_mode',
      header: isAr ? 'الوضع' : 'Mode',
      cell: (row) => (
        <Badge variant="outline">
          {row.transfer_mode === 'instant'
            ? isAr ? 'تحويل فوري' : 'Instant'
            : isAr ? 'بخطوتين' : 'Two-Step'}
        </Badge>
      ),
    },
    {
      key: 'total_cost',
      header: isAr ? 'إجمالي التكلفة' : 'Total Cost',
      cell: (row) => <FinancialAmount amount={row.total_cost} currency={currency} locale={amountLocale} />,
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => (
        <Badge
          dot
          variant={
            row.status === 'received'
              ? 'success'
              : row.status === 'in_transit'
                ? 'info'
                : row.status === 'cancelled'
                  ? 'danger'
                  : 'warning'
          }
        >
          {transferStatusLabel(row.status, isAr)}
        </Badge>
      ),
    },
    {
      key: 'transfer_date',
      header: isAr ? 'التاريخ' : 'Date',
      cell: (row) => <span className="text-xs text-ink-secondary">{formatHumanDate(row.transfer_date, locale)}</span>,
    },
  ];

  const statusCounts = React.useMemo(() => {
    const counts = { all: transfers.length, draft: 0, in_transit: 0, received: 0 };
    for (const t of transfers) {
      if (t.status === 'draft') counts.draft += 1;
      else if (t.status === 'in_transit') counts.in_transit += 1;
      else if (t.status === 'received') counts.received += 1;
    }
    return counts;
  }, [transfers]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'التحويلات المخزنية بين الفروع' : 'Branch-to-Branch Stock Transfers'}
        subtitle={
          isAr
            ? 'انقل البضاعة بين فروعك بخطوتين (شحن ثم استلام) أو بتحويل واستلام فوري مع قيود محاسبية تلقائية.'
            : 'Move stock between branches via two-step in-transit tracking or instant transfer with automated ledger journals.'
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void loadAll()} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              {isAr ? 'تحديث' : 'Refresh'}
            </Button>
            {canManage && (
              <Button variant="primary" size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                {isAr ? 'تحويل مخزني جديد' : 'New Stock Transfer'}
              </Button>
            )}
          </div>
        }
      />

      <SectionCard
        title={isAr ? 'سجل التحويلات بين الفروع' : 'Stock Transfers Registry'}
        headerAction={
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: '', ar: 'الكل', en: 'All', count: statusCounts.all },
                { id: 'draft', ar: 'مسودة', en: 'Draft', count: statusCounts.draft },
                { id: 'in_transit', ar: 'بضاعة في الطريق', en: 'In Transit', count: statusCounts.in_transit },
                { id: 'received', ar: 'تم الاستلام', en: 'Received', count: statusCounts.received },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  statusFilter === pill.id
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
          columns={columns}
          data={transfers}
          getRowKey={(r) => r.id}
          loading={loading}
          emptyTitle={isAr ? 'لا توجد تحويلات مخزنية بعد' : 'No stock transfers yet'}
        />
      </SectionCard>

      {/* Create Transfer Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إنشاء تحويل مخزني بين الفروع' : 'Create Branch Stock Transfer'}</DialogTitle>
            <DialogDescription>
              {isAr
                ? 'اختر طريقة التنفيذ المناسبة لطبيعة عمل فروعك.'
                : 'Choose two-step shipment tracking or immediate single-step transfer.'}
            </DialogDescription>
          </DialogHeader>

          <form
            id="inv-transfer-form"
            onSubmit={(e) => void handleCreate(e)}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <DialogBody>
              {/* Visual Guided Mode Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setTransferMode('two_step')}
                  className={`flex flex-col gap-1.5 rounded-xl border p-3.5 text-start transition-all cursor-pointer ${
                    transferMode === 'two_step'
                      ? 'border-brand-primary bg-brand-primary-soft/60 ring-1 ring-brand-primary'
                      : 'border-edge-subtle bg-surface-card hover:bg-surface-muted/50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-ink-primary">
                    <Truck className="h-4 w-4 text-brand-primary" />
                    <span>{isAr ? 'تحويل بخطوتين (شحن ← استلام)' : 'Two-Step (Ship → Receive)'}</span>
                  </div>
                  <p className="text-xs text-ink-secondary">
                    {isAr
                      ? 'تُثبت البضاعة في حساب «بضاعة في الطريق» حتى يؤكد الفرع المستلم استلامها.'
                      : 'Tracks goods in Inventory In Transit until destination branch confirms receipt.'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setTransferMode('instant')}
                  className={`flex flex-col gap-1.5 rounded-xl border p-3.5 text-start transition-all cursor-pointer ${
                    transferMode === 'instant'
                      ? 'border-brand-primary bg-brand-primary-soft/60 ring-1 ring-brand-primary'
                      : 'border-edge-subtle bg-surface-card hover:bg-surface-muted/50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-ink-primary">
                    <Zap className="h-4 w-4 text-brand-primary" />
                    <span>{isAr ? 'تحويل واستلام فوري' : 'Instant Transfer & Receive'}</span>
                  </div>
                  <p className="text-xs text-ink-secondary">
                    {isAr
                      ? 'يخصم من الفرع المُرسل ويضيف للفرع المُستلم فوراً في خطوة واحدة مع قيد متوازن.'
                      : 'Deducts from source and receives into destination atomically in one step.'}
                  </p>
                </button>
              </div>

              <Grid cols={12} gap="md">
                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="trf-from" required label={isAr ? 'من فرع (المُرسل)' : 'From Branch'}>
                    <StyledSelect
                      id="trf-from"
                      required
                      value={fromBranchId}
                      onChange={(e) => setFromBranchId(e.target.value)}
                    >
                      <option value="">{isAr ? 'اختر الفرع المُرسل...' : 'Select source branch...'}</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {isAr ? b.name_ar : b.name_en}
                        </option>
                      ))}
                    </StyledSelect>
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="trf-to" required label={isAr ? 'إلى فرع (المُستلم)' : 'To Branch'}>
                    <StyledSelect
                      id="trf-to"
                      required
                      value={toBranchId}
                      onChange={(e) => setToBranchId(e.target.value)}
                    >
                      <option value="">{isAr ? 'اختر الفرع المُستلم...' : 'Select destination branch...'}</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {isAr ? b.name_ar : b.name_en}
                        </option>
                      ))}
                    </StyledSelect>
                  </FormField>
                </GridItem>
              </Grid>

              <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-ink-primary">{isAr ? 'الأصناف المحوّلة' : 'Transfer Items'}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setDraftLines((prev) => [...prev, { id: String(Date.now()), item_id: items[0]?.id ?? '', quantity: '1' }])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {isAr ? 'إضافة صنف' : 'Add Item'}
                  </Button>
                </div>
                {draftLines.map((line, idx) => (
                  <div key={line.id} className="grid grid-cols-12 items-end gap-2">
                    <div className="col-span-8">
                      <Label className="text-[11px]">{isAr ? 'المنتج' : 'Product'}</Label>
                      <StyledSelect
                        required
                        value={line.item_id}
                        onChange={(e) =>
                          setDraftLines((prev) => prev.map((l, i) => (i === idx ? { ...l, item_id: e.target.value } : l)))
                        }
                      >
                        <option value="">{isAr ? 'اختر منتجاً...' : 'Select product...'}</option>
                        {items.map((it) => (
                          <option key={it.id} value={it.id}>
                            {isAr ? it.name_ar : it.name_en} ({it.sku})
                          </option>
                        ))}
                      </StyledSelect>
                    </div>
                    <div className="col-span-3">
                      <Label className="text-[11px]">{isAr ? 'الكمية' : 'Qty'}</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={line.quantity}
                        onChange={(e) =>
                          setDraftLines((prev) => prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)))
                        }
                        className="tabular-nums"
                      />
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={draftLines.length === 1}
                        onClick={() => setDraftLines((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <FormField htmlFor="trf-notes" label={isAr ? 'ملاحظات التحويل' : 'Notes'}>
                <Textarea id="trf-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </FormField>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" loading={saving}>
                {transferMode === 'instant'
                  ? isAr ? 'تنفيذ التحويل الفوري' : 'Execute Instant Transfer'
                  : isAr ? 'حفظ كمسودة تحويل' : 'Save Transfer Draft'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Wide 2XL Transfer Detail Sheet */}
      <Sheet open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent size="2xl">
          {selected && (
            <>
              <SheetHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <SheetTitle className="tabular-nums">{selected.transfer_number}</SheetTitle>
                    <SheetDescription>
                      {isAr ? selected.from_branch?.name_ar : selected.from_branch?.name_en} →{' '}
                      {isAr ? selected.to_branch?.name_ar : selected.to_branch?.name_en}
                    </SheetDescription>
                  </div>
                  <Badge
                    dot
                    variant={
                      selected.status === 'received'
                        ? 'success'
                        : selected.status === 'in_transit'
                          ? 'info'
                          : selected.status === 'cancelled'
                            ? 'danger'
                            : 'warning'
                    }
                  >
                    {transferStatusLabel(selected.status, isAr)}
                  </Badge>
                </div>
              </SheetHeader>

              <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-4">
                <DocumentPreviewCard
                  statusRibbon={
                    <StatusRibbon
                      currentStepId={selected.status}
                      steps={[
                        { id: 'draft', label: isAr ? 'مسودة' : 'Draft' },
                        { id: 'in_transit', label: isAr ? 'بضاعة في الطريق' : 'In Transit' },
                        { id: 'received', label: isAr ? 'تم الاستلام' : 'Received' },
                      ]}
                    />
                  }
                  itemsSection={
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-edge-subtle text-xs text-ink-muted">
                            <th className="py-2 text-start">{isAr ? 'المنتج' : 'Product'}</th>
                            <th className="py-2 text-start">{isAr ? 'التشغيلة' : 'Batch'}</th>
                            <th className="py-2 text-end">{isAr ? 'الكمية المشحونة' : 'Shipped'}</th>
                            <th className="py-2 text-end">{isAr ? 'الكمية المستلمة' : 'Received'}</th>
                            <th className="py-2 text-end">{isAr ? 'التكلفة' : 'Cost'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-edge-subtle/60">
                          {(selected.lines ?? []).map((line) => (
                            <tr key={line.id}>
                              <td className="py-2.5 text-start font-medium text-ink-primary">
                                {isAr ? line.item?.name_ar : line.item?.name_en}
                                <span className="ms-2 font-mono text-[11px] text-ink-muted">{line.item?.sku}</span>
                              </td>
                              <td className="py-2.5 text-start font-mono text-xs text-ink-secondary">
                                {line.batch_number || '—'}
                              </td>
                              <td className="py-2.5 text-end tabular-nums">{Number(line.quantity_shipped).toFixed(2)}</td>
                              <td className="py-2.5 text-end tabular-nums">{Number(line.quantity_received).toFixed(2)}</td>
                              <td className="py-2.5 text-end tabular-nums">
                                <FinancialAmount amount={line.total_cost} currency={currency} locale={amountLocale} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  }
                  totalsSection={
                    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-edge-subtle pt-4 text-sm">
                      <div className="text-xs text-ink-secondary">
                        {selected.shipping_journal && (
                          <div>
                            {isAr ? 'قيد الشحن:' : 'Shipping Entry:'}{' '}
                            <span className="font-mono font-semibold">{selected.shipping_journal.entry_number}</span>
                          </div>
                        )}
                        {selected.receiving_journal && (
                          <div>
                            {isAr ? 'قيد الاستلام:' : 'Receiving Entry:'}{' '}
                            <span className="font-mono font-semibold">{selected.receiving_journal.entry_number}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 font-bold text-ink-primary">
                        <span>{isAr ? 'إجمالي قيمة البضاعة المحوّلة:' : 'Total Transfer Value:'}</span>
                        <FinancialAmount amount={selected.total_cost} currency={currency} locale={amountLocale} />
                      </div>
                    </div>
                  }
                />

                <DocumentChatter entityType="stock_transfer" entityId={selected.id} />
              </div>

              <SheetFooter className="flex flex-wrap items-center justify-between gap-2">
                <Button variant="outline" onClick={() => setSelected(null)}>
                  {isAr ? 'إغلاق' : 'Close'}
                </Button>
                {canManage && (
                  <div className="flex flex-wrap items-center gap-2">
                    {selected.status === 'draft' && (
                      <Button
                        variant="primary"
                        loading={busyAction === 'ship'}
                        onClick={() => void runAction('ship', selected)}
                      >
                        <Send className="h-4 w-4" />
                        {isAr ? 'تأكيد الشحن' : 'Confirm Shipment'}
                      </Button>
                    )}
                    {selected.status === 'in_transit' && (
                      <Button
                        variant="primary"
                        loading={busyAction === 'receive'}
                        onClick={() => void runAction('receive', selected)}
                      >
                        <PackageCheck className="h-4 w-4" />
                        {isAr ? 'تأكيد الاستلام' : 'Confirm Receipt'}
                      </Button>
                    )}
                    {(selected.status === 'draft' || selected.status === 'in_transit') && (
                      <Button
                        variant="destructive"
                        loading={busyAction === 'cancel'}
                        onClick={() => void runAction('cancel', selected)}
                      >
                        <Ban className="h-4 w-4" />
                        {isAr ? 'إلغاء التحويل' : 'Cancel Transfer'}
                      </Button>
                    )}
                    {selected.status === 'received' && (
                      <Badge variant="success">
                        <CheckCircle2 className="me-1 h-3.5 w-3.5" />
                        {isAr ? 'مستند مرحّل ومقفل' : 'Finalized & Locked'}
                      </Badge>
                    )}
                  </div>
                )}
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
