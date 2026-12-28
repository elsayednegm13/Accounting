import * as React from 'react';
import { Boxes, Plus, Trash2 } from 'lucide-react';
import type { GccCurrency } from '@accounting/shared';
import { Button, FinancialAmount, Input, SmartCombobox } from '@accounting/ui';
import type { ItemDto } from '../../../lib/api';

export interface BundleRowDraft {
  component_item_id: string;
  quantity: string;
}

export interface BundleComponentsPanelProps {
  isAr: boolean;
  currency: GccCurrency;
  locale: string;
  bundleRows: BundleRowDraft[];
  onChangeRows: React.Dispatch<React.SetStateAction<BundleRowDraft[]>>;
  candidateItems: ItemDto[];
  estimatedCost: string;
}

export function BundleComponentsPanel({
  isAr,
  currency,
  locale,
  bundleRows,
  onChangeRows,
  candidateItems,
  estimatedCost,
}: BundleComponentsPanelProps): React.JSX.Element {
  const componentOptions = React.useMemo(
    () =>
      candidateItems.map((ci) => ({
        value: ci.id,
        label: isAr ? ci.name_ar : ci.name_en,
        sublabel: ci.sku,
        badge: `${Number(ci.current_stock).toFixed(0)} ${ci.unit}`,
      })),
    [candidateItems, isAr]
  );

  return (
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
          onClick={() => onChangeRows((prev) => [...prev, { component_item_id: '', quantity: '1' }])}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{isAr ? 'إضافة مكوّن' : 'Add Component'}</span>
        </Button>
      </div>
      <div className="space-y-2">
        {bundleRows.map((row, idx) => (
          <div key={idx} className="grid grid-cols-12 items-center gap-2">
            <div className="col-span-8">
              <SmartCombobox
                size="sm"
                aria-label={isAr ? `مكوّن الباقة ${idx + 1}` : `Bundle Component ${idx + 1}`}
                options={componentOptions}
                value={row.component_item_id || null}
                onChange={(val) =>
                  onChangeRows((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, component_item_id: val ?? '' } : r))
                  )
                }
                placeholder={isAr ? 'اختر منتجاً مكوّناً...' : 'Select component product...'}
                searchPlaceholder={isAr ? 'ابحث باسم الصنف أو رمزه...' : 'Search item name or code...'}
              />
            </div>
            <Input
              className="col-span-3 tabular-nums"
              type="number"
              step="0.01"
              min="0.01"
              dir="ltr"
              value={row.quantity}
              onChange={(e) =>
                onChangeRows((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))
              }
            />
            <div className="col-span-1 flex justify-end">
              {bundleRows.length > 1 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-rose-600"
                  onClick={() => onChangeRows((prev) => prev.filter((_, i) => i !== idx))}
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
        <FinancialAmount amount={estimatedCost} currency={currency} locale={locale} className="font-bold" />
      </div>
    </div>
  );
}
