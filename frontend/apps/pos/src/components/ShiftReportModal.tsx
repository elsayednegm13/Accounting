import * as React from 'react';
import { AlertTriangle, Lock, RefreshCw } from 'lucide-react';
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
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { asGccCurrency, posApi, type PosSessionDto, type PosXReportDto } from '../lib/api';

export interface ShiftReportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: PosSessionDto | null;
  currency: string;
  isOnline: boolean;
  pendingCount: number;
  syncing: boolean;
  onSyncNow: () => Promise<void>;
  onClosed: (closedSession: PosSessionDto) => Promise<void>;
}

export function ShiftReportModal({
  open,
  onOpenChange,
  session,
  currency,
  isOnline,
  pendingCount,
  syncing,
  onSyncNow,
  onClosed,
}: ShiftReportModalProps): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';
  const gccCurrency = asGccCurrency(currency);

  const [xReport, setXReport] = React.useState<PosXReportDto | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [countedCash, setCountedCash] = React.useState('0');
  const [notes, setNotes] = React.useState('');
  const [closing, setClosing] = React.useState(false);

  React.useEffect(() => {
    if (!open || !session || !isOnline) return;
    setLoading(true);
    posApi
      .getXReport(session.id)
      .then((res) => {
        setXReport(res.x_report);
        setCountedCash(toDecimal(res.x_report.expected_cash).toFixed(2));
      })
      .catch(() => {
        setXReport(null);
      })
      .finally(() => setLoading(false));
  }, [open, session, isOnline]);

  const variance = React.useMemo(() => {
    if (!xReport) return '0.0000';
    return toDecimal(countedCash || '0').minus(toDecimal(xReport.expected_cash)).toFixed(4);
  }, [countedCash, xReport]);

  const zReportBlocked = pendingCount > 0 || !isOnline;

  const handleCloseShift = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!session || zReportBlocked) return;
    setClosing(true);
    try {
      const res = await posApi.closeSession(session.id, {
        counted_cash: countedCash || '0',
        pending_offline_count: pendingCount,
        notes: notes.trim() || undefined,
      });
      notify.success(
        isAr
          ? `تم إغلاق الوردية (${res.session.session_number}) وترحيل القيد المجمّع بنجاح`
          : `Shift ${res.session.session_number} closed & posted`
      );
      await onClosed(res.session);
      onOpenChange(false);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to close shift');
    } finally {
      setClosing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>
            {isAr ? 'تقرير الجرد المرحلي (X-Report) وإغلاق الوردية (Z-Report)' : 'Shift X-Report & Z-Report Closure'}
          </DialogTitle>
          <DialogDescription>{session?.session_number}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCloseShift} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            {/* Offline Sync Gate Warning */}
            {zReportBlocked && (
              <div
                role="alert"
                data-testid="z-report-offline-gate-alert"
                className="flex flex-col gap-2 rounded-brand border border-amber-500/50 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-ink-primary"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <p className="font-semibold">
                    {pendingCount > 0
                      ? isAr
                        ? `إغلاق الوردية (Z-Report) مقفول: توجد ${pendingCount} فاتورة معلّقة محلياً يجب مزامنتها أولاً.`
                        : `Z-Report locked: ${pendingCount} pending offline order(s) must be synced first.`
                      : isAr
                        ? 'إغلاق الوردية يتطلب اتصالاً بالإنترنت.'
                        : 'Internet connection is required to close the shift.'}
                  </p>
                </div>
                {pendingCount > 0 && isOnline && (
                  <Button type="button" size="sm" loading={syncing} onClick={() => void onSyncNow()}>
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{isAr ? 'مزامنة الفواتير المعلقة الآن' : 'Sync Pending Orders Now'}</span>
                  </Button>
                )}
              </div>
            )}

            {loading ? (
              <p className="py-4 text-center text-xs text-ink-muted">{isAr ? 'جاري حساب تقرير X-Report...' : 'Calculating X-Report...'}</p>
            ) : xReport ? (
              <div className="space-y-2 rounded-brand border border-edge-subtle bg-surface-muted/40 p-3.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-ink-secondary">{isAr ? 'العهدة الافتتاحية' : 'Opening Cash'}</span>
                  <FinancialAmount amount={xReport.opening_cash} currency={gccCurrency} locale={locale} />
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">{isAr ? 'صافي المبيعات (شامل الضريبة)' : 'Net Sales'}</span>
                  <FinancialAmount amount={xReport.net_sales} currency={gccCurrency} locale={locale} />
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">{isAr ? 'ضريبة القيمة المضافة' : 'Total VAT'}</span>
                  <FinancialAmount amount={xReport.total_tax} currency={gccCurrency} locale={locale} />
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-secondary">{isAr ? 'مبيعات النقدي / مدى / البطاقة' : 'Cash / Mada / Card'}</span>
                  <span className="font-mono tabular-nums">
                    {Number(xReport.cash_sales_total).toFixed(2)} / {Number(xReport.mada_sales_total).toFixed(2)} / {Number(xReport.card_sales_total).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between" data-testid="xreport-cash-in-row">
                  <span className="text-ink-secondary">{isAr ? 'إجمالي الإيداعات النقدية بالدرج (+)' : 'Total Cash In (+)'}</span>
                  <FinancialAmount
                    amount={xReport.cash_in_total ?? '0.0000'}
                    currency={gccCurrency}
                    locale={locale}
                    className="font-semibold text-emerald-600"
                  />
                </div>
                <div className="flex justify-between" data-testid="xreport-cash-out-row">
                  <span className="text-ink-secondary">{isAr ? 'إجمالي السحوبات النقدية من الدرج (−)' : 'Total Cash Out (−)'}</span>
                  <FinancialAmount
                    amount={xReport.cash_out_total ?? '0.0000'}
                    currency={gccCurrency}
                    locale={locale}
                    className="font-semibold text-rose-600"
                  />
                </div>
                <div className="flex justify-between border-t border-edge-subtle pt-2 text-sm font-bold">
                  <span>{isAr ? 'النقد المتوقع في الدرج' : 'Expected Cash in Drawer'}</span>
                  <FinancialAmount amount={xReport.expected_cash} currency={gccCurrency} locale={locale} className="text-brand-primary font-bold" />
                </div>

                {(xReport.cash_movements?.length ?? 0) > 0 && (
                  <div className="mt-2 space-y-1 border-t border-edge-subtle pt-2">
                    <p className="text-[11px] font-bold text-ink-secondary">
                      {isAr ? 'تفاصيل الإيداعات والسحوبات النقدية:' : 'Cash In / Out Details:'}
                    </p>
                    {xReport.cash_movements?.map((mv) => (
                      <div key={mv.id} className="flex items-center justify-between text-[11px]">
                        <span className="truncate text-ink-secondary">
                          {mv.movement_type === 'cash_in' ? (isAr ? 'إيداع:' : 'In:') : isAr ? 'سحب:' : 'Out:'}{' '}
                          {mv.reason}
                        </span>
                        <FinancialAmount
                          amount={mv.amount}
                          currency={gccCurrency}
                          locale={locale}
                          className={mv.movement_type === 'cash_in' ? 'text-emerald-600' : 'text-rose-600'}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label required>{isAr ? 'النقد المعدود فعلياً في الدرج' : 'Actual Counted Cash'}</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  dir="ltr"
                  value={countedCash}
                  onChange={(e) => setCountedCash(e.target.value)}
                  required
                  className="tabular-nums"
                />
              </div>

              {xReport && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-secondary">{isAr ? 'فرق الصندوق (عجز / زيادة):' : 'Cash Variance:'}</span>
                  <Badge
                    variant={
                      Number(variance) === 0 ? 'success' : Number(variance) < 0 ? 'danger' : 'warning'
                    }
                  >
                    <FinancialAmount amount={variance} currency={gccCurrency} locale={locale} />
                  </Badge>
                </div>
              )}

              <div className="space-y-1.5">
                <Label>{isAr ? 'ملاحظات إغلاق الوردية' : 'Closing Notes'}</Label>
                <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              loading={closing}
              disabled={zReportBlocked}
              data-testid="close-shift-submit-btn"
            >
              <Lock className="h-4 w-4" />
              <span>{isAr ? 'إغلاق الوردية (Z-Report)' : 'Close Shift (Z-Report)'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
