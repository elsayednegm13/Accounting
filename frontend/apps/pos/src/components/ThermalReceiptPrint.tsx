import * as React from 'react';
import { Printer, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { decodeZatcaTlvQr, formatHumanDateTime } from '@accounting/shared';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FinancialAmount,
  useAccountingUi,
} from '@accounting/ui';
import { asGccCurrency } from '../lib/api';
import type { LocalReceiptRecord } from '../offline/posDb';

export interface ThermalReceiptPrintProps {
  receipt: LocalReceiptRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ThermalReceiptPrint({
  receipt,
  open,
  onOpenChange,
}: ThermalReceiptPrintProps): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';
  const [qrSvg, setQrSvg] = React.useState('');

  React.useEffect(() => {
    let cancelled = false;
    if (!receipt?.zatcaQrTlv) {
      setQrSvg('');
      return;
    }

    QRCode.toString(receipt.zatcaQrTlv, { type: 'svg', margin: 1, width: 148 })
      .then((svg) => {
        if (!cancelled) setQrSvg(svg);
      })
      .catch(() => {
        if (!cancelled) setQrSvg('');
      });

    return () => {
      cancelled = true;
    };
  }, [receipt?.zatcaQrTlv]);

  const decoded = React.useMemo(() => {
    if (!receipt?.zatcaQrTlv) return null;
    try {
      return decodeZatcaTlvQr(receipt.zatcaQrTlv);
    } catch {
      return null;
    }
  }, [receipt?.zatcaQrTlv]);

  const blocks = React.useMemo(() => {
    const custom = receipt?.thermalTemplateSchema?.blocks;
    if (Array.isArray(custom) && custom.length > 0) {
      return custom.filter((b) => b.visible !== false);
    }
    return [
      { id: 'default-header', type: 'company_header', visible: true, props: { show_vat: true } },
      { id: 'default-meta', type: 'document_meta', visible: true, props: { show_table: true } },
      { id: 'default-lines', type: 'items_table', visible: true, props: {} },
      { id: 'default-totals', type: 'totals_and_qr', visible: true, props: { show_qr: true, show_payments: true } },
      { id: 'default-footer', type: 'footer_notes', visible: true, props: {} },
    ];
  }, [receipt?.thermalTemplateSchema]);

