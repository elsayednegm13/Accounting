import * as React from 'react';
import { RotateCcw, Search } from 'lucide-react';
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
import { asGccCurrency, posApi, type PosOrderDto } from '../lib/api';

export interface RefundModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
  currency: string;
  onRefunded: () => void;
}

export function RefundModal({
  open,
  onOpenChange,
  sessionId,
  currency,
  onRefunded,
}: RefundModalProps): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';

  const [search, setSearch] = React.useState('');
  const [orders, setOrders] = React.useState<PosOrderDto[]>([]);
  const [selectedOrder, setSelectedOrder] = React.useState<PosOrderDto | null>(null);
  const [pin, setPin] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [refundMethod, setRefundMethod] = React.useState<'cash' | 'mada' | 'card'>('cash');
  const [submitting, setSubmitting] = React.useState(false);

  const loadOrders = React.useCallback(async () => {
    try {
      const res = await posApi.listOrders({ status: 'completed', search: search.trim() || undefined });
      setOrders(res.orders.filter((o) => o.order_kind === 'sale'));
    } catch {
      setOrders([]);
    }
  }, [search]);

  React.useEffect(() => {
    if (open) {
      setSelectedOrder(null);
      setPin('');
      setReason('');
      void loadOrders();
    }
  }, [open, loadOrders]);

  const handleRefund = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!selectedOrder || pin.length < 4) return;
    setSubmitting(true);
    try {
      const res = await posApi.refundOrder(selectedOrder.id, {
        manager_pin: pin,
        session_id: sessionId,
        refund_method: refundMethod,
        reason: reason.trim() || (isAr ? 'مرتجع كاشير' : 'POS Refund'),
      });
      notify.success(
        isAr ? `تم إصدار إيصال المرتجع (${res.order.order_number})` : `Refund ${res.order.order_number} completed`
      );
      onRefunded();
      onOpenChange(false);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Refund failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{isAr ? 'مرتجع مبيعات نقطة البيع' : 'Point of Sale Refund'}</DialogTitle>
          <DialogDescription>
            {isAr ? 'ابحث برقم الإيصال وأدخل رمز المشرف السري لاعتماد المرتجع.' : 'Search by receipt number and authorize with supervisor code.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleRefund} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <div className="flex gap-2">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isAr ? 'ابحث برقم الإيصال...' : 'Search receipt number...'}
              />
              <Button type="button" variant="outline" onClick={() => void loadOrders()}>
                <Search className="h-4 w-4" />
              </Button>
            </div>

            <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-brand border border-edge-subtle p-2">
              {orders.length === 0 ? (
                <p className="py-4 text-center text-xs text-ink-muted">
                  {isAr ? 'لا توجد فواتير قابلة للاسترجاع' : 'No refundable receipts found'}
                </p>
              ) : (
                orders.map((ord) => (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => setSelectedOrder(ord)}
                    className={`flex w-full items-center justify-between rounded-brand border px-3 py-2 text-xs cursor-pointer ${
                      selectedOrder?.id === ord.id
                        ? 'border-brand-primary bg-brand-primary-soft'
                        : 'border-transparent hover:bg-surface-muted'
                    }`}
                  >
                    <span className="font-mono font-semibold">{ord.order_number}</span>
                    <div className="flex items-center gap-2">
                      <Badge variant="default">
                        {ord.service_type === 'dine_in'
                          ? isAr ? 'محلي' : 'Dine-in'
                          : ord.service_type === 'takeaway'
                            ? isAr ? 'سفري' : 'Takeaway'
                            : ord.service_type === 'delivery'
                              ? isAr ? 'توصيل' : 'Delivery'
                              : isAr ? 'مباشر' : 'Counter'}
                      </Badge>
                      <FinancialAmount amount={ord.total} currency={asGccCurrency(currency)} locale={locale} />
                    </div>
                  </button>
                ))
              )}
            </div>

            {selectedOrder && (
              <div className="space-y-3 rounded-brand border border-edge-subtle bg-surface-muted/40 p-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label required>{isAr ? 'رمز المشرف السري' : 'Supervisor Code'}</Label>
                    <Input
                      type="password"
                      inputMode="numeric"
                      dir="ltr"
                      maxLength={6}
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>{isAr ? 'طريقة الإرجاع' : 'Refund Method'}</Label>
                    <select
                      value={refundMethod}
                      onChange={(e) => setRefundMethod(e.target.value as 'cash' | 'mada' | 'card')}
                      className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                    >
                      <option value="cash">{isAr ? 'نقدي' : 'Cash'}</option>
                      <option value="mada">{isAr ? 'مدى' : 'Mada'}</option>
                      <option value="card">{isAr ? 'بطاقة' : 'Card'}</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>{isAr ? 'سبب المرتجع' : 'Refund Reason'}</Label>
                  <Input value={reason} onChange={(e) => setReason(e.target.value)} />
                </div>
              </div>
            )}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" variant="destructive" loading={submitting} disabled={!selectedOrder || pin.length < 4}>
              <RotateCcw className="h-4 w-4" />
              <span>{isAr ? 'اعتماد المرتجع' : 'Confirm Refund'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
