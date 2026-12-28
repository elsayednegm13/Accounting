import * as React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Badge,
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
  SectionCard,
  StyledSelect,
  notify,
} from '@accounting/ui';
import {
  tenantApi,
  type ItemCategoryDto,
  type ItemDto,
  type ItemModifierGroupDto,
  type TenantBranch,
} from '../../../lib/api';

export interface CategoriesPanelProps {
  categories: ItemCategoryDto[];
  canManage: boolean;
  isAr: boolean;
  onChanged: () => Promise<void> | void;
}

export function CategoriesPanel({ categories, canManage, isAr, onChanged }: CategoriesPanelProps): React.JSX.Element {
  return (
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
                  await onChanged();
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        ))}
      </div>
    </SectionCard>
  );
}

export interface ModifiersPanelProps {
  modifierGroups: ItemModifierGroupDto[];
  canManage: boolean;
  isAr: boolean;
  onChanged: () => Promise<void> | void;
}

export function ModifiersPanel({ modifierGroups, canManage, isAr, onChanged }: ModifiersPanelProps): React.JSX.Element {
  return (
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
                    await onChanged();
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
  );
}

export interface StockAdjustmentDialogProps {
  item: ItemDto | null;
  onClose: () => void;
  branches: TenantBranch[];
  defaultBranchId: string;
  isAr: boolean;
  onSaved: () => Promise<void> | void;
}

