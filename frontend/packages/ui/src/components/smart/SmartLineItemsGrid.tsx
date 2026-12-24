import * as React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  calculateDocumentTotals,
  GCC_TAX_PRESETS,
  type DiscountType,
  type DocumentTotalsCalculation,
  type GccCurrency,
  type GccTaxCode,
} from '@accounting/shared';
import { cn } from '../../lib/cn';
import { Button } from '../primitives/Button';
import { FinancialAmount } from '../primitives/FinancialAmount';

export interface SmartLineItemRow {
  id: string;
  description: string;
  quantity: string;
  unitPrice: string;
  discountType: DiscountType;
  discountValue: string;
  taxCode: GccTaxCode;
}

export interface SmartLineItemsGridLabels {
  description?: string;
  quantity?: string;
  unitPrice?: string;
  discount?: string;
  tax?: string;
  taxAmount?: string;
  lineTotal?: string;
  addLine?: string;
  deleteLine?: string;
  subtotal?: string;
  totalDiscount?: string;
  vatTotal?: string;
  grandTotal?: string;
  taxInclusiveBadge?: string;
  descriptionPlaceholder?: string;
}

export interface SmartLineItemsGridProps {
  rows: ReadonlyArray<SmartLineItemRow>;
  onChange: (rows: SmartLineItemRow[]) => void;
  onTotalsChange?: (totals: DocumentTotalsCalculation) => void;
  currency?: GccCurrency;
  locale?: string;
  taxInclusive?: boolean;
  readOnly?: boolean;
  defaultTaxCode?: GccTaxCode;
  labels?: SmartLineItemsGridLabels;
  className?: string;
}

let rowCounter = 1;

export function createEmptyLineItem(defaultTaxCode: GccTaxCode = 'VAT_15'): SmartLineItemRow {
  rowCounter += 1;
  return {
    id: `line-${Date.now()}-${rowCounter}`,
    description: '',
    quantity: '1',
    unitPrice: '0',
    discountType: 'percentage',
    discountValue: '0',
    taxCode: defaultTaxCode,
  };
}

function getTaxPreset(code: GccTaxCode) {
  return GCC_TAX_PRESETS.find((p) => p.code === code) ?? GCC_TAX_PRESETS[0]!;
}

/**
 * Odoo-style high-speed accounting & invoice line items grid:
 * - Decimal-safe live calculations powered by @accounting/shared (zero float drift)
 * - GCC tax presets (15%, 5%, 10%, 0%, Exempt, Out of Scope)
 * - Keyboard-first entry: Tab across cells, Enter on last row appends and focuses a new line
 * - Mandatory tabular-nums alignment on all numeric totals
 */
