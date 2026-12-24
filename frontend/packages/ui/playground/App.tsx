import * as React from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CheckCircle2,
  CreditCard,
  FileText,
  Flame,
  Languages,
  LayoutDashboard,
  MessageSquare,
  Moon,
  MoreHorizontal,
  Palette,
  Paperclip,
  PanelRightOpen,
  Receipt,
  Sun,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { GccCurrency } from '@accounting/shared';
import {
  AppShell,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  FinancialAmount,
  Grid,
  GridItem,
  Input,
  KpiCard,
  Label,
  notify,
  PageHeader,
  SectionCard,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Skeleton,
  SmartLineItemsGrid,
  SmartSelect,
  SmartStatButtons,
  StatusRibbon,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  useAccountingUi,
  type DataTableColumn,
  type SmartLineItemRow,
  type SmartSelectOption,
} from '../src/index';

interface SampleInvoice {
  id: string;
  number: string;
  customerAr: string;
  customerEn: string;
  date: string;
  status: 'draft' | 'posted' | 'paid';
  total: string;
}

const BRAND_PRESETS = [
  { nameAr: 'زمردي (افتراضي)', nameEn: 'Emerald', hex: '#0F766E' },
  { nameAr: 'أزرق ملكي', nameEn: 'Royal Blue', hex: '#1D4ED8' },
  { nameAr: 'بنفسجي', nameEn: 'Indigo', hex: '#4F46E5' },
  { nameAr: 'أحمر قرمزي', nameEn: 'Crimson', hex: '#BE123C' },
  { nameAr: 'أصفر ضعيف التباين', nameEn: 'Low Contrast Yellow', hex: '#FDE047' },
  { nameAr: 'كحلي داكن جداً', nameEn: 'Very Dark Navy', hex: '#0F172A' },
] as const;

const INITIAL_CUSTOMERS: SmartSelectOption[] = [
  { value: 'cust-1', label: 'شركة أفق للتجارة | Ofoq Trading', subtitle: 'VAT: 310123456700003' },
  { value: 'cust-2', label: 'مقهى نجد المختص | Najd Specialty Cafe', subtitle: 'VAT: 310987654300003' },
  { value: 'cust-3', label: 'مؤسسة ركائز التقنية | Rakaiz Tech', subtitle: 'VAT: 300555666700003' },
];

const INITIAL_LINES: SmartLineItemRow[] = [
  {
    id: 'demo-1',
    description: 'اشتراك النظام المحاسبي السحابي — باقة الأعمال',
    quantity: '2',
    unitPrice: '499.95',
    discountType: 'percentage',
    discountValue: '10',
    taxCode: 'VAT_15',
  },
  {
    id: 'demo-2',
    description: 'تجهيز وربط الفوترة الإلكترونية ZATCA',
    quantity: '1',
    unitPrice: '1250.00',
    discountType: 'fixed',
    discountValue: '50',
    taxCode: 'VAT_15',
  },
  {
    id: 'demo-3',
    description: 'خدمة استشارية معفاة من الضريبة',
    quantity: '3',
    unitPrice: '100.00',
    discountType: 'none',
    discountValue: '0',
    taxCode: 'EXEMPT',
  },
];

const SAMPLE_INVOICES: SampleInvoice[] = [
  { id: '1', number: 'INV-2026-0001', customerAr: 'شركة أفق للتجارة', customerEn: 'Ofoq Trading', date: '2026-12-20', status: 'paid', total: '14950.0000' },
  { id: '2', number: 'INV-2026-0002', customerAr: 'مقهى نجد المختص', customerEn: 'Najd Cafe', date: '2026-12-21', status: 'posted', total: '4325.7500' },
  { id: '3', number: 'INV-2026-0003', customerAr: 'مؤسسة ركائز التقنية', customerEn: 'Rakaiz Tech', date: '2026-12-22', status: 'draft', total: '8900.5000' },
  { id: '4', number: 'CN-2026-0001', customerAr: 'شركة أفق للتجارة', customerEn: 'Ofoq Trading', date: '2026-12-23', status: 'posted', total: '-1150.0000' },
];

