import * as React from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FileDown,
  GripVertical,
  LayoutTemplate,
  Plus,
  QrCode,
  Save,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Badge,
  Button,
  Input,
  Label,
  PageHeader,
  SectionCard,
  SmartCombobox,
  StyledSelect,
  Switch,
  cn,
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import {
  tenantApi,
  type PrintBlockType,
  type PrintDocumentType,
  type PrintTemplateBlockDto,
  type PrintTemplateDto,
  type PrintTemplateSchemaDto,
} from '../lib/api';

const DOC_TYPE_OPTIONS: Array<{ value: PrintDocumentType; labelAr: string; labelEn: string }> = [
  { value: 'invoice_a4', labelAr: 'فاتورة ضريبية قياسية', labelEn: 'Tax Invoice (A4)' },
  { value: 'quote_a4', labelAr: 'عرض سعر رسمي', labelEn: 'Quotation (A4)' },
  { value: 'thermal_receipt_80mm', labelAr: 'إيصال نقاط البيع الحراري', labelEn: 'Thermal Receipt (80mm)' },
  { value: 'financial_report_a4', labelAr: 'تقرير مالي رسمي', labelEn: 'Financial Report (A4)' },
];

const BLOCK_CATALOG: Array<{
  type: PrintBlockType;
  labelAr: string;
  labelEn: string;
  defaultProps: Record<string, unknown>;
}> = [
  {
    type: 'company_header',
    labelAr: 'ترويسة الشركة والشعار',
    labelEn: 'Company Header & Logo',
    defaultProps: { show_logo: true, show_vat: true, show_cr: true, show_address: true },
  },
  {
    type: 'document_meta',
    labelAr: 'بيانات المستند والتواريخ',
    labelEn: 'Document Meta & Dates',
    defaultProps: { show_hijri: true, show_due_date: true, show_zatca_icv: true },
  },
  {
    type: 'customer_info',
    labelAr: 'بطاقة بيانات العميل',
    labelEn: 'Customer Information',
    defaultProps: { show_vat: true, show_phone: true, show_address: true },
  },
  {
    type: 'items_table',
    labelAr: 'جدول البنود والأعمدة',
    labelEn: 'Line Items Table',
    defaultProps: { columns: ['description', 'quantity', 'unit_price', 'discount', 'tax_rate', 'tax_amount', 'total'] },
  },
  {
    type: 'totals_and_qr',
    labelAr: 'ملخص الضريبة ورمز الاستجابة الضريبي',
    labelEn: 'Totals & Tax Verification Code',
    defaultProps: { show_qr: true, qr_size: 136, show_paid_balance: true },
  },
  {
    type: 'bank_details',
    labelAr: 'بيانات التحويل البنكي',
    labelEn: 'Bank Transfer Details',
    defaultProps: { title_ar: 'بيانات التحويل البنكي', title_en: 'Bank Transfer Details', bank_name: '', iban: '' },
  },
  {
    type: 'stamp_and_signature',
    labelAr: 'الختم الرسمي والتوقيع',
    labelEn: 'Stamp & Signature',
    defaultProps: { show_stamp: true, show_signature: true },
  },
  {
    type: 'footer_notes',
    labelAr: 'ملاحظات التذييل ثنائية اللغة',
    labelEn: 'Bilingual Footer Notes',
    defaultProps: { text_ar: 'شكراً لتعاملكم معنا.', text_en: 'Thank you for your business.' },
  },
  {
    type: 'report_tables',
    labelAr: 'جداول التقرير المالي',
    labelEn: 'Financial Report Tables',
    defaultProps: { show_kpis: true },
  },
];

const TABLE_COLUMNS: Array<{ key: string; labelAr: string; labelEn: string }> = [
  { key: 'description', labelAr: 'البيان / الصنف', labelEn: 'Description' },
  { key: 'quantity', labelAr: 'الكمية', labelEn: 'Qty' },
  { key: 'unit_price', labelAr: 'سعر الوحدة', labelEn: 'Unit Price' },
  { key: 'discount', labelAr: 'الخصم', labelEn: 'Discount' },
  { key: 'tax_rate', labelAr: 'نسبة الضريبة %', labelEn: 'VAT %' },
  { key: 'tax_amount', labelAr: 'مبلغ الضريبة', labelEn: 'VAT Amt' },
  { key: 'total', labelAr: 'الإجمالي', labelEn: 'Total' },
];