export function SmartLineItemsGrid({
  rows,
  onChange,
  onTotalsChange,
  currency = 'SAR',
  locale = 'ar-SA',
  taxInclusive = false,
  readOnly = false,
  defaultTaxCode = 'VAT_15',
  labels,
  className,
}: SmartLineItemsGridProps): React.JSX.Element {
  const isArabic = locale.toLowerCase().startsWith('ar');
  const descriptionRefs = React.useRef<Map<string, HTMLInputElement>>(new Map());
  const pendingFocusIdRef = React.useRef<string | null>(null);

  const l = {
    description: labels?.description ?? (isArabic ? 'الصنف / الوصف' : 'Item / Description'),
    quantity: labels?.quantity ?? (isArabic ? 'الكمية' : 'Qty'),
    unitPrice: labels?.unitPrice ?? (isArabic ? 'السعر' : 'Unit Price'),
    discount: labels?.discount ?? (isArabic ? 'الخصم' : 'Discount'),
    tax: labels?.tax ?? (isArabic ? 'الضريبة' : 'Tax'),
    taxAmount: labels?.taxAmount ?? (isArabic ? 'مبلغ الضريبة' : 'VAT'),
    lineTotal: labels?.lineTotal ?? (isArabic ? 'الإجمالي' : 'Total'),
    addLine: labels?.addLine ?? (isArabic ? 'إضافة سطر' : 'Add Line'),
    deleteLine: labels?.deleteLine ?? (isArabic ? 'حذف السطر' : 'Delete line'),
    subtotal: labels?.subtotal ?? (isArabic ? 'المجموع قبل الضريبة' : 'Subtotal'),
    totalDiscount: labels?.totalDiscount ?? (isArabic ? 'إجمالي الخصم' : 'Total Discount'),
    vatTotal: labels?.vatTotal ?? (isArabic ? 'ضريبة القيمة المضافة' : 'Total VAT'),
    grandTotal: labels?.grandTotal ?? (isArabic ? 'الإجمالي النهائي' : 'Grand Total'),
    taxInclusiveBadge: labels?.taxInclusiveBadge ?? (isArabic ? 'الأسعار شاملة الضريبة' : 'Tax Inclusive'),
    descriptionPlaceholder:
      labels?.descriptionPlaceholder ?? (isArabic ? 'أدخل وصف البند أو الخدمة...' : 'Enter item or service...'),
  };

  const documentTotals = React.useMemo(() => {
    const inputs = rows.map((row) => {
      const preset = getTaxPreset(row.taxCode);
      return {
        quantity: row.quantity,
        unitPrice: row.unitPrice,
        discountType: row.discountType,
        discountValue: row.discountValue,
        taxRate: preset.rate,
        taxExempt: preset.exempt,
        taxInclusive,
      };
    });
    return calculateDocumentTotals(inputs);
  }, [rows, taxInclusive]);

  React.useEffect(() => {
    onTotalsChange?.(documentTotals);
  }, [documentTotals, onTotalsChange]);

  React.useEffect(() => {
    if (pendingFocusIdRef.current) {
      const el = descriptionRefs.current.get(pendingFocusIdRef.current);
      if (el) {
        el.focus();
        pendingFocusIdRef.current = null;
      }
    }
  }, [rows]);

  const updateRow = <K extends keyof SmartLineItemRow>(
    id: string,
    field: K,
    value: SmartLineItemRow[K]
  ): void => {
    onChange(rows.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  };

  const addRow = (): void => {
    if (readOnly) {
      return;
    }
    const nextRow = createEmptyLineItem(defaultTaxCode);
    pendingFocusIdRef.current = nextRow.id;
    onChange([...rows, nextRow]);
  };

  const removeRow = (id: string): void => {
    if (readOnly) {
      return;
    }
    onChange(rows.filter((row) => row.id !== id));
  };

  const handleCellKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>,
    rowIndex: number
  ): void => {
    if (event.key === 'Enter' && !readOnly && rowIndex === rows.length - 1) {
      event.preventDefault();
      addRow();
    }
  };

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="overflow-hidden rounded-brand border border-edge-subtle bg-surface-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-sm">
            <thead className="border-b border-edge-subtle bg-surface-muted text-xs font-semibold text-ink-secondary">
              <tr>
                <th scope="col" className="w-10 px-2.5 py-2.5 text-center">#</th>
                <th scope="col" className="min-w-[220px] px-2.5 py-2.5 text-start">{l.description}</th>
                <th scope="col" className="w-24 px-2.5 py-2.5 text-end">{l.quantity}</th>
                <th scope="col" className="w-32 px-2.5 py-2.5 text-end">{l.unitPrice}</th>
                <th scope="col" className="w-36 px-2.5 py-2.5 text-end">{l.discount}</th>
                <th scope="col" className="w-40 px-2.5 py-2.5 text-start">{l.tax}</th>
                <th scope="col" className="w-28 px-2.5 py-2.5 text-end">{l.taxAmount}</th>
                <th scope="col" className="w-32 px-2.5 py-2.5 text-end">{l.lineTotal}</th>
                {!readOnly && <th scope="col" className="w-11 px-2 py-2.5" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-edge-subtle">
              {rows.map((row, idx) => {
                const calc = documentTotals.lines[idx];
                return (
                  <tr key={row.id} data-testid={`line-row-${idx}`} className="hover:bg-surface-muted/40">
                    <td className="px-2.5 py-2 text-center text-xs text-ink-muted tabular-nums">
                      {idx + 1}
                    </td>

                    <td className="px-2 py-1.5">
                      <input
                        ref={(el) => {
                          if (el) {
                            descriptionRefs.current.set(row.id, el);
                          } else {
                            descriptionRefs.current.delete(row.id);
                          }
                        }}
                        type="text"
                        disabled={readOnly}
                        value={row.description}
                        placeholder={l.descriptionPlaceholder}
                        aria-label={`${l.description} ${idx + 1}`}
                        onChange={(e) => updateRow(row.id, 'description', e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(e, idx)}
                        className="h-8 w-full rounded border border-transparent bg-transparent px-2 text-start text-sm text-ink-primary placeholder:text-ink-muted hover:border-edge-strong focus:border-brand-primary focus:bg-surface-card focus:outline-none disabled:opacity-70"
                      />
                    </td>

                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        disabled={readOnly}
                        value={row.quantity}
                        aria-label={`${l.quantity} ${idx + 1}`}
                        onChange={(e) => updateRow(row.id, 'quantity', e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(e, idx)}
                        className="h-8 w-full rounded border border-edge-subtle bg-surface-card px-2 text-end text-sm text-ink-primary tabular-nums focus:border-brand-primary focus:outline-none disabled:bg-surface-muted"
                      />
                    </td>

                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        disabled={readOnly}
                        value={row.unitPrice}
                        aria-label={`${l.unitPrice} ${idx + 1}`}
                        onChange={(e) => updateRow(row.id, 'unitPrice', e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(e, idx)}
                        className="h-8 w-full rounded border border-edge-subtle bg-surface-card px-2 text-end text-sm text-ink-primary tabular-nums focus:border-brand-primary focus:outline-none disabled:bg-surface-muted"
                      />
                    </td>

                    <td className="px-2 py-1.5">
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          inputMode="decimal"
                          dir="ltr"
                          disabled={readOnly}
                          value={row.discountValue}
                          aria-label={`${l.discount} ${idx + 1}`}
                          onChange={(e) => updateRow(row.id, 'discountValue', e.target.value)}
                          onKeyDown={(e) => handleCellKeyDown(e, idx)}
                          className="h-8 w-full min-w-0 rounded border border-edge-subtle bg-surface-card px-2 text-end text-sm text-ink-primary tabular-nums focus:border-brand-primary focus:outline-none disabled:bg-surface-muted"
                        />
                        <select
                          disabled={readOnly}
                          value={row.discountType}
                          aria-label={`${l.discount} type ${idx + 1}`}
                          onChange={(e) =>
                            updateRow(row.id, 'discountType', e.target.value as DiscountType)
                          }
                          className="h-8 shrink-0 rounded border border-edge-subtle bg-surface-muted px-1.5 text-xs text-ink-primary focus:border-brand-primary focus:outline-none"
                        >
                          <option value="percentage">%</option>
                          <option value="fixed">{currency}</option>
                        </select>
                      </div>
                    </td>

                    <td className="px-2 py-1.5">
                      <select
                        disabled={readOnly}
                        value={row.taxCode}
                        aria-label={`${l.tax} ${idx + 1}`}
                        onChange={(e) => updateRow(row.id, 'taxCode', e.target.value as GccTaxCode)}
                        onKeyDown={(e) => handleCellKeyDown(e, idx)}
                        className="h-8 w-full rounded border border-edge-subtle bg-surface-card px-2 text-start text-xs text-ink-primary focus:border-brand-primary focus:outline-none disabled:bg-surface-muted"
                      >
                        {GCC_TAX_PRESETS.map((preset) => (
                          <option key={preset.code} value={preset.code}>
                            {isArabic ? preset.labelAr : preset.labelEn}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-2.5 py-2 text-end text-xs text-ink-secondary tabular-nums">
                      <FinancialAmount
                        amount={calc?.taxAmount ?? '0'}
                        currency={currency}
                        locale={locale}
                        showSymbol={false}
                      />
                    </td>

                    <td className="px-2.5 py-2 text-end font-semibold text-ink-primary tabular-nums">
                      <FinancialAmount
                        amount={calc?.total ?? '0'}
                        currency={currency}
                        locale={locale}
                        showSymbol={false}
                      />
                    </td>

                    {!readOnly && (
                      <td className="px-1.5 py-1.5 text-center">
                        <button
                          type="button"
                          aria-label={`${l.deleteLine} ${idx + 1}`}
                          onClick={() => removeRow(row.id)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded text-ink-muted hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!readOnly && (
          <div className="flex items-center justify-between border-t border-edge-subtle bg-surface-muted/30 px-3 py-2">
            <Button variant="outline" size="sm" onClick={addRow}>
              <Plus className="h-3.5 w-3.5" />
              {l.addLine}
            </Button>
            {taxInclusive && (
              <span className="text-xs font-medium text-brand-primary">{l.taxInclusiveBadge}</span>
            )}
          </div>
        )}
      </div>

      {/* Document Summary Totals */}
      <div className="flex justify-end">
        <div
          data-testid="line-items-summary"
          className="w-full max-w-sm rounded-brand border border-edge-subtle bg-surface-card p-4 shadow-xs"
        >
          <dl className="flex flex-col gap-2 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-ink-secondary">{l.subtotal}</dt>
              <dd data-testid="summary-subtotal">
                <FinancialAmount
                  amount={documentTotals.subtotal}
                  currency={currency}
                  locale={locale}
                />
              </dd>
            </div>

            <div className="flex items-center justify-between gap-4">
              <dt className="text-ink-secondary">{l.totalDiscount}</dt>
              <dd data-testid="summary-discount">
                <FinancialAmount
                  amount={
                    documentTotals.decimals.discountAmount.gt(0)
                      ? documentTotals.decimals.discountAmount.neg()
                      : '0'
                  }
                  currency={currency}
                  locale={locale}
                />
              </dd>
            </div>

            <div className="flex items-center justify-between gap-4">
              <dt className="text-ink-secondary">{l.vatTotal}</dt>
              <dd data-testid="summary-tax">
                <FinancialAmount
                  amount={documentTotals.taxAmount}
                  currency={currency}
                  locale={locale}
                />
              </dd>
            </div>

            <div className="mt-1 flex items-center justify-between gap-4 border-t border-edge-subtle pt-2.5 text-base font-bold">
              <dt className="text-ink-primary">{l.grandTotal}</dt>
              <dd data-testid="summary-total" className="text-brand-primary">
                <FinancialAmount
                  amount={documentTotals.total}
                  currency={currency}
                  locale={locale}
                  className="text-base font-bold"
                />
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