  const renderThermalBlock = (block: { id: string; type: string; props: Record<string, unknown> }): React.ReactNode => {
    if (!receipt) return null;
    switch (block.type) {
      case 'company_header':
        return (
          <div key={block.id} className="border-b border-dashed border-neutral-300 pb-3 text-center">
            <p className="text-sm font-bold">{receipt.headerAr || receipt.sellerNameAr}</p>
            {receipt.sellerNameEn && receipt.sellerNameEn !== receipt.sellerNameAr && (
              <p className="text-[11px] text-neutral-600">{receipt.sellerNameEn}</p>
            )}
            {block.props.show_vat !== false && (
              <p className="mt-1 font-mono text-[11px] text-neutral-700">
                {isAr ? 'الرقم الضريبي:' : 'VAT #:'} {receipt.vatNumber}
              </p>
            )}
            <p className="mt-1 text-xs font-semibold">
              {isAr ? 'فاتورة ضريبية مبسطة' : 'Simplified Tax Invoice'}
            </p>
          </div>
        );
      case 'document_meta':
        return (
          <div key={block.id} className="border-b border-dashed border-neutral-300 py-2 text-[11px] space-y-0.5">
            <div className="flex justify-between">
              <span>{isAr ? 'رقم الفاتورة:' : 'Receipt #:'}</span>
              <span className="font-mono font-bold" data-testid="receipt-number">
                {receipt.receiptNumber}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{isAr ? 'التاريخ:' : 'Date:'}</span>
              <span className="tabular-nums">{formatHumanDateTime(receipt.createdAt, isAr ? 'ar' : 'en')}</span>
            </div>
            {block.props.show_table !== false && receipt.tableLabel && (
              <div className="flex justify-between">
                <span>{isAr ? 'الطاولة:' : 'Table:'}</span>
                <span className="font-semibold">{receipt.tableLabel}</span>
              </div>
            )}
          </div>
        );
      case 'items_table':
        return (
          <div key={block.id} className="border-b border-dashed border-neutral-300 py-2 text-xs space-y-1.5">
            {receipt.lines.map((line, idx) => (
              <div key={idx} className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1 text-start">
                  <p className="font-medium">
                    {line.itemName} × <span className="tabular-nums">{Number(line.quantity)}</span>
                  </p>
                  {line.modifiersLabel && (
                    <p className="text-[10px] text-neutral-500">+ {line.modifiersLabel}</p>
                  )}
                </div>
                <span className="shrink-0 font-mono tabular-nums">
                  {Number(line.total).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        );
      case 'totals_and_qr':
        return (
          <React.Fragment key={block.id}>
            <div className="border-b border-dashed border-neutral-300 py-2 text-xs space-y-1">
              <div className="flex justify-between">
                <span>{isAr ? 'المجموع قبل الضريبة' : 'Subtotal'}</span>
                <FinancialAmount amount={receipt.subtotal} currency={asGccCurrency(receipt.currency)} locale={locale} />
              </div>
              {Number(receipt.discountTotal) > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>{isAr ? 'الخصم' : 'Discount'}</span>
                  <FinancialAmount amount={`-${receipt.discountTotal}`} currency={asGccCurrency(receipt.currency)} locale={locale} />
                </div>
              )}
              <div className="flex justify-between">
                <span>{isAr ? 'ضريبة القيمة المضافة' : 'VAT'}</span>
                <FinancialAmount amount={receipt.taxTotal} currency={asGccCurrency(receipt.currency)} locale={locale} />
              </div>
              <div className="flex justify-between border-t border-neutral-200 pt-1 text-sm font-bold">
                <span>{isAr ? 'الإجمالي شامل الضريبة' : 'Total incl. VAT'}</span>
                <FinancialAmount amount={receipt.total} currency={asGccCurrency(receipt.currency)} locale={locale} className="font-bold" />
              </div>
            </div>

            {block.props.show_payments !== false && (
              <div className="border-b border-dashed border-neutral-300 py-2 text-[11px] space-y-0.5">
                {receipt.payments.map((p, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>
                      {p.method === 'cash' ? (isAr ? 'نقدي' : 'Cash') : p.method === 'mada' ? (isAr ? 'مدى' : 'Mada') : isAr ? 'بطاقة' : 'Card'}
                    </span>
                    <span className="font-mono tabular-nums">{Number(p.amount).toFixed(2)}</span>
                  </div>
                ))}
                {Number(receipt.changeAmount) > 0 && (
                  <div className="flex justify-between font-semibold">
                    <span>{isAr ? 'الباقي للعميل' : 'Change'}</span>
                    <span className="font-mono tabular-nums">{Number(receipt.changeAmount).toFixed(2)}</span>
                  </div>
                )}
              </div>
            )}

            {block.props.show_qr !== false && (
              <div className="flex flex-col items-center pt-3 text-center">
                {qrSvg ? (
                  <div
                    data-testid="receipt-zatca-qr"
                    className="h-36 w-36 [&>svg]:h-full [&>svg]:w-full"
                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                  />
                ) : (
                  <QrCode className="h-24 w-24 text-neutral-800" />
                )}
                {decoded && (
                  <p className="mt-1 font-mono text-[10px] text-neutral-500" data-testid="receipt-zatca-decoded">
                    {isAr ? 'التحقق الضريبي · ' : 'Tax Verification · '}
                    {decoded.vatNumber} · {decoded.totalWithVat} / {decoded.vatTotal}
                  </p>
                )}
              </div>
            )}
          </React.Fragment>
        );
      case 'footer_notes': {
        const footerText =
          receipt.footerAr ||
          (typeof block.props.text_ar === 'string' ? block.props.text_ar : null);
        return footerText ? (
          <p key={block.id} className="mt-2 text-center text-[11px] text-neutral-600">
            {footerText}
          </p>
        ) : null;
      }
      default:
        return null;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-2">
            <span>{isAr ? 'إيصال ضريبي حراري' : 'Thermal Tax Receipt'}</span>
            {receipt && (
              <Badge variant={receipt.isOfflinePending ? 'warning' : 'success'}>
                {receipt.isOfflinePending
                  ? isAr ? 'محفوظ محلياً — بانتظار المزامنة' : 'Saved Offline'
                  : isAr ? 'متزامن' : 'Synced'}
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        <DialogBody className="flex flex-col items-center">
          {receipt && (
            <div
              id="thermal-receipt-print-area"
              data-testid="thermal-receipt"
              data-width={receipt.thermalWidthMm}
              className="w-full max-w-[320px] rounded-brand border border-dashed border-edge-strong bg-white p-4 text-neutral-900 shadow-xs"
            >
              {blocks.map((blk) => renderThermalBlock(blk))}
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {isAr ? 'إغلاق' : 'Close'}
          </Button>
          <Button type="button" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            <span>{isAr ? `طباعة حرارية (${receipt?.thermalWidthMm ?? 80} مم)` : `Print Thermal Receipt (${receipt?.thermalWidthMm ?? 80}mm)`}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
