import * as React from 'react';
import { Boxes, GitBranch, Package, Wrench } from 'lucide-react';
import type { GccCurrency } from '@accounting/shared';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  SmartCombobox,
  StyledSelect,
  Switch,
  notify,
} from '@accounting/ui';
import {
  tenantApi,
  type ItemCategoryDto,
  type ItemDto,
  type ItemModifierGroupDto,
  type TaxRateDto,
  type TenantBranch,
} from '../../../lib/api';
import { BundleComponentsPanel, type BundleRowDraft } from './BundleComponentsPanel';
import {
  VariantMatrixPanel,
  buildCartesianAttributes,
  slugToken,
  type GeneratedVariantRow,
  type VariantAttrDraft,
  type VariantOverrideMap,
} from './VariantMatrixPanel';

export type ProductCreationKind = 'simple' | 'variable' | 'composite' | 'service';

export interface ItemFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingItem: ItemDto | null;
  initialKind: ProductCreationKind;
  items: ItemDto[];
  categories: ItemCategoryDto[];
  modifierGroups: ItemModifierGroupDto[];
  taxRates: TaxRateDto[];
  branches: TenantBranch[];
  defaultOpeningBranchId: string;
  inventoryEnabled: boolean;
  currency: GccCurrency;
  locale: string;
  isAr: boolean;
  onSaved: () => Promise<void> | void;
}

