import * as React from 'react';
import { ArrowDownUp, Layers, Package, Plus, Sliders, Trash2 } from 'lucide-react';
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
  type ItemCategoryDto,
  type ItemDto,
  type ItemModifierGroupDto,
  type TaxRateDto,
} from '../../lib/api';

export function ItemsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap, hasPermission, hasFeature, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const canManage = hasPermission('operations.items.manage') && !isReadOnly;
  const inventoryEnabled = hasFeature('inventory');

  const [items, setItems] = React.useState<ItemDto[]>([]);
  const [categories, setCategories] = React.useState<ItemCategoryDto[]>([]);
  const [modifierGroups, setModifierGroups] = React.useState<ItemModifierGroupDto[]>([]);
  const [taxRates, setTaxRates] = React.useState<TaxRateDto[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Item Dialog
  const [itemDialogOpen, setItemDialogOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<ItemDto | null>(null);
  const [itemType, setItemType] = React.useState<'service' | 'product'>('service');
  const [sku, setSku] = React.useState('');
  const [barcode, setBarcode] = React.useState('');
  const [nameAr, setNameAr] = React.useState('');
  const [nameEn, setNameEn] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [unit, setUnit] = React.useState('unit');
  const [salePrice, setSalePrice] = React.useState('0');
  const [costPrice, setCostPrice] = React.useState('0');
  const [taxRateId, setTaxRateId] = React.useState('');
  const [taxInclusive, setTaxInclusive] = React.useState(false);
  const [trackInventory, setTrackInventory] = React.useState(false);
  const [openingStock, setOpeningStock] = React.useState('0');
  const [reorderLevel, setReorderLevel] = React.useState('0');
  const [showInPos, setShowInPos] = React.useState(true);
  const [kitchenStation, setKitchenStation] = React.useState('');
  const [selectedModGroups, setSelectedModGroups] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);

  // Category Dialog
  const [catDialogOpen, setCatDialogOpen] = React.useState(false);
  const [catCode, setCatCode] = React.useState('');
  const [catNameAr, setCatNameAr] = React.useState('');
  const [catNameEn, setCatNameEn] = React.useState('');

  // Modifier Group Dialog
  const [modDialogOpen, setModDialogOpen] = React.useState(false);
  const [modNameAr, setModNameAr] = React.useState('');
  const [modNameEn, setModNameEn] = React.useState('');
  const [modSelType, setModSelType] = React.useState<'single' | 'multiple'>('multiple');
  const [modOptions, setModOptions] = React.useState<Array<{ name_ar: string; name_en: string; price_delta: string }>>([
    { name_ar: '', name_en: '', price_delta: '0' },
  ]);

  // Stock Adjustment Dialog
  const [stockItem, setStockItem] = React.useState<ItemDto | null>(null);
  const [stockMoveType, setStockMoveType] = React.useState<'manual_in' | 'manual_out'>('manual_in');
  const [stockQty, setStockQty] = React.useState('1');
  const [stockCost, setStockCost] = React.useState('0');
  const [stockNotes, setStockNotes] = React.useState('');

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [itemsRes, catsRes, modsRes] = await Promise.all([
        tenantApi.listItems(),
        tenantApi.listItemCategories(),
        tenantApi.listModifierGroups(),
      ]);
      setItems(itemsRes.items);
      setCategories(catsRes.categories);
      setModifierGroups(modsRes.modifier_groups);

      if (hasPermission('accounting.view') && hasFeature('accounting_core')) {
        const taxRes = await tenantApi.listTaxRates().catch(() => ({ tax_rates: [] }));
        setTaxRates(taxRes.tax_rates);
      }
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل الكتالوج' : 'Failed to load catalog');
    } finally {
      setLoading(false);
    }
  }, [hasFeature, hasPermission, isAr]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreateItem = (): void => {
    setEditingItem(null);
    setItemType('service');
    setSku('');
    setBarcode('');
    setNameAr('');
    setNameEn('');
    setCategoryId('');
    setUnit('unit');
    setSalePrice('0');
    setCostPrice('0');
    const defTax = taxRates.find((t) => t.is_default);
    setTaxRateId(defTax?.id ?? '');
    setTaxInclusive(false);
    setTrackInventory(false);
    setOpeningStock('0');
    setReorderLevel('0');
    setShowInPos(true);
    setKitchenStation('');
    setSelectedModGroups([]);
    setItemDialogOpen(true);
  };

  const openEditItem = (item: ItemDto): void => {
    setEditingItem(item);
    setItemType(item.type);
    setSku(item.sku);
    setBarcode(item.barcode ?? '');
    setNameAr(item.name_ar);
    setNameEn(item.name_en);
    setCategoryId(item.category_id ?? '');
    setUnit(item.unit);
    setSalePrice(item.sale_price);
    setCostPrice(item.cost_price);
    setTaxRateId(item.tax_rate_id ?? '');
    setTaxInclusive(item.tax_inclusive);
    setTrackInventory(item.track_inventory);
    setOpeningStock('0');
    setReorderLevel(item.reorder_level);
    setShowInPos(item.show_in_pos);
    setKitchenStation(item.kitchen_station ?? '');
    setSelectedModGroups((item.modifier_groups ?? []).map((g) => g.id));
    setItemDialogOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        category_id: categoryId || null,
        type: itemType,
        sku: sku.trim(),
        barcode: barcode.trim() || null,
        name_ar: nameAr.trim(),
        name_en: nameEn.trim() || nameAr.trim(),
        unit: unit.trim() || 'unit',
        sale_price: salePrice || '0',
        cost_price: costPrice || '0',
        tax_rate_id: taxRateId || null,
        tax_inclusive: taxInclusive,
        track_inventory: itemType === 'product' && trackInventory,
        opening_stock: !editingItem && itemType === 'product' && trackInventory ? openingStock : undefined,
        reorder_level: reorderLevel || '0',
        show_in_pos: showInPos,
        kitchen_station: kitchenStation.trim() || null,
        modifier_group_ids: selectedModGroups,
      };

      if (editingItem) {
        await tenantApi.updateItem(editingItem.id, payload);
        notify.success(isAr ? 'تم تحديث الصنف بنجاح' : 'Item updated');
      } else {
        await tenantApi.createItem(payload);
        notify.success(isAr ? 'تم إنشاء الصنف بنجاح' : 'Item created');
      }
      setItemDialogOpen(false);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ الصنف' : 'Failed to save item');
    } finally {
      setSaving(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!stockItem) return;
    setSaving(true);
    try {
      await tenantApi.adjustItemStock(stockItem.id, {
        movement_type: stockMoveType,
        quantity: stockQty,
        unit_cost: stockCost || undefined,
        notes: stockNotes.trim() || undefined,
      });
      notify.success(isAr ? 'تم تعديل الرصيد المخزني بنجاح' : 'Stock adjusted');
      setStockItem(null);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل تعديل المخزون' : 'Stock adjustment failed');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
      await tenantApi.createItemCategory({
        code: catCode.trim(),
        name_ar: catNameAr.trim(),
        name_en: catNameEn.trim() || catNameAr.trim(),
      });
      notify.success(isAr ? 'تم إنشاء التصنيف' : 'Category created');
      setCatDialogOpen(false);
      setCatCode('');
      setCatNameAr('');
      setCatNameEn('');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إنشاء التصنيف' : 'Failed to create category');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateModGroup = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
      const validMods = modOptions.filter((m) => m.name_ar.trim() !== '');
      await tenantApi.createModifierGroup({
        name_ar: modNameAr.trim(),
        name_en: modNameEn.trim() || modNameAr.trim(),
        selection_type: modSelType,
        modifiers: validMods.map((m) => ({
          name_ar: m.name_ar.trim(),
          name_en: m.name_en.trim() || m.name_ar.trim(),
          price_delta: m.price_delta || '0',
        })),
      });
      notify.success(isAr ? 'تم إنشاء مجموعة الإضافات' : 'Modifier group created');
      setModDialogOpen(false);
      setModNameAr('');
      setModNameEn('');
      setModOptions([{ name_ar: '', name_en: '', price_delta: '0' }]);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إنشاء الإضافات' : 'Failed to create modifier group');
    } finally {
      setSaving(false);
    }
  };

  const itemColumns: DataTableColumn<ItemDto>[] = [
    {
      key: 'sku',
      header: isAr ? 'الرمز (SKU)' : 'SKU',
      accessor: (r) => r.sku,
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
        <div className="text-start">
          <p className="font-medium text-ink-primary">{isAr ? r.name_ar : r.name_en}</p>
          <p className="text-xs text-ink-muted">
            {r.category ? (isAr ? r.category.name_ar : r.category.name_en) : '—'}
            {r.kitchen_station ? ` · ${r.kitchen_station}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: isAr ? 'النوع' : 'Type',
      cell: (r) => (
        <Badge variant={r.type === 'product' ? 'info' : 'default'}>
          {r.type === 'product' ? (isAr ? 'منتج' : 'Product') : isAr ? 'خدمة' : 'Service'}
        </Badge>
      ),
    },
    {
      key: 'sale_price',
      header: isAr ? 'سعر البيع' : 'Sale Price',
      numeric: true,
      cell: (r) => <FinancialAmount amount={r.sale_price} currency={currency} locale={locale} />,
    },
    {
      key: 'stock',
      header: isAr ? 'المخزون' : 'Stock',
      numeric: true,
      cell: (r) =>
        r.track_inventory ? (
          <Badge variant={Number(r.current_stock) <= Number(r.reorder_level) ? 'warning' : 'success'} className="tabular-nums">
            {Number(r.current_stock).toFixed(2)} {r.unit}
          </Badge>
        ) : (
          <span className="text-xs text-ink-muted">{isAr ? 'غير متتبع' : 'Untracked'}</span>
        ),
    },
    {
      key: 'actions',
      header: isAr ? 'إجراءات' : 'Actions',
      numeric: true,
      cell: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          {canManage && inventoryEnabled && r.track_inventory && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setStockItem(r);
                setStockMoveType('manual_in');
                setStockQty('1');
                setStockCost(r.cost_price);
                setStockNotes('');
              }}
            >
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
                className="text-red-600"
                onClick={async () => {
                  try {
                    await tenantApi.deleteItem(r.id);
                    notify.success(isAr ? 'تم حذف الصنف' : 'Item deleted');
                    await loadAll();
                  } catch (err) {
                    notify.error(err instanceof Error ? err.message : 'Delete failed');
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

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={isAr ? 'الأصناف والخدمات والمخزون' : 'Items, Services & Modifiers'}
        subtitle={
          isAr
            ? 'إدارة الخدمات والمنتجات والباركود وإضافات المطاعم وتتبع المخزون الاختياري.'
            : 'Manage services, physical products, barcodes, F&B modifiers, and optional inventory tracking.'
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
                <span>{isAr ? 'إضافات مطاعم' : 'New Modifiers'}</span>
              </Button>
              <Button size="sm" data-testid="new-item-btn" onClick={openCreateItem}>
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'صنف / خدمة جديدة' : 'New Item'}</span>
              </Button>
            </div>
          ) : undefined
        }
      />

      <Tabs defaultValue="items">
        <TabsList>
          <TabsTrigger value="items">
            {isAr ? 'الأصناف والخدمات' : 'Items & Services'} ({items.length})
          </TabsTrigger>
          <TabsTrigger value="categories">
            {isAr ? 'التصنيفات' : 'Categories'} ({categories.length})
          </TabsTrigger>
          <TabsTrigger value="modifiers">
            {isAr ? 'إضافات المطاعم (Modifiers)' : 'F&B Modifiers'} ({modifierGroups.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="items" className="mt-4">
          <SectionCard title={isAr ? 'قائمة الكتالوج' : 'Catalog Directory'}>
            {items.length === 0 && !loading ? (
              <EmptyState
                icon={<Package className="h-8 w-8" />}
                title={isAr ? 'لا توجد أصناف أو خدمات بعد' : 'No items yet'}
                description={isAr ? 'أضف أول خدمة أو منتج لبدء الفوترة وعروض الأسعار.' : 'Add your first service or product.'}
              />
            ) : (
              <DataTable
                data={items}
                columns={itemColumns}
                getRowKey={(r) => r.id}
                loading={loading}
                searchPlaceholder={isAr ? 'ابحث بالاسم أو SKU أو الباركود...' : 'Search by name, SKU, or barcode...'}
              />
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="categories" className="mt-4">
          <SectionCard title={isAr ? 'تصنيفات الأصناف' : 'Item Categories'}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-brand border border-edge-subtle bg-surface-card p-3.5"
                >
                  <div className="text-start">
                    <p className="text-sm font-semibold text-ink-primary">{isAr ? cat.name_ar : cat.name_en}</p>
                    <p className="font-mono text-xs text-ink-muted">
                      {cat.code} · {cat.items_count ?? 0} {isAr ? 'صنف' : 'items'}
                    </p>
                  </div>
                  {canManage && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-600"
                      onClick={async () => {
                        await tenantApi.deleteItemCategory(cat.id);
                        notify.success(isAr ? 'تم حذف التصنيف' : 'Category deleted');
                        await loadAll();
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </SectionCard>
        </TabsContent>

        <TabsContent value="modifiers" className="mt-4">
          <SectionCard title={isAr ? 'مجموعات الإضافات والتعديلات للمطاعم والكافيهات' : 'F&B Modifier Groups'}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {modifierGroups.map((grp) => (
                <div key={grp.id} className="rounded-brand border border-edge-subtle bg-surface-card p-4 text-start">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-ink-primary">{isAr ? grp.name_ar : grp.name_en}</h4>
                      <Badge variant="info" className="mt-1">
                        {grp.selection_type === 'single'
                          ? isAr ? 'اختيار مفرد' : 'Single Choice'
                          : isAr ? 'اختيار متعدد' : 'Multiple Choice'}
                      </Badge>
                    </div>
                    {canManage && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-600"
                        onClick={async () => {
                          await tenantApi.deleteModifierGroup(grp.id);
                          notify.success(isAr ? 'تم حذف المجموعة' : 'Modifier group deleted');
                          await loadAll();
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {(grp.modifiers ?? []).map((m) => (
                      <span
                        key={m.id}
                        className="inline-flex items-center gap-1 rounded-full border border-edge-subtle bg-surface-muted px-2.5 py-0.5 text-xs text-ink-primary"
                      >
                        <span>{isAr ? m.name_ar : m.name_en}</span>
                        {Number(m.price_delta) > 0 && (
                          <span className="font-semibold text-brand-primary tabular-nums">
                            +{Number(m.price_delta).toFixed(2)}
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>
        </TabsContent>
      </Tabs>

      {/* Create / Edit Item Dialog */}
      <Dialog open={itemDialogOpen} onOpenChange={setItemDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingItem ? (isAr ? 'تعديل الصنف' : 'Edit Item') : isAr ? 'إضافة صنف أو خدمة جديدة' : 'Create New Item'}
            </DialogTitle>
            <DialogDescription>
              {isAr ? 'يدعم الخدمات، المنتجات بالباركود، المخزون الاختياري، وإضافات المطاعم.' : 'Supports services, barcoded products, optional inventory, and modifiers.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveItem} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'نوع الصنف' : 'Type'}</Label>
                  <select
                    value={itemType}
                    onChange={(e) => setItemType(e.target.value as 'service' | 'product')}
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    <option value="service">{isAr ? 'خدمة' : 'Service'}</option>
                    <option value="product">{isAr ? 'منتج' : 'Product'}</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الرمز (SKU) *' : 'SKU *'}</Label>
                  <Input value={sku} onChange={(e) => setSku(e.target.value)} required placeholder="PRD-001" dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الباركود (اختياري)' : 'Barcode'}</Label>
                  <Input value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="628100..." dir="ltr" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الاسم بالعربية *' : 'Arabic Name *'}</Label>
                  <Input value={nameAr} onChange={(e) => setNameAr(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الاسم بالإنجليزية' : 'English Name'}</Label>
                  <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} dir="ltr" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'التصنيف' : 'Category'}</Label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    <option value="">{isAr ? 'بدون تصنيف' : 'Uncategorized'}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {isAr ? c.name_ar : c.name_en}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'سعر البيع *' : 'Sale Price *'}</Label>
                  <Input type="number" step="0.01" min="0" value={salePrice} onChange={(e) => setSalePrice(e.target.value)} required dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'سعر التكلفة' : 'Cost Price'}</Label>
                  <Input type="number" step="0.01" min="0" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} dir="ltr" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الوحدة' : 'Unit'}</Label>
                  <Input value={unit} onChange={(e) => setUnit(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'نسبة الضريبة' : 'Tax Rate'}</Label>
                  <select
                    value={taxRateId}
                    onChange={(e) => setTaxRateId(e.target.value)}
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    <option value="">{isAr ? 'الضريبة الافتراضية' : 'Default Tax'}</option>
                    {taxRates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {isAr ? t.name_ar : t.name_en} ({Number(t.rate)}%)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'محطة المطبخ (للمطاعم)' : 'Kitchen Station'}</Label>
                  <Input value={kitchenStation} onChange={(e) => setKitchenStation(e.target.value)} placeholder="barista / grill" dir="ltr" />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 rounded-brand border border-edge-subtle bg-surface-muted/40 p-3">
                <label className="flex items-center gap-2 text-xs font-medium text-ink-primary cursor-pointer">
                  <input type="checkbox" checked={taxInclusive} onChange={(e) => setTaxInclusive(e.target.checked)} />
                  <span>{isAr ? 'السعر شامل الضريبة' : 'Tax Inclusive'}</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-ink-primary cursor-pointer">
                  <input type="checkbox" checked={showInPos} onChange={(e) => setShowInPos(e.target.checked)} />
                  <span>{isAr ? 'إظهار في الكاشير (POS)' : 'Show in POS'}</span>
                </label>
                {itemType === 'product' && (
                  <label className="flex items-center gap-2 text-xs font-medium text-ink-primary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={trackInventory}
                      disabled={!inventoryEnabled}
                      onChange={(e) => setTrackInventory(e.target.checked)}
                    />
                    <span>
                      {isAr ? 'تتبع المخزون وتكلفة البضاعة' : 'Track Inventory & COGS'}
                      {!inventoryEnabled && (isAr ? ' (وحدة المخزون غير مفعلة)' : ' (Inventory disabled)')}
                    </span>
                  </label>
                )}
              </div>

              {itemType === 'product' && trackInventory && inventoryEnabled && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {!editingItem && (
                    <div className="space-y-1.5">
                      <Label>{isAr ? 'الرصيد الافتتاحي' : 'Opening Stock'}</Label>
                      <Input type="number" step="0.01" min="0" value={openingStock} onChange={(e) => setOpeningStock(e.target.value)} dir="ltr" />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label>{isAr ? 'حد إعادة الطلب' : 'Reorder Level'}</Label>
                    <Input type="number" step="0.01" min="0" value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} dir="ltr" />
                  </div>
                </div>
              )}

              {modifierGroups.length > 0 && (
                <div className="space-y-1.5">
                  <Label>{isAr ? 'مجموعات الإضافات المرتبطة' : 'Linked Modifier Groups'}</Label>
                  <div className="flex flex-wrap gap-2">
                    {modifierGroups.map((g) => {
                      const active = selectedModGroups.includes(g.id);
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() =>
                            setSelectedModGroups((prev) =>
                              active ? prev.filter((id) => id !== g.id) : [...prev, g.id]
                            )
                          }
                          className={`rounded-full border px-3 py-1 text-xs font-medium cursor-pointer ${
                            active
                              ? 'border-brand-primary bg-brand-primary text-brand-primary-foreground'
                              : 'border-edge-strong bg-surface-card text-ink-secondary'
                          }`}
                        >
                          {isAr ? g.name_ar : g.name_en}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setItemDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>
                {isAr ? 'حفظ الصنف' : 'Save Item'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Stock Adjustment Dialog */}
      <Dialog open={Boolean(stockItem)} onOpenChange={(o) => !o && setStockItem(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{isAr ? 'تسوية الرصيد المخزني' : 'Adjust Inventory Stock'}</DialogTitle>
            <DialogDescription>
              {stockItem ? `${isAr ? stockItem.name_ar : stockItem.name_en} (${stockItem.sku})` : ''}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAdjustStock} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <div className="space-y-1.5">
                <Label>{isAr ? 'نوع الحركة' : 'Movement Type'}</Label>
                <select
                  value={stockMoveType}
                  onChange={(e) => setStockMoveType(e.target.value as 'manual_in' | 'manual_out')}
                  className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                >
                  <option value="manual_in">{isAr ? 'إضافة للمخزون (توريد / جرد زيادة)' : 'Stock In (+)'}</option>
                  <option value="manual_out">{isAr ? 'صرف من المخزون (تالف / جرد نقص)' : 'Stock Out (-)'}</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الكمية *' : 'Quantity *'}</Label>
                  <Input type="number" step="0.01" min="0.01" value={stockQty} onChange={(e) => setStockQty(e.target.value)} required dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'تكلفة الوحدة' : 'Unit Cost'}</Label>
                  <Input type="number" step="0.01" min="0" value={stockCost} onChange={(e) => setStockCost(e.target.value)} dir="ltr" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>{isAr ? 'ملاحظات' : 'Notes'}</Label>
                <Input value={stockNotes} onChange={(e) => setStockNotes(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStockItem(null)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>
                {isAr ? 'اعتماد التسوية' : 'Apply Adjustment'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Category Dialog */}
      <Dialog open={catDialogOpen} onOpenChange={setCatDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إضافة تصنيف جديد' : 'Create Category'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateCategory} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 py-4">
              <div className="space-y-1.5">
                <Label>{isAr ? 'الرمز *' : 'Code *'}</Label>
                <Input value={catCode} onChange={(e) => setCatCode(e.target.value)} required dir="ltr" placeholder="BEV" />
              </div>
              <div className="space-y-1.5">
                <Label>{isAr ? 'الاسم بالعربية *' : 'Arabic Name *'}</Label>
                <Input value={catNameAr} onChange={(e) => setCatNameAr(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>{isAr ? 'الاسم بالإنجليزية' : 'English Name'}</Label>
                <Input value={catNameEn} onChange={(e) => setCatNameEn(e.target.value)} dir="ltr" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCatDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>
                {isAr ? 'حفظ' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modifier Group Dialog */}
      <Dialog open={modDialogOpen} onOpenChange={setModDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{isAr ? 'مجموعة إضافات جديدة (Modifiers)' : 'New Modifier Group'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateModGroup} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'اسم المجموعة (عربي) *' : 'Group Name (AR) *'}</Label>
                  <Input value={modNameAr} onChange={(e) => setModNameAr(e.target.value)} required placeholder="الحجم / إضافات" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'اسم المجموعة (إنجليزي)' : 'Group Name (EN)'}</Label>
                  <Input value={modNameEn} onChange={(e) => setModNameEn(e.target.value)} dir="ltr" placeholder="Size / Add-ons" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>{isAr ? 'نوع الاختيار' : 'Selection Mode'}</Label>
                <select
                  value={modSelType}
                  onChange={(e) => setModSelType(e.target.value as 'single' | 'multiple')}
                  className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                >
                  <option value="single">{isAr ? 'اختيار مفرد (مثل الحجم)' : 'Single Choice'}</option>
                  <option value="multiple">{isAr ? 'اختيار متعدد (مثل الصوصات)' : 'Multiple Choice'}</option>
                </select>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>{isAr ? 'الخيارات' : 'Options'}</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setModOptions((prev) => [...prev, { name_ar: '', name_en: '', price_delta: '0' }])}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isAr ? 'خيار' : 'Option'}</span>
                  </Button>
                </div>
                {modOptions.map((opt, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2">
                    <Input
                      className="col-span-5"
                      placeholder={isAr ? 'الاسم عربي' : 'Arabic name'}
                      value={opt.name_ar}
                      onChange={(e) =>
                        setModOptions((prev) => prev.map((m, i) => (i === idx ? { ...m, name_ar: e.target.value } : m)))
                      }
                      required
                    />
                    <Input
                      className="col-span-4"
                      placeholder={isAr ? 'إنجليزي' : 'English'}
                      value={opt.name_en}
                      dir="ltr"
                      onChange={(e) =>
                        setModOptions((prev) => prev.map((m, i) => (i === idx ? { ...m, name_en: e.target.value } : m)))
                      }
                    />
                    <Input
                      className="col-span-3"
                      type="number"
                      step="0.01"
                      min="0"
                      dir="ltr"
                      placeholder="+0.00"
                      value={opt.price_delta}
                      onChange={(e) =>
                        setModOptions((prev) => prev.map((m, i) => (i === idx ? { ...m, price_delta: e.target.value } : m)))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>
                {isAr ? 'حفظ المجموعة' : 'Save Group'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