export function PlaygroundApp(): React.JSX.Element {
  const {
    direction,
    toggleDirection,
    resolvedTheme,
    setThemeMode,
    brandTheme,
    setBrandTheme,
    brandEvaluation,
  } = useAccountingUi();

  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';

  const [currency, setCurrency] = React.useState<GccCurrency>('SAR');
  const [taxInclusive, setTaxInclusive] = React.useState(false);
  const [invoiceStatus, setInvoiceStatus] = React.useState<'draft' | 'posted' | 'paid'>('posted');
  const [customers, setCustomers] = React.useState<SmartSelectOption[]>(INITIAL_CUSTOMERS);
  const [selectedCustomer, setSelectedCustomer] = React.useState<string | null>('cust-1');
  const [lines, setLines] = React.useState<SmartLineItemRow[]>(INITIAL_LINES);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const handleQuickCreateCustomer = (query: string): void => {
    const newOption: SmartSelectOption = {
      value: `cust-${Date.now()}`,
      label: query,
      subtitle: isAr ? 'تم الإنشاء السريع الآن' : 'Quick-created just now',
    };
    setCustomers((prev) => [newOption, ...prev]);
    setSelectedCustomer(newOption.value);
    notify.success(
      isAr ? `تم إنشاء العميل "${query}" وتحديده فوراً` : `Customer "${query}" created and selected`
    );
  };

  const tableColumns = React.useMemo<DataTableColumn<SampleInvoice>[]>(
    () => [
      {
        key: 'number',
        header: isAr ? 'رقم المستند' : 'Document #',
        sortable: true,
        cell: (row) => <span className="font-semibold tabular-nums">{row.number}</span>,
      },
      {
        key: 'customer',
        header: isAr ? 'العميل' : 'Customer',
        sortable: true,
        accessor: (row) => (isAr ? row.customerAr : row.customerEn),
      },
      {
        key: 'date',
        header: isAr ? 'التاريخ' : 'Date',
        sortable: true,
        cell: (row) => <span className="tabular-nums text-ink-secondary">{row.date}</span>,
      },
      {
        key: 'status',
        header: isAr ? 'الحالة' : 'Status',
        sortable: true,
        cell: (row) => {
          const variant =
            row.status === 'paid' ? 'success' : row.status === 'posted' ? 'brand' : 'warning';
          const label =
            row.status === 'paid'
              ? isAr ? 'مدفوعة' : 'Paid'
              : row.status === 'posted'
                ? isAr ? 'مرحّلة' : 'Posted'
                : isAr ? 'مسودة' : 'Draft';
          return <Badge variant={variant}>{label}</Badge>;
        },
      },
      {
        key: 'total',
        header: isAr ? 'الإجمالي' : 'Total',
        sortable: true,
        numeric: true,
        accessor: (row) => Number(row.total),
        cell: (row) => (
          <FinancialAmount
            amount={row.total}
            currency={currency}
            locale={locale}
            highlightSign
          />
        ),
      },
    ],
    [currency, isAr, locale]
  );

  const sidebarContent = (
    <div className="flex flex-col gap-1">
      {[
        { icon: LayoutDashboard, labelAr: 'لوحة المعاينة', labelEn: 'UI Overview', active: true },
        { icon: Receipt, labelAr: 'الفواتير و ZATCA', labelEn: 'Invoices & ZATCA', active: false },
        { icon: BookOpen, labelAr: 'القيود اليومية', labelEn: 'Journal Entries', active: false },
        { icon: Wallet, labelAr: 'الخزينة والسيولة', labelEn: 'Treasury & Cash', active: false },
      ].map((item) => (
        <button
          key={item.labelEn}
          type="button"
          className={`flex w-full items-center gap-2.5 rounded-brand px-3 py-2 text-start text-sm font-medium transition-colors cursor-pointer ${
            item.active
              ? 'bg-brand-primary-soft text-brand-primary-soft-foreground'
              : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary'
          }`}
        >
          <item.icon className="h-4 w-4 shrink-0" />
          <span className="truncate">{isAr ? item.labelAr : item.labelEn}</span>
        </button>
      ))}
    </div>
  );

  const topbarContent = (
    <div className="flex w-full flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <Badge variant="brand">@accounting/ui v0.2</Badge>
        <span className="hidden text-xs text-ink-secondary sm:inline">
          {isAr ? 'بيئة المعاينة التفاعلية لنظام التصميم الموحد' : 'Interactive Design System Playground'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {/* Live Brand Color Picker */}
        <label className="inline-flex items-center gap-2 rounded-brand border border-edge-strong bg-surface-card px-2.5 py-1 text-xs font-medium text-ink-primary cursor-pointer">
          <Palette className="h-3.5 w-3.5 text-brand-primary" />
          <span>{isAr ? 'لون الهوية' : 'Brand'}</span>
          <input
            type="color"
            value={brandTheme.primary}
            onChange={(e) => setBrandTheme({ ...brandTheme, primary: e.target.value })}
            aria-label="Brand primary color"
            className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>

        {/* Currency Switcher */}
        <select
          value={currency}
          onChange={(e) => setCurrency(e.target.value as GccCurrency)}
          aria-label="Currency"
          className="h-8 rounded-brand border border-edge-strong bg-surface-card px-2 text-xs font-medium text-ink-primary"
        >
          <option value="SAR">SAR</option>
          <option value="AED">AED</option>
          <option value="KWD">KWD (3dp)</option>
          <option value="BHD">BHD (3dp)</option>
          <option value="QAR">QAR</option>
          <option value="OMR">OMR (3dp)</option>
          <option value="USD">USD</option>
        </select>

        {/* RTL / LTR Toggle */}
        <Button variant="outline" size="sm" onClick={toggleDirection}>
          <Languages className="h-3.5 w-3.5" />
          {isAr ? 'English (LTR)' : 'العربية (RTL)'}
        </Button>

        {/* Dark / Light Toggle */}
        <Button
          variant="outline"
          size="sm"
          onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
        >
          {resolvedTheme === 'dark' ? (
            <>
              <Sun className="h-3.5 w-3.5" />
              {isAr ? 'نهاري' : 'Light'}
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5" />
              {isAr ? 'ليلي' : 'Dark'}
            </>
          )}
        </Button>
      </div>
    </div>
  );

  return (
    <AppShell
      sidebar={sidebarContent}
      sidebarHeader={
        <div className="flex items-center gap-2 font-bold text-ink-primary">
          <span className="flex h-7 w-7 items-center justify-center rounded-brand bg-brand-primary text-xs text-brand-primary-foreground">
            AC
          </span>
          <span className="truncate text-sm">Accounting UI</span>
        </div>
      }
      topbar={topbarContent}
    >
      <PageHeader
        title={isAr ? 'فاتورة ضريبية — INV-2026-0042' : 'Tax Invoice — INV-2026-0042'}
        subtitle={
          isAr
            ? 'معاينة شاملة لنظام الشبكة، الهوية الديناميكية، الحقول الذكية بنمط Odoo، والحسابات المالية الدقيقة.'
            : 'Live showcase of CSS Grid, dynamic branding, Odoo-style smart fields, and decimal-safe financial math.'
        }
        breadcrumbs={[
          { label: isAr ? 'الرئيسية' : 'Home' },
          { label: isAr ? 'المبيعات' : 'Sales' },
          { label: 'INV-2026-0042' },
        ]}
        statusRibbon={
          <StatusRibbon
            currentStepId={invoiceStatus}
            onStepClick={(id) => setInvoiceStatus(id as 'draft' | 'posted' | 'paid')}
            steps={[
              { id: 'draft', label: isAr ? 'مسودة' : 'Draft' },
              { id: 'posted', label: isAr ? 'مرحّلة' : 'Posted' },
              { id: 'paid', label: isAr ? 'مدفوعة' : 'Paid' },
            ]}
          />
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                notify.info(
                  isAr ? 'تم إرسال إشعار Sonner تجريبي بنجاح' : 'Sample Sonner toast triggered'
                )
              }
            >
              <Bell className="h-3.5 w-3.5" />
              {isAr ? 'تجربة Toast' : 'Test Toast'}
            </Button>
            <Button variant="primary" size="sm" onClick={() => setConfirmOpen(true)}>
              {isAr ? 'اعتماد وترحيل الفاتورة' : 'Post Invoice'}
            </Button>
          </>
        }
      />

      <Grid cols={12} gap="lg">
        {/* WCAG Brand Theme Evaluation Panel */}
        <GridItem colSpan={12}>
          <SectionCard
            title={isAr ? 'محرك الهوية وفحص التباين التلقائي (WCAG Contrast Guard)' : 'Dynamic Brand Theme & WCAG Contrast Guard'}
            description={
              isAr
                ? 'جرّب تغيير لون الشركة للتحقق من تحديث متغيرات CSS وفحص تباين الألوان في الوضعين النهاري والليلي.'
                : 'Switch brand presets to inspect live CSS variables and WCAG AA contrast checks in light and dark modes.'
            }
            headerAction={
              <Badge
                variant={
                  brandEvaluation.status === 'pass'
                    ? 'success'
                    : brandEvaluation.status === 'warning'
                      ? 'warning'
                      : 'danger'
                }
              >
                {brandEvaluation.status === 'pass' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
                WCAG {brandEvaluation.level} ({brandEvaluation.foregroundContrast}:1)
              </Badge>
            }
          >
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {BRAND_PRESETS.map((preset) => (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => setBrandTheme({ ...brandTheme, primary: preset.hex })}
                    className={`inline-flex items-center gap-2 rounded-brand border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      brandEvaluation.hex === preset.hex.toUpperCase()
                        ? 'border-brand-primary bg-brand-primary-soft text-brand-primary-soft-foreground'
                        : 'border-edge-strong bg-surface-card text-ink-primary hover:bg-surface-muted'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-black/15"
                      style={{ backgroundColor: preset.hex }}
                    />
                    <span>{isAr ? preset.nameAr : preset.nameEn}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-4 text-xs text-ink-secondary tabular-nums">
                <span>Hex: <strong className="text-ink-primary">{brandEvaluation.hex}</strong></span>
                <span>Foreground: <strong className="text-ink-primary">{brandEvaluation.recommendedForeground}</strong></span>
                <span>Button Ratio: <strong className="text-ink-primary">{brandEvaluation.foregroundContrast}:1</strong></span>
                <span>Light Surface: <strong className="text-ink-primary">{brandEvaluation.lightSurfaceContrast}:1</strong></span>
                <span>Dark Surface: <strong className="text-ink-primary">{brandEvaluation.darkSurfaceContrast}:1</strong></span>
              </div>

              {brandEvaluation.warnings.length > 0 && (
                <div className="flex flex-col gap-1.5 rounded-brand border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  {brandEvaluation.warnings.map((w) => (
                    <div key={w.code} className="flex items-start gap-2 text-start">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{isAr ? w.ar : w.en}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </SectionCard>
        </GridItem>

        {/* Financial KPI Cards */}
        <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
          <KpiCard
            title={isAr ? 'صافي التدفق النقدي' : 'Net Cash Flow'}
            value={<FinancialAmount amount="284500.50" currency={currency} locale={locale} highlightSign />}
            trend={{ direction: 'up', label: '+14.2%' }}
            subtitle={isAr ? 'آخر 30 يوماً' : 'Last 30 days'}
            icon={<TrendingUp className="h-4 w-4" />}
          />
        </GridItem>
        <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
          <KpiCard
            title={isAr ? 'معدل الحرق الشهري' : 'Monthly Burn Rate'}
            value={<FinancialAmount amount="-42800.00" currency={currency} locale={locale} />}
            trend={{ direction: 'down', label: '-6.1%' }}
            subtitle={isAr ? 'متوسط 3 أشهر' : '3-mo average'}
            icon={<Flame className="h-4 w-4" />}
          />
        </GridItem>
        <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
          <KpiCard
            title={isAr ? 'المدة النقدية المتوقعة (Runway)' : 'Cash Runway'}
            value={isAr ? '14.5 شهر' : '14.5 mos'}
            trend={{ direction: 'up', label: isAr ? 'آمن' : 'Healthy' }}
            subtitle={isAr ? 'السيولة المتاحة' : 'Available cash'}
            icon={<Wallet className="h-4 w-4" />}
          />
        </GridItem>
        <GridItem colSpan={12} smColSpan={6} lgColSpan={3}>
          <KpiCard
            title={isAr ? 'ضريبة القيمة المضافة المستحقة' : 'VAT Payable (15%)'}
            value={<FinancialAmount amount="18420.75" currency={currency} locale={locale} />}
            trend={{ direction: 'neutral', label: 'Q4' }}
            subtitle={isAr ? 'جاهز لإقرار ZATCA' : 'ZATCA return ready'}
            icon={<Receipt className="h-4 w-4" />}
          />
        </GridItem>

        {/* Odoo-Style Smart Document Workbench */}
        <GridItem colSpan={12}>
          <SectionCard
            title={isAr ? 'محرر المستند الذكي (Odoo-Style Smart Components)' : 'Odoo-Style Smart Document Editor'}
            description={
              isAr
                ? 'SmartStatButtons + SmartSelect مع الإنشاء السريع + SmartLineItemsGrid بالحسابات العشرية الدقيقة.'
                : 'SmartStatButtons + SmartSelect with inline Quick Create + decimal-safe SmartLineItemsGrid.'
            }
            headerAction={
              <SmartStatButtons
                items={[
                  {
                    id: 'journals',
                    label: isAr ? 'القيود اليومية' : 'Journal Entries',
                    value: 2,
                    icon: <BookOpen className="h-4 w-4" />,
                    onClick: () => notify.info(isAr ? 'عرض القيود اليومية المرتبطة' : 'Viewing linked journal entries'),
                  },
                  {
                    id: 'payments',
                    label: isAr ? 'الدفعات' : 'Payments',
                    value: 1,
                    icon: <CreditCard className="h-4 w-4" />,
                    onClick: () => notify.info(isAr ? 'عرض الدفعات المسجلة' : 'Viewing linked payments'),
                  },
                  {
                    id: 'attachments',
                    label: isAr ? 'المرفقات' : 'Attachments',
                    value: 3,
                    icon: <Paperclip className="h-4 w-4" />,
                    onClick: () => notify.info(isAr ? 'فتح المرفقات المعزولة' : 'Opening isolated attachments'),
                  },
                  {
                    id: 'chatter',
                    label: isAr ? 'المحادثات' : 'Chatter',
                    value: 5,
                    icon: <MessageSquare className="h-4 w-4" />,
                    onClick: () => notify.info(isAr ? 'فتح سجل محادثات المستند' : 'Opening document chatter'),
                  },
                ]}
              />
            }
          >
            <Grid cols={12} gap="md" className="mb-5">
              <GridItem colSpan={12} mdColSpan={6}>
                <Label htmlFor="demo-customer" required className="mb-1.5">
                  {isAr ? 'العميل (اكتب اسماً غير موجود لتجربة الإنشاء السريع)' : 'Customer (type any new name to try Quick Create)'}
                </Label>
                <SmartSelect
                  id="demo-customer"
                  options={customers}
                  value={selectedCustomer}
                  onChange={(val) => setSelectedCustomer(val)}
                  onQuickCreate={handleQuickCreateCustomer}
                  placeholder={isAr ? 'ابحث عن عميل أو أنشئ جديداً...' : 'Search customer or quick-create...'}
                  quickCreateLabel={(q) =>
                    isAr ? `+ إنشاء سريع للعميل "${q}"` : `+ Quick Create "${q}"`
                  }
                />
              </GridItem>

              <GridItem colSpan={12} mdColSpan={3}>
                <Label htmlFor="demo-ref" className="mb-1.5">
                  {isAr ? 'الرقم المرجعي' : 'Reference'}
                </Label>
                <Input id="demo-ref" defaultValue="PO-99410" />
              </GridItem>

              <GridItem colSpan={12} mdColSpan={3} className="flex items-end">
                <label className="inline-flex h-9 w-full items-center gap-2 rounded-brand border border-edge-strong bg-surface-muted/40 px-3 text-xs font-medium text-ink-primary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taxInclusive}
                    onChange={(e) => setTaxInclusive(e.target.checked)}
                    className="h-4 w-4 accent-brand-primary"
                  />
                  <span>{isAr ? 'الأسعار شاملة الضريبة (POS)' : 'Tax-Inclusive Pricing'}</span>
                </label>
              </GridItem>
            </Grid>

            <SmartLineItemsGrid
              rows={lines}
              onChange={setLines}
              currency={currency}
              locale={locale}
              taxInclusive={taxInclusive}
            />
          </SectionCard>
        </GridItem>

        {/* Modals, Drawer, Sonner & DataTable Showcase */}
        <GridItem colSpan={12} lgColSpan={5}>
          <SectionCard
            title={isAr ? 'اختبار التمرير (Dialog / Sheet) والإشعارات' : 'Flex-Scroll Dialog, Sheet & Toasts'}
            description={
              isAr
                ? 'تحقق من ثبات الرأس والتذييل وسلاسة التمرير الداخلي للمحتوى الطويل.'
                : 'Verify sticky header/footer and inner scroll integrity on long content.'
            }
          >
            <Tabs defaultValue="overlays">
              <TabsList>
                <TabsTrigger value="overlays">{isAr ? 'النوافذ المنبثقة' : 'Overlays'}</TabsTrigger>
                <TabsTrigger value="toasts">{isAr ? 'إشعارات Sonner' : 'Toasts'}</TabsTrigger>
                <TabsTrigger value="states">{isAr ? 'حالات التحميل' : 'States'}</TabsTrigger>
              </TabsList>

              <TabsContent value="overlays" className="flex flex-wrap gap-2">
                {/* Long-Content Dialog */}
                <Dialog>
                  <DialogTrigger asChild>
                    <Button variant="primary" size="sm">
                      <FileText className="h-3.5 w-3.5" />
                      {isAr ? 'مودال بمحتوى طويل (Scroll Test)' : 'Long Scroll Dialog'}
                    </Button>
                  </DialogTrigger>
                  <DialogContent size="lg">
                    <DialogHeader>
                      <DialogTitle>
                        {isAr ? 'معاينة شروط الامتثال لـ ZATCA والـ Audit Log' : 'ZATCA Compliance & Audit Terms'}
                      </DialogTitle>
                      <DialogDescription>
                        {isAr
                          ? 'الرأس والتذييل ثابتان (shrink-0) والجسم الداخلي فقط يتمدد ويتمرر (min-h-0 flex-1 overflow-y-auto).'
                          : 'Header and footer remain pinned while DialogBody scrolls cleanly inside max-h-[90vh].'}
                      </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-3 text-sm text-ink-secondary">
                      {Array.from({ length: 18 }).map((_, idx) => (
                        <div
                          key={`clause-${idx}`}
                          className="rounded-brand border border-edge-subtle bg-surface-muted/40 p-3 text-start"
                        >
                          <strong className="text-ink-primary">
                            {isAr ? `البند المحاسبي #${idx + 1}` : `Accounting Clause #${idx + 1}`}
                          </strong>
                          <p className="mt-1 text-xs leading-relaxed">
                            {isAr
                              ? 'جميع القيود المحاسبية والفواتير المرحّلة محمية ضد التعديل والحذف، وتُحسب كافة المبالغ بدقة عشرية 4 خانات بدون استخدام Float.'
                              : 'All posted journal entries and invoices are strictly immutable with 4-decimal HALF_UP precision.'}
                          </p>
                        </div>
                      ))}
                    </DialogBody>
                    <DialogFooter>
                      <Button variant="outline" size="sm">
                        {isAr ? 'إغلاق' : 'Close'}
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => notify.success(isAr ? 'تمت الموافقة بنجاح' : 'Acknowledged')}
                      >
                        {isAr ? 'موافق' : 'Acknowledge'}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>

                {/* RTL/LTR Sheet Drawer */}
                <Sheet>
                  <SheetTrigger asChild>
                    <Button variant="outline" size="sm">
                      <PanelRightOpen className="h-3.5 w-3.5" />
                      {isAr ? 'فتح Drawer جانبي' : 'Open Side Sheet'}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="end">
                    <SheetHeader>
                      <SheetTitle>{isAr ? 'تفاصيل العميل السريعة' : 'Quick Customer Inspector'}</SheetTitle>
                      <SheetDescription>
                        {isAr ? 'ينفتح من الطرف المنطقي الصحيح في RTL و LTR' : 'Slides from the logical end edge in both RTL & LTR'}
                      </SheetDescription>
                    </SheetHeader>
                    <SheetBody className="flex flex-col gap-3">
                      {Array.from({ length: 10 }).map((_, idx) => (
                        <div key={`sheet-row-${idx}`} className="rounded-brand border border-edge-subtle p-3 text-xs">
                          <div className="font-semibold text-ink-primary">
                            {isAr ? `حركة مالية #${idx + 1}` : `Ledger Activity #${idx + 1}`}
                          </div>
                          <div className="mt-1 text-ink-secondary">
                            <FinancialAmount amount={(idx + 1) * 350.25} currency={currency} locale={locale} />
                          </div>
                        </div>
                      ))}
                    </SheetBody>
                    <SheetFooter>
                      <Button variant="primary" size="sm">
                        {isAr ? 'حفظ التغييرات' : 'Save Changes'}
                      </Button>
                    </SheetFooter>
                  </SheetContent>
                </Sheet>

                {/* Dropdown Menu & Tooltip */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="secondary" size="sm">
                      <MoreHorizontal className="h-3.5 w-3.5" />
                      {isAr ? 'إجراءات' : 'Actions'}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuLabel>{isAr ? 'خيارات الفاتورة' : 'Invoice Actions'}</DropdownMenuLabel>
                    <DropdownMenuItem onSelect={() => notify.info(isAr ? 'تصدير PDF عبر Gotenberg' : 'Exporting PDF')}>
                      {isAr ? 'تصدير PDF (A4)' : 'Export PDF (A4)'}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => notify.info(isAr ? 'إصدار إشعار دائن' : 'Issuing Credit Note')}>
                      {isAr ? 'إصدار إشعار دائن' : 'Issue Credit Note'}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem destructive onSelect={() => setConfirmOpen(true)}>
                      {isAr ? 'إلغاء المسودة' : 'Discard Draft'}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="sm">
                      {isAr ? 'تلميح سريع' : 'Hover Tooltip'}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {isAr ? 'جميع الأرقام تستخدم tabular-nums لمحاذاة دقيقة' : 'All numbers enforce tabular-nums'}
                  </TooltipContent>
                </Tooltip>
              </TabsContent>

              <TabsContent value="toasts" className="flex flex-wrap gap-2">
                <Button size="sm" variant="primary" onClick={() => notify.success(isAr ? 'تم ترحيل القيد المزدوج بتوازن تام' : 'Double-entry journal posted')}>
                  Success
                </Button>
                <Button size="sm" variant="destructive" onClick={() => notify.error(isAr ? 'تعذر الترحيل: الفترة المحاسبية مغلقة' : 'Period is locked')}>
                  Error
                </Button>
                <Button size="sm" variant="outline" onClick={() => notify.warning(isAr ? 'توجد 3 فواتير POS بانتظار المزامنة' : '3 offline POS orders pending sync')}>
                  Warning
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    notify.promise(
                      new Promise((res) => setTimeout(res, 900)),
                      {
                        loading: isAr ? 'جاري التحقق من ملف Excel...' : 'Running Dry-Run validation...',
                        success: isAr ? 'تم فحص 240 صفاً بدون أخطاء' : '240 rows validated cleanly',
                        error: isAr ? 'فشل التحقق' : 'Validation failed',
                      }
                    )
                  }
                >
                  Promise
                </Button>
              </TabsContent>

              <TabsContent value="states" className="flex flex-col gap-3">
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
                <EmptyState
                  title={isAr ? 'لا توجد إشعارات دائنة بعد' : 'No credit notes yet'}
                  description={isAr ? 'تظهر إشعارات الدائن المرتبطة بهذه الفاتورة هنا.' : 'Credit notes linked to this invoice appear here.'}
                />
              </TabsContent>
            </Tabs>
          </SectionCard>
        </GridItem>

        <GridItem colSpan={12} lgColSpan={7}>
          <SectionCard
            title={isAr ? 'جدول البيانات الموحد (DataTable)' : 'Unified Accounting DataTable'}
            description={
              isAr ? 'بحث فوري، فرز، ترويسة ثابتة، ومحاذاة الأرقام بـ tabular-nums.' : 'Search, sort, sticky header, and tabular-nums alignment.'
            }
          >
            <DataTable
              columns={tableColumns}
              data={SAMPLE_INVOICES}
              getRowKey={(row) => row.id}
              searchPlaceholder={isAr ? 'ابحث برقم الفاتورة أو العميل...' : 'Search document or customer...'}
              pageSize={3}
            />
          </SectionCard>
        </GridItem>
      </Grid>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={isAr ? 'تأكيد ترحيل المستند المحاسبي' : 'Confirm Accounting Document Posting'}
        description={
          isAr
            ? 'بعد الترحيل يصبح المستند غير قابل للتعديل أو الحذف وفق دستور النظام ومعايير ZATCA.'
            : 'Once posted, this document becomes strictly immutable per ZATCA & audit rules.'
        }
        confirmLabel={isAr ? 'نعم، رحّل المستند' : 'Yes, Post Document'}
        cancelLabel={isAr ? 'تراجع' : 'Cancel'}
        onConfirm={() => {
          setInvoiceStatus('posted');
          setConfirmOpen(false);
          notify.success(isAr ? 'تم ترحيل الفاتورة وتوليد القيد المحاسبي' : 'Invoice posted and journal generated');
        }}
      />
    </AppShell>
  );
}
