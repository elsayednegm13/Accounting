import * as React from 'react';
import { Banknote, CheckCircle2, CreditCard, Plus, Smartphone, Trash2 } from 'lucide-react';
import { toDecimal } from '@accounting/shared';
import {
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
  StyledSelect,
  useAccountingUi,
} from '@accounting/ui';
import { asGccCurrency, type PosOrderPaymentPayload } from '../lib/api';

interface SplitPaymentLine {
  uid: string;
  method: 'cash' | 'mada' | 'card';
  amount: string;
}

export interface CheckoutModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  totalDue: string;
  currency: string;
  submitting: boolean;
  onComplete: (payments: PosOrderPaymentPayload[]) => Promise<void>;
}

export function CheckoutModal({
  open,
  onOpenChange,
  totalDue,
  currency,
  submitting,
  onComplete,
}: CheckoutModalProps): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';
  const gccCurrency = asGccCurrency(currency);

  const [lines, setLines] = React.useState<SplitPaymentLine[]>([]);

  React.useEffect(() => {
    if (open) {
      setLines([{ uid: 'p-1', method: 'cash', amount: toDecimal(totalDue || '0').toFixed(2) }]);
    }
  }, [open, totalDue]);

  const summary = React.useMemo(() => {
    const due = toDecimal(totalDue || '0');
    const paid = lines.reduce(
      (acc, l) => acc.plus(l.amount.trim() ? toDecimal(l.amount) : toDecimal(0)),
      toDecimal(0)
    );
    const diff = paid.minus(due);
    return {
      due: due.toFixed(4),
      paid: paid.toFixed(4),
      remaining: diff.lt(0) ? diff.neg().toFixed(4) : '0.0000',
      change: diff.gt(0) ? diff.toFixed(4) : '0.0000',
      canPay: paid.gte(due) && due.gt(0),
    };
  }, [lines, totalDue]);

  const addSplitLine = (method: 'cash' | 'mada' | 'card'): void => {
    setLines((prev) => [
      ...prev,
      {
        uid: `p-${Date.now()}-${prev.length + 1}`,
        method,
        amount: toDecimal(summary.remaining).gt(0) ? toDecimal(summary.remaining).toFixed(2) : '0',
      },
    ]);
  };

  const handleConfirm = async (): Promise<void> => {
    if (!summary.canPay) return;
    const due = toDecimal(totalDue);
    let remaining = due;
    const payload: PosOrderPaymentPayload[] = [];

    for (const line of lines) {
      const amt = toDecimal(line.amount || '0');
      if (amt.lte(0)) continue;

      if (line.method === 'cash' && amt.gt(remaining) && remaining.gt(0)) {
        payload.push({
          method: 'cash',
          amount: remaining.toFixed(4),
          tendered_amount: amt.toFixed(4),
        });
        remaining = toDecimal(0);
      } else {
        const applied = amt.gt(remaining) ? remaining : amt;
        if (applied.gt(0)) {
          payload.push({
            method: line.method,
            amount: applied.toFixed(4),
            tendered_amount: amt.toFixed(4),
          });
          remaining = remaining.minus(applied);
        }
      }
    }

    await onComplete(payload);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{isAr ? 'الدفع المقسّم وإتمام الفاتورة' : 'Split Payment & Checkout'}</DialogTitle>
          <DialogDescription>
            {isAr ? 'يمكنك تقسيم المبلغ بين النقدي ومدى والبطاقة بمرونة.' : 'Split payment across Cash, Mada, and Card.'}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          {/* Summary Banner */}
          <div className="grid grid-cols-3 gap-2 rounded-brand border border-edge-subtle bg-surface-muted/50 p-3 text-center">
            <div>
              <p className="text-[11px] text-ink-muted">{isAr ? 'المطلوب' : 'Total Due'}</p>
              <FinancialAmount amount={summary.due} currency={gccCurrency} locale={locale} className="text-sm font-bold" />
            </div>
            <div>
              <p className="text-[11px] text-ink-muted">{isAr ? 'المتبقي' : 'Remaining'}</p>
              <FinancialAmount amount={summary.remaining} currency={gccCurrency} locale={locale} className="text-sm font-bold text-amber-600" />
            </div>
            <div>
              <p className="text-[11px] text-ink-muted">{isAr ? 'الباقي للعميل' : 'Change'}</p>
              <FinancialAmount amount={summary.change} currency={gccCurrency} locale={locale} className="text-sm font-bold text-emerald-600" />
            </div>
          </div>

          {/* Quick SAR Denomination Buttons for Line 0 */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-ink-muted">{isAr ? 'فئات سريعة:' : 'Quick SAR:'}</span>
            {['50', '100', '200', '500'].map((val) => (
              <Button
                key={val}
                type="button"
                size="sm"
                variant="outline"
                className="tabular-nums"
                onClick={() =>
                  setLines((prev) =>
                    prev.map((l, idx) => (idx === 0 ? { ...l, method: 'cash', amount: val } : l))
                  )
                }
              >
                {val}
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() =>
                setLines([{ uid: 'p-exact', method: 'cash', amount: toDecimal(totalDue).toFixed(2) }])
              }
            >
              {isAr ? 'المبلغ بالضبط' : 'Exact'}
            </Button>
          </div>

          {/* Payment Lines */}
          <div className="space-y-2">
            <Label>{isAr ? 'وسائل الدفع' : 'Payment Lines'}</Label>
            {lines.map((line, idx) => (
              <div key={line.uid} className="grid grid-cols-12 items-center gap-2">
                <StyledSelect
                  size="sm"
                  wrapperClassName="col-span-5"
                  aria-label={`Payment method ${idx + 1}`}
                  value={line.method}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((l) =>
                        l.uid === line.uid ? { ...l, method: e.target.value as SplitPaymentLine['method'] } : l
                      )
                    )
                  }
                  className="h-10 text-sm"
                >
                  <option value="cash">{isAr ? 'نقدي' : 'Cash'}</option>
                  <option value="mada">{isAr ? 'بطاقة مدى' : 'Mada'}</option>
                  <option value="card">{isAr ? 'بطاقة ائتمانية' : 'Credit Card'}</option>
                </StyledSelect>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  dir="ltr"
                  aria-label={`Payment amount ${idx + 1}`}
                  value={line.amount}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((l) => (l.uid === line.uid ? { ...l, amount: e.target.value } : l))
                    )
                  }
                  className="col-span-5 h-10 text-end tabular-nums"
                />
                <div className="col-span-2 flex justify-end">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={lines.length <= 1}
                    onClick={() => setLines((prev) => prev.filter((l) => l.uid !== line.uid))}
                    className="text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button type="button" size="sm" variant="outline" data-testid="add-split-cash" onClick={() => addSplitLine('cash')}>
                <Banknote className="h-3.5 w-3.5" />
                <span>+ {isAr ? 'نقدي' : 'Cash'}</span>
              </Button>
              <Button type="button" size="sm" variant="outline" data-testid="add-split-mada" onClick={() => addSplitLine('mada')}>
                <Smartphone className="h-3.5 w-3.5" />
                <span>+ {isAr ? 'مدى' : 'Mada'}</span>
              </Button>
              <Button type="button" size="sm" variant="outline" data-testid="add-split-card" onClick={() => addSplitLine('card')}>
                <CreditCard className="h-3.5 w-3.5" />
                <span>+ {isAr ? 'بطاقة' : 'Card'}</span>
              </Button>
            </div>
          </div>
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {isAr ? 'إلغاء' : 'Cancel'}
          </Button>
          <Button
            type="button"
            loading={submitting}
            disabled={!summary.canPay}
            data-testid="confirm-checkout-btn"
            onClick={() => void handleConfirm()}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{isAr ? 'تأكيد الدفع وإصدار الإيصال' : 'Complete Sale & Print'}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
