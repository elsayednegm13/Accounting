import * as React from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  formatLocalIsoDate,
  GCC_TAX_PRESETS,
  tBusiness,
  type AppLocale,
  type GccCurrency,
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
  SmartLineItemsGrid,
  SmartSelect,
  StyledSelect,
  createEmptyLineItem,
  notify,
  type SmartLineItemRow,
} from '@accounting/ui';
import {
  tenantApi,
  type ContactDto,
  type CostCenterDto,
  type InvoiceDto,
  type ItemDto,
} from '../../../lib/api';

function taxRateFromCode(code: string): string {
  const preset = GCC_TAX_PRESETS.find((p) => p.code === code);
  return preset ? String(preset.rate) : '0';
}

export interface InvoiceFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contacts: ContactDto[];
  items: ItemDto[];
  costCenters: CostCenterDto[];
  currency: GccCurrency;
  locale: string;
  appLocale: AppLocale;
  isAr: boolean;
  canPost: boolean;
  activeBranchFilter?: string;
  onCustomerCreated: (contact: ContactDto) => void;
  onCreated: (invoice: InvoiceDto) => Promise<void> | void;
}

export function InvoiceFormModal({
  open,
  onOpenChange,
  contacts,
  items,
  costCenters,
  currency,
  locale,
  appLocale,
  isAr,
  canPost,
  activeBranchFilter,
  onCustomerCreated,
  onCreated,
}: InvoiceFormModalProps): React.JSX.Element {
  const [invoiceType, setInvoiceType] = React.useState<'b2b' | 'b2c'>('b2b');
  const [contactId, setContactId] = React.useState<string | null>(null);
  const [costCenterId, setCostCenterId] = React.useState<string | null>(null);
  const [issueDate, setIssueDate] = React.useState(() => formatLocalIsoDate());
  const [dueDate, setDueDate] = React.useState('');
  const [notesAr, setNotesAr] = React.useState('');
  const [rows, setRows] = React.useState<SmartLineItemRow[]>([createEmptyLineItem('VAT_15')]);
  const [saving, setSaving] = React.useState(false);

  const customerOptions = React.useMemo(
    () =>
      contacts.map((c) => ({
        value: c.id,
        label: isAr ? c.name_ar : c.name_en,
        subtitle: `${c.code}${c.vat_number ? ` · ${tBusiness('vatNumber', appLocale)} ${c.vat_number}` : ''}`,
      })),
    [contacts, isAr, appLocale]
  );

  const costCenterOptions = React.useMemo(
    () =>
      costCenters.map((cc) => ({
        value: cc.id,
        label: isAr ? cc.name_ar : cc.name_en,
        sublabel: cc.code,
      })),
    [costCenters, isAr]
  );

  const handleQuickCreateCustomer = async (query: string): Promise<void> => {
    try {
      const res = await tenantApi.createContact({ type: 'customer', name_ar: query });
      onCustomerCreated(res.contact);
      setContactId(res.contact.id);
      notify.success(isAr ? `تم إنشاء العميل "${query}"` : `Created customer "${query}"`);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر الإنشاء السريع' : 'Quick create failed');
    }
  };

  const handleCreateInvoice = async (postImmediately: boolean): Promise<void> => {
    if (!contactId) {
      notify.warning(isAr ? 'اختر العميل أولاً' : 'Please select a customer');
      return;
    }
    const validLines = rows.filter((r) => r.description.trim() !== '');
    if (validLines.length === 0) {
      notify.warning(isAr ? 'أضف بنداً واحداً على الأقل' : 'Add at least one line item');
      return;
    }

    setSaving(true);
    try {
      const res = await tenantApi.createInvoice({
        ...(activeBranchFilter ? { branch_id: activeBranchFilter } : {}),
        contact_id: contactId,
        ...(costCenterId ? { cost_center_id: costCenterId } : {}),
        invoice_type: invoiceType,
        issue_date: issueDate,
        due_date: dueDate || undefined,
        notes_ar: notesAr.trim() || undefined,
        post_immediately: postImmediately,
        lines: validLines.map((r) => ({
          description: r.description.trim(),
          quantity: r.quantity || '1',
          unit_price: r.unitPrice || '0',
          discount_type: r.discountType,
          discount_value: r.discountValue || '0',
          tax_rate: taxRateFromCode(r.taxCode),
        })),
      });
      notify.success(
        postImmediately
          ? isAr
            ? `تم اعتماد وترحيل الفاتورة الضريبية (${res.invoice.invoice_number}) وتوليد رمز الاستجابة الضريبي`
            : `Posted tax invoice ${res.invoice.invoice_number}`
          : isAr
            ? 'تم حفظ مسودة الفاتورة'
            : 'Invoice draft saved'
      );
      onOpenChange(false);
      setRows([createEmptyLineItem('VAT_15')]);
      setNotesAr('');
      setCostCenterId(null);
      await onCreated(res.invoice);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إنشاء الفاتورة' : 'Failed to create invoice');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl" className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{isAr ? 'إنشاء فاتورة ضريبية جديدة' : 'New Certified Tax Invoice'}</DialogTitle>
          <DialogDescription>
            {isAr
              ? 'حساب فوري ودقيق لضريبة القيمة المضافة والإجماليات دون أي أخطاء تقريب.'
              : 'Exact 4-decimal tax and line totals calculation.'}
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div className="space-y-1.5">
                <Label>{isAr ? 'نوع الفاتورة' : 'Invoice Type'}</Label>
                <StyledSelect
                  aria-label={isAr ? 'نوع الفاتورة' : 'Invoice Type'}
                  value={invoiceType}
                  onChange={(e) => setInvoiceType(e.target.value as 'b2b' | 'b2c')}
                >
                  <option value="b2b">
                    {isAr ? 'فاتورة منشآت — ضريبية قياسية' : 'Business Invoice — Standard Tax'}
                  </option>
                  <option value="b2c">
                    {isAr ? 'فاتورة مبسطة — للأفراد والمبيعات المباشرة' : 'Simplified Invoice — Consumer'}
                  </option>
                </StyledSelect>
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label required>{isAr ? 'العميل' : 'Customer'}</Label>
                <SmartSelect
                  options={customerOptions}
                  value={contactId}
                  onChange={(val) => setContactId(val)}
                  onQuickCreate={handleQuickCreateCustomer}
                  placeholder={isAr ? 'اختر أو أنشئ عميلاً...' : 'Select or create customer...'}
                  aria-label={isAr ? 'اختيار العميل' : 'Select customer'}
                  quickCreateLabel={(q) => (isAr ? `+ إنشاء عميل "${q}"` : `+ Quick Create "${q}"`)}
                />
              </div>
              <div className="space-y-1.5">
                <Label required>{isAr ? 'تاريخ الإصدار' : 'Issue Date'}</Label>
                <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required dir="ltr" />
              </div>
            </div>

            {items.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-edge-subtle bg-surface-muted/40 p-2.5 text-xs">
                <span className="font-medium text-ink-secondary">{isAr ? 'إضافة صنف:' : 'Quick add item:'}</span>
                {items.slice(0, 6).map((item) => (
                  <Button
                    key={item.id}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setRows((prev) => [
                        ...prev.filter((r) => r.description.trim() !== ''),
                        {
                          ...createEmptyLineItem('VAT_15'),
                          description: isAr ? item.name_ar : item.name_en,
                          unitPrice: item.sale_price,
                        },
                      ])
                    }
                  >
                    + {isAr ? item.name_ar : item.name_en}
                  </Button>
                ))}
              </div>
            )}

            <SmartLineItemsGrid rows={rows} onChange={setRows} currency={currency} locale={locale} />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>{isAr ? 'تاريخ الاستحقاق' : 'Due Date'}</Label>
                <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} dir="ltr" />
              </div>
              <div className="space-y-1.5">
                <Label>{isAr ? 'مركز التكلفة (اختياري)' : 'Cost Center (Optional)'}</Label>
                <SmartCombobox
                  aria-label={isAr ? 'مركز التكلفة' : 'Cost Center'}
                  options={costCenterOptions}
                  value={costCenterId}
                  onChange={setCostCenterId}
                  clearable
                  placeholder={isAr ? 'بدون مركز تكلفة' : 'None'}
                  searchPlaceholder={isAr ? 'ابحث في مراكز التكلفة...' : 'Search cost centers...'}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{isAr ? 'ملاحظات الفاتورة' : 'Invoice Notes'}</Label>
                <Input value={notesAr} onChange={(e) => setNotesAr(e.target.value)} />
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={saving}
              data-testid="save-invoice-draft-btn"
              onClick={() => void handleCreateInvoice(false)}
            >
              {isAr ? 'حفظ كمسودة' : 'Save Draft'}
            </Button>
            {canPost && (
              <Button
                type="button"
                loading={saving}
                data-testid="save-post-invoice-btn"
                onClick={() => void handleCreateInvoice(true)}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{isAr ? 'حفظ واعتماد الفاتورة' : 'Save & Post Invoice'}</span>
              </Button>
            )}
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
