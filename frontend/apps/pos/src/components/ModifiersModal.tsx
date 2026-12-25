import * as React from 'react';
import { toDecimal } from '@accounting/shared';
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
  FinancialAmount,
  Input,
  Label,
  cn,
  useAccountingUi,
} from '@accounting/ui';
import { asGccCurrency, type PosItemDto, type PosModifierOptionDto } from '../lib/api';

export interface ModifiersModalProps {
  item: PosItemDto | null;
  currency: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (selected: PosModifierOptionDto[], note: string) => void;
}

export function ModifiersModal({
  item,
  currency,
  open,
  onOpenChange,
  onConfirm,
}: ModifiersModalProps): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';

  const [selectedByGroup, setSelectedByGroup] = React.useState<Record<string, string[]>>({});
  const [note, setNote] = React.useState('');

  React.useEffect(() => {
    if (!item || !open) return;
    const init: Record<string, string[]> = {};
    for (const grp of item.modifier_groups ?? []) {
      const defaults = (grp.modifiers ?? []).filter((m) => m.is_default).map((m) => m.id);
      init[grp.id] = defaults;
    }
    setSelectedByGroup(init);
    setNote('');
  }, [item, open]);

  const allSelected = React.useMemo<PosModifierOptionDto[]>(() => {
    if (!item) return [];
    const chosen: PosModifierOptionDto[] = [];
    for (const grp of item.modifier_groups ?? []) {
      const ids = selectedByGroup[grp.id] ?? [];
      for (const mod of grp.modifiers ?? []) {
        if (ids.includes(mod.id)) {
          chosen.push(mod);
        }
      }
    }
    return chosen;
  }, [item, selectedByGroup]);

  const effectiveUnitPrice = React.useMemo(() => {
    if (!item) return '0.0000';
    return allSelected
      .reduce((acc, m) => acc.plus(toDecimal(m.price_delta || '0')), toDecimal(item.sale_price || '0'))
      .toFixed(4);
  }, [allSelected, item]);

  const toggleOption = (groupId: string, modId: string, mode: 'single' | 'multiple'): void => {
    setSelectedByGroup((prev) => {
      const current = prev[groupId] ?? [];
      if (mode === 'single') {
        return { ...prev, [groupId]: [modId] };
      }
      return {
        ...prev,
        [groupId]: current.includes(modId)
          ? current.filter((x) => x !== modId)
          : [...current, modId],
      };
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{item ? (isAr ? item.name_ar : item.name_en) : ''}</DialogTitle>
          <DialogDescription>
            {isAr ? 'اختر الإضافات والتعديلات المطلوبة للطلب' : 'Select modifiers and add-ons for this item'}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          {(item?.modifier_groups ?? []).map((grp) => {
            const chosenIds = selectedByGroup[grp.id] ?? [];
            return (
              <div key={grp.id} className="space-y-2 rounded-brand border border-edge-subtle p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-ink-primary">
                    {isAr ? grp.name_ar : grp.name_en}
                  </span>
                  <Badge variant={grp.is_required ? 'warning' : 'default'}>
                    {grp.selection_type === 'single'
                      ? isAr ? 'اختيار واحد' : 'Single'
                      : isAr ? 'متعدد' : 'Multi'}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(grp.modifiers ?? []).map((mod) => {
                    const active = chosenIds.includes(mod.id);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        data-testid={`modifier-opt-${mod.id}`}
                        onClick={() => toggleOption(grp.id, mod.id, grp.selection_type)}
                        className={cn(
                          'flex items-center justify-between rounded-brand border px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer',
                          active
                            ? 'border-brand-primary bg-brand-primary text-brand-primary-foreground'
                            : 'border-edge-strong bg-surface-card text-ink-primary hover:bg-surface-muted'
                        )}
                      >
                        <span className="truncate">{isAr ? mod.name_ar : mod.name_en}</span>
                        {Number(mod.price_delta) > 0 && (
                          <span className="ms-1 shrink-0 font-mono tabular-nums">
                            +{Number(mod.price_delta).toFixed(2)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="space-y-1.5">
            <Label>{isAr ? 'ملاحظات للمطبخ (اختياري)' : 'Kitchen Note (Optional)'}</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isAr ? 'بدون بصل / سكر خفيف...' : 'No ice / extra hot...'}
            />
          </div>
        </DialogBody>

        <DialogFooter className="flex items-center justify-between">
          <div className="text-sm font-bold">
            <FinancialAmount amount={effectiveUnitPrice} currency={asGccCurrency(currency)} locale={locale} />
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button
              type="button"
              data-testid="confirm-modifiers-btn"
              onClick={() => {
                onConfirm(allSelected, note.trim());
                onOpenChange(false);
              }}
            >
              {isAr ? 'إضافة للسلة' : 'Add to Cart'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
