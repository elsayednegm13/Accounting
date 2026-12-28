import * as React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AppShell,
  BrandMark,
  Button,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DocumentPreviewCard,
  ErrorBoundary,
  FinancialAmount,
  FormField,
  Grid,
  GridItem,
  KpiCard,
  MediaDropzone,
  SaudiRiyalSymbol,
  Select,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SmartCombobox,
  SmartLineItemsGrid,
  SmartSelect,
  SmartStatButtons,
  StatusRibbon,
  StyledSelect,
  Switch,
  SwitchCard,
  ThemeProvider,
  useAccountingUi,
  type SmartComboboxOption,
  type SmartLineItemRow,
  type SmartSelectOption,
} from '../src/index';
import {
  FinancialAreaChart,
  FinancialBarChart,
  FinancialDonutChart,
} from '../src/charts';

beforeEach(() => {
  document.documentElement.dir = '';
  document.documentElement.className = '';
  document.documentElement.removeAttribute('style');
});

describe('ThemeProvider / AccountingUiProvider', () => {
  it('toggles dir="rtl"/"ltr", applies dark class, and injects --brand-primary CSS variables', async () => {
    const user = userEvent.setup();

    function Controls(): React.JSX.Element {
      const { direction, toggleDirection, resolvedTheme, setThemeMode, setBrandTheme } =
        useAccountingUi();

      return (
        <div>
          <span data-testid="dir-state">{direction}</span>
          <span data-testid="theme-state">{resolvedTheme}</span>
          <button type="button" onClick={toggleDirection}>
            Toggle Dir
          </button>
          <button type="button" onClick={() => setThemeMode('dark')}>
            Set Dark
          </button>
          <button type="button" onClick={() => setBrandTheme({ primary: '#1D4ED8', radius: '0.75rem' })}>
            Set Brand
          </button>
        </div>
      );
    }

    render(
      <ThemeProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <Controls />
      </ThemeProvider>
    );

    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--brand-primary')).toBe('#0F766E');

    await user.click(screen.getByRole('button', { name: 'Toggle Dir' }));
    expect(document.documentElement.dir).toBe('ltr');
    expect(screen.getByTestId('dir-state')).toHaveTextContent('ltr');

    // In light mode, brand hex is injected verbatim with accessible foreground
    await user.click(screen.getByRole('button', { name: 'Set Brand' }));
    expect(document.documentElement.style.getPropertyValue('--brand-primary')).toBe('#1D4ED8');
    expect(document.documentElement.style.getPropertyValue('--brand-primary-foreground')).toBe('#FFFFFF');
    expect(document.documentElement.style.getPropertyValue('--radius')).toBe('0.75rem');

    // Switching to dark mode toggles .dark class and lifts low-contrast dark-surface colors automatically
    await user.click(screen.getByRole('button', { name: 'Set Dark' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(screen.getByTestId('theme-state')).toHaveTextContent('dark');
    expect(document.documentElement.style.getPropertyValue('--brand-primary')).toMatch(/^#[0-9A-F]{6}$/);
    expect(document.documentElement.style.getPropertyValue('--brand-primary')).not.toBe('#1D4ED8');
  });
});

describe('FinancialAmount', () => {
  it('enforces tabular-nums and formats currency and negative amounts accurately', () => {
    render(
      <div>
        <FinancialAmount data-testid="positive-sar" amount="1500.5" currency="SAR" locale="ar-SA" />
        <FinancialAmount data-testid="negative-usd" amount="-420.75" currency="USD" locale="en-US" />
      </div>
    );

    const pos = screen.getByTestId('positive-sar');
    expect(pos).toHaveClass('tabular-nums');
    expect(pos).toHaveTextContent('1,500.50 ر.س');
    expect(pos).toHaveAttribute('data-amount-sign', 'positive');

    const neg = screen.getByTestId('negative-usd');
    expect(neg).toHaveClass('tabular-nums');
    expect(neg).toHaveTextContent('-$420.75');
    expect(neg).toHaveAttribute('data-amount-sign', 'negative');
    expect(neg.className).toContain('text-red-600');
  });
});

describe('SmartSelect (Odoo-Style Combobox + Quick Create)', () => {
  const options: SmartSelectOption[] = [
    { value: 'c1', label: 'Ofoq Trading', subtitle: 'Riyadh' },
    { value: 'c2', label: 'Najd Cafe', subtitle: 'Jeddah' },
    { value: 'c3', label: 'Rakaiz Tech', subtitle: 'Dammam' },
  ];

  it('supports instant search, keyboard navigation, and triggers onQuickCreate for unknown values', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();
    const handleQuickCreate = vi.fn();

    render(
      <SmartSelect
        options={options}
        value={null}
        onChange={handleChange}
        onQuickCreate={handleQuickCreate}
        placeholder="Pick customer"
      />
    );

    const input = screen.getByRole('combobox', { name: 'Pick customer' });
    await user.click(input);

    // Keyboard navigation: ArrowDown to second option ("Najd Cafe") + Enter
    await user.keyboard('{ArrowDown}{Enter}');
    expect(handleChange).toHaveBeenCalledWith('c2', options[1]);

    // Search for a non-existent customer and trigger Quick Create via Enter
    await user.click(input);
    await user.type(input, 'Al-Badr Logistics');

    const quickCreateBtn = screen.getByRole('option', { name: /\+ Quick Create "Al-Badr Logistics"/i });
    expect(quickCreateBtn).toBeInTheDocument();

    await user.keyboard('{Enter}');
    expect(handleQuickCreate).toHaveBeenCalledWith('Al-Badr Logistics');
  });
});

describe('SmartLineItemsGrid', () => {
  it('recalculates 15% VAT live, adds a new row on button click or Enter, and deletes rows', async () => {
    const user = userEvent.setup();

    function Harness(): React.JSX.Element {
      const [rows, setRows] = React.useState<SmartLineItemRow[]>([
        {
          id: 'row-1',
          description: 'Cloud License',
          quantity: '1',
          unitPrice: '100',
          discountType: 'percentage',
          discountValue: '0',
          taxCode: 'VAT_15',
        },
      ]);

      return (
        <SmartLineItemsGrid
          rows={rows}
          onChange={setRows}
          currency="SAR"
          locale="en-US"
        />
      );
    }

    render(<Harness />);

    // Initial: 1 * 100 + 15% VAT = 115.00 SAR
    expect(screen.getByTestId('summary-subtotal')).toHaveTextContent('100.00 SAR');
    expect(screen.getByTestId('summary-tax')).toHaveTextContent('15.00 SAR');
    expect(screen.getByTestId('summary-total')).toHaveTextContent('115.00 SAR');

    // Update qty to 2 and unitPrice to 250 -> 500 subtotal, 75 VAT, 575 total
    const qtyInput = screen.getByLabelText('Qty 1');
    const priceInput = screen.getByLabelText('Unit Price 1');

    await user.clear(qtyInput);
    await user.type(qtyInput, '2');
    await user.clear(priceInput);
    await user.type(priceInput, '250');

    expect(screen.getByTestId('summary-subtotal')).toHaveTextContent('500.00 SAR');
    expect(screen.getByTestId('summary-tax')).toHaveTextContent('75.00 SAR');
    expect(screen.getByTestId('summary-total')).toHaveTextContent('575.00 SAR');

    // Press Enter on last row -> appends second row automatically
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('line-row-1')).toBeInTheDocument();

    // Click Add Line button -> appends third row
    await user.click(screen.getByRole('button', { name: /Add Line/i }));
    expect(screen.getByTestId('line-row-2')).toBeInTheDocument();

    // Delete third row
    await user.click(screen.getByRole('button', { name: 'Delete line 3' }));
    expect(screen.queryByTestId('line-row-2')).not.toBeInTheDocument();
  });
});

describe('SmartStatButtons, StatusRibbon, and Flex-Scroll Dialog', () => {
  it('renders SmartStatButtons with tabular-nums values and handles clicks', async () => {
    const user = userEvent.setup();
    const onJournalClick = vi.fn();

    render(
      <SmartStatButtons
        items={[
          { id: 'je', label: 'Journal Entries', value: 12, onClick: onJournalClick },
          { id: 'pay', label: 'Payments', value: 4 },
        ]}
      />
    );

    const jeBtn = screen.getByRole('button', { name: /Journal Entries/i });
    expect(within(jeBtn).getByText('12')).toHaveClass('tabular-nums');
    await user.click(jeBtn);
    expect(onJournalClick).toHaveBeenCalledTimes(1);
  });

  it('renders StatusRibbon steps with current, completed, and upcoming states', async () => {
    const user = userEvent.setup();
    const onStepClick = vi.fn();

    render(
      <StatusRibbon
        currentStepId="posted"
        onStepClick={onStepClick}
        steps={[
          { id: 'draft', label: 'Draft' },
          { id: 'posted', label: 'Posted' },
          { id: 'paid', label: 'Paid' },
        ]}
      />
    );

    expect(screen.getByRole('button', { name: 'Draft' })).toHaveAttribute('data-status-state', 'completed');
    expect(screen.getByRole('button', { name: 'Posted' })).toHaveAttribute('data-status-state', 'current');
    expect(screen.getByRole('button', { name: 'Paid' })).toHaveAttribute('data-status-state', 'upcoming');

    await user.click(screen.getByRole('button', { name: 'Paid' }));
    expect(onStepClick).toHaveBeenCalledWith('paid');
  });

  it('enforces the flex-scroll chain (max-h-[90vh] + min-h-0 flex-1 overflow-y-auto) inside Dialog', () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Scrollable Audit Dialog</DialogTitle>
            <DialogDescription>Testing flex-scroll chain</DialogDescription>
          </DialogHeader>
          <DialogBody data-testid="scroll-body">
            {Array.from({ length: 20 }).map((_, idx) => (
              <p key={idx}>Line {idx + 1}</p>
            ))}
          </DialogBody>
          <DialogFooter>
            <button type="button">Done</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('flex', 'flex-col', 'max-h-[90vh]', 'overflow-hidden');

    const body = screen.getByTestId('scroll-body');
    expect(body).toHaveClass('min-h-0', 'flex-1', 'overflow-y-auto');
  });
});

describe('Button asChild (Radix Slot) and ErrorBoundary', () => {
  it('renders Button with asChild cleanly for both idle and loading states without Slot errors', () => {
    render(
      <div>
        <Button variant="ghost" size="sm" asChild>
          <a href="/chat">Open Chat</a>
        </Button>
        <Button variant="primary" size="sm" asChild loading>
          <a href="/accounting">Loading Link</a>
        </Button>
      </div>
    );

    const chatLink = screen.getByRole('link', { name: 'Open Chat' });
    expect(chatLink).toHaveAttribute('href', '/chat');
    expect(chatLink.className).toContain('inline-flex');

    const loadingLink = screen.getByRole('link', { name: 'Loading Link' });
    expect(loadingLink).toHaveAttribute('href', '/accounting');
    expect(loadingLink).toHaveAttribute('aria-busy', 'true');
    expect(loadingLink).toHaveAttribute('aria-disabled', 'true');
    expect(loadingLink.querySelector('svg')).not.toBeNull();
  });

  it('catches uncaught render exceptions in ErrorBoundary and recovers via retry or logout', async () => {
    const user = userEvent.setup();
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onLogout = vi.fn();
    let shouldThrow = true;

    function Bomb(): React.JSX.Element {
      if (shouldThrow) {
        throw new Error('Simulated render crash');
      }
      return <div>Recovered Content</div>;
    }

    const first = render(
      <ErrorBoundary direction="rtl" onLogout={onLogout}>
        <Bomb />
      </ErrorBoundary>
    );

    expect(screen.getByTestId('ui-error-boundary')).toBeInTheDocument();
    expect(screen.getByTestId('ui-error-boundary-message')).toHaveTextContent('Simulated render crash');

    await user.click(screen.getByRole('button', { name: 'تسجيل الخروج' }));
    expect(onLogout).toHaveBeenCalledTimes(1);
    first.unmount();

    // Trigger again and verify clean recovery via Try Again
    shouldThrow = true;
    const { rerender } = render(
      <ErrorBoundary direction="ltr">
        <Bomb />
      </ErrorBoundary>
    );
    expect(screen.getByTestId('ui-error-boundary')).toBeInTheDocument();

    shouldThrow = false;
    await user.click(screen.getByRole('button', { name: 'Try Again' }));
    rerender(
      <ErrorBoundary direction="ltr">
        <Bomb />
      </ErrorBoundary>
    );
    expect(screen.getByText('Recovered Content')).toBeInTheDocument();

    consoleErrorSpy.mockRestore();
  });
});

describe('FinTech Flagship Components (Phase 10)', () => {
  it('renders Sheet size="2xl", KpiCard sparkline, DocumentPreviewCard, and Recharts financial charts without errors', () => {
    render(
      <div>
        <KpiCard
          title="إجمالي السيولة"
          value="132,500 ر.س"
          accentTone="emerald"
          sparklineData={[90000, 105000, 118000, 132500]}
        />

        <FinancialAreaChart
          data={[
            { label: 'يناير', revenue: 10000, expenses: 6000 },
            { label: 'فبراير', revenue: 14500, expenses: 7200 },
          ]}
          xKey="label"
          series={[
            { dataKey: 'revenue', label: 'الإيرادات' },
            { dataKey: 'expenses', label: 'المصروفات', color: '#F59E0B' },
          ]}
        />

        <FinancialBarChart
          data={[{ label: 'السيولة', value: 132500 }]}
          xKey="label"
          series={[{ dataKey: 'value', label: 'الرصيد' }]}
        />

        <FinancialDonutChart
          data={[
            { name: 'الصندوق الرئيسي', value: 15000 },
            { name: 'البنك الأهلي', value: 117500 },
          ]}
          centerLabel="الإجمالي"
          centerValue="132,500"
        />

        <Sheet open>
          <SheetContent side="end" size="2xl">
            <SheetHeader>
              <SheetTitle>INV-2026-0001</SheetTitle>
              <SheetDescription>فاتورة منشآت</SheetDescription>
            </SheetHeader>
            <SheetBody>
              <DocumentPreviewCard
                header={<div>ترويسة المستند</div>}
                itemsSection={<div>جدول البنود</div>}
                totalsSection={<div>الإجمالي النهائي</div>}
              />
            </SheetBody>
          </SheetContent>
        </Sheet>
      </div>
    );

    expect(screen.getByTestId('financial-area-chart')).toBeInTheDocument();
    expect(screen.getByTestId('financial-bar-chart')).toBeInTheDocument();
    expect(screen.getByTestId('financial-donut-chart')).toBeInTheDocument();
    expect(screen.getByTestId('document-preview-card')).toBeInTheDocument();
    const dialogEl = screen.getByRole('dialog');
    expect(dialogEl).toHaveAttribute('data-sheet-size', '2xl');
    expect(dialogEl.className).toContain('sm:max-w-5xl');
  });

  it('renders BrandMark with inline gradient SVG emblem fallback, framed logo image, and non-wrapping KpiCard ratio + embedded progress', () => {
    render(
      <div>
        <BrandMark name="منصة المحاسبة" size="lg" />
        <BrandMark name="شركة أفق" logoUrl="https://example.test/logo.png" size="md" />
        <KpiCard
          title="مساحة الملفات"
          value="0.00 / 10,240"
          progress={{ used: 256, max: 10240 }}
        />
      </div>
    );

    const emblem = screen.getByTestId('brand-mark-emblem');
    expect(emblem).toBeInTheDocument();
    expect(emblem.getAttribute('style')).toContain('linear-gradient');
    expect(emblem.querySelector('svg')).not.toBeNull();

    const logoTile = screen.getByTestId('brand-mark-logo');
    expect(logoTile.querySelector('img')).toHaveAttribute('src', 'https://example.test/logo.png');

    const ratioEl = screen.getByText('0.00 / 10,240');
    expect(ratioEl).toHaveAttribute('dir', 'ltr');
    expect(ratioEl).toHaveClass('whitespace-nowrap', 'tabular-nums');
  });
});

describe('Phase 15 (v2.2) — SAMA Saudi Riyal SVG, Form Controls & DataTable Pagination', () => {
  it('renders official SAMA SaudiRiyalSymbol SVG automatically inside FinancialAmount for SAR and omits it for non-SAR', () => {
    render(
      <div>
        <SaudiRiyalSymbol data-testid="standalone-sar-svg" />
        <FinancialAmount data-testid="sar-amount" amount="2499.75" currency="SAR" locale="ar-SA" />
        <FinancialAmount data-testid="aed-amount" amount="2499.75" currency="AED" locale="ar-SA" />
      </div>
    );

    const standalone = screen.getByTestId('standalone-sar-svg');
    expect(standalone).toHaveAttribute('viewBox', '0 0 1124.14 1256.39');
    expect(standalone).toHaveAttribute('aria-label', 'ريال سعودي');

    const sarEl = screen.getByTestId('sar-amount');
    const embeddedSvg = sarEl.querySelector('svg[data-currency-symbol="SAR"]');
    expect(embeddedSvg).not.toBeNull();
    expect(embeddedSvg).toHaveAttribute('viewBox', '0 0 1124.14 1256.39');
    expect(sarEl).toHaveTextContent('2,499.75 ر.س');

    const aedEl = screen.getByTestId('aed-amount');
    expect(aedEl.querySelector('svg[data-currency-symbol="SAR"]')).toBeNull();
    expect(aedEl).toHaveTextContent('2,499.75 د.إ');
  });

  it('supports Switch, SwitchCard, StyledSelect/Select, and FormField interactions cleanly', async () => {
    const user = userEvent.setup();

    function ControlsHarness(): React.JSX.Element {
      const [enabled, setEnabled] = React.useState(false);
      const [cardEnabled, setCardEnabled] = React.useState(true);
      const [mode, setMode] = React.useState('sandbox');

      return (
        <div>
          <Switch aria-label="تفعيل سريع" checked={enabled} onCheckedChange={setEnabled} />
          <SwitchCard
            title="إظهار السعر"
            description="عرض السعر شامل الضريبة"
            checked={cardEnabled}
            onCheckedChange={setCardEnabled}
          />
          <FormField htmlFor="mode-sel" label="وضع التشغيل" required>
            <StyledSelect id="mode-sel" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="sandbox">تجريبي</option>
              <option value="live">فعلي</option>
            </StyledSelect>
          </FormField>
          <Select aria-label="نسخة بديلة" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="sandbox">تجريبي</option>
            <option value="live">فعلي</option>
          </Select>
        </div>
      );
    }

    render(<ControlsHarness />);

    const rawSwitch = screen.getByRole('switch', { name: 'تفعيل سريع' });
    expect(rawSwitch).toHaveAttribute('aria-checked', 'false');
    await user.click(rawSwitch);
    expect(rawSwitch).toHaveAttribute('aria-checked', 'true');

    const cardSwitch = screen.getByRole('switch', { name: 'إظهار السعر' });
    expect(cardSwitch).toHaveAttribute('aria-checked', 'true');
    await user.click(cardSwitch);
    expect(cardSwitch).toHaveAttribute('aria-checked', 'false');

    const selectEl = screen.getByLabelText(/وضع التشغيل/);
    await user.selectOptions(selectEl, 'live');
    expect(selectEl).toHaveValue('live');
  });

  it('paginates DataTable in client mode (page switching & perPage change) and emits serverPagination callbacks', async () => {
    const user = userEvent.setup();
    const rows = Array.from({ length: 35 }, (_, i) => ({
      id: `row-${i + 1}`,
      name: `سجل رقم ${i + 1}`,
    }));

    const { unmount } = render(
      <DataTable
        locale="ar"
        data={rows}
        columns={[{ key: 'name', header: 'الاسم' }]}
        getRowKey={(r) => r.id}
        searchable={false}
      />
    );

    expect(screen.getByTestId('datatable-range-summary')).toHaveTextContent('عرض 1–15 من أصل 35');
    expect(screen.getByText('سجل رقم 1')).toBeInTheDocument();
    expect(screen.queryByText('سجل رقم 16')).not.toBeInTheDocument();

    // Navigate to page 2
    await user.click(screen.getByRole('button', { name: '2' }));
    expect(screen.getByTestId('datatable-range-summary')).toHaveTextContent('عرض 16–30 من أصل 35');
    expect(screen.getByText('سجل رقم 16')).toBeInTheDocument();

    // Change rows per page to 25 -> resets to page 1 showing 1-25
    const perPageSelect = screen.getByLabelText('عدد الصفوف في الصفحة');
    await user.selectOptions(perPageSelect, '25');
    expect(screen.getByTestId('datatable-range-summary')).toHaveTextContent('عرض 1–25 من أصل 35');
    unmount();

    // Server pagination mode
    const onPageChange = vi.fn();
    const onPerPageChange = vi.fn();
    render(
      <DataTable
        locale="en"
        data={rows.slice(0, 15)}
        columns={[{ key: 'name', header: 'Name' }]}
        getRowKey={(r) => r.id}
        searchable={false}
        serverPagination={{
          page: 1,
          perPage: 15,
          total: 120,
          lastPage: 8,
          from: 1,
          to: 15,
          onPageChange,
          onPerPageChange,
        }}
      />
    );

    expect(screen.getByTestId('datatable-range-summary')).toHaveTextContent('Showing 1–15 of 120');
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(2);

    await user.selectOptions(screen.getByLabelText('Rows per page'), '50');
    expect(onPerPageChange).toHaveBeenCalledWith(50);
  });

  it('GridItem defaults to single grid column (no forced col-span-12) and respects explicit colSpan (P0-11)', () => {
    render(
      <Grid cols={1} lgCols={4}>
        <GridItem data-testid="auto-item">Card A</GridItem>
        <GridItem colSpan={6} data-testid="explicit-item">
          Card B
        </GridItem>
      </Grid>
    );

    const autoItem = screen.getByTestId('auto-item');
    expect(autoItem.className).not.toContain('col-span-12');

    const explicitItem = screen.getByTestId('explicit-item');
    expect(explicitItem.className).toContain('col-span-6');
  });

  it('KpiCard clamps long text values cleanly and omits empty footer container (P0-12 / P2-07)', () => {
    const { container } = render(
      <KpiCard
        title="وضع النظام"
        value="المنظومة الشاملة للمحاسبة ونقاط البيع"
        valueType="text"
      />
    );

    const valueEl = screen.getByText('المنظومة الشاملة للمحاسبة ونقاط البيع');
    expect(valueEl.className).toContain('line-clamp-2');
    expect(valueEl.className).toContain('break-words');
    // Card has overflow-hidden protection and no empty mt-2 footer row
    expect(container.firstElementChild?.className).toContain('overflow-hidden');
    expect(container.querySelector('.mt-2.flex.flex-wrap')).toBeNull();
  });

  it('SmartCombobox supports local filtering, async debounced search, keyboard navigation, clear, and quick create', async () => {
    const user = userEvent.setup();
    const initialOptions: SmartComboboxOption[] = [
      { value: 'c1', label: 'شركة النخبة', sublabel: 'CUST-01', badge: 'نشط' },
      { value: 'c2', label: 'مؤسسة الرواد', sublabel: 'CUST-02' },
    ];
    const asyncSearch = vi.fn(async (q: string): Promise<SmartComboboxOption[]> => {
      if (q.includes('الأفق')) {
        return [{ value: 'c3', label: 'شركة الأفق السحابية', sublabel: 'CUST-03' }];
      }
      return [];
    });
    const onQuickCreate = vi.fn();

    function ComboboxHarness(): React.JSX.Element {
      const [val, setVal] = React.useState<string | null>(null);
      return (
        <SmartCombobox
          aria-label="اختيار العميل الذكي"
          options={initialOptions}
          value={val}
          onChange={setVal}
          onSearch={asyncSearch}
          onQuickCreate={onQuickCreate}
          debounceMs={20}
          clearable
        />
      );
    }

    render(<ComboboxHarness />);

    const combobox = screen.getByRole('combobox', { name: 'اختيار العميل الذكي' });
    await user.click(combobox);

    // Keyboard navigate (index 0 -> ArrowDown -> index 1) & select via Enter
    await user.keyboard('{ArrowDown}{Enter}');
    expect(combobox).toHaveValue('مؤسسة الرواد');

    // Clear selection
    await user.click(screen.getByRole('button', { name: /مسح الاختيار|Clear/ }));
    expect(combobox).toHaveValue('');

    // Async debounced search directly in combobox
    await user.type(combobox, 'الأفق');
    const asyncOption = await screen.findByRole('option', { name: /شركة الأفق السحابية/ });
    expect(asyncSearch).toHaveBeenCalled();
    await user.click(asyncOption);
    expect(combobox).toHaveValue('شركة الأفق السحابية');

    // Quick create when no results match
    await user.click(screen.getByRole('button', { name: /مسح الاختيار|Clear/ }));
    await user.type(combobox, 'عميل جديد');
    const createBtn = await screen.findByRole('option', { name: /عميل جديد/ });
    await user.click(createBtn);
    expect(onQuickCreate).toHaveBeenCalledWith('عميل جديد');
  });

  it('AppShell renders mobile navigation drawer trigger and avoids nested <nav> elements (P0-13)', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ThemeProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <AppShell
          sidebarHeader={<span>شعار المنصة</span>}
          sidebar={<div><a href="/dashboard">لوحة التحكم</a></div>}
          topbar={<span>الشريط العلوي</span>}
        >
          <div>المحتوى</div>
        </AppShell>
      </ThemeProvider>
    );

    // No nested <nav> inside <nav>
    expect(container.querySelector('nav nav')).toBeNull();

    // Open mobile navigation drawer
    const trigger = screen.getByTestId('mobile-menu-trigger');
    await user.click(trigger);

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('لوحة التحكم')).toBeInTheDocument();
  });

  it('MediaDropzone renders preview, validates against SVG, handles file upload, and triggers restore default (Phase 22)', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const onSelectFile = vi.fn();
    const onRestoreDefault = vi.fn();

    render(
      <MediaDropzone
        testId="test-dropzone"
        locale="ar"
        label="الشعار النهاري"
        valueUrl="https://cdn.example.test/logo.png"
        onSelectFile={onSelectFile}
        onRestoreDefault={onRestoreDefault}
      />
    );

    // Shows custom preview image & Custom badge
    expect(screen.getByAltText('الشعار النهاري')).toHaveAttribute('src', 'https://cdn.example.test/logo.png');
    expect(screen.getByText('مخصّص')).toBeInTheDocument();

    // Rejects SVG upload client-side without invoking onSelectFile
    const fileInput = screen.getByTestId('test-dropzone-input') as HTMLInputElement;
    const svgFile = new File(['<svg></svg>'], 'evil.svg', { type: 'image/svg+xml' });
    await user.upload(fileInput, svgFile);
    expect(screen.getByTestId('test-dropzone-error')).toBeInTheDocument();
    expect(onSelectFile).not.toHaveBeenCalled();

    // Accepts valid PNG upload
    const pngFile = new File([new Uint8Array([137, 80, 78, 71])], 'logo.png', { type: 'image/png' });
    await user.upload(fileInput, pngFile);
    expect(onSelectFile).toHaveBeenCalledWith(pngFile);

    // Triggers restore default
    await user.click(screen.getByTestId('test-dropzone-restore'));
    expect(onRestoreDefault).toHaveBeenCalledTimes(1);
  });
});
