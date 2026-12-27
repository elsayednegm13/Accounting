import * as React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BrandMark,
  Button,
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
  FinancialAreaChart,
  FinancialBarChart,
  FinancialDonutChart,
  KpiCard,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SmartLineItemsGrid,
  SmartSelect,
  SmartStatButtons,
  StatusRibbon,
  ThemeProvider,
  useAccountingUi,
  type SmartLineItemRow,
  type SmartSelectOption,
} from '../src/index';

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
