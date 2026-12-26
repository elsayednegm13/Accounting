import * as React from 'react';
import { ArrowDownToLine, ArrowUpFromLine, ShieldCheck } from 'lucide-react';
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
  notify,
  useAccountingUi,
} from '@accounting/ui';
import {
  asGccCurrency,
  posApi,
  type PosCashMovementDto,
  type PosCounterAccountDto,
  type PosSessionDto,
} from '../lib/api';

export interface CashMovementModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: PosSessionDto | null;
  counterAccounts: PosCounterAccountDto[];
  currency: string;
  isOnline: boolean;
  onRecorded: (updatedSession: PosSessionDto) => Promise<void> | void;
}

export function CashMovementModal({
  open,
  onOpenChange,
  session,
  counterAccounts,
  currency,
  isOnline,
  onRecorded,
}: CashMovementModalProps): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';
  const gccCurrency = asGccCurrency(currency);

  const [movementType, setMovementType] = React.useState<'cash_in' | 'cash_out'>('cash_in');
  const [amount, setAmount] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [counterAccountId, setCounterAccountId] = React.useState('');
  const [managerPin, setManagerPin] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [movements, setMovements] = React.useState<PosCashMovementDto[]>([]);
  const [loadingList, setLoadingList] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (!counterAccountId && counterAccounts.length > 0) {
      const preferred =
        counterAccounts.find((a) => a.sub_type === 'cash' || a.sub_type === 'bank') ??
        counterAccounts[0];
      if (preferred) {
        setCounterAccountId(preferred.id);
      }
    }
  }, [open, counterAccounts, counterAccountId]);

  React.useEffect(() => {
    if (!open || !session || !isOnline) return;
    setLoadingList(true);
    posApi
      .listCashMovements(session.id)
      .then((res) => setMovements(res.movements))
      .catch(() => setMovements([]))
      .finally(() => setLoadingList(false));
  }, [open, session, isOnline]);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!session || !isOnline) return;
    if (!counterAccountId) {
      notify.error(isAr ? 'اختر الحساب المقابل للحركة النقدية.' : 'Select a counter account.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await posApi.createCashMovement(session.id, {
        movement_type: movementType,
        amount: amount.trim(),
        reason: reason.trim(),
        counter_account_id: counterAccountId,
        ...(movementType === 'cash_out' && managerPin.trim() ? { manager_pin: managerPin.trim() } : {}),
      });

      setMovements((prev) => [res.movement, ...prev]);
      setAmount('');
      setReason('');
      setManagerPin('');
      await onRecorded(res.session);

      notify.success(
        movementType === 'cash_in'
          ? isAr
            ? 'تم تسجيل الإيداع النقدي بالدرج وترحيل القيد المحاسبي بنجاح'
            : 'Cash deposit recorded and posted'
          : isAr
            ? 'تم تسجيل السحب النقدي من الدرج وترحيل القيد المحاسبي بنجاح'
            : 'Cash withdrawal recorded and posted'
      );
      onOpenChange(false);
    } catch (err) {
      notify.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذّر تسجيل الحركة النقدية'
            : 'Failed to record cash movement'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>
            {isAr ? 'إيداع وسحب نقدي من درج الوردية' : 'Shift Cash In / Cash Out'}
          </DialogTitle>
          <DialogDescription>
            {isAr
              ? 'تسجيل تعزيز العهدة أو سحب مصروفات فورية من الدرج بترحيل محاسبي مباشر دون ازدواجية عند الإغلاق.'
              : 'Record drawer cash deposits or petty cash withdrawals with immediate balanced posting.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            {/* Movement Type Switcher */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="cash-movement-type-in"
                onClick={() => setMovementType('cash_in')}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-brand border px-3 py-2.5 text-xs font-bold transition-colors cursor-pointer',
                  movementType === 'cash_in'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-edge-subtle bg-surface-card text-ink-secondary hover:bg-surface-muted'
                )}
              >
                <ArrowDownToLine className="h-4 w-4" />
                <span>{isAr ? 'إيداع نقدي بالدرج' : 'Cash In'}</span>
              </button>
              <button
                type="button"
                data-testid="cash-movement-type-out"
                onClick={() => setMovementType('cash_out')}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-brand border px-3 py-2.5 text-xs font-bold transition-colors cursor-pointer',
                  movementType === 'cash_out'
                    ? 'border-rose-600 bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                    : 'border-edge-subtle bg-surface-card text-ink-secondary hover:bg-surface-muted'
                )}
              >
                <ArrowUpFromLine className="h-4 w-4" />
                <span>{isAr ? 'سحب نقدي من الدرج' : 'Cash Out'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label required>{isAr ? 'المبلغ' : 'Amount'}</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  dir="ltr"
                  data-testid="cash-movement-amount-input"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  required
                  className="tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label required>{isAr ? 'الحساب المقابل' : 'Counter Account'}</Label>
                <select
                  aria-label={isAr ? 'الحساب المقابل' : 'Counter Account'}
                  data-testid="cash-movement-account-select"
                  value={counterAccountId}
                  onChange={(e) => setCounterAccountId(e.target.value)}
                  required
                  className="h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-xs text-ink-primary"
                >
                  <option value="">{isAr ? 'اختر الحساب...' : 'Select account...'}</option>
                  {counterAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} — {isAr ? acc.name_ar : acc.name_en}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label required>{isAr ? 'السبب والبيان' : 'Reason'}</Label>
              <Input
                data-testid="cash-movement-reason-input"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  movementType === 'cash_in'
                    ? isAr
                      ? 'مثال: تعزيز فكة نقدية من الخزينة الرئيسية'
                      : 'e.g. Petty change replenishment'
                    : isAr
                      ? 'مثال: سحب نقدي لمشتريات نثرية عاجلة'
                      : 'e.g. Urgent petty supplies purchase'
                }
                required
              />
            </div>

            {movementType === 'cash_out' && (
              <div className="space-y-1.5 rounded-brand border border-amber-500/40 bg-amber-50/70 p-3 dark:bg-amber-950/20">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-300">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>{isAr ? 'رمز اعتماد المشرف (مطلوب للسحب النقدي)' : 'Supervisor PIN (required for Cash Out)'}</span>
                </div>
                <Input
                  type="password"
                  inputMode="numeric"
                  dir="ltr"
                  data-testid="cash-movement-pin-input"
                  value={managerPin}
                  onChange={(e) => setManagerPin(e.target.value)}
                  placeholder={isAr ? 'أدخل رمز المشرف السري' : 'Enter supervisor PIN'}
                  className="tabular-nums"
                />
              </div>
            )}

            {/* Shift Cash Movements History */}
            <div className="space-y-2 border-t border-edge-subtle pt-3">
              <p className="text-xs font-bold text-ink-secondary">
                {isAr ? 'حركات الدرج خلال الوردية الحالية' : 'Current Shift Drawer Movements'}
              </p>
              {loadingList ? (
                <p className="text-xs text-ink-muted">{isAr ? 'جاري التحميل...' : 'Loading...'}</p>
              ) : movements.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  {isAr ? 'لا توجد حركات إيداع أو سحب مسجلة في هذه الوردية بعد.' : 'No cash movements recorded yet.'}
                </p>
              ) : (
                <div className="max-h-40 space-y-1.5 overflow-y-auto pe-1">
                  {movements.map((mv) => (
                    <div
                      key={mv.id}
                      className="flex items-center justify-between rounded-brand border border-edge-subtle bg-surface-muted/30 px-2.5 py-2 text-xs"
                    >
                      <div className="min-w-0 text-start">
                        <div className="flex items-center gap-1.5">
                          <Badge variant={mv.movement_type === 'cash_in' ? 'success' : 'danger'}>
                            {mv.movement_type === 'cash_in'
                              ? isAr
                                ? 'إيداع'
                                : 'Cash In'
                              : isAr
                                ? 'سحب'
                                : 'Cash Out'}
                          </Badge>
                          <span className="truncate font-medium text-ink-primary">{mv.reason}</span>
                        </div>
                        {mv.counter_account && (
                          <p className="mt-0.5 text-[11px] text-ink-muted">
                            {mv.counter_account.code} — {isAr ? mv.counter_account.name_ar : mv.counter_account.name_en}
                          </p>
                        )}
                      </div>
                      <FinancialAmount
                        amount={mv.amount}
                        currency={gccCurrency}
                        locale={locale}
                        className={cn(
                          'shrink-0 font-bold',
                          mv.movement_type === 'cash_in' ? 'text-emerald-600' : 'text-rose-600'
                        )}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button
              type="submit"
              loading={submitting}
              disabled={!isOnline}
              data-testid="cash-movement-submit-btn"
            >
              {movementType === 'cash_in'
                ? isAr
                  ? 'تأكيد الإيداع النقدي'
                  : 'Confirm Cash In'
                : isAr
                  ? 'تأكيد السحب النقدي'
                  : 'Confirm Cash Out'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