function blockLabel(type: PrintBlockType, isAr: boolean): string {
  const found = BLOCK_CATALOG.find((b) => b.type === type);
  return found ? (isAr ? found.labelAr : found.labelEn) : type;
}

interface SortableBlockProps {
  block: PrintTemplateBlockDto;
  index: number;
  total: number;
  selected: boolean;
  isAr: boolean;
  primaryColor: string;
  tenantName: string;
  onSelect: () => void;
  onToggleVisible: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
}

function SortableBlockCard({
  block,
  index,
  total,
  selected,
  isAr,
  primaryColor,
  tenantName,
  onSelect,
  onToggleVisible,
  onMoveUp,
  onMoveDown,
  onDelete,
}: SortableBlockProps): React.JSX.Element {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const columns = Array.isArray(block.props.columns)
    ? (block.props.columns as string[])
    : ['description', 'quantity', 'unit_price', 'total'];

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid={`canvas-block-${block.type}`}
      onClick={onSelect}
      className={cn(
        'group rounded-brand border bg-white p-3 text-neutral-900 transition-all cursor-pointer',
        selected ? 'border-brand-primary ring-2 ring-brand-primary/30' : 'border-neutral-200 hover:border-neutral-400',
        !block.visible && 'opacity-45',
        isDragging && 'z-20 shadow-lg'
      )}
    >
      {/* Block Controls Header */}
      <div className="mb-2 flex items-center justify-between gap-2 border-b border-neutral-100 pb-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="cursor-grab text-neutral-400 hover:text-neutral-700"
            aria-label={isAr ? 'سحب لإعادة الترتيب' : 'Drag to reorder'}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <span className="text-xs font-semibold text-neutral-700">{blockLabel(block.type, isAr)}</span>
          {!block.visible && (
            <Badge variant="default">{isAr ? 'مخفي' : 'Hidden'}</Badge>
          )}
        </div>

        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            disabled={index === 0}
            aria-label={`move-up-${block.type}`}
            onClick={onMoveUp}
            className="rounded p-1 text-neutral-500 hover:bg-neutral-100 disabled:opacity-30"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            aria-label={`move-down-${block.type}`}
            onClick={onMoveDown}
            className="rounded p-1 text-neutral-500 hover:bg-neutral-100 disabled:opacity-30"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label={`toggle-visible-${block.type}`}
            onClick={onToggleVisible}
            className="rounded p-1 text-neutral-500 hover:bg-neutral-100"
          >
            {block.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            aria-label={`delete-${block.type}`}
            onClick={onDelete}
            className="rounded p-1 text-red-500 hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live Visual Preview of Block */}
      {block.type === 'company_header' && (
        <div className="flex items-center justify-between border-b-2 pb-2" style={{ borderColor: primaryColor }}>
          <div>
            <p className="text-sm font-bold">{tenantName}</p>
            <p className="text-[10px] text-neutral-500">
              {block.props.show_vat !== false ? 'VAT: 310123456700003' : ''}
              {block.props.show_cr !== false ? ' · CR: 1010554433' : ''}
            </p>
          </div>
          <span
            className="rounded px-2.5 py-1 text-[11px] font-bold text-white"
            style={{ backgroundColor: primaryColor }}
          >
            {isAr ? 'فاتورة ضريبية' : 'Tax Invoice'}
          </span>
        </div>
      )}

      {block.type === 'document_meta' && (
        <div className="grid grid-cols-3 gap-2 text-[10px]">
          <div className="rounded bg-neutral-50 p-1.5">
            <span className="block text-neutral-400">{isAr ? 'الرقم' : 'Number'}</span>
            <strong className="font-mono">INV-2026-0001</strong>
          </div>
          <div className="rounded bg-neutral-50 p-1.5">
            <span className="block text-neutral-400">{isAr ? 'التاريخ' : 'Date'}</span>
            <strong className="font-mono tabular-nums">2026-03-15</strong>
          </div>
          <div className="rounded bg-neutral-50 p-1.5">
            <span className="block text-neutral-400">{isAr ? 'التسلسل الضريبي' : 'Tax Sequence'}</span>
            <strong className="font-mono tabular-nums">#1</strong>
          </div>
        </div>
      )}

      {block.type === 'customer_info' && (
        <div className="rounded border border-neutral-200 bg-neutral-50/70 p-2 text-[11px]">
          <span className="text-[10px] text-neutral-500">{isAr ? 'العميل' : 'Bill To'}</span>
          <p className="font-semibold">{isAr ? 'شركة آفاق الخليج للتقنية' : 'Gulf Horizons Tech LLC'}</p>
        </div>
      )}

      {block.type === 'items_table' && (
        <div className="overflow-x-auto">
          <table className="w-full text-[10px]" data-testid="preview-items-table">
            <thead>
              <tr style={{ backgroundColor: primaryColor }} className="text-white">
                {columns.map((colKey) => {
                  const def = TABLE_COLUMNS.find((c) => c.key === colKey);
                  return (
                    <th key={colKey} className="px-1.5 py-1 text-start font-medium">
                      {def ? (isAr ? def.labelAr : def.labelEn) : colKey}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-neutral-200">
                {columns.map((colKey) => (
                  <td key={colKey} className="px-1.5 py-1 font-mono tabular-nums">
                    {colKey === 'description'
                      ? isAr ? 'خدمة استشارية' : 'Advisory Service'
                      : colKey === 'quantity'
                        ? '2.00'
                        : colKey === 'unit_price'
                          ? '500.00'
                          : colKey === 'discount'
                            ? '0.00'
                            : colKey === 'tax_rate'
                              ? '15%'
                              : colKey === 'tax_amount'
                                ? '150.00'
                                : '1,150.00'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {block.type === 'totals_and_qr' && (
        <div className="flex items-center justify-between gap-3 text-[11px]">
          {block.props.show_qr !== false && (
            <div className="flex flex-col items-center rounded border border-neutral-200 p-2">
              <QrCode className="h-12 w-12 text-neutral-800" />
              <span className="mt-0.5 text-[9px] text-neutral-500">
                {isAr ? 'رمز الاستجابة الضريبي' : 'Tax Code'}
              </span>
            </div>
          )}
          <div className="ms-auto min-w-[170px] space-y-1">
            <div className="flex justify-between">
              <span className="text-neutral-500">{isAr ? 'الصافي' : 'Subtotal'}</span>
              <span className="font-mono tabular-nums">1,000.00 SAR</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">{isAr ? 'الضريبة 15%' : 'VAT 15%'}</span>
              <span className="font-mono tabular-nums">150.00 SAR</span>
            </div>
            <div className="flex justify-between border-t pt-1 font-bold" style={{ color: primaryColor }}>
              <span>{isAr ? 'الإجمالي' : 'Total'}</span>
              <span className="font-mono tabular-nums">1,150.00 SAR</span>
            </div>
          </div>
        </div>
      )}

      {block.type === 'bank_details' && (
        <div className="rounded border border-dashed border-neutral-300 p-2 text-[10px]">
          <p className="font-semibold">{String(block.props.title_ar ?? 'بيانات التحويل البنكي')}</p>
          <p className="font-mono text-neutral-500">
            {String(block.props.bank_name || (isAr ? 'مصرف الراجحي' : 'Al Rajhi Bank'))} —{' '}
            {String(block.props.iban || 'SA03 8000 0000 6080 1016 7519')}
          </p>
        </div>
      )}

      {block.type === 'stamp_and_signature' && (
        <div className="flex items-center justify-between px-4 py-2 text-[10px] text-neutral-500">
          {block.props.show_stamp !== false && (
            <div className="rounded-full border border-dashed border-neutral-400 px-3 py-1">
              {isAr ? 'الختم الرسمي' : 'Company Stamp'}
            </div>
          )}
          {block.props.show_signature !== false && (
            <div className="border-t border-dashed border-neutral-400 pt-1">
              {isAr ? 'التوقيع المعتمد' : 'Authorized Signature'}
            </div>
          )}
        </div>
      )}

      {block.type === 'footer_notes' && (
        <p className="text-center text-[10px] text-neutral-500">
          {String(isAr ? block.props.text_ar ?? '' : block.props.text_en ?? '')}
        </p>
      )}

      {block.type === 'report_tables' && (
        <div className="rounded border border-neutral-200 p-2 text-[10px] text-neutral-500">
          {isAr ? 'جداول القوائم المالية ومؤشرات الإقرار الضريبي التلقائية' : 'Automated Financial Statement & ZATCA VAT Tables'}
        </div>
      )}
    </div>
  );
}

export function PrintTemplatesPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const { bootstrap, hasPermission, isReadOnly } = useTenantAuth();
  const canManage = hasPermission('print_templates.manage') && !isReadOnly;

  const [docType, setDocType] = React.useState<PrintDocumentType>('invoice_a4');
  const [templates, setTemplates] = React.useState<PrintTemplateDto[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = React.useState<string>('');
  const [draft, setDraft] = React.useState<PrintTemplateDto | null>(null);
  const [selectedBlockId, setSelectedBlockId] = React.useState<string>('');
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [uploadingAsset, setUploadingAsset] = React.useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const loadTemplates = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await tenantApi.listPrintTemplates();
      setTemplates(res.templates);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load print templates');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const filteredTemplates = React.useMemo(
    () => templates.filter((t) => t.document_type === docType),
    [docType, templates]
  );

  React.useEffect(() => {
    if (filteredTemplates.length === 0) {
      setSelectedTemplateId('');
      setDraft(null);
      return;
    }
    const existing = filteredTemplates.find((t) => t.id === selectedTemplateId);
    const next = existing ?? filteredTemplates.find((t) => t.is_default) ?? filteredTemplates[0]!;
    setSelectedTemplateId(next.id);
    setDraft(structuredClone(next));
    setSelectedBlockId(next.schema_json.blocks[0]?.id ?? '');
  }, [filteredTemplates, selectedTemplateId]);

  const updateSchema = (updater: (schema: PrintTemplateSchemaDto) => PrintTemplateSchemaDto): void => {
    setDraft((prev) => (prev ? { ...prev, schema_json: updater(prev.schema_json) } : prev));
  };

  const handleDragEnd = (event: DragEndEvent): void => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    updateSchema((schema) => {
      const oldIdx = schema.blocks.findIndex((b) => b.id === active.id);
      const newIdx = schema.blocks.findIndex((b) => b.id === over.id);
      if (oldIdx < 0 || newIdx < 0) return schema;
      return { ...schema, blocks: arrayMove(schema.blocks, oldIdx, newIdx) };
    });
  };

  const handleAddBlock = (type: PrintBlockType): void => {
    const def = BLOCK_CATALOG.find((b) => b.type === type);
    const id = `blk-${type}-${Date.now()}`;
    const newBlock: PrintTemplateBlockDto = {
      id,
      type,
      visible: true,
      props: structuredClone(def?.defaultProps ?? {}),
    };
    updateSchema((schema) => ({ ...schema, blocks: [...schema.blocks, newBlock] }));
    setSelectedBlockId(id);
  };

  const handleMoveBlock = (index: number, delta: -1 | 1): void => {
    updateSchema((schema) => {
      const target = index + delta;
      if (target < 0 || target >= schema.blocks.length) return schema;
      return { ...schema, blocks: arrayMove(schema.blocks, index, target) };
    });
  };

  const handleSave = async (): Promise<void> => {
    if (!draft || !canManage) return;
    setSaving(true);
    try {
      const updated = await tenantApi.updatePrintTemplate(draft.id, {
        name_ar: draft.name_ar,
        name_en: draft.name_en,
        paper_size: draft.paper_size,
        orientation: draft.orientation,
        language_mode: draft.language_mode,
        schema_json: draft.schema_json,
        stamp_file_id: draft.stamp_file_id ?? null,
        signature_file_id: draft.signature_file_id ?? null,
      });
      setTemplates((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setDraft(structuredClone(updated));
      notify.success(isAr ? 'تم حفظ قالب الطباعة بنجاح' : 'Print template saved');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (): Promise<void> => {
    if (!draft || !canManage) return;
    try {
      const copy = await tenantApi.duplicatePrintTemplate(draft.id);
      setTemplates((prev) => [...prev, copy]);
      setSelectedTemplateId(copy.id);
      notify.success(isAr ? 'تم إنشاء نسخة قابلة للتخصيص من القالب' : 'Template duplicated');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Duplicate failed');
    }
  };

  const handleSetDefault = async (): Promise<void> => {
    if (!draft || !canManage) return;
    try {
      const updated = await tenantApi.setDefaultPrintTemplate(draft.id);
      setTemplates((prev) =>
        prev.map((t) =>
          t.document_type === updated.document_type ? { ...t, is_default: t.id === updated.id } : t
        )
      );
      setDraft(structuredClone(updated));
      notify.success(isAr ? 'تم تعيين القالب كافتراضي بنجاح' : 'Set as default template');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to set default');
    }
  };

  const handleAssetUpload = async (field: 'stamp_file_id' | 'signature_file_id', file: File | null): Promise<void> => {
    if (!file || !canManage) return;
    setUploadingAsset(true);
    try {
      const res = await tenantApi.uploadFile(file, 'document');
      setDraft((prev) => (prev ? { ...prev, [field]: res.file.id } : prev));
      notify.success(isAr ? 'تم رفع الصورة وربطها بالقالب (اضغط حفظ لتثبيت التغيير)' : 'Asset uploaded — click Save to persist');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingAsset(false);
    }
  };

  const handlePreviewPdf = async (): Promise<void> => {
    try {
      await tenantApi.downloadReportPdf('vat_return', {
        template_id: draft?.document_type === 'financial_report_a4' ? draft.id : undefined,
      });
      notify.success(isAr ? 'تم توليد معاينة ملف الطباعة بنجاح' : 'Live printable preview generated');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'PDF preview failed');
    }
  };

  const selectedBlock = draft?.schema_json.blocks.find((b) => b.id === selectedBlockId) ?? null;

  const updateSelectedBlockProps = (patch: Record<string, unknown>): void => {
    if (!selectedBlock) return;
    updateSchema((schema) => ({
      ...schema,
      blocks: schema.blocks.map((b) =>
        b.id === selectedBlock.id ? { ...b, props: { ...b.props, ...patch } } : b
      ),
    }));
  };

  const toggleTableColumn = (colKey: string): void => {
    if (!selectedBlock || selectedBlock.type !== 'items_table') return;
    const current = Array.isArray(selectedBlock.props.columns)
      ? (selectedBlock.props.columns as string[])
      : ['description', 'quantity', 'unit_price', 'total'];
    const next = current.includes(colKey)
      ? current.filter((c) => c !== colKey)
      : [...current, colKey];
    if (next.length === 0) return;
    updateSelectedBlockProps({ columns: next });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'استوديو قوالب الطباعة' : 'Print Template Studio'}
        subtitle={
          isAr
            ? 'خصّص قوالب الفواتير الضريبية وعروض الأسعار وإيصالات نقاط البيع والتقارير المالية بالسحب والإفلات.'
            : 'Customize tax invoices, quotations, thermal receipts, and financial report templates via drag & drop.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => void handlePreviewPdf()}>
              <FileDown className="h-4 w-4" />
              <span>{isAr ? 'معاينة ملف الطباعة' : 'Live Print Preview'}</span>
            </Button>
            {canManage && draft && (
              <>
                <Button type="button" variant="outline" size="sm" onClick={() => void handleDuplicate()}>
                  <Copy className="h-4 w-4" />
                  <span>{isAr ? 'نسخ القالب' : 'Duplicate'}</span>
                </Button>
                {!draft.is_default && (
                  <Button type="button" variant="secondary" size="sm" onClick={() => void handleSetDefault()}>
                    <Star className="h-4 w-4" />
                    <span>{isAr ? 'تعيين كافتراضي' : 'Set Default'}</span>
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  loading={saving}
                  data-testid="save-print-template-btn"
                  onClick={() => void handleSave()}
                >
                  <Save className="h-4 w-4" />
                  <span>{isAr ? 'حفظ القالب' : 'Save Template'}</span>
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Document Type & Template Picker Bar */}
      <SectionCard title={isAr ? 'نوع المستند والقالب النشط' : 'Document Type & Active Template'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {DOC_TYPE_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                type="button"
                size="sm"
                variant={docType === opt.value ? 'primary' : 'outline'}
                onClick={() => setDocType(opt.value)}
              >
                <LayoutTemplate className="h-4 w-4" />
                <span>{isAr ? opt.labelAr : opt.labelEn}</span>
              </Button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <SmartCombobox
              size="sm"
              clearable={false}
              className="min-w-[240px]"
              aria-label={isAr ? 'اختيار القالب' : 'Select Template'}
              value={selectedTemplateId}
              options={filteredTemplates.map((t) => ({
                value: t.id,
                label: `${isAr ? t.name_ar : t.name_en}${t.is_default ? (isAr ? ' ★ (افتراضي)' : ' ★ (Default)') : ''}`,
                sublabel: t.paper_size,
              }))}
              onChange={(val) => {
                if (val) setSelectedTemplateId(val);
              }}
            />
            {draft?.is_default && (
              <Badge variant="success">
                <CheckCircle2 className="me-1 h-3 w-3" />
                {isAr ? 'افتراضي' : 'Default'}
              </Badge>
            )}
          </div>
        </div>
      </SectionCard>

      {loading || !draft ? (
        <div className="rounded-brand border border-edge-subtle bg-surface-card p-8 text-center text-sm text-ink-secondary">
          {isAr ? 'جاري تحميل استوديو القوالب...' : 'Loading Print Studio...'}
        </div>
      ) : (
        /* 3-Column CSS Grid Studio */
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-start">
          {/* Column 1: Blocks Palette */}
          <div className="xl:col-span-3 space-y-4">
            <SectionCard title={isAr ? 'لوحة البلوكات (إضافة)' : 'Blocks Palette'}>
              <div className="space-y-2">
                {BLOCK_CATALOG.map((blk) => (
                  <button
                    key={blk.type}
                    type="button"
                    disabled={!canManage}
                    data-testid={`palette-add-${blk.type}`}
                    onClick={() => handleAddBlock(blk.type)}
                    className="flex w-full items-center justify-between rounded-brand border border-edge-subtle bg-surface-canvas px-3 py-2 text-start text-xs font-medium hover:border-brand-primary hover:bg-brand-primary-soft/20 disabled:opacity-50"
                  >
                    <span>{isAr ? blk.labelAr : blk.labelEn}</span>
                    <Plus className="h-3.5 w-3.5 text-brand-primary" />
                  </button>
                ))}
              </div>
            </SectionCard>
          </div>

          {/* Column 2: Interactive Sortable Canvas */}
          <div className="xl:col-span-6">
            <SectionCard
              title={
                isAr
                  ? `معاينة وتصميم القالب (${draft.paper_size})`
                  : `Interactive Canvas (${draft.paper_size})`
              }
            >
              <div
                className={cn(
                  'mx-auto rounded-brand border border-edge-strong bg-neutral-100 p-4',
                  draft.paper_size === 'A4' ? 'max-w-[680px]' : 'max-w-[340px]'
                )}
              >
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={draft.schema_json.blocks.map((b) => b.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-2.5" data-testid="studio-canvas">
                      {draft.schema_json.blocks.map((block, index) => (
                        <SortableBlockCard
                          key={block.id}
                          block={block}
                          index={index}
                          total={draft.schema_json.blocks.length}
                          selected={block.id === selectedBlockId}
                          isAr={isAr}
                          primaryColor={draft.schema_json.theme.primary_color}
                          tenantName={bootstrap?.tenant.name ?? 'Accounting'}
                          onSelect={() => setSelectedBlockId(block.id)}
                          onToggleVisible={() =>
                            updateSchema((schema) => ({
                              ...schema,
                              blocks: schema.blocks.map((b) =>
                                b.id === block.id ? { ...b, visible: !b.visible } : b
                              ),
                            }))
                          }
                          onMoveUp={() => handleMoveBlock(index, -1)}
                          onMoveDown={() => handleMoveBlock(index, 1)}
                          onDelete={() =>
                            updateSchema((schema) => ({
                              ...schema,
                              blocks: schema.blocks.filter((b) => b.id !== block.id),
                            }))
                          }
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              </div>
            </SectionCard>
          </div>

          {/* Column 3: Properties Inspector */}
          <div className="xl:col-span-3 space-y-4">
            <SectionCard title={isAr ? 'إعدادات القالب العامة' : 'Template Settings'}>
              <div className="space-y-3 text-sm">
                <div className="space-y-1">
                  <Label>{isAr ? 'الاسم بالعربية' : 'Arabic Name'}</Label>
                  <Input
                    value={draft.name_ar}
                    onChange={(e) => setDraft({ ...draft, name_ar: e.target.value })}
                    disabled={!canManage}
                  />
                </div>
                <div className="space-y-1">
                  <Label>{isAr ? 'الاسم بالإنجليزية' : 'English Name'}</Label>
                  <Input
                    value={draft.name_en}
                    onChange={(e) => setDraft({ ...draft, name_en: e.target.value })}
                    disabled={!canManage}
                    dir="ltr"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>{isAr ? 'اللغة' : 'Language'}</Label>
                    <StyledSelect
                      size="sm"
                      value={draft.language_mode}
                      disabled={!canManage}
                      onChange={(e) =>
                        setDraft({ ...draft, language_mode: e.target.value as PrintTemplateDto['language_mode'] })
                      }
                    >
                      <option value="bilingual">{isAr ? 'ثنائي اللغة' : 'Bilingual'}</option>
                      <option value="ar">{isAr ? 'عربي فقط' : 'Arabic'}</option>
                      <option value="en">{isAr ? 'إنجليزي فقط' : 'English'}</option>
                    </StyledSelect>
                  </div>
                  <div className="space-y-1">
                    <Label>{isAr ? 'اللون الأساسي' : 'Primary Color'}</Label>
                    <input
                      type="color"
                      value={draft.schema_json.theme.primary_color}
                      disabled={!canManage}
                      onChange={(e) =>
                        updateSchema((s) => ({ ...s, theme: { ...s.theme, primary_color: e.target.value } }))
                      }
                      className="h-9 w-full cursor-pointer rounded-brand border border-edge-default bg-surface-card p-1"
                    />
                  </div>
                </div>

                {/* Private Stamp & Signature Uploads */}
                <div className="space-y-2 border-t border-edge-subtle pt-3">
                  <Label className="flex items-center gap-1.5 text-xs">
                    <Upload className="h-3.5 w-3.5" />
                    {isAr ? 'صورة الختم الرسمي (معزولة)' : 'Company Stamp Image'}
                  </Label>
                  <Input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={!canManage || uploadingAsset}
                    onChange={(e) => void handleAssetUpload('stamp_file_id', e.target.files?.[0] ?? null)}
                  />
                  {draft.stamp_file_id && (
                    <Badge variant="success">{isAr ? 'مرفق ختم مرتبط' : 'Stamp attached'}</Badge>
                  )}

                  <Label className="flex items-center gap-1.5 pt-1 text-xs">
                    <Upload className="h-3.5 w-3.5" />
                    {isAr ? 'صورة التوقيع المعتمد (معزولة)' : 'Signature Image'}
                  </Label>
                  <Input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={!canManage || uploadingAsset}
                    onChange={(e) => void handleAssetUpload('signature_file_id', e.target.files?.[0] ?? null)}
                  />
                  {draft.signature_file_id && (
                    <Badge variant="success">{isAr ? 'توقيع مرتبط' : 'Signature attached'}</Badge>
                  )}
                </div>
              </div>
            </SectionCard>

            {selectedBlock && (
              <SectionCard
                title={
                  isAr
                    ? `خصائص: ${blockLabel(selectedBlock.type, true)}`
                    : `Block: ${blockLabel(selectedBlock.type, false)}`
                }
              >
                <div className="space-y-3 text-xs">
                  {selectedBlock.type === 'items_table' && (
                    <div className="space-y-2">
                      <p className="font-semibold text-ink-secondary">
                        {isAr ? 'الأعمدة المرئية في الجدول' : 'Visible Table Columns'}
                      </p>
                      {TABLE_COLUMNS.map((col) => {
                        const cols = Array.isArray(selectedBlock.props.columns)
                          ? (selectedBlock.props.columns as string[])
                          : [];
                        const checked = cols.includes(col.key);
                        return (
                          <div key={col.key} className="flex items-center justify-between gap-2 py-0.5">
                            <span>{isAr ? col.labelAr : col.labelEn}</span>
                            <Switch
                              size="sm"
                              checked={checked}
                              disabled={!canManage}
                              data-testid={`col-toggle-${col.key}`}
                              aria-label={isAr ? col.labelAr : col.labelEn}
                              onCheckedChange={() => toggleTableColumn(col.key)}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {selectedBlock.type === 'totals_and_qr' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 py-0.5">
                        <span>{isAr ? 'إظهار رمز الاستجابة الضريبي' : 'Show Tax QR Code'}</span>
                        <Switch
                          size="sm"
                          checked={selectedBlock.props.show_qr !== false}
                          disabled={!canManage}
                          aria-label={isAr ? 'إظهار رمز الاستجابة الضريبي' : 'Show Tax QR Code'}
                          onCheckedChange={(checked) => updateSelectedBlockProps({ show_qr: checked })}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 py-0.5">
                        <span>{isAr ? 'إظهار المدفوع والمتبقي' : 'Show Paid & Balance'}</span>
                        <Switch
                          size="sm"
                          checked={selectedBlock.props.show_paid_balance !== false}
                          disabled={!canManage}
                          aria-label={isAr ? 'إظهار المدفوع والمتبقي' : 'Show Paid & Balance'}
                          onCheckedChange={(checked) => updateSelectedBlockProps({ show_paid_balance: checked })}
                        />
                      </div>
                    </div>
                  )}

                  {selectedBlock.type === 'footer_notes' && (
                    <div className="space-y-2">
                      <Label>{isAr ? 'نص التذييل (عربي)' : 'Footer Text (AR)'}</Label>
                      <Input
                        value={String(selectedBlock.props.text_ar ?? '')}
                        disabled={!canManage}
                        onChange={(e) => updateSelectedBlockProps({ text_ar: e.target.value })}
                      />
                      <Label>{isAr ? 'نص التذييل (إنجليزي)' : 'Footer Text (EN)'}</Label>
                      <Input
                        value={String(selectedBlock.props.text_en ?? '')}
                        disabled={!canManage}
                        dir="ltr"
                        onChange={(e) => updateSelectedBlockProps({ text_en: e.target.value })}
                      />
                    </div>
                  )}

                  {selectedBlock.type === 'bank_details' && (
                    <div className="space-y-2">
                      <Label>{isAr ? 'اسم البنك' : 'Bank Name'}</Label>
                      <Input
                        value={String(selectedBlock.props.bank_name ?? '')}
                        disabled={!canManage}
                        onChange={(e) => updateSelectedBlockProps({ bank_name: e.target.value })}
                      />
                      <Label>IBAN</Label>
                      <Input
                        value={String(selectedBlock.props.iban ?? '')}
                        disabled={!canManage}
                        dir="ltr"
                        onChange={(e) => updateSelectedBlockProps({ iban: e.target.value })}
                      />
                    </div>
                  )}

                  {selectedBlock.type === 'company_header' && (
                    <div className="space-y-2">
                      {(
                        [
                          { key: 'show_logo', ar: 'إظهار الشعار', en: 'Show Logo' },
                          { key: 'show_vat', ar: 'إظهار الرقم الضريبي', en: 'Show VAT Number' },
                          { key: 'show_cr', ar: 'إظهار السجل التجاري', en: 'Show CR Number' },
                          { key: 'show_address', ar: 'إظهار العنوان', en: 'Show Address' },
                        ] as const
                      ).map((flag) => (
                        <div key={flag.key} className="flex items-center justify-between gap-2 py-0.5">
                          <span>{isAr ? flag.ar : flag.en}</span>
                          <Switch
                            size="sm"
                            checked={selectedBlock.props[flag.key] !== false}
                            disabled={!canManage}
                            aria-label={isAr ? flag.ar : flag.en}
                            onCheckedChange={(checked) => updateSelectedBlockProps({ [flag.key]: checked })}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </SectionCard>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
