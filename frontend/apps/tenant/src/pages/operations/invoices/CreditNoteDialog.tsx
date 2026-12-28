import * as React from 'react';
import { FileText } from 'lucide-react';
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
  notify,
} from '@accounting/ui';
import { tenantApi, type InvoiceDto } from '../../../lib/api';

export interface CreditNoteDialogProps {
  invoice: InvoiceDto | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAr: boolean;
  canPost: boolean;
  onIssued: (creditNote: InvoiceDto) => Promise<void> | void;
}

export function CreditNoteDialog({
  invoice,
  open,
  onOpenChange,
  isAr,
  canPost,
  onIssued,
}: CreditNoteDialogProps): React.JSX.Element {
  const [reason, setReason] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!invoice) return;
    setSaving(true);
    try {
      const res = await tenantApi.issueCreditNote(invoice.id, {
        reason: reason.trim(),
        post_immediately: canPost,
      });
      notify.success(
        isAr
          ? `تم إصدار الإشعار الدائن (${res.credit_note.invoice_number})`
          : `Credit note ${res.credit_note.invoice_number} issued`
      );
      onOpenChange(false);
      setReason('');
      await onIssued(res.credit_note);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إصدار الإشعار الدائن' : 'Credit note failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isAr ? 'إصدار إشعار دائن' : 'Issue Credit Note'}</DialogTitle>
          <DialogDescription>
            {isAr
              ? 'سيتم عكس أثر الفاتورة ضريبياً ومحاسبياً ومخزنياً وفق الضوابط المعتمدة دون حذف الفاتورة الأصلية.'
              : 'Reverses revenue, tax, and stock immutably without deleting the original invoice.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-3">
            <div className="space-y-1.5">
              <Label required>{isAr ? 'سبب الإشعار الدائن' : 'Credit Note Reason'}</Label>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                placeholder={isAr ? 'مرتجع مبيعات / تعديل سعر' : 'Sales return / price adjustment'}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" loading={saving}>
              <FileText className="h-4 w-4" />
              <span>{isAr ? 'إصدار الإشعار الدائن' : 'Issue Credit Note'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
