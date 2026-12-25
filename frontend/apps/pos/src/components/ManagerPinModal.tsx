import * as React from 'react';
import { Delete, ShieldCheck } from 'lucide-react';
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
  useAccountingUi,
} from '@accounting/ui';

export interface ManagerPinModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  onConfirm: (pin: string) => void | Promise<void>;
}

export function ManagerPinModal({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
}: ManagerPinModalProps): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const [pin, setPin] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (open) setPin('');
  }, [open]);

  const appendDigit = (digit: string): void => {
    setPin((prev) => (prev.length < 6 ? `${prev}${digit}` : prev));
  };

  const handleSubmit = async (e?: React.FormEvent): Promise<void> => {
    e?.preventDefault();
    if (pin.length < 4) return;
    setSubmitting(true);
    try {
      await onConfirm(pin);
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-brand-primary" />
            <span>{title ?? (isAr ? 'اعتماد المشرف (Manager PIN)' : 'Manager PIN Override')}</span>
          </DialogTitle>
          <DialogDescription>
            {description ??
              (isAr
                ? 'أدخل الرقم السري للمشرف المخوّل (4 إلى 6 أرقام) للمتابعة.'
                : 'Enter an authorized supervisor PIN (4–6 digits) to proceed.')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <Input
              type="password"
              inputMode="numeric"
              dir="ltr"
              value={pin}
              maxLength={6}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••"
              aria-label={isAr ? 'الرقم السري للمشرف' : 'Manager PIN'}
              className="text-center text-2xl tracking-[0.5em] font-mono"
            />

            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <Button
                  key={d}
                  type="button"
                  variant="outline"
                  className="h-12 text-lg font-bold tabular-nums"
                  onClick={() => appendDigit(d)}
                >
                  {d}
                </Button>
              ))}
              <Button type="button" variant="ghost" className="h-12 text-xs" onClick={() => setPin('')}>
                {isAr ? 'مسح' : 'Clear'}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-12 text-lg font-bold tabular-nums"
                onClick={() => appendDigit('0')}
              >
                0
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="h-12"
                onClick={() => setPin((p) => p.slice(0, -1))}
              >
                <Delete className="h-5 w-5" />
              </Button>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" loading={submitting} disabled={pin.length < 4}>
              {isAr ? 'تأكيد الاعتماد' : 'Authorize'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