export function StockAdjustmentDialog({
  item,
  onClose,
  branches,
  defaultBranchId,
  isAr,
  onSaved,
}: StockAdjustmentDialogProps): React.JSX.Element {
  const [stockMoveType, setStockMoveType] = React.useState<'manual_in' | 'manual_out'>('manual_in');
  const [stockQty, setStockQty] = React.useState('1');
  const [stockCost, setStockCost] = React.useState('0');
  const [stockBranchId, setStockBranchId] = React.useState(defaultBranchId);
  const [stockBatchNumber, setStockBatchNumber] = React.useState('');
  const [stockExpiryDate, setStockExpiryDate] = React.useState('');
  const [stockNotes, setStockNotes] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (item) {
      setStockMoveType('manual_in');
      setStockQty('1');
      setStockCost(item.cost_price);
      setStockBranchId(defaultBranchId);
      setStockBatchNumber('');
      setStockExpiryDate('');
      setStockNotes('');
    }
  }, [item, defaultBranchId]);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!item) return;
    setSaving(true);
    try {
      await tenantApi.adjustItemStock(item.id, {
        movement_type: stockMoveType,
        quantity: stockQty,
        unit_cost: stockCost || undefined,
        branch_id: stockBranchId || null,
        batch_number: item.track_batch_expiry && stockBatchNumber.trim() ? stockBatchNumber.trim() : null,
        expiry_date: item.track_batch_expiry && stockExpiryDate ? stockExpiryDate : null,
        notes: stockNotes.trim() || undefined,
      });
      notify.success(isAr ? 'تم تعديل الرصيد المخزني بنجاح' : 'Stock adjusted');
      onClose();
      await onSaved();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل تعديل المخزون' : 'Stock adjustment failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(item)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isAr ? 'تسوية الرصيد المخزني' : 'Adjust Inventory Stock'}</DialogTitle>
          <DialogDescription>
            {item ? `${isAr ? item.name_ar : item.name_en} (${item.sku})` : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            {branches.length > 0 && (
              <div className="space-y-1.5">
                <Label>{isAr ? 'الفرع' : 'Branch'}</Label>
                <StyledSelect
                  size="sm"
                  aria-label={isAr ? 'الفرع' : 'Branch'}
                  value={stockBranchId}
                  onChange={(e) => setStockBranchId(e.target.value)}
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {isAr ? b.name_ar : b.name_en}
                    </option>
                  ))}
                </StyledSelect>
              </div>
            )}
            <div className="space-y-1.5">
              <Label>{isAr ? 'نوع الحركة' : 'Movement Type'}</Label>
              <StyledSelect
                size="sm"
                aria-label={isAr ? 'نوع الحركة' : 'Movement Type'}
                value={stockMoveType}
                onChange={(e) => setStockMoveType(e.target.value as 'manual_in' | 'manual_out')}
              >
                <option value="manual_in">{isAr ? 'إضافة للمخزون (توريد / زيادة)' : 'Stock In (+)'}</option>
                <option value="manual_out">{isAr ? 'صرف من المخزون (تالف / نقص)' : 'Stock Out (-)'}</option>
              </StyledSelect>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label required>{isAr ? 'الكمية' : 'Quantity'}</Label>
                <Input type="number" step="0.01" min="0.01" value={stockQty} onChange={(e) => setStockQty(e.target.value)} required dir="ltr" />
              </div>
              <div className="space-y-1.5">
                <Label>{isAr ? 'تكلفة الوحدة' : 'Unit Cost'}</Label>
                <Input type="number" step="0.01" min="0" value={stockCost} onChange={(e) => setStockCost(e.target.value)} dir="ltr" />
              </div>
            </div>
            {item?.track_batch_expiry && stockMoveType === 'manual_in' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label required>{isAr ? 'رقم التشغيلة' : 'Lot Number'}</Label>
                  <Input value={stockBatchNumber} onChange={(e) => setStockBatchNumber(e.target.value)} required dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label required>{isAr ? 'تاريخ الانتهاء' : 'Expiry Date'}</Label>
                  <Input type="date" value={stockExpiryDate} onChange={(e) => setStockExpiryDate(e.target.value)} required dir="ltr" />
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              <Label>{isAr ? 'ملاحظات' : 'Notes'}</Label>
              <Input value={stockNotes} onChange={(e) => setStockNotes(e.target.value)} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" loading={saving}>
              {isAr ? 'اعتماد التسوية' : 'Apply Adjustment'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface CategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAr: boolean;
  onCreated: () => Promise<void> | void;
}

export function CategoryDialog({ open, onOpenChange, isAr, onCreated }: CategoryDialogProps): React.JSX.Element {
  const [code, setCode] = React.useState('');
  const [nameAr, setNameAr] = React.useState('');
  const [nameEn, setNameEn] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
      await tenantApi.createItemCategory({
        code: code.trim(),
        name_ar: nameAr.trim(),
        name_en: nameEn.trim() || nameAr.trim(),
      });
      notify.success(isAr ? 'تم إنشاء التصنيف' : 'Category created');
      onOpenChange(false);
      setCode('');
      setNameAr('');
      setNameEn('');
      await onCreated();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إنشاء التصنيف' : 'Failed to create category');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isAr ? 'إضافة تصنيف جديد' : 'Create Category'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-3">
            <div className="space-y-1.5">
              <Label required>{isAr ? 'الرمز' : 'Code'}</Label>
              <Input value={code} onChange={(e) => setCode(e.target.value)} required dir="ltr" placeholder="BEV" />
            </div>
            <div className="space-y-1.5">
              <Label required>{isAr ? 'الاسم بالعربية' : 'Arabic Name'}</Label>
              <Input value={nameAr} onChange={(e) => setNameAr(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>{isAr ? 'الاسم بالإنجليزية' : 'English Name'}</Label>
              <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} dir="ltr" />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" loading={saving}>
              {isAr ? 'حفظ' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface ModifierGroupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAr: boolean;
  onCreated: () => Promise<void> | void;
}

export function ModifierGroupDialog({ open, onOpenChange, isAr, onCreated }: ModifierGroupDialogProps): React.JSX.Element {
  const [nameAr, setNameAr] = React.useState('');
  const [nameEn, setNameEn] = React.useState('');
  const [selType, setSelType] = React.useState<'single' | 'multiple'>('multiple');
  const [options, setOptions] = React.useState<Array<{ name_ar: string; name_en: string; price_delta: string }>>([
    { name_ar: '', name_en: '', price_delta: '0' },
  ]);
  const [saving, setSaving] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
      const validMods = options.filter((m) => m.name_ar.trim() !== '');
      await tenantApi.createModifierGroup({
        name_ar: nameAr.trim(),
        name_en: nameEn.trim() || nameAr.trim(),
        selection_type: selType,
        modifiers: validMods.map((m) => ({
          name_ar: m.name_ar.trim(),
          name_en: m.name_en.trim() || m.name_ar.trim(),
          price_delta: m.price_delta || '0',
        })),
      });
      notify.success(isAr ? 'تم إنشاء مجموعة الإضافات' : 'Modifier group created');
      onOpenChange(false);
      setNameAr('');
      setNameEn('');
      setOptions([{ name_ar: '', name_en: '', price_delta: '0' }]);
      await onCreated();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إنشاء الإضافات' : 'Failed to create modifier group');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isAr ? 'مجموعة إضافات جديدة' : 'New Add-on Group'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label required>{isAr ? 'اسم المجموعة (عربي)' : 'Group Name (AR)'}</Label>
                <Input value={nameAr} onChange={(e) => setNameAr(e.target.value)} required placeholder="الحجم / إضافات" />
              </div>
              <div className="space-y-1.5">
                <Label>{isAr ? 'اسم المجموعة (إنجليزي)' : 'Group Name (EN)'}</Label>
                <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} dir="ltr" placeholder="Size / Add-ons" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{isAr ? 'نوع الاختيار' : 'Selection Mode'}</Label>
              <StyledSelect
                size="sm"
                aria-label={isAr ? 'نوع الاختيار' : 'Selection Mode'}
                value={selType}
                onChange={(e) => setSelType(e.target.value as 'single' | 'multiple')}
              >
                <option value="single">{isAr ? 'اختيار مفرد (مثل الحجم)' : 'Single Choice'}</option>
                <option value="multiple">{isAr ? 'اختيار متعدد (مثل الصوصات)' : 'Multiple Choice'}</option>
              </StyledSelect>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>{isAr ? 'الخيارات' : 'Options'}</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setOptions((prev) => [...prev, { name_ar: '', name_en: '', price_delta: '0' }])}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isAr ? 'خيار' : 'Option'}</span>
                </Button>
              </div>
              {options.map((opt, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2">
                  <Input
                    className="col-span-5"
                    placeholder={isAr ? 'الاسم عربي' : 'Arabic name'}
                    value={opt.name_ar}
                    onChange={(e) =>
                      setOptions((prev) => prev.map((m, i) => (i === idx ? { ...m, name_ar: e.target.value } : m)))
                    }
                    required
                  />
                  <Input
                    className="col-span-4"
                    placeholder={isAr ? 'إنجليزي' : 'English'}
                    value={opt.name_en}
                    dir="ltr"
                    onChange={(e) =>
                      setOptions((prev) => prev.map((m, i) => (i === idx ? { ...m, name_en: e.target.value } : m)))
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
                      setOptions((prev) => prev.map((m, i) => (i === idx ? { ...m, price_delta: e.target.value } : m)))
                    }
                  />
                </div>
              ))}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" loading={saving}>
              {isAr ? 'حفظ المجموعة' : 'Save Group'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
