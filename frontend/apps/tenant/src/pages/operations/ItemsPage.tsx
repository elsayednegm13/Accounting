import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownUp,
  Boxes,
  CalendarClock,
  Eye,
  GitBranch,
  Layers,
  Package,
  PackageCheck,
  PackageX,
  Plus,
  Sliders,
  Trash2,
} from 'lucide-react';
import { asGccCurrency } from '@accounting/shared';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  FinancialAmount,
  KpiCard,
  PageHeader,
  SectionCard,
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
  tenantApi,
  type ItemCategoryDto,
  type ItemDto,
  type ItemModifierGroupDto,
  type PaginationMeta,
  type TaxRateDto,
  type TenantBranch,
} from '../../lib/api';
import {
  CategoriesPanel,
  CategoryDialog,
  ModifierGroupDialog,
  ModifiersPanel,
  StockAdjustmentDialog,
} from './items/CategoriesAndModifiersPanels';
import { ItemDetailSheet, structureLabel } from './items/ItemDetailSheet';
import { ItemFormModal, type ProductCreationKind } from './items/ItemFormModal';

type ItemHealthFilter = 'all' | 'low_stock' | 'expiring_soon' | 'out_of_stock' | 'variable' | 'composite';

export function ItemsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;

  const locale = isAr ? 'ar-SA' : 'en-US';
  const navigate = useNavigate();
  const { bootstrap, hasPermission, hasFeature, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const canManage = hasPermission('operations.items.manage') && !isReadOnly;
  const inventoryEnabled = hasFeature('inventory');
  const canPrintBarcodes = hasPermission('inventory.barcodes.print') && inventoryEnabled;

  const [items, setItems] = React.useState<ItemDto[]>([]);
  const [meta, setMeta] = React.useState<PaginationMeta | null>(null);
  const [page, setPage] = React.useState(1);
  const [perPage, setPerPage] = React.useState(15);
  const [categories, setCategories] = React.useState<ItemCategoryDto[]>([]);
  const [modifierGroups, setModifierGroups] = React.useState<ItemModifierGroupDto[]>([]);
  const [taxRates, setTaxRates] = React.useState<TaxRateDto[]>([]);
  const [branches, setBranches] = React.useState<TenantBranch[]>([]);
  const [defaultOpeningBranchId, setDefaultOpeningBranchId] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [healthFilter, setHealthFilter] = React.useState<ItemHealthFilter>('all');

  const [itemDialogOpen, setItemDialogOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<ItemDto | null>(null);
  const [initialKind, setInitialKind] = React.useState<ProductCreationKind>('simple');

  const [catDialogOpen, setCatDialogOpen] = React.useState(false);
  const [modDialogOpen, setModDialogOpen] = React.useState(false);
  const [stockItem, setStockItem] = React.useState<ItemDto | null>(null);

  const [detailOpen, setDetailOpen] = React.useState(false);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [detailItem, setDetailItem] = React.useState<ItemDto | null>(null);
  const [detailAvailableQty, setDetailAvailableQty] = React.useState<string>('0');

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [itemsRes, catsRes, modsRes] = await Promise.all([
        tenantApi.listItems({ page, per_page: perPage }),
        tenantApi.listItemCategories(),
        tenantApi.listModifierGroups(),
      ]);
      setItems(itemsRes.items);
      setMeta(itemsRes.meta ?? null);
      setCategories(catsRes.categories);
      setModifierGroups(modsRes.modifier_groups);

      const extras: Array<Promise<void>> = [];
      if (hasPermission('accounting.view') && hasFeature('accounting_core')) {
        extras.push(
          tenantApi
            .listTaxRates()
            .then((r) => setTaxRates(r.tax_rates))
            .catch(() => setTaxRates([]))
        );
      }
      if (hasPermission('branches.view') || inventoryEnabled) {
        extras.push(
          tenantApi
            .listBranches()
            .then((r) => {
              setBranches(r.branches);
              const main = r.branches.find((b) => b.is_main) ?? r.branches[0];
              if (main) setDefaultOpeningBranchId((prev) => prev || main.id);
            })
            .catch(() => setBranches([]))
        );
      }
      await Promise.all(extras);
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل دليل الأصناف' : 'Failed to load catalog'
      );
    } finally {
      setLoading(false);
    }
  }, [page, perPage, hasFeature, hasPermission, inventoryEnabled]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const healthCounts = React.useMemo(() => {
    let lowStock = 0;
    let outOfStock = 0;
    let expiringSoon = 0;
    let variable = 0;
    let composite = 0;

    for (const item of items) {
      const struct = item.item_structure ?? 'simple';
      if (struct === 'variable_parent' || struct === 'variant') variable += 1;
      if (struct === 'composite') composite += 1;
      if (item.track_batch_expiry) expiringSoon += 1;

      if (item.type === 'product' && item.track_inventory && struct !== 'variable_parent' && struct !== 'composite') {
        const qty = Number(item.current_stock);
        const reorder = Number(item.reorder_level);
        if (qty <= 0) {
          outOfStock += 1;
        } else if (reorder > 0 && qty <= reorder) {
          lowStock += 1;
        }
      }
    }

    return { all: items.length, lowStock, outOfStock, expiringSoon, variable, composite };
  }, [items]);

  const filteredItems = React.useMemo(() => {
    return items.filter((item) => {
      const struct = item.item_structure ?? 'simple';
      const qty = Number(item.current_stock);
      const reorder = Number(item.reorder_level);
      switch (healthFilter) {
        case 'low_stock':
          return (
            item.type === 'product' &&
            item.track_inventory &&
            struct !== 'variable_parent' &&
            struct !== 'composite' &&
            qty > 0 &&
            reorder > 0 &&
            qty <= reorder
          );
        case 'out_of_stock':
          return (
            item.type === 'product' &&
            item.track_inventory &&
            struct !== 'variable_parent' &&
            struct !== 'composite' &&
            qty <= 0
          );
        case 'expiring_soon':
          return Boolean(item.track_batch_expiry);
        case 'variable':
          return struct === 'variable_parent' || struct === 'variant';
        case 'composite':
          return struct === 'composite';
        default:
          return true;
      }
    });
  }, [healthFilter, items]);

  const openItemDetails = async (item: ItemDto): Promise<void> => {
    setDetailItem(item);
    setDetailAvailableQty(item.current_stock);
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const res = await tenantApi.getItem(item.id);
      setDetailItem(res.item);
      setDetailAvailableQty(res.available_quantity ?? res.item.current_stock);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل تفاصيل الصنف' : 'Failed to load item details');
    } finally {
      setDetailLoading(false);
    }
  };

  const openCreateItem = (kind: ProductCreationKind = 'simple'): void => {
    setEditingItem(null);
    setInitialKind(kind);
    setItemDialogOpen(true);
  };

  const openEditItem = (item: ItemDto): void => {
    setEditingItem(item);
    setItemDialogOpen(true);
  };

  const itemColumns: DataTableColumn<ItemDto>[] = [
    {
      key: 'sku',
      header: isAr ? 'رمز الصنف' : 'Item Code',
      accessor: (r) => `${r.sku} ${r.barcode ?? ''}`,
      cell: (r) => (
        <div className="text-start">
          <p className="font-mono text-xs font-semibold text-ink-primary">{r.sku}</p>
          {r.barcode && <p className="font-mono text-[11px] text-ink-muted">{r.barcode}</p>}
        </div>
      ),
    },
    {
      key: 'name',
      header: isAr ? 'اسم الصنف / الخدمة' : 'Item / Service',
      accessor: (r) => `${r.name_ar} ${r.name_en}`,
      cell: (r) => (
        <button type="button" onClick={() => void openItemDetails(r)} className="text-start hover:underline cursor-pointer">
          <p className="font-semibold text-ink-primary">{isAr ? r.name_ar : r.name_en}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
            <span>{r.category ? (isAr ? r.category.name_ar : r.category.name_en) : '—'}</span>
            {r.track_batch_expiry && (
              <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                <CalendarClock className="h-3 w-3" />
                {isAr ? 'تشغيلة وصلاحية' : 'Expiry Tracked'}
              </span>
            )}
            {r.variants && r.variants.length > 0 && (
              <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300 tabular-nums">
                <GitBranch className="h-3 w-3" />
                {r.variants.length} {isAr ? 'متغيرات' : 'options'}
              </span>
            )}
          </div>
        </button>
      ),
    },
    {
      key: 'type',
      header: isAr ? 'التصنيف الهيكلي' : 'Structure',
      cell: (r) => {
        const badge = structureLabel(r, isAr);
        return <Badge variant={badge.variant}>{badge.text}</Badge>;
      },
    },
    {
      key: 'sale_price',
      header: isAr ? 'سعر البيع' : 'Sale Price',
      numeric: true,
      cell: (r) => <FinancialAmount amount={r.sale_price} currency={currency} locale={locale} />,
    },
    {
      key: 'cost_price',
      header: isAr ? 'متوسط التكلفة' : 'Avg. Cost',
      numeric: true,
      cell: (r) =>
        r.type === 'product' ? (
          <FinancialAmount amount={r.cost_price} currency={currency} locale={locale} />
        ) : (
          <span className="text-xs text-ink-muted">—</span>
        ),
    },
    {
      key: 'stock',
      header: isAr ? 'المخزون' : 'Stock',
      numeric: true,
      cell: (r) => {
        if (!r.track_inventory) {
          return <span className="text-xs text-ink-muted">{isAr ? 'غير متتبع' : 'Untracked'}</span>;
        }
        if (r.item_structure === 'variable_parent') {
          const totalVariantsStock = (r.variants ?? []).reduce((acc, v) => acc + Number(v.current_stock ?? 0), 0);
          return (
            <Badge variant={totalVariantsStock > 0 ? 'info' : 'danger'} className="tabular-nums">
              {totalVariantsStock.toFixed(2)} {r.unit}
            </Badge>
          );
        }
        if (r.item_structure === 'composite') {
          return <Badge variant="success">{isAr ? 'تُخصم من المكونات' : 'From Components'}</Badge>;
        }
        const qty = Number(r.current_stock);
        const reorder = Number(r.reorder_level);
        const badgeVariant = qty <= 0 ? 'danger' : reorder > 0 && qty <= reorder ? 'warning' : 'success';
        return (
          <Badge variant={badgeVariant} className="tabular-nums">
            {qty.toFixed(2)} {r.unit}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      header: isAr ? 'إجراءات' : 'Actions',
      numeric: true,
      cell: (r) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            data-testid={`open-item-details-${r.sku}`}
            onClick={() => void openItemDetails(r)}
            title={isAr ? 'عرض التفاصيل وأرصدة الفروع' : 'View details & branch stocks'}
          >
            <Eye className="h-3.5 w-3.5" />
          </Button>
          {canManage &&
            inventoryEnabled &&
            r.track_inventory &&
            r.item_structure !== 'variable_parent' &&
            r.item_structure !== 'composite' && (
              <Button size="sm" variant="outline" onClick={() => setStockItem(r)}>
                <ArrowDownUp className="h-3.5 w-3.5" />
                <span>{isAr ? 'مخزون' : 'Stock'}</span>
              </Button>
            )}
          {canManage && (
            <>
              <Button size="sm" variant="ghost" onClick={() => openEditItem(r)}>
                {isAr ? 'تعديل' : 'Edit'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-rose-600"
                onClick={async () => {
                  try {
                    await tenantApi.deleteItem(r.id);
                    notify.success(isAr ? 'تم حذف الصنف' : 'Item deleted');
                    await loadAll();
                  } catch (err) {
                    notify.error(err instanceof Error ? err.message : isAr ? 'تعذر الحذف' : 'Delete failed');
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  const filterPills: Array<{ key: ItemHealthFilter; label: string; count: number }> = [
    { key: 'all', label: isAr ? 'الكل' : 'All', count: healthCounts.all },
    { key: 'low_stock', label: isAr ? 'منخفض المخزون' : 'Low Stock', count: healthCounts.lowStock },
    { key: 'expiring_soon', label: isAr ? 'ذات صلاحية وتشغيلة' : 'Expiry Tracked', count: healthCounts.expiringSoon },
    { key: 'out_of_stock', label: isAr ? 'نافذ' : 'Out of Stock', count: healthCounts.outOfStock },
    { key: 'variable', label: isAr ? 'المنتجات المتغيرة' : 'Variable Products', count: healthCounts.variable },
    { key: 'composite', label: isAr ? 'الباقات المجمّعة' : 'Bundle Kits', count: healthCounts.composite },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={isAr ? 'دليل المنتجات والخدمات' : 'Products & Services Catalog'}
        subtitle={
          isAr
            ? 'إدارة المنتجات البسيطة والمتغيرة والباقات المجمّعة، وتتبع التشغيلات وأرصدة الفروع والباركود.'
            : 'Manage simple products, multi-option products, bundles, expiry lots, branch stocks, and barcode labels.'
        }
        actions={
          canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setCatDialogOpen(true)}>
                <Layers className="h-4 w-4" />
                <span>{isAr ? 'تصنيف جديد' : 'New Category'}</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => setModDialogOpen(true)}>
                <Sliders className="h-4 w-4" />
                <span>{isAr ? 'إضافات مطاعم' : 'Menu Add-ons'}</span>
              </Button>
              <Button size="sm" data-testid="new-item-btn" onClick={() => openCreateItem('simple')}>
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'إضافة منتج أو خدمة' : 'New Product / Service'}</span>
              </Button>
            </div>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button type="button" onClick={() => setHealthFilter('all')} className="text-start cursor-pointer">
          <KpiCard
            title={isAr ? 'إجمالي الدليل' : 'Total Catalog'}
            value={String(healthCounts.all)}
            icon={<PackageCheck className="h-5 w-5" />}
            accentTone="emerald"
            subtitle={isAr ? 'منتجات وخدمات نشطة' : 'Active items & services'}
          />
        </button>
        <button type="button" onClick={() => setHealthFilter('low_stock')} className="text-start cursor-pointer">
          <KpiCard
            title={isAr ? 'منخفض المخزون' : 'Low Stock'}
            value={String(healthCounts.lowStock)}
            icon={<AlertTriangle className="h-5 w-5" />}
            accentTone="amber"
            subtitle={isAr ? 'وصلت لحد إعادة الطلب' : 'At or below reorder level'}
          />
        </button>
        <button type="button" onClick={() => setHealthFilter('out_of_stock')} className="text-start cursor-pointer">
          <KpiCard
            title={isAr ? 'نافذ من المخزون' : 'Out of Stock'}
            value={String(healthCounts.outOfStock)}
            icon={<PackageX className="h-5 w-5" />}
            accentTone="rose"
            subtitle={isAr ? 'يحتاج إعادة توريد فورية' : 'Requires immediate restocking'}
          />
        </button>
        <button type="button" onClick={() => setHealthFilter('variable')} className="text-start cursor-pointer">
          <KpiCard
            title={isAr ? 'متغيرات وباقات' : 'Options & Bundles'}
            value={String(healthCounts.variable + healthCounts.composite)}
            icon={<Boxes className="h-5 w-5" />}
            accentTone="sky"
            subtitle={isAr ? 'منتجات متعددة الخيارات ومجمّعة' : 'Variable & composite items'}
          />
        </button>
      </div>

      <Tabs defaultValue="items">
        <TabsList>
          <TabsTrigger value="items">
            {isAr ? 'المنتجات والخدمات' : 'Products & Services'} ({items.length})
          </TabsTrigger>
          <TabsTrigger value="categories">
            {isAr ? 'التصنيفات' : 'Categories'} ({categories.length})
          </TabsTrigger>
          <TabsTrigger value="modifiers">
            {isAr ? 'إضافات المطاعم' : 'Menu Add-ons'} ({modifierGroups.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="items" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2" data-testid="items-health-pills">
            {filterPills.map((pill) => {
              const active = healthFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  data-testid={`health-pill-${pill.key}`}
                  onClick={() => setHealthFilter(pill.key)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                    active
                      ? 'border-brand-primary bg-brand-primary text-brand-primary-foreground shadow-xs'
                      : 'border-edge-subtle bg-surface-card text-ink-secondary hover:border-edge-strong hover:text-ink-primary'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-surface-muted text-ink-primary'
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>

          <SectionCard title={isAr ? 'قائمة الكتالوج' : 'Catalog Directory'}>
            {filteredItems.length === 0 && !loading ? (
              <EmptyState
                icon={<Package className="h-8 w-8" />}
                title={isAr ? 'لا توجد أصناف مطابقة لهذا الفلتر' : 'No matching items found'}
                description={
                  isAr
                    ? 'جرّب اختيار «الكل» أو أضف منتجاً جديداً بسيطاً أو بمتغيرات أو باقة مجمّعة.'
                    : 'Switch filter to All or add a new product or service.'
                }
              />
            ) : (
              <DataTable
                data={filteredItems}
                columns={itemColumns}
                getRowKey={(r) => r.id}
                loading={loading}
                searchPlaceholder={isAr ? 'ابحث بالاسم أو رمز الصنف أو الباركود...' : 'Search by name, code, or barcode...'}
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
        </TabsContent>

        <TabsContent value="categories" className="mt-4">
          <CategoriesPanel categories={categories} canManage={canManage} isAr={isAr} onChanged={loadAll} />
        </TabsContent>

        <TabsContent value="modifiers" className="mt-4">
          <ModifiersPanel modifierGroups={modifierGroups} canManage={canManage} isAr={isAr} onChanged={loadAll} />
        </TabsContent>
      </Tabs>

      <ItemFormModal
        open={itemDialogOpen}
        onOpenChange={setItemDialogOpen}
        editingItem={editingItem}
        initialKind={initialKind}
        items={items}
        categories={categories}
        modifierGroups={modifierGroups}
        taxRates={taxRates}
        branches={branches}
        defaultOpeningBranchId={defaultOpeningBranchId}
        inventoryEnabled={inventoryEnabled}
        currency={currency}
        locale={locale}
        isAr={isAr}
        onSaved={loadAll}
      />

      <ItemDetailSheet
        open={detailOpen}
        onOpenChange={setDetailOpen}
        loading={detailLoading}
        item={detailItem}
        availableQty={detailAvailableQty}
        currency={currency}
        locale={locale}
        isAr={isAr}
        canPrintBarcodes={canPrintBarcodes}
        onPrintBarcode={(itemId) => {
          setDetailOpen(false);
          navigate(`/inventory/barcodes?item_id=${itemId}`);
        }}
      />

      <StockAdjustmentDialog
        item={stockItem}
        onClose={() => setStockItem(null)}
        branches={branches}
        defaultBranchId={defaultOpeningBranchId}
        isAr={isAr}
        onSaved={loadAll}
      />

      <CategoryDialog open={catDialogOpen} onOpenChange={setCatDialogOpen} isAr={isAr} onCreated={loadAll} />

      <ModifierGroupDialog open={modDialogOpen} onOpenChange={setModDialogOpen} isAr={isAr} onCreated={loadAll} />
    </div>
  );
}
