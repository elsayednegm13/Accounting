import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownUp,
  Barcode,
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
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { formatHumanDate, formatHumanDateTime } from '@accounting/shared';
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
  type PaginationMeta,
  type TaxRateDto,
  type TenantBranch,
} from '../../lib/api';

type ProductCreationKind = 'simple' | 'variable' | 'composite' | 'service';
type ItemHealthFilter = 'all' | 'low_stock' | 'expiring_soon' | 'out_of_stock' | 'variable' | 'composite';

interface VariantAttrDraft {
  name: string;
  valuesText: string;
}

interface GeneratedVariantRow {
  key: string;
  attributes: Record<string, string>;
  sku: string;
  barcode: string;
  sale_price: string;
  cost_price: string;
  opening_stock: string;
}

interface BundleRowDraft {
  component_item_id: string;
  quantity: string;
}

function buildCartesianAttributes(attrs: VariantAttrDraft[]): Array<Record<string, string>> {
  const valid = attrs
    .map((a) => ({
      name: a.name.trim(),
      values: a.valuesText
        .split(/[,،]+/)
        .map((v) => v.trim())
        .filter(Boolean),
    }))
    .filter((a) => a.name !== '' && a.values.length > 0);

  if (valid.length === 0) return [];

  let combos: Array<Record<string, string>> = [{}];
  for (const attr of valid) {
    const next: Array<Record<string, string>> = [];
    for (const base of combos) {
      for (const val of attr.values) {
        next.push({ ...base, [attr.name]: val });
      }
    }
    combos = next;
  }
  return combos;
}

function slugToken(val: string): string {
  const cleaned = val
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\u0600-\u06FF]+/g, '')
    .slice(0, 6);
  return cleaned || 'V';
}

function computeDaysRemaining(expiryDate?: string | null): number | null {
  if (!expiryDate) return null;
  const target = new Date(expiryDate);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const targetUtc = Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate());
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}

function movementLabel(type: string, isAr: boolean): string {
  const arMap: Record<string, string> = {
    sale: 'مبيعات فواتير',
    pos_sale: 'مبيعات نقاط البيع',
    credit_note_return: 'مرتجع مبيعات',
    purchase: 'مشتريات وتوريد',
    manual_in: 'إضافة مخزنية يدوية',
    manual_out: 'صرف مخزني يدوي',
    transfer_out: 'شحن تحويل بين فروع',
    transfer_in: 'استلام تحويل بين فروع',
    transfer_cancel: 'إلغاء تحويل مخزني',
    stocktake_gain: 'تسوية جرد (زيادة)',
    stocktake_loss: 'تسوية جرد (عجز)',
    bundle_deduction: 'صرف مكونات باقة',
    bundle_return: 'استرجاع مكونات باقة',
    opening_balance: 'رصيد افتتاحي',
  };
  const enMap: Record<string, string> = {
    sale: 'Invoice Sale',
    pos_sale: 'POS Sale',
    credit_note_return: 'Sales Return',
    purchase: 'Purchase Receipt',
    manual_in: 'Manual Stock In',
    manual_out: 'Manual Stock Out',
    transfer_out: 'Branch Transfer Out',
    transfer_in: 'Branch Transfer In',
    transfer_cancel: 'Transfer Cancelled',
    stocktake_gain: 'Stocktake Overage',
    stocktake_loss: 'Stocktake Shortage',
    bundle_deduction: 'Bundle Deduction',
    bundle_return: 'Bundle Return',
    opening_balance: 'Opening Balance',
  };
  return (isAr ? arMap[type] : enMap[type]) ?? type;
}

function structureLabel(item: ItemDto, isAr: boolean): { text: string; variant: 'default' | 'info' | 'success' | 'warning' } {
  if (item.type === 'service') {
    return { text: isAr ? 'خدمة' : 'Service', variant: 'default' };
  }
  switch (item.item_structure) {
    case 'variable_parent':
      return { text: isAr ? 'منتج بمتغيرات' : 'Variable Product', variant: 'info' };
    case 'variant':
      return { text: isAr ? 'متغير منتج' : 'Product Option', variant: 'info' };
    case 'composite':
      return { text: isAr ? 'باقة مجمّعة' : 'Bundle Kit', variant: 'success' };
    default:
      return { text: isAr ? 'منتج بسيط' : 'Simple Product', variant: 'default' };
  }
}

