import * as React from 'react';
import { Barcode } from 'lucide-react';
import { formatHumanDate, formatHumanDateTime, type GccCurrency } from '@accounting/shared';
import {
  Badge,
  Button,
  FinancialAmount,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@accounting/ui';
import type { ItemDto } from '../../../lib/api';

export function structureLabel(
  item: ItemDto,
  isAr: boolean
): { text: string; variant: 'default' | 'info' | 'success' | 'warning' } {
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

export interface ItemDetailSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading: boolean;
  item: ItemDto | null;
  availableQty: string;
  currency: GccCurrency;
  locale: 'ar-SA' | 'en-US';
  isAr: boolean;
  canPrintBarcodes: boolean;
  onPrintBarcode: (itemId: string) => void;
}

export function ItemDetailSheet({
  open,
  onOpenChange,
  loading,
  item,
  availableQty,
  currency,
  locale,
  isAr,
  canPrintBarcodes,
  onPrintBarcode,
}: ItemDetailSheetProps): React.JSX.Element {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent size="2xl" side="end">
        <SheetHeader>
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle>{item ? (isAr ? item.name_ar : item.name_en) : ''}</SheetTitle>
            {item && <Badge variant={structureLabel(item, isAr).variant}>{structureLabel(item, isAr).text}</Badge>}
          </div>
          <SheetDescription>
            {item
              ? `${isAr ? 'رمز الصنف:' : 'Code:'} ${item.sku}${item.barcode ? ` · ${isAr ? 'الباركود:' : 'Barcode:'} ${item.barcode}` : ''}`
              : ''}
          </SheetDescription>
        </SheetHeader>

        <SheetBody className="space-y-6">
          {loading && !item ? (
            <p className="text-sm text-ink-muted">{isAr ? 'جارٍ تحميل التفاصيل...' : 'Loading details...'}</p>
          ) : (
            item && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-edge-subtle bg-surface-muted/40 p-3 text-start">
                    <p className="text-[11px] text-ink-muted">{isAr ? 'الكمية المتاحة' : 'Available Qty'}</p>
                    <p className="mt-1 text-lg font-bold text-ink-primary tabular-nums">
                      {Number(availableQty).toFixed(2)} <span className="text-xs font-normal">{item.unit}</span>
                    </p>
                  </div>
                  <div className="rounded-xl border border-edge-subtle bg-surface-muted/40 p-3 text-start">
                    <p className="text-[11px] text-ink-muted">{isAr ? 'سعر البيع' : 'Sale Price'}</p>
                    <p className="mt-1 text-lg font-bold text-ink-primary">
                      <FinancialAmount amount={item.sale_price} currency={currency} locale={locale} />
                    </p>
                  </div>
                  <div className="rounded-xl border border-edge-subtle bg-surface-muted/40 p-3 text-start">
                    <p className="text-[11px] text-ink-muted">{isAr ? 'متوسط التكلفة' : 'Avg. Cost'}</p>
                    <p className="mt-1 text-lg font-bold text-ink-primary">
                      <FinancialAmount amount={item.cost_price} currency={currency} locale={locale} />
                    </p>
                  </div>
                  <div className="rounded-xl border border-edge-subtle bg-surface-muted/40 p-3 text-start">
                    <p className="text-[11px] text-ink-muted">{isAr ? 'حد إعادة الطلب' : 'Reorder Level'}</p>
                    <p className="mt-1 text-lg font-bold text-ink-primary tabular-nums">
                      {Number(item.reorder_level).toFixed(2)}
                    </p>
                  </div>
                </div>

                {item.item_structure === 'variable_parent' && (item.variants ?? []).length > 0 && (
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
                          {(item.variants ?? []).map((v) => (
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

                {item.item_structure === 'composite' && (item.bundle_components ?? []).length > 0 && (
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
                          {(item.bundle_components ?? []).map((c) => (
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

                {item.track_inventory && item.item_structure !== 'composite' && (
                  <div className="space-y-2 text-start">
                    <h4 className="text-sm font-bold text-ink-primary">
                      {isAr ? 'أرصدة الفروع ومتوسط التكلفة' : 'Branch Stocks & Average Cost'}
                    </h4>
                    {(item.branch_stocks ?? []).length === 0 ? (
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
                            {(item.branch_stocks ?? []).map((bs) => {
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

                {(item.track_batch_expiry || (item.batches ?? []).length > 0) && (
                  <div className="space-y-2 text-start">
                    <h4 className="text-sm font-bold text-ink-primary">
                      {isAr ? 'التشغيلات وتواريخ الصلاحية (الأقرب انتهاءً أولاً)' : 'Lots & Expiry Dates (Earliest First)'}
                    </h4>
                    {(item.batches ?? []).length === 0 ? (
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
                            {(item.batches ?? []).map((batch) => {
                              const days = computeDaysRemaining(batch.expiry_date);
                              const isExpired = days !== null && days < 0;
                              const isNear = days !== null && days >= 0 && days <= (item.expiry_alert_days ?? 60);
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

                {(item.inventory_movements ?? []).length > 0 && (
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
                          {(item.inventory_movements ?? []).slice(0, 15).map((mv) => {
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
            {item && canPrintBarcodes && item.type === 'product' && (
              <Button
                type="button"
                variant="outline"
                data-testid="print-item-barcode-btn"
                onClick={() => onPrintBarcode(item.id)}
              >
                <Barcode className="h-4 w-4" />
                <span>{isAr ? 'طباعة ملصقات الباركود' : 'Print Barcode Labels'}</span>
              </Button>
            )}
          </div>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {isAr ? 'إغلاق' : 'Close'}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
