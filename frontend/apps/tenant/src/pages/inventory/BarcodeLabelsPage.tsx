import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Barcode, Download, Eye, Plus, Printer, Trash2 } from 'lucide-react';
import {
  Button,
  Grid,
  GridItem,
  Input,
  Label,
  PageHeader,
  SectionCard,
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { tenantApi, type ItemDto } from '../../lib/api';

interface SelectedLabelRow {
  id: string;
  item_id: string;
  quantity: number;
  expiry_date: string;
}

export function BarcodeLabelsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const [searchParams] = useSearchParams();
  const preselectedItemId = searchParams.get('item_id') ?? '';

  const [items, setItems] = React.useState<ItemDto[]>([]);
  const [rows, setRows] = React.useState<SelectedLabelRow[]>([]);
  const [labelSize, setLabelSize] = React.useState<'50x25mm' | '40x30mm' | 'a4'>('50x25mm');
  const [showCompany, setShowCompany] = React.useState(true);
  const [showItemName, setShowItemName] = React.useState(true);
  const [showPrice, setShowPrice] = React.useState(true);
  const [showExpiry, setShowExpiry] = React.useState(true);

  const [previewHtml, setPreviewHtml] = React.useState<string>('');
  const [loadingPreview, setLoadingPreview] = React.useState(false);
  const [downloadingPdf, setDownloadingPdf] = React.useState(false);

  React.useEffect(() => {
    void tenantApi
      .listItems({ type: 'product' })
      .then((res) => {
        const sellable = res.items.filter((i) => i.item_structure !== 'variable_parent');
        setItems(sellable);
        const initialItem = sellable.find((i) => i.id === preselectedItemId) ?? sellable[0];
        if (initialItem) {
          setRows([{ id: '1', item_id: initialItem.id, quantity: 4, expiry_date: '' }]);
        }
      })
      .catch(() => {
        notify.error(isAr ? 'تعذر تحميل المنتجات' : 'Failed to load products');
      });
  }, [preselectedItemId, isAr]);

  const buildPayload = () => ({
    label_size: labelSize,
    show_company_name: showCompany,
    show_item_name: showItemName,
    show_price: showPrice,
    show_expiry: showExpiry,
    items: rows
      .filter((r) => r.item_id && r.quantity > 0)
      .map((r) => ({
        item_id: r.item_id,
        quantity: r.quantity,
        expiry_date: r.expiry_date || null,
      })),
  });

  const handleGeneratePreview = async (): Promise<void> => {
    const payload = buildPayload();
    if (payload.items.length === 0) {
      notify.warning(isAr ? 'اختر منتجاً واحداً على الأقل' : 'Select at least one product');
      return;
    }
    setLoadingPreview(true);
    try {
      const res = await tenantApi.previewBarcodeLabels(payload);
      setPreviewHtml(res.html);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر توليد معاينة الملصقات' : 'Preview failed');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleDirectPrint = (): void => {
    if (!previewHtml) {
      notify.info(isAr ? 'اضغط «تحديث المعاينة» أولاً قبل الطباعة' : 'Generate preview first');
      return;
    }
    const win = window.open('', '_blank', 'width=800,height=600');
    if (win) {
      win.document.write(previewHtml);
      win.document.close();
      win.focus();
      win.print();
    }
  };

  const handleDownloadPdf = async (): Promise<void> => {
    const payload = buildPayload();
    if (payload.items.length === 0) {
      notify.warning(isAr ? 'اختر منتجاً واحداً على الأقل' : 'Select at least one product');
      return;
    }
    setDownloadingPdf(true);
    try {
      await tenantApi.downloadBarcodeLabelsPdf(payload);
      notify.success(isAr ? 'تم تجهيز ملف طباعة الملصقات بنجاح' : 'Barcode labels print file downloaded');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل ملف الطباعة' : 'Download failed');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'استوديو طباعة ملصقات الباركود' : 'Barcode Label Print Studio'}
        subtitle={
          isAr
            ? 'صمّم واطبع ملصقات حرارية أو ورقية عالية الوضوح مع السعر شامل الضريبة وتاريخ الانتهاء.'
            : 'Generate high-contrast thermal or A4 barcode stickers with VAT-inclusive prices and expiry dates.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void handleGeneratePreview()} loading={loadingPreview}>
              <Eye className="h-4 w-4" />
              {isAr ? 'تحديث المعاينة' : 'Refresh Preview'}
            </Button>
            <Button variant="outline" size="sm" onClick={handleDirectPrint}>
              <Printer className="h-4 w-4" />
              {isAr ? 'طباعة مباشرة' : 'Print Now'}
            </Button>
            <Button variant="primary" size="sm" onClick={() => void handleDownloadPdf()} loading={downloadingPdf}>
              <Download className="h-4 w-4" />
              {isAr ? 'تحميل ملف الطباعة' : 'Download Printable File'}
            </Button>
          </div>
        }
      />

      <Grid cols={12} gap="lg">
        <GridItem colSpan={12} lgColSpan={7}>
          <SectionCard
            title={isAr ? 'اختيار الأصناف وعدد الملصقات' : 'Select Products & Copies'}
            headerAction={
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setRows((prev) => [
                    ...prev,
                    { id: String(Date.now()), item_id: items[0]?.id ?? '', quantity: 1, expiry_date: '' },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                {isAr ? 'إضافة صنف' : 'Add Product'}
              </Button>
            }
          >
            <div className="space-y-3">
              {rows.map((row, idx) => (
                <div key={row.id} className="grid grid-cols-12 items-end gap-2">
                  <div className="col-span-5">
                    <Label className="text-[11px]">{isAr ? 'المنتج' : 'Product'}</Label>
                    <select
                      value={row.item_id}
                      onChange={(e) =>
                        setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, item_id: e.target.value } : r)))
                      }
                      className="mt-1 flex h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                    >
                      {items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {isAr ? it.name_ar : it.name_en} ({it.barcode || it.sku})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <Label className="text-[11px]">{isAr ? 'العدد' : 'Copies'}</Label>
                    <Input
                      type="number"
                      min={1}
                      max={200}
                      value={row.quantity}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, quantity: Number(e.target.value) || 1 } : r))
                        )
                      }
                      className="mt-1 tabular-nums"
                    />
                  </div>
                  <div className="col-span-4">
                    <Label className="text-[11px]">{isAr ? 'تاريخ الانتهاء (اختياري)' : 'Expiry (Optional)'}</Label>
                    <Input
                      type="date"
                      value={row.expiry_date}
                      onChange={(e) =>
                        setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, expiry_date: e.target.value } : r)))
                      }
                      className="mt-1"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={rows.length === 1}
                      onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-4 w-4 text-rose-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard className="mt-5" title={isAr ? 'مقاس الملصق ومحتوياته' : 'Label Size & Display Options'}>
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {(
                  [
                    { id: '50x25mm', ar: 'ملصق حراري 50×25 مم', en: 'Thermal 50×25mm' },
                    { id: '40x30mm', ar: 'ملصق حراري 40×30 مم', en: 'Thermal 40×30mm' },
                    { id: 'a4', ar: 'ورقة ملصقات A4', en: 'A4 Sticker Sheet' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLabelSize(opt.id)}
                    className={`rounded-xl border p-3 text-center text-xs font-semibold transition-all ${
                      labelSize === opt.id
                        ? 'border-brand-primary bg-brand-primary-soft text-brand-primary-soft-foreground ring-1 ring-brand-primary'
                        : 'border-edge-subtle bg-surface-card text-ink-secondary hover:bg-surface-muted'
                    }`}
                  >
                    {isAr ? opt.ar : opt.en}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[
                  { checked: showCompany, set: setShowCompany, ar: 'إظهار اسم المنشأة', en: 'Show Company Name' },
                  { checked: showItemName, set: setShowItemName, ar: 'إظهار اسم المنتج', en: 'Show Product Name' },
                  { checked: showPrice, set: setShowPrice, ar: 'إظهار السعر شامل الضريبة', en: 'Show VAT-Inclusive Price' },
                  { checked: showExpiry, set: setShowExpiry, ar: 'إظهار تاريخ الانتهاء', en: 'Show Expiry Date' },
                ].map((toggle) => (
                  <label
                    key={toggle.en}
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-edge-subtle bg-surface-muted/35 p-2.5 text-xs font-medium text-ink-primary"
                  >
                    <input
                      type="checkbox"
                      checked={toggle.checked}
                      onChange={(e) => toggle.set(e.target.checked)}
                      className="h-4 w-4 accent-brand-primary"
                    />
                    <span>{isAr ? toggle.ar : toggle.en}</span>
                  </label>
                ))}
              </div>
            </div>
          </SectionCard>
        </GridItem>

        <GridItem colSpan={12} lgColSpan={5}>
          <SectionCard
            title={isAr ? 'معاينة عالية التباين (جاهزة للمسح الضوئي)' : 'High-Contrast Scannable Preview'}
            description={
              isAr
                ? 'تُعرض الملصقات دائماً على خلفية بيضاء صافية لضمان قراءة فورية بأي قارئ باركود.'
                : 'Always rendered on pure white background to guarantee optical scanner readability.'
            }
          >
            {/* Always pure white background even in Dark Mode per docs/DESIGN_SYSTEM.md */}
            <div className="min-h-[340px] rounded-xl border border-edge-strong bg-white p-4 text-black shadow-inner">
              {previewHtml ? (
                <iframe
                  srcDoc={previewHtml}
                  title={isAr ? 'معاينة ملصقات الباركود' : 'Barcode Labels Preview'}
                  className="h-[360px] w-full rounded bg-white"
                />
              ) : (
                <div className="flex h-[320px] flex-col items-center justify-center gap-3 text-center text-slate-500">
                  <Barcode className="h-10 w-10 text-slate-400" />
                  <p className="text-xs">
                    {isAr
                      ? 'اضغط «تحديث المعاينة» لعرض الملصقات والباركود قبل الطباعة'
                      : 'Click Refresh Preview to inspect your barcode stickers before printing'}
                  </p>
                  <Button variant="outline" size="sm" onClick={() => void handleGeneratePreview()} loading={loadingPreview}>
                    {isAr ? 'معاينة الآن' : 'Preview Now'}
                  </Button>
                </div>
              )}
            </div>
          </SectionCard>
        </GridItem>
      </Grid>
    </div>
  );
}