export function ItemsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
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
  const [loading, setLoading] = React.useState(true);
  const [healthFilter, setHealthFilter] = React.useState<ItemHealthFilter>('all');

  // Guided Create / Edit Dialog
  const [itemDialogOpen, setItemDialogOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<ItemDto | null>(null);
  const [creationKind, setCreationKind] = React.useState<ProductCreationKind>('simple');
  const [sku, setSku] = React.useState('');
  const [barcode, setBarcode] = React.useState('');
  const [nameAr, setNameAr] = React.useState('');
  const [nameEn, setNameEn] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [unit, setUnit] = React.useState('قطعة');
  const [salePrice, setSalePrice] = React.useState('0');
  const [costPrice, setCostPrice] = React.useState('0');
  const [taxRateId, setTaxRateId] = React.useState('');
  const [taxInclusive, setTaxInclusive] = React.useState(false);
  const [trackInventory, setTrackInventory] = React.useState(true);
  const [trackBatchExpiry, setTrackBatchExpiry] = React.useState(false);
  const [expiryAlertDays, setExpiryAlertDays] = React.useState('60');
  const [openingStock, setOpeningStock] = React.useState('0');
  const [openingBranchId, setOpeningBranchId] = React.useState('');
  const [openingBatchNumber, setOpeningBatchNumber] = React.useState('');
  const [openingExpiryDate, setOpeningExpiryDate] = React.useState('');
  const [reorderLevel, setReorderLevel] = React.useState('0');
  const [showInPos, setShowInPos] = React.useState(true);
  const [kitchenStation, setKitchenStation] = React.useState('');
  const [selectedModGroups, setSelectedModGroups] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);

  // Variants Matrix Generator State
  const [variantAttrs, setVariantAttrs] = React.useState<VariantAttrDraft[]>([
    { name: isAr ? 'المقاس' : 'Size', valuesText: 'S, M, L' },
    { name: isAr ? 'اللون' : 'Color', valuesText: isAr ? 'أبيض, أسود' : 'White, Black' },
  ]);
  const [variantOverrides, setVariantOverrides] = React.useState<
    Record<string, { sku?: string; barcode?: string; sale_price?: string; cost_price?: string; opening_stock?: string }>
  >({});

  // Bundle Builder State
  const [bundleRows, setBundleRows] = React.useState<BundleRowDraft[]>([{ component_item_id: '', quantity: '1' }]);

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
  const [stockBranchId, setStockBranchId] = React.useState('');
  const [stockBatchNumber, setStockBatchNumber] = React.useState('');
  const [stockExpiryDate, setStockExpiryDate] = React.useState('');
  const [stockNotes, setStockNotes] = React.useState('');

  // Wide Item Details Sheet (2xl)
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
              if (main) setOpeningBranchId((prev) => prev || main.id);
            })
            .catch(() => setBranches([]))
        );
      }
      await Promise.all(extras);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل دليل الأصناف' : 'Failed to load catalog');
    } finally {
      setLoading(false);
    }
  }, [page, perPage, hasFeature, hasPermission, inventoryEnabled, isAr]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Derived health metrics & live counts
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

    return {
      all: items.length,
      lowStock,
      outOfStock,
      expiringSoon,
      variable,
      composite,
    };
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

  // Live generated variants preview rows
  const generatedVariants = React.useMemo<GeneratedVariantRow[]>(() => {
    if (creationKind !== 'variable') return [];
    const combos = buildCartesianAttributes(variantAttrs);
    const baseSku = (sku.trim() || 'PRD').toUpperCase();
    return combos.map((combo, idx) => {
      const key = Object.entries(combo)
        .map(([k, v]) => `${k}:${v}`)
        .join('|');
      const suffix = Object.values(combo).map(slugToken).join('-') || String(idx + 1);
      const ov = variantOverrides[key] ?? {};
      return {
        key,
        attributes: combo,
        sku: ov.sku ?? `${baseSku}-${suffix}`,
        barcode: ov.barcode ?? '',
        sale_price: ov.sale_price ?? (salePrice || '0'),
        cost_price: ov.cost_price ?? (costPrice || '0'),
        opening_stock: ov.opening_stock ?? '0',
      };
    });
  }, [creationKind, variantAttrs, sku, salePrice, costPrice, variantOverrides]);

  const componentCandidateItems = React.useMemo(
    () =>
      items.filter(
        (i) =>
          i.type === 'product' &&
          i.item_structure !== 'variable_parent' &&
          i.item_structure !== 'composite' &&
          i.id !== editingItem?.id
      ),
    [items, editingItem]
  );

  const estimatedBundleCost = React.useMemo(() => {
    let sum = 0;
    for (const row of bundleRows) {
      const comp = componentCandidateItems.find((i) => i.id === row.component_item_id);
      const qty = Number(row.quantity) || 0;
      if (comp && qty > 0) {
        sum += Number(comp.cost_price) * qty;
      }
    }
    return sum.toFixed(4);
  }, [bundleRows, componentCandidateItems]);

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

  const openCreateItem = (initialKind: ProductCreationKind = 'simple'): void => {
    setEditingItem(null);
    setCreationKind(initialKind);
    setSku('');
    setBarcode('');
    setNameAr('');
    setNameEn('');
    setCategoryId('');
    setUnit(isAr ? 'قطعة' : 'unit');
    setSalePrice('0');
    setCostPrice('0');
    const defTax = taxRates.find((t) => t.is_default);
    setTaxRateId(defTax?.id ?? '');
    setTaxInclusive(false);
    setTrackInventory(inventoryEnabled && initialKind !== 'service');
    setTrackBatchExpiry(false);
    setExpiryAlertDays('60');
    setOpeningStock('0');
    setOpeningBatchNumber('');
    setOpeningExpiryDate('');
    setReorderLevel('0');
    setShowInPos(true);
    setKitchenStation('');
    setSelectedModGroups([]);
    setVariantAttrs([
      { name: isAr ? 'المقاس' : 'Size', valuesText: 'S, M' },
      { name: isAr ? 'اللون' : 'Color', valuesText: isAr ? 'أبيض, أسود' : 'White, Black' },
    ]);
    setVariantOverrides({});
    setBundleRows([{ component_item_id: '', quantity: '1' }]);
    setItemDialogOpen(true);
  };

  const openEditItem = (item: ItemDto): void => {
    setEditingItem(item);
    const kind: ProductCreationKind =
      item.type === 'service'
        ? 'service'
        : item.item_structure === 'composite'
          ? 'composite'
          : item.item_structure === 'variable_parent'
            ? 'variable'
            : 'simple';
    setCreationKind(kind);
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
    setTrackBatchExpiry(Boolean(item.track_batch_expiry));
    setExpiryAlertDays(String(item.expiry_alert_days ?? 60));
    setOpeningStock('0');
    setOpeningBatchNumber('');
    setOpeningExpiryDate('');
    setReorderLevel(item.reorder_level);
    setShowInPos(item.show_in_pos);
    setKitchenStation(item.kitchen_station ?? '');
    setSelectedModGroups((item.modifier_groups ?? []).map((g) => g.id));
    setBundleRows(
      (item.bundle_components ?? []).length > 0
        ? (item.bundle_components ?? []).map((c) => ({
            component_item_id: c.component_item_id,
            quantity: String(Number(c.quantity)),
          }))
        : [{ component_item_id: '', quantity: '1' }]
    );
    setItemDialogOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
      // 1) Variable Product with Variants Matrix Generator
      if (!editingItem && creationKind === 'variable') {
        if (generatedVariants.length === 0) {
          notify.warning(isAr ? 'أضف خاصية واحدة وقيمها على الأقل لتوليد المتغيرات' : 'Add at least one attribute with values');
          setSaving(false);
          return;
        }
        const cleanedAttrs = variantAttrs
          .map((a) => ({
            name: a.name.trim(),
            values: a.valuesText
              .split(/[,،]+/)
              .map((v) => v.trim())
              .filter(Boolean),
          }))
          .filter((a) => a.name !== '' && a.values.length > 0);

        const res = await tenantApi.createVariantsMatrix({
          category_id: categoryId || null,
          sku: sku.trim(),
          name_ar: nameAr.trim(),
          name_en: nameEn.trim() || nameAr.trim(),
          unit: unit.trim() || (isAr ? 'قطعة' : 'unit'),
          sale_price: salePrice || '0',
          cost_price: costPrice || '0',
          tax_rate_id: taxRateId || null,
          tax_inclusive: taxInclusive,
          track_inventory: inventoryEnabled && trackInventory,
          track_batch_expiry: inventoryEnabled && trackInventory && trackBatchExpiry,
          expiry_alert_days: Number(expiryAlertDays) || 60,
          reorder_level: reorderLevel || '0',
          branch_id: openingBranchId || null,
          attributes: cleanedAttrs,
          variants: generatedVariants.map((row) => ({
            attributes: row.attributes,
            sku: row.sku.trim(),
            barcode: row.barcode.trim() || null,
            sale_price: row.sale_price || salePrice || '0',
            cost_price: row.cost_price || costPrice || '0',
            opening_stock: row.opening_stock || '0',
          })),
        });
        notify.success(
          isAr
            ? `تم إنشاء المنتج وتوليد ${res.variants.length} متغيراً بنجاح`
            : `Product created with ${res.variants.length} options`
        );
        setItemDialogOpen(false);
        await loadAll();
        return;
      }

      // 2) Standard, Service, or Composite Bundle Item
      const itemType: 'service' | 'product' = creationKind === 'service' ? 'service' : 'product';
      const validComponents = bundleRows
        .filter((r) => r.component_item_id && Number(r.quantity) > 0)
        .map((r) => ({ component_item_id: r.component_item_id, quantity: r.quantity }));

      if (creationKind === 'composite' && validComponents.length === 0) {
        notify.warning(isAr ? 'يرجى اختيار مكوّن واحد على الأقل للباقة المجمّعة' : 'Select at least one component for the bundle');
        setSaving(false);
        return;
      }

      const payload = {
        category_id: categoryId || null,
        type: itemType,
        item_structure:
          itemType === 'service'
            ? ('simple' as const)
            : creationKind === 'composite'
              ? ('composite' as const)
              : ('simple' as const),
        sku: sku.trim(),
        barcode: barcode.trim() || null,
        name_ar: nameAr.trim(),
        name_en: nameEn.trim() || nameAr.trim(),
        unit: unit.trim() || (isAr ? 'قطعة' : 'unit'),
        sale_price: salePrice || '0',
        cost_price: creationKind === 'composite' && Number(costPrice) === 0 ? estimatedBundleCost : costPrice || '0',
        tax_rate_id: taxRateId || null,
        tax_inclusive: taxInclusive,
        track_inventory: itemType === 'product' && inventoryEnabled && (creationKind === 'composite' || trackInventory),
        track_batch_expiry: itemType === 'product' && creationKind === 'simple' && inventoryEnabled && trackInventory && trackBatchExpiry,
        expiry_alert_days: Number(expiryAlertDays) || 60,
        opening_stock:
          !editingItem && itemType === 'product' && creationKind === 'simple' && trackInventory && inventoryEnabled
            ? openingStock
            : undefined,
        opening_branch_id:
          !editingItem && itemType === 'product' && creationKind === 'simple' && trackInventory && inventoryEnabled
            ? openingBranchId || null
            : undefined,
        opening_batch_number:
          !editingItem && trackBatchExpiry && openingBatchNumber.trim() ? openingBatchNumber.trim() : undefined,
        opening_expiry_date: !editingItem && trackBatchExpiry && openingExpiryDate ? openingExpiryDate : undefined,
        reorder_level: reorderLevel || '0',
        show_in_pos: showInPos,
        kitchen_station: kitchenStation.trim() || null,
        modifier_group_ids: selectedModGroups,
      };

      if (editingItem) {
        await tenantApi.updateItem(editingItem.id, payload);
        if (creationKind === 'composite' && validComponents.length > 0 && inventoryEnabled) {
          await tenantApi.syncItemBundle(editingItem.id, validComponents);
        }
        notify.success(isAr ? 'تم تحديث الصنف بنجاح' : 'Item updated');
      } else {
        const created = await tenantApi.createItem(payload);
        if (creationKind === 'composite' && validComponents.length > 0 && inventoryEnabled) {
          await tenantApi.syncItemBundle(created.item.id, validComponents);
        }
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
        branch_id: stockBranchId || null,
        batch_number: stockItem.track_batch_expiry && stockBatchNumber.trim() ? stockBatchNumber.trim() : null,
        expiry_date: stockItem.track_batch_expiry && stockExpiryDate ? stockExpiryDate : null,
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
        <button
          type="button"
          onClick={() => void openItemDetails(r)}
          className="text-start hover:underline cursor-pointer"
        >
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
          return (
            <Badge variant="success">
              {isAr ? 'تُخصم من المكونات' : 'From Components'}
            </Badge>
          );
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
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setStockItem(r);
                  setStockMoveType('manual_in');
                  setStockQty('1');
                  setStockCost(r.cost_price);
                  setStockBranchId(openingBranchId);
                  setStockBatchNumber('');
                  setStockExpiryDate('');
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

  const filterPills: Array<{
    key: ItemHealthFilter;
    label: string;
    count: number;
    tone: string;
  }> = [
    { key: 'all', label: isAr ? 'الكل' : 'All', count: healthCounts.all, tone: 'slate' },
    { key: 'low_stock', label: isAr ? 'منخفض المخزون' : 'Low Stock', count: healthCounts.lowStock, tone: 'amber' },
    { key: 'expiring_soon', label: isAr ? 'ذات صلاحية وتشغيلة' : 'Expiry Tracked', count: healthCounts.expiringSoon, tone: 'amber' },
    { key: 'out_of_stock', label: isAr ? 'نافذ' : 'Out of Stock', count: healthCounts.outOfStock, tone: 'rose' },
    { key: 'variable', label: isAr ? 'المنتجات المتغيرة' : 'Variable Products', count: healthCounts.variable, tone: 'sky' },
    { key: 'composite', label: isAr ? 'الباقات المجمّعة' : 'Bundle Kits', count: healthCounts.composite, tone: 'emerald' },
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

      {/* 3-Second Stock Health KPI Strip */}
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
          {/* Smart Filter Pills with Live Counts */}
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
          <SectionCard title={isAr ? 'تصنيفات الأصناف' : 'Item Categories'}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-brand border border-edge-subtle bg-surface-card p-3.5"
                >
                  <div className="text-start">
                    <p className="text-sm font-semibold text-ink-primary">{isAr ? cat.name_ar : cat.name_en}</p>
                    <p className="font-mono text-xs text-ink-muted tabular-nums">
                      {cat.code} · {cat.items_count ?? 0} {isAr ? 'صنف' : 'items'}
                    </p>
                  </div>
                  {canManage && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-rose-600"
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
          <SectionCard title={isAr ? 'مجموعات الإضافات والتعديلات للمطاعم والكافيهات' : 'F&B Add-on Groups'}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {modifierGroups.map((grp) => (
                <div key={grp.id} className="rounded-brand border border-edge-subtle bg-surface-card p-4 text-start">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-ink-primary">{isAr ? grp.name_ar : grp.name_en}</h4>
                      <Badge variant="info" className="mt-1">
                        {grp.selection_type === 'single'
                          ? isAr
                            ? 'اختيار مفرد'
                            : 'Single Choice'
                          : isAr
                            ? 'اختيار متعدد'
                            : 'Multiple Choice'}
                      </Badge>
                    </div>
                    {canManage && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-rose-600"
                        onClick={async () => {
                          await tenantApi.deleteModifierGroup(grp.id);
                          notify.success(isAr ? 'تم حذف المجموعة' : 'Add-on group deleted');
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

      {/* Guided 4-Type Create / Edit Item Dialog */}
      <Dialog open={itemDialogOpen} onOpenChange={setItemDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {editingItem ? (isAr ? 'تعديل الصنف' : 'Edit Item') : isAr ? 'إضافة منتج أو خدمة جديدة' : 'Create Product or Service'}
            </DialogTitle>
            <DialogDescription>
              {isAr
                ? 'اختر نوع المنتج أولاً لتخصيص الحقول تلقائياً: بسيط، بمتغيرات (مقاسات وألوان)، باقة مجمّعة، أو خدمة.'
                : 'Pick the product structure first: simple product, multi-option product, bundle kit, or service.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveItem} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4">
              {/* 4 Visual Structure Cards */}
              {!editingItem && (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {(
                    [
                      {
                        key: 'simple',
                        icon: Package,
                        titleAr: 'منتج بسيط',
                        titleEn: 'Simple Product',
                        descAr: 'بمخزون وباركود وتاريخ انتهاء',
                        descEn: 'Stock, barcode & expiry',
                      },
                      {
                        key: 'variable',
                        icon: GitBranch,
                        titleAr: 'منتج بمتغيرات',
                        titleEn: 'Multi-Option',
                        descAr: 'مقاسات وألوان بجدول تلقائي',
                        descEn: 'Sizes & colors matrix',
                      },
                      {
                        key: 'composite',
                        icon: Boxes,
                        titleAr: 'باقة مجمّعة',
                        titleEn: 'Bundle Kit',
                        descAr: 'تخصم مكوناتها تلقائياً',
                        descEn: 'Auto-deducts components',
                      },
                      {
                        key: 'service',
                        icon: Wrench,
                        titleAr: 'خدمة',
                        titleEn: 'Service',
                        descAr: 'بدون تتبع رصيد مخزني',
                        descEn: 'No stock tracking',
                      },
                    ] as const
                  ).map((card) => {
                    const Icon = card.icon;
                    const active = creationKind === card.key;
                    return (
                      <button
                        key={card.key}
                        type="button"
                        data-testid={`product-kind-${card.key}`}
                        onClick={() => {
                          setCreationKind(card.key);
                          if (card.key === 'service') {
                            setTrackInventory(false);
                            setTrackBatchExpiry(false);
                          } else if (inventoryEnabled) {
                            setTrackInventory(true);
                          }
                        }}
                        className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-start transition-all cursor-pointer ${
                          active
                            ? 'border-brand-primary bg-brand-primary/5 ring-1 ring-brand-primary'
                            : 'border-edge-subtle bg-surface-card hover:border-edge-strong'
                        }`}
                      >
                        <Icon className={`h-4 w-4 ${active ? 'text-brand-primary' : 'text-ink-muted'}`} />
                        <span className="text-xs font-bold text-ink-primary">{isAr ? card.titleAr : card.titleEn}</span>
                        <span className="text-[11px] leading-snug text-ink-muted">{isAr ? card.descAr : card.descEn}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Base Product Fields */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'رمز الصنف *' : 'Item Code *'}</Label>
                  <Input
                    aria-label={isAr ? 'رمز الصنف' : 'Item Code'}
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    required
                    placeholder="PRD-001"
                    dir="ltr"
                  />
                </div>
                {creationKind !== 'variable' && (
                  <div className="space-y-1.5">
                    <Label>{isAr ? 'الباركود (اختياري)' : 'Barcode'}</Label>
                    <Input value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="628100..." dir="ltr" />
                  </div>
                )}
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
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الاسم بالعربية *' : 'Arabic Name *'}</Label>
                  <Input
                    aria-label={isAr ? 'الاسم بالعربية' : 'Arabic Name'}
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الاسم بالإنجليزية' : 'English Name'}</Label>
                  <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} dir="ltr" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'سعر البيع الافتراضي *' : 'Sale Price *'}</Label>
                  <Input
                    aria-label={isAr ? 'سعر البيع' : 'Sale Price'}
                    type="number"
                    step="0.01"
                    min="0"
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    required
                    dir="ltr"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'التكلفة التقديرية' : 'Cost Price'}</Label>
                  <Input type="number" step="0.01" min="0" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'وحدة القياس' : 'Unit'}</Label>
                  <Input value={unit} onChange={(e) => setUnit(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'ضريبة القيمة المضافة' : 'Tax Rate'}</Label>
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
                  <Label>{isAr ? 'محطة التحضير (للمطاعم)' : 'Kitchen Station'}</Label>
                  <Input value={kitchenStation} onChange={(e) => setKitchenStation(e.target.value)} placeholder="مشروبات / شواية" />
                </div>
              </div>

              {/* Inventory & Batch/Expiry Toggles */}
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-edge-subtle bg-surface-muted/40 p-3.5">
                <label className="flex items-center gap-2 text-xs font-medium text-ink-primary cursor-pointer">
                  <input type="checkbox" checked={taxInclusive} onChange={(e) => setTaxInclusive(e.target.checked)} />
                  <span>{isAr ? 'السعر شامل الضريبة' : 'Tax Inclusive'}</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-ink-primary cursor-pointer">
                  <input type="checkbox" checked={showInPos} onChange={(e) => setShowInPos(e.target.checked)} />
                  <span>{isAr ? 'إظهار في نقاط البيع' : 'Show in Point of Sale'}</span>
                </label>
                {creationKind !== 'service' && creationKind !== 'composite' && (
                  <>
                    <label className="flex items-center gap-2 text-xs font-medium text-ink-primary cursor-pointer">
                      <input
                        type="checkbox"
                        checked={trackInventory}
                        disabled={!inventoryEnabled}
                        onChange={(e) => setTrackInventory(e.target.checked)}
                      />
                      <span>{isAr ? 'تتبع الرصيد المخزني وتكلفة المبيعات' : 'Track Inventory & Cost'}</span>
                    </label>
                    {trackInventory && inventoryEnabled && (
                      <label className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300 cursor-pointer">
                        <input
                          type="checkbox"
                          data-testid="toggle-batch-expiry"
                          checked={trackBatchExpiry}
                          onChange={(e) => setTrackBatchExpiry(e.target.checked)}
                        />
                        <span>{isAr ? 'تتبع التشغيلة وتاريخ الانتهاء (الأقرب انتهاءً)' : 'Track Lot & Expiry Date'}</span>
                      </label>
                    )}
                  </>
                )}
              </div>

              {/* Simple Product Opening Stock & Batch Info */}
              {creationKind === 'simple' && trackInventory && inventoryEnabled && (
                <div className="grid grid-cols-1 gap-4 rounded-xl border border-edge-subtle bg-surface-card p-4 sm:grid-cols-3">
                  {!editingItem && (
                    <>
                      <div className="space-y-1.5">
                        <Label>{isAr ? 'الرصيد الافتتاحي' : 'Opening Stock'}</Label>
                        <Input type="number" step="0.01" min="0" value={openingStock} onChange={(e) => setOpeningStock(e.target.value)} dir="ltr" />
                      </div>
                      {branches.length > 0 && (
                        <div className="space-y-1.5">
                          <Label>{isAr ? 'فرع الرصيد الافتتاحي' : 'Opening Branch'}</Label>
                          <select
                            value={openingBranchId}
                            onChange={(e) => setOpeningBranchId(e.target.value)}
                            className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                          >
                            {branches.map((b) => (
                              <option key={b.id} value={b.id}>
                                {isAr ? b.name_ar : b.name_en}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </>
                  )}
                  <div className="space-y-1.5">
                    <Label>{isAr ? 'حد إعادة الطلب' : 'Reorder Level'}</Label>
                    <Input type="number" step="0.01" min="0" value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} dir="ltr" />
                  </div>
                  {trackBatchExpiry && (
                    <>
                      <div className="space-y-1.5">
                        <Label>{isAr ? 'التنبيه قبل الانتهاء (أيام)' : 'Expiry Alert (Days)'}</Label>
                        <Input type="number" min="1" max="365" value={expiryAlertDays} onChange={(e) => setExpiryAlertDays(e.target.value)} dir="ltr" />
                      </div>
                      {!editingItem && (
                        <>
                          <div className="space-y-1.5">
                            <Label>{isAr ? 'رقم التشغيلة الافتتاحية' : 'Opening Lot Number'}</Label>
                            <Input value={openingBatchNumber} onChange={(e) => setOpeningBatchNumber(e.target.value)} placeholder="LOT-2026-01" dir="ltr" />
                          </div>
                          <div className="space-y-1.5">
                            <Label>{isAr ? 'تاريخ الانتهاء الافتتاحي' : 'Opening Expiry Date'}</Label>
                            <Input type="date" value={openingExpiryDate} onChange={(e) => setOpeningExpiryDate(e.target.value)} dir="ltr" />
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Variants Matrix Generator (for Multi-Option Product) */}
              {!editingItem && creationKind === 'variable' && (
                <div className="space-y-3 rounded-xl border border-sky-500/30 bg-sky-500/5 p-4" data-testid="variants-matrix-builder">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-sky-600" />
                      <h4 className="text-sm font-bold text-ink-primary">
                        {isAr ? 'مولّد جدول المتغيرات التلقائي' : 'Automatic Options Matrix Generator'}
                      </h4>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setVariantAttrs((prev) => [...prev, { name: '', valuesText: '' }])}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{isAr ? 'إضافة خاصية' : 'Add Attribute'}</span>
                    </Button>
                  </div>

                  <div className="space-y-2">
                    {variantAttrs.map((attr, idx) => (
                      <div key={idx} className="grid grid-cols-12 items-center gap-2">
                        <Input
                          className="col-span-4"
                          aria-label={`${isAr ? 'اسم الخاصية' : 'Attribute Name'} ${idx + 1}`}
                          placeholder={isAr ? 'مثال: المقاس أو اللون' : 'e.g. Size or Color'}
                          value={attr.name}
                          onChange={(e) =>
                            setVariantAttrs((prev) => prev.map((a, i) => (i === idx ? { ...a, name: e.target.value } : a)))
                          }
                        />
                        <Input
                          className="col-span-7"
                          aria-label={`${isAr ? 'قيم الخاصية' : 'Attribute Values'} ${idx + 1}`}
                          placeholder={isAr ? 'افصل القيم بفاصلة: S, M, L' : 'Comma-separated: S, M, L'}
                          value={attr.valuesText}
                          onChange={(e) =>
                            setVariantAttrs((prev) =>
                              prev.map((a, i) => (i === idx ? { ...a, valuesText: e.target.value } : a))
                            )
                          }
                        />
                        <div className="col-span-1 flex justify-end">
                          {variantAttrs.length > 1 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="text-rose-600"
                              onClick={() => setVariantAttrs((prev) => prev.filter((_, i) => i !== idx))}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {generatedVariants.length > 0 && (
                    <div className="overflow-x-auto rounded-lg border border-edge-subtle bg-surface-card">
                      <table className="w-full text-xs">
                        <thead className="border-b border-edge-subtle bg-surface-muted/60 text-ink-secondary">
                          <tr>
                            <th className="px-2.5 py-2 text-start">{isAr ? 'التركيبة' : 'Combination'}</th>
                            <th className="px-2.5 py-2 text-start">{isAr ? 'رمز المتغير' : 'Code'}</th>
                            <th className="px-2.5 py-2 text-start">{isAr ? 'سعر البيع' : 'Price'}</th>
                            <th className="px-2.5 py-2 text-start">{isAr ? 'الرصيد' : 'Stock'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-edge-subtle">
                          {generatedVariants.map((row) => (
                            <tr key={row.key} data-testid={`generated-variant-row`}>
                              <td className="px-2.5 py-1.5 font-medium text-ink-primary">
                                {Object.entries(row.attributes)
                                  .map(([k, v]) => `${k}: ${v}`)
                                  .join(' · ')}
                              </td>
                              <td className="px-2.5 py-1.5">
                                <Input
                                  className="h-7 font-mono text-xs"
                                  dir="ltr"
                                  value={row.sku}
                                  onChange={(e) =>
                                    setVariantOverrides((prev) => ({
                                      ...prev,
                                      [row.key]: { ...prev[row.key], sku: e.target.value },
                                    }))
                                  }
                                />
                              </td>
                              <td className="px-2.5 py-1.5">
                                <Input
                                  className="h-7 w-24 text-xs tabular-nums"
                                  type="number"
                                  step="0.01"
                                  dir="ltr"
                                  value={row.sale_price}
                                  onChange={(e) =>
                                    setVariantOverrides((prev) => ({
                                      ...prev,
                                      [row.key]: { ...prev[row.key], sale_price: e.target.value },
                                    }))
                                  }
                                />
                              </td>
                              <td className="px-2.5 py-1.5">
                                <Input
                                  className="h-7 w-20 text-xs tabular-nums"
                                  type="number"
                                  step="1"
                                  min="0"
                                  dir="ltr"
                                  value={row.opening_stock}
                                  onChange={(e) =>
                                    setVariantOverrides((prev) => ({
                                      ...prev,
                                      [row.key]: { ...prev[row.key], opening_stock: e.target.value },
                                    }))
                                  }
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div className="border-t border-edge-subtle bg-surface-muted/40 px-3 py-1.5 text-[11px] font-medium text-ink-secondary tabular-nums">
                        {isAr
                          ? `سيتم توليد ${generatedVariants.length} متغيراً مستقلاً مرتبطاً بالمنتج الأب تلقائياً.`
                          : `${generatedVariants.length} individual option items will be generated automatically.`}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Composite Bundle Builder */}
              {creationKind === 'composite' && (
                <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4" data-testid="bundle-components-builder">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Boxes className="h-4 w-4 text-emerald-600" />
                      <h4 className="text-sm font-bold text-ink-primary">
                        {isAr ? 'مكونات الباقة المجمّعة' : 'Bundle Components'}
                      </h4>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setBundleRows((prev) => [...prev, { component_item_id: '', quantity: '1' }])}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{isAr ? 'إضافة مكوّن' : 'Add Component'}</span>
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {bundleRows.map((row, idx) => (
                      <div key={idx} className="grid grid-cols-12 items-center gap-2">
                        <select
                          className="col-span-8 h-9 rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                          value={row.component_item_id}
                          onChange={(e) =>
                            setBundleRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, component_item_id: e.target.value } : r))
                            )
                          }
                        >
                          <option value="">{isAr ? 'اختر منتجاً مكوّناً...' : 'Select component product...'}</option>
                          {componentCandidateItems.map((ci) => (
                            <option key={ci.id} value={ci.id}>
                              {ci.sku} — {isAr ? ci.name_ar : ci.name_en} ({Number(ci.current_stock).toFixed(0)})
                            </option>
                          ))}
                        </select>
                        <Input
                          className="col-span-3 tabular-nums"
                          type="number"
                          step="0.01"
                          min="0.01"
                          dir="ltr"
                          value={row.quantity}
                          onChange={(e) =>
                            setBundleRows((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))
                          }
                        />
                        <div className="col-span-1 flex justify-end">
                          {bundleRows.length > 1 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="text-rose-600"
                              onClick={() => setBundleRows((prev) => prev.filter((_, i) => i !== idx))}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-edge-subtle bg-surface-card px-3 py-2 text-xs">
                    <span className="text-ink-secondary">
                      {isAr ? 'إجمالي تكلفة المكونات التقديرية للباقة:' : 'Estimated total component cost:'}
                    </span>
                    <FinancialAmount amount={estimatedBundleCost} currency={currency} locale={locale} className="font-bold" />
                  </div>
                </div>
              )}

              {modifierGroups.length > 0 && (
                <div className="space-y-1.5">
                  <Label>{isAr ? 'مجموعات الإضافات المرتبطة' : 'Linked Add-on Groups'}</Label>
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
              <Button type="submit" data-testid="save-item-submit-btn" loading={saving}>
                {creationKind === 'variable' && !editingItem
                  ? isAr
                    ? `توليد وحفظ (${generatedVariants.length})`
                    : `Generate & Save (${generatedVariants.length})`
                  : isAr
                    ? 'حفظ الصنف'
                    : 'Save Item'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Wide Item Details Drawer (Sheet size="2xl") */}
      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent size="2xl" side="end">
          <SheetHeader>
            <div className="flex flex-wrap items-center gap-2">
              <SheetTitle>
                {detailItem ? (isAr ? detailItem.name_ar : detailItem.name_en) : ''}
              </SheetTitle>
              {detailItem && (
                <Badge variant={structureLabel(detailItem, isAr).variant}>
                  {structureLabel(detailItem, isAr).text}
                </Badge>
              )}
            </div>
            <SheetDescription>
              {detailItem
                ? `${isAr ? 'رمز الصنف:' : 'Code:'} ${detailItem.sku}${detailItem.barcode ? ` · ${isAr ? 'الباركود:' : 'Barcode:'} ${detailItem.barcode}` : ''}`
                : ''}
            </SheetDescription>
          </SheetHeader>

          <SheetBody className="space-y-6">
            {detailLoading && !detailItem ? (
              <p className="text-sm text-ink-muted">{isAr ? 'جارٍ تحميل التفاصيل...' : 'Loading details...'}</p>
            ) : (
              detailItem && (
                <>
                  {/* Quick Metrics Row */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-edge-subtle bg-surface-muted/40 p-3 text-start">
                      <p className="text-[11px] text-ink-muted">{isAr ? 'الكمية المتاحة' : 'Available Qty'}</p>
                      <p className="mt-1 text-lg font-bold text-ink-primary tabular-nums">
                        {Number(detailAvailableQty).toFixed(2)} <span className="text-xs font-normal">{detailItem.unit}</span>
                      </p>
                    </div>
                    <div className="rounded-xl border border-edge-subtle bg-surface-muted/40 p-3 text-start">
                      <p className="text-[11px] text-ink-muted">{isAr ? 'سعر البيع' : 'Sale Price'}</p>
                      <p className="mt-1 text-lg font-bold text-ink-primary">
                        <FinancialAmount amount={detailItem.sale_price} currency={currency} locale={locale} />
                      </p>
                    </div>
                    <div className="rounded-xl border border-edge-subtle bg-surface-muted/40 p-3 text-start">
                      <p className="text-[11px] text-ink-muted">{isAr ? 'متوسط التكلفة' : 'Avg. Cost'}</p>
                      <p className="mt-1 text-lg font-bold text-ink-primary">
                        <FinancialAmount amount={detailItem.cost_price} currency={currency} locale={locale} />
                      </p>
                    </div>
                    <div className="rounded-xl border border-edge-subtle bg-surface-muted/40 p-3 text-start">
                      <p className="text-[11px] text-ink-muted">{isAr ? 'حد إعادة الطلب' : 'Reorder Level'}</p>
                      <p className="mt-1 text-lg font-bold text-ink-primary tabular-nums">
                        {Number(detailItem.reorder_level).toFixed(2)}
                      </p>
                    </div>
                  </div>

                  {/* Child Variants Table */}
                  {detailItem.item_structure === 'variable_parent' && (detailItem.variants ?? []).length > 0 && (
                    <div className="space-y-2 text-start">
                      <h4 className="text-sm font-bold text-ink-primary">
                        {isAr ? 'المتغيرات التابعة لهذا المنتج' : 'Linked Product Options'}
                      </h4>
                      <div className="overflow-x-auto rounded-xl border border-edge-subtle">
                        <table className="w-full text-xs">
                          <thead className="border-b border-edge-subtle bg-surface-muted/50 text-ink-secondary">
                            <tr>
                              <th className="px-3 py-2 text-start">{isAr ? 'رمز الصنف' : 'Code'}</th>
                              <th className="px-3 py-2 text-start">{isAr ? 'الخصائص' : 'Attributes'}</th>
                              <th className="px-3 py-2 text-end">{isAr ? 'سعر البيع' : 'Price'}</th>
                              <th className="px-3 py-2 text-end">{isAr ? 'الرصيد' : 'Stock'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-edge-subtle">
                            {(detailItem.variants ?? []).map((v) => (
                              <tr key={v.id}>
                                <td className="px-3 py-2 font-mono font-semibold">{v.sku}</td>
                                <td className="px-3 py-2">
                                  <div className="flex flex-wrap gap-1">
                                    {Object.entries(v.variant_attributes ?? {}).map(([k, val]) => (
                                      <Badge key={k} variant="default">
                                        {k}: {val}
                                      </Badge>
                                    ))}
                                  </div>
                                </td>
                                <td className="px-3 py-2 text-end">
                                  <FinancialAmount amount={v.sale_price ?? '0'} currency={currency} locale={locale} />
                                </td>
                                <td className="px-3 py-2 text-end tabular-nums font-semibold">
                                  {Number(v.current_stock ?? 0).toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Bundle Components Table */}
                  {detailItem.item_structure === 'composite' && (detailItem.bundle_components ?? []).length > 0 && (
                    <div className="space-y-2 text-start">
                      <h4 className="text-sm font-bold text-ink-primary">
                        {isAr ? 'مكونات الباقة المجمّعة' : 'Bundle Components'}
                      </h4>
                      <div className="overflow-x-auto rounded-xl border border-edge-subtle">
                        <table className="w-full text-xs">
                          <thead className="border-b border-edge-subtle bg-surface-muted/50 text-ink-secondary">
                            <tr>
                              <th className="px-3 py-2 text-start">{isAr ? 'المكوّن' : 'Component'}</th>
                              <th className="px-3 py-2 text-end">{isAr ? 'الكمية لكل باقة' : 'Qty / Bundle'}</th>
                              <th className="px-3 py-2 text-end">{isAr ? 'الرصيد المتاح للمكوّن' : 'Component Stock'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-edge-subtle">
                            {(detailItem.bundle_components ?? []).map((c) => (
                              <tr key={c.id}>
                                <td className="px-3 py-2 font-medium text-ink-primary">
                                  {c.component_item ? (isAr ? c.component_item.name_ar : c.component_item.name_en) : '—'}
                                  <span className="ms-2 font-mono text-[11px] text-ink-muted">{c.component_item?.sku}</span>
                                </td>
                                <td className="px-3 py-2 text-end tabular-nums font-semibold">{Number(c.quantity).toFixed(2)}</td>
                                <td className="px-3 py-2 text-end tabular-nums">
                                  {Number(c.component_item?.current_stock ?? 0).toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Per-Branch Stocks Table */}
                  {detailItem.track_inventory && detailItem.item_structure !== 'composite' && (
                    <div className="space-y-2 text-start">
                      <h4 className="text-sm font-bold text-ink-primary">
                        {isAr ? 'أرصدة الفروع ومتوسط التكلفة' : 'Branch Stocks & Average Cost'}
                      </h4>
                      {(detailItem.branch_stocks ?? []).length === 0 ? (
                        <p className="rounded-lg border border-edge-subtle bg-surface-muted/30 p-3 text-xs text-ink-muted">
                          {isAr ? 'لا توجد حركات رصيد مسجلة على الفروع بعد.' : 'No branch stock records yet.'}
                        </p>
                      ) : (
                        <div className="overflow-x-auto rounded-xl border border-edge-subtle">
                          <table className="w-full text-xs">
                            <thead className="border-b border-edge-subtle bg-surface-muted/50 text-ink-secondary">
                              <tr>
                                <th className="px-3 py-2 text-start">{isAr ? 'الفرع' : 'Branch'}</th>
                                <th className="px-3 py-2 text-end">{isAr ? 'الرصيد الفعلي' : 'On Hand'}</th>
                                <th className="px-3 py-2 text-end">{isAr ? 'متوسط التكلفة' : 'Avg. Cost'}</th>
                                <th className="px-3 py-2 text-end">{isAr ? 'الحالة' : 'Health'}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-edge-subtle">
                              {(detailItem.branch_stocks ?? []).map((bs) => {
                                const q = Number(bs.quantity);
                                const rl = Number(bs.reorder_level);
                                const status =
                                  q <= 0
                                    ? { label: isAr ? 'نافذ' : 'Out', variant: 'danger' as const }
                                    : rl > 0 && q <= rl
                                      ? { label: isAr ? 'منخفض' : 'Low', variant: 'warning' as const }
                                      : { label: isAr ? 'متوفر' : 'Healthy', variant: 'success' as const };
                                return (
                                  <tr key={bs.id}>
                                    <td className="px-3 py-2 font-medium text-ink-primary">
                                      {bs.branch ? (isAr ? bs.branch.name_ar : bs.branch.name_en) : bs.branch_id}
                                    </td>
                                    <td className="px-3 py-2 text-end tabular-nums font-semibold">{q.toFixed(2)}</td>
                                    <td className="px-3 py-2 text-end">
                                      <FinancialAmount amount={bs.avg_cost} currency={currency} locale={locale} />
                                    </td>
                                    <td className="px-3 py-2 text-end">
                                      <Badge variant={status.variant}>{status.label}</Badge>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Active Batches & Expiry Dates */}
                  {(detailItem.track_batch_expiry || (detailItem.batches ?? []).length > 0) && (
                    <div className="space-y-2 text-start">
                      <h4 className="text-sm font-bold text-ink-primary">
                        {isAr ? 'التشغيلات وتواريخ الصلاحية (الأقرب انتهاءً أولاً)' : 'Lots & Expiry Dates (Earliest First)'}
                      </h4>
                      {(detailItem.batches ?? []).length === 0 ? (
                        <p className="rounded-lg border border-edge-subtle bg-surface-muted/30 p-3 text-xs text-ink-muted">
                          {isAr ? 'لا توجد تشغيلات نشطة مسجلة حالياً.' : 'No active lots recorded.'}
                        </p>
                      ) : (
                        <div className="overflow-x-auto rounded-xl border border-edge-subtle">
                          <table className="w-full text-xs">
                            <thead className="border-b border-edge-subtle bg-surface-muted/50 text-ink-secondary">
                              <tr>
                                <th className="px-3 py-2 text-start">{isAr ? 'رقم التشغيلة' : 'Lot #'}</th>
                                <th className="px-3 py-2 text-start">{isAr ? 'الفرع' : 'Branch'}</th>
                                <th className="px-3 py-2 text-end">{isAr ? 'المتبقي' : 'Remaining'}</th>
                                <th className="px-3 py-2 text-start">{isAr ? 'تاريخ الانتهاء' : 'Expiry Date'}</th>
                                <th className="px-3 py-2 text-end">{isAr ? 'الحالة' : 'Status'}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-edge-subtle">
                              {(detailItem.batches ?? []).map((batch) => {
                                const days = computeDaysRemaining(batch.expiry_date);
                                const isExpired = days !== null && days < 0;
                                const isNear = days !== null && days >= 0 && days <= (detailItem.expiry_alert_days ?? 60);
                                return (
                                  <tr key={batch.id}>
                                    <td className="px-3 py-2 font-mono font-semibold">{batch.batch_number}</td>
                                    <td className="px-3 py-2">
                                      {batch.branch ? (isAr ? batch.branch.name_ar : batch.branch.name_en) : '—'}
                                    </td>
                                    <td className="px-3 py-2 text-end tabular-nums font-semibold">
                                      {Number(batch.quantity_remaining).toFixed(2)}
                                    </td>
                                    <td className="px-3 py-2">
                                      {batch.expiry_date ? formatHumanDate(batch.expiry_date, locale) : '—'}
                                    </td>
                                    <td className="px-3 py-2 text-end">
                                      {isExpired ? (
                                        <Badge variant="danger">{isAr ? 'منتهي الصلاحية' : 'Expired'}</Badge>
                                      ) : isNear ? (
                                        <Badge variant="warning" className="tabular-nums">
                                          {isAr ? `متبقي ${days} يوم` : `${days}d left`}
                                        </Badge>
                                      ) : (
                                        <Badge variant="success" className="tabular-nums">
                                          {days !== null ? (isAr ? `ساري (${days} يوم)` : `Valid (${days}d)`) : isAr ? 'ساري' : 'Valid'}
                                        </Badge>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Recent Stock Movements */}
                  {(detailItem.inventory_movements ?? []).length > 0 && (
                    <div className="space-y-2 text-start">
                      <h4 className="text-sm font-bold text-ink-primary">
                        {isAr ? 'آخر حركات المخزون' : 'Recent Stock Movements'}
                      </h4>
                      <div className="overflow-x-auto rounded-xl border border-edge-subtle">
                        <table className="w-full text-xs">
                          <thead className="border-b border-edge-subtle bg-surface-muted/50 text-ink-secondary">
                            <tr>
                              <th className="px-3 py-2 text-start">{isAr ? 'الحركة' : 'Movement'}</th>
                              <th className="px-3 py-2 text-start">{isAr ? 'الفرع' : 'Branch'}</th>
                              <th className="px-3 py-2 text-end">{isAr ? 'التغير' : 'Delta'}</th>
                              <th className="px-3 py-2 text-end">{isAr ? 'الرصيد بعد' : 'After'}</th>
                              <th className="px-3 py-2 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-edge-subtle">
                            {(detailItem.inventory_movements ?? []).slice(0, 15).map((mv) => {
                              const deltaNum = Number(mv.quantity_delta);
                              return (
                                <tr key={mv.id}>
                                  <td className="px-3 py-2 font-medium text-ink-primary">
                                    {movementLabel(mv.movement_type, isAr)}
                                  </td>
                                  <td className="px-3 py-2 text-ink-secondary">
                                    {mv.branch ? (isAr ? mv.branch.name_ar : mv.branch.name_en) : '—'}
                                  </td>
                                  <td
                                    className={`px-3 py-2 text-end tabular-nums font-bold ${
                                      deltaNum >= 0 ? 'text-emerald-600' : 'text-rose-600'
                                    }`}
                                  >
                                    {deltaNum >= 0 ? `+${deltaNum.toFixed(2)}` : deltaNum.toFixed(2)}
                                  </td>
                                  <td className="px-3 py-2 text-end tabular-nums">{Number(mv.stock_after).toFixed(2)}</td>
                                  <td className="px-3 py-2 text-ink-muted">
                                    {mv.created_at ? formatHumanDateTime(mv.created_at, locale) : '—'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )
            )}
          </SheetBody>

          <SheetFooter className="flex items-center justify-between gap-2">
            <div>
              {detailItem && canPrintBarcodes && detailItem.type === 'product' && (
                <Button
                  type="button"
                  variant="outline"
                  data-testid="print-item-barcode-btn"
                  onClick={() => {
                    setDetailOpen(false);
                    navigate(`/inventory/barcodes?item_id=${detailItem.id}`);
                  }}
                >
                  <Barcode className="h-4 w-4" />
                  <span>{isAr ? 'طباعة ملصقات الباركود' : 'Print Barcode Labels'}</span>
                </Button>
              )}
            </div>
            <Button type="button" variant="outline" onClick={() => setDetailOpen(false)}>
              {isAr ? 'إغلاق' : 'Close'}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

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
              {branches.length > 0 && (
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الفرع' : 'Branch'}</Label>
                  <select
                    value={stockBranchId}
                    onChange={(e) => setStockBranchId(e.target.value)}
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {isAr ? b.name_ar : b.name_en}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="space-y-1.5">
                <Label>{isAr ? 'نوع الحركة' : 'Movement Type'}</Label>
                <select
                  value={stockMoveType}
                  onChange={(e) => setStockMoveType(e.target.value as 'manual_in' | 'manual_out')}
                  className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                >
                  <option value="manual_in">{isAr ? 'إضافة للمخزون (توريد / زيادة)' : 'Stock In (+)'}</option>
                  <option value="manual_out">{isAr ? 'صرف من المخزون (تالف / نقص)' : 'Stock Out (-)'}</option>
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
              {stockItem?.track_batch_expiry && stockMoveType === 'manual_in' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>{isAr ? 'رقم التشغيلة *' : 'Lot Number *'}</Label>
                    <Input value={stockBatchNumber} onChange={(e) => setStockBatchNumber(e.target.value)} required dir="ltr" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{isAr ? 'تاريخ الانتهاء *' : 'Expiry Date *'}</Label>
                    <Input type="date" value={stockExpiryDate} onChange={(e) => setStockExpiryDate(e.target.value)} required dir="ltr" />
                  </div>
                </div>
              )}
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
            <DialogTitle>{isAr ? 'مجموعة إضافات جديدة' : 'New Add-on Group'}</DialogTitle>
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
