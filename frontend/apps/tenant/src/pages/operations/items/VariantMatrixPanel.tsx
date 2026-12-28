import * as React from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { Button, Input } from '@accounting/ui';

export interface VariantAttrDraft {
  name: string;
  valuesText: string;
}

export interface GeneratedVariantRow {
  key: string;
  attributes: Record<string, string>;
  sku: string;
  barcode: string;
  sale_price: string;
  cost_price: string;
  opening_stock: string;
}

export type VariantOverrideMap = Record<
  string,
  { sku?: string; barcode?: string; sale_price?: string; cost_price?: string; opening_stock?: string }
>;

export function buildCartesianAttributes(attrs: VariantAttrDraft[]): Array<Record<string, string>> {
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

export function slugToken(val: string): string {
  const cleaned = val
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\u0600-\u06FF]+/g, '')
    .slice(0, 6);
  return cleaned || 'V';
}

export interface VariantMatrixPanelProps {
  isAr: boolean;
  variantAttrs: VariantAttrDraft[];
  onChangeAttrs: React.Dispatch<React.SetStateAction<VariantAttrDraft[]>>;
  generatedVariants: GeneratedVariantRow[];
  onChangeOverrides: React.Dispatch<React.SetStateAction<VariantOverrideMap>>;
}

export function VariantMatrixPanel({
  isAr,
  variantAttrs,
  onChangeAttrs,
  generatedVariants,
  onChangeOverrides,
}: VariantMatrixPanelProps): React.JSX.Element {
  return (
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
          onClick={() => onChangeAttrs((prev) => [...prev, { name: '', valuesText: '' }])}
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
                onChangeAttrs((prev) => prev.map((a, i) => (i === idx ? { ...a, name: e.target.value } : a)))
              }
            />
            <Input
              className="col-span-7"
              aria-label={`${isAr ? 'قيم الخاصية' : 'Attribute Values'} ${idx + 1}`}
              placeholder={isAr ? 'افصل القيم بفاصلة: S, M, L' : 'Comma-separated: S, M, L'}
              value={attr.valuesText}
              onChange={(e) =>
                onChangeAttrs((prev) =>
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
                  onClick={() => onChangeAttrs((prev) => prev.filter((_, i) => i !== idx))}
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
                <tr key={row.key} data-testid="generated-variant-row">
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
                        onChangeOverrides((prev) => ({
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
                        onChangeOverrides((prev) => ({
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
                        onChangeOverrides((prev) => ({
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
  );
}
