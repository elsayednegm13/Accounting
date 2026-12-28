import * as React from 'react';
import {
  formatLocalIsoDate,
  getPaymentMethodLabel,
  type AppLocale,
} from '@accounting/shared';
import {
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
  SmartCombobox,
  StyledSelect,
  notify,
} from '@accounting/ui';
import {
  tenantApi,
  type InvoiceDto,
  type PaymentDto,
  type TreasuryAccountDto,
} from '../../../lib/api';

export interface CollectPaymentDialogProps {
  invoice: InvoiceDto | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  treasuries: TreasuryAccountDto[];
  appLocale: AppLocale;
  isAr: boolean;
  onCollected: (updatedInvoice: InvoiceDto) => Promise<void> | void;
}

export function CollectPaymentDialog({
  invoice,
  open,
  onOpenChange,
  treasuries,
  appLocale,
  isAr,
  onCollected,
}: CollectPaymentDialogProps): React.JSX.Element {
  const [payTreasuryId, setPayTreasuryId] = React.useState<string | null>(null);
  const [payMethod, setPayMethod] = React.useState<PaymentDto['payment_method']>('bank_transfer');
  const [payAmount, setPayAmount] = React.useState('');
  const [payDate, setPayDate] = React.useState(() => formatLocalIsoDate());
  const [payRef, setPayRef] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (open && invoice) {
      setPayAmount(invoice.balance_due);
      setPayDate(formatLocalIsoDate());
      setPayRef('');
      setPayTreasuryId((prev) => prev || treasuries[0]?.id || null);
    }
  }, [open, invoice, treasuries]);

  const treasuryOptions = React.useMemo(
    () =>
      treasuries.map((t) => ({
        value: t.id,
        label: isAr ? t.name_ar : t.name_en,
        sublabel: t.bank_name ?? undefined,
      })),
    [treasuries, isAr]
  );

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!invoice) return;
    if (!payTreasuryId) {
      notify.warning(isAr ? 'اختر الخزينة أو البنك أولاً' : 'Please select a treasury account');
      return;
    }
    setSaving(true);
    try {
      await tenantApi.recordPayment({
        direction: 'inbound',
        invoice_id: invoice.id,
        treasury_account_id: payTreasuryId,
        payment_method: payMethod,
        payment_date: payDate,
        amount: payAmount,
        reference: payRef.trim() || undefined,
      });
      notify.success(isAr ? 'تم تسجيل دفعة التحصيل وترحيل القيد آلياً' : 'Payment collected & posted');
      onOpenChange(false);
      const refreshed = await tenantApi.getInvoice(invoice.id);
      await onCollected(refreshed.invoice);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تسجيل الدفعة' : 'Payment failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isAr ? 'تسجيل دفعة تحصيل للفاتورة' : 'Collect Invoice Payment'}</DialogTitle>
          <DialogDescription>{invoice?.invoice_number}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-3">
            <div className="space-y-1.5">
              <Label required>{isAr ? 'الخزينة / البنك' : 'Treasury Account'}</Label>
              <SmartCombobox
                aria-label={isAr ? 'الخزينة / البنك' : 'Treasury Account'}
                options={treasuryOptions}
                value={payTreasuryId}
                onChange={setPayTreasuryId}
                placeholder={isAr ? 'اختر الخزينة أو البنك...' : 'Select treasury account...'}
                searchPlaceholder={isAr ? 'ابحث في الخزائن والبنوك...' : 'Search treasuries...'}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{isAr ? 'طريقة الدفع' : 'Method'}</Label>
                <StyledSelect
                  aria-label={isAr ? 'طريقة الدفع' : 'Method'}
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentDto['payment_method'])}
                >
                  {(['bank_transfer', 'cash', 'mada', 'card', 'cheque'] as const).map((m) => (
                    <option key={m} value={m}>
                      {getPaymentMethodLabel(m, appLocale)}
                    </option>
                  ))}
                </StyledSelect>
              </div>
              <div className="space-y-1.5">
                <Label required>{isAr ? 'التاريخ' : 'Date'}</Label>
                <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} required dir="ltr" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label required>{isAr ? 'المبلغ المحصّل' : 'Amount'}</Label>
              <Input type="number" step="0.01" min="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required dir="ltr" />
            </div>
            <div className="space-y-1.5">
              <Label>{isAr ? 'المرجع البنكي (اختياري)' : 'Reference'}</Label>
              <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" loading={saving}>
              {isAr ? 'تأكيد التحصيل' : 'Record Receipt'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