export function ItemFormModal({
  open,
  onOpenChange,
  editingItem,
  initialKind,
  items,
  categories,
  modifierGroups,
  taxRates,
  branches,
  defaultOpeningBranchId,
  inventoryEnabled,
  currency,
  locale,
  isAr,
  onSaved,
}: ItemFormModalProps): React.JSX.Element {
  const [creationKind, setCreationKind] = React.useState<ProductCreationKind>(initialKind);
  const [sku, setSku] = React.useState('');
  const [barcode, setBarcode] = React.useState('');
  const [nameAr, setNameAr] = React.useState('');
  const [nameEn, setNameEn] = React.useState('');
  const [categoryId, setCategoryId] = React.useState<string | null>(null);
  const [unit, setUnit] = React.useState('قطعة');
  const [salePrice, setSalePrice] = React.useState('0');
  const [costPrice, setCostPrice] = React.useState('0');
  const [taxRateId, setTaxRateId] = React.useState('');
  const [taxInclusive, setTaxInclusive] = React.useState(false);
  const [trackInventory, setTrackInventory] = React.useState(true);
  const [trackBatchExpiry, setTrackBatchExpiry] = React.useState(false);
  const [expiryAlertDays, setExpiryAlertDays] = React.useState('60');
  const [openingStock, setOpeningStock] = React.useState('0');
  const [openingBranchId, setOpeningBranchId] = React.useState(defaultOpeningBranchId);
  const [openingBatchNumber, setOpeningBatchNumber] = React.useState('');
  const [openingExpiryDate, setOpeningExpiryDate] = React.useState('');
  const [reorderLevel, setReorderLevel] = React.useState('0');
  const [showInPos, setShowInPos] = React.useState(true);
  const [kitchenStation, setKitchenStation] = React.useState('');
  const [selectedModGroups, setSelectedModGroups] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);

  const [variantAttrs, setVariantAttrs] = React.useState<VariantAttrDraft[]>([
    { name: isAr ? 'المقاس' : 'Size', valuesText: 'S, M' },
    { name: isAr ? 'اللون' : 'Color', valuesText: isAr ? 'أبيض, أسود' : 'White, Black' },
  ]);
  const [variantOverrides, setVariantOverrides] = React.useState<VariantOverrideMap>({});
  const [bundleRows, setBundleRows] = React.useState<BundleRowDraft[]>([{ component_item_id: '', quantity: '1' }]);

  React.useEffect(() => {
    if (!open) return;
    if (editingItem) {
      const kind: ProductCreationKind =
        editingItem.type === 'service'
          ? 'service'
          : editingItem.item_structure === 'composite'
            ? 'composite'
            : editingItem.item_structure === 'variable_parent'
              ? 'variable'
              : 'simple';
      setCreationKind(kind);
      setSku(editingItem.sku);
      setBarcode(editingItem.barcode ?? '');
      setNameAr(editingItem.name_ar);
      setNameEn(editingItem.name_en);
      setCategoryId(editingItem.category_id ?? null);
      setUnit(editingItem.unit);
      setSalePrice(editingItem.sale_price);
      setCostPrice(editingItem.cost_price);
      setTaxRateId(editingItem.tax_rate_id ?? '');
      setTaxInclusive(editingItem.tax_inclusive);
      setTrackInventory(editingItem.track_inventory);
      setTrackBatchExpiry(Boolean(editingItem.track_batch_expiry));
      setExpiryAlertDays(String(editingItem.expiry_alert_days ?? 60));
      setOpeningStock('0');
      setOpeningBranchId(defaultOpeningBranchId);
      setOpeningBatchNumber('');
      setOpeningExpiryDate('');
      setReorderLevel(editingItem.reorder_level);
      setShowInPos(editingItem.show_in_pos);
      setKitchenStation(editingItem.kitchen_station ?? '');
      setSelectedModGroups((editingItem.modifier_groups ?? []).map((g) => g.id));
      setBundleRows(
        (editingItem.bundle_components ?? []).length > 0
          ? (editingItem.bundle_components ?? []).map((c) => ({
              component_item_id: c.component_item_id,
              quantity: String(Number(c.quantity)),
            }))
          : [{ component_item_id: '', quantity: '1' }]
      );
    } else {
      setCreationKind(initialKind);
      setSku('');
      setBarcode('');
      setNameAr('');
      setNameEn('');
      setCategoryId(null);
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
      setOpeningBranchId(defaultOpeningBranchId);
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
    }
  }, [open, editingItem, initialKind, taxRates, inventoryEnabled, defaultOpeningBranchId, isAr]);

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

  const categoryOptions = React.useMemo(
    () =>
      categories.map((c) => ({
        value: c.id,
        label: isAr ? c.name_ar : c.name_en,
        sublabel: c.code,
      })),
    [categories, isAr]
  );

  const handleSaveItem = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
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
        onOpenChange(false);
        await onSaved();
        return;
      }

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
      onOpenChange(false);
      await onSaved();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ الصنف' : 'Failed to save item');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
          <DialogBody className="space-y-5">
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label required>{isAr ? 'رمز الصنف' : 'Item Code'}</Label>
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
                <SmartCombobox
                  size="sm"
                  aria-label={isAr ? 'التصنيف' : 'Category'}
                  options={categoryOptions}
                  value={categoryId}
                  onChange={setCategoryId}
                  clearable
                  placeholder={isAr ? 'بدون تصنيف' : 'Uncategorized'}
                  searchPlaceholder={isAr ? 'ابحث في التصنيفات...' : 'Search categories...'}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label required>{isAr ? 'الاسم بالعربية' : 'Arabic Name'}</Label>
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
                <Label required>{isAr ? 'سعر البيع الافتراضي' : 'Sale Price'}</Label>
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
                <StyledSelect
                  size="sm"
                  aria-label={isAr ? 'ضريبة القيمة المضافة' : 'Tax Rate'}
                  value={taxRateId}
                  onChange={(e) => setTaxRateId(e.target.value)}
                >
                  <option value="">{isAr ? 'الضريبة الافتراضية' : 'Default Tax'}</option>
                  {taxRates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {isAr ? t.name_ar : t.name_en} ({Number(t.rate)}%)
                    </option>
                  ))}
                </StyledSelect>
              </div>
              <div className="space-y-1.5">
                <Label>{isAr ? 'محطة التحضير (للمطاعم)' : 'Kitchen Station'}</Label>
                <Input value={kitchenStation} onChange={(e) => setKitchenStation(e.target.value)} placeholder="مشروبات / شواية" />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-edge-subtle bg-surface-muted/40 p-3.5 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-ink-primary">
                <span>{isAr ? 'السعر شامل الضريبة' : 'Tax Inclusive'}</span>
                <Switch
                  checked={taxInclusive}
                  onCheckedChange={setTaxInclusive}
                  aria-label={isAr ? 'السعر شامل الضريبة' : 'Tax Inclusive'}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-ink-primary">
                <span>{isAr ? 'إظهار في نقاط البيع' : 'Show in Point of Sale'}</span>
                <Switch
                  checked={showInPos}
                  onCheckedChange={setShowInPos}
                  aria-label={isAr ? 'إظهار في نقاط البيع' : 'Show in Point of Sale'}
                />
              </div>
              {creationKind !== 'service' && creationKind !== 'composite' && (
                <>
                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-ink-primary">
                    <span>{isAr ? 'تتبع الرصيد المخزني وتكلفة المبيعات' : 'Track Inventory & Cost'}</span>
                    <Switch
                      checked={trackInventory}
                      disabled={!inventoryEnabled}
                      onCheckedChange={setTrackInventory}
                      aria-label={isAr ? 'تتبع الرصيد المخزني وتكلفة المبيعات' : 'Track Inventory & Cost'}
                    />
                  </div>
                  {trackInventory && inventoryEnabled && (
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      <span>{isAr ? 'تتبع التشغيلة وتاريخ الانتهاء (الأقرب انتهاءً)' : 'Track Lot & Expiry Date'}</span>
                      <Switch
                        data-testid="toggle-batch-expiry"
                        checked={trackBatchExpiry}
                        onCheckedChange={setTrackBatchExpiry}
                        aria-label={isAr ? 'تتبع التشغيلة وتاريخ الانتهاء' : 'Track Lot & Expiry Date'}
                      />
                    </div>
                  )}
                </>
              )}
            </div>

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
                        <StyledSelect
                          size="sm"
                          aria-label={isAr ? 'فرع الرصيد الافتتاحي' : 'Opening Branch'}
                          value={openingBranchId}
                          onChange={(e) => setOpeningBranchId(e.target.value)}
                        >
                          {branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {isAr ? b.name_ar : b.name_en}
                            </option>
                          ))}
                        </StyledSelect>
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

            {!editingItem && creationKind === 'variable' && (
              <VariantMatrixPanel
                isAr={isAr}
                variantAttrs={variantAttrs}
                onChangeAttrs={setVariantAttrs}
                generatedVariants={generatedVariants}
                onChangeOverrides={setVariantOverrides}
              />
            )}

            {creationKind === 'composite' && (
              <BundleComponentsPanel
                isAr={isAr}
                currency={currency}
                locale={locale}
                bundleRows={bundleRows}
                onChangeRows={setBundleRows}
                candidateItems={componentCandidateItems}
                estimatedCost={estimatedBundleCost}
              />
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
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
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
  );
}
