import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { TenantAuthProvider } from '../src/context/TenantAuthContext';
import { tenantApi, type TenantBootstrap } from '../src/lib/api';
import { ItemsPage } from '../src/pages/operations/ItemsPage';
import { InventoryHubPage } from '../src/pages/inventory/InventoryHubPage';
import { StockTransfersPage } from '../src/pages/inventory/StockTransfersPage';
import { StocktakesPage } from '../src/pages/inventory/StocktakesPage';
import { BarcodeLabelsPage } from '../src/pages/inventory/BarcodeLabelsPage';

const BANNED_ARABIC_JARGON = /\b(WAC|FEFO|SKU|Stocktake|Variant|Composite|Batch)\b/i;

function makeInventoryBootstrap(): TenantBootstrap {
  return {
    tenant: {
      id: '11111111-1111-1111-1111-111111111111',
      name: 'شركة أفق للتجارة',
      slug: 'ofoq-trading',
      status: 'active',
      locale: 'ar',
      currency: 'SAR',
      timezone: 'Asia/Riyadh',
      settings: {
        name_ar: 'شركة أفق للتجارة',
        vat_number: '310123456700003',
        allow_negative_stock: false,
        default_expiry_alert_days: 60,
      },
      features: { accounting_core: true, inventory: true, internal_chat: true },
      branding: { primary_color: '#0F766E' },
      plan: { id: 'p1', code: 'business-pos', name_ar: 'باقة الأعمال', name_en: 'Business POS' },
    },
    quotas: {
      limits: { max_users: 15, max_branches: 5, max_registers: 6, max_storage_mb: 10240 },
      usage: { users: 2, branches: 2, storage_bytes: 0, storage_mb: '0.00' },
    },
    user: {
      id: 'user-1',
      name: 'أحمد المدير',
      email: 'owner@ofoq.local',
      locale: 'ar',
      roles: [{ id: 'r1', code: 'owner', name_ar: 'مالك', name_en: 'Owner' }],
      permissions: [
        'accounting.view',
        'branches.view',
        'operations.items.view',
        'operations.items.manage',
        'inventory.view',
        'inventory.transfers.manage',
        'inventory.stocktake.manage',
        'inventory.stocktake.post',
        'inventory.barcodes.print',
      ],
    },
    unread_notifications_count: 0,
  };
}

describe('Phase 12A — Advanced Multi-Branch Inventory Engine UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('generates a 2x2 variants matrix in ItemsPage and submits exact payload to createVariantsMatrix', async () => {
    const user = userEvent.setup();
    const bootstrap = makeInventoryBootstrap();

    vi.spyOn(tenantApi, 'listItems').mockResolvedValue({ items: [] });
    vi.spyOn(tenantApi, 'listItemCategories').mockResolvedValue({ categories: [] });
    vi.spyOn(tenantApi, 'listModifierGroups').mockResolvedValue({ modifier_groups: [] });
    vi.spyOn(tenantApi, 'listTaxRates').mockResolvedValue({ tax_rates: [] });
    vi.spyOn(tenantApi, 'listBranches').mockResolvedValue({
      branches: [
        { id: 'br-1', code: 'MAIN', name_ar: 'الفرع الرئيسي', name_en: 'Main Branch', is_main: true, is_active: true },
      ],
    });

    const matrixSpy = vi.spyOn(tenantApi, 'createVariantsMatrix').mockResolvedValue({
      parent: {
        id: 'parent-1',
        type: 'product',
        item_structure: 'variable_parent',
        sku: 'POLO-2026',
        name_ar: 'قميص بولو',
        name_en: 'Polo Shirt',
        unit: 'قطعة',
        sale_price: '120.0000',
        cost_price: '50.0000',
        tax_inclusive: false,
        track_inventory: true,
        current_stock: '0.0000',
        reorder_level: '0.0000',
        show_in_pos: true,
        is_active: true,
      },
      variants: [
        { id: 'v1', sku: 'POLO-2026-S-W', name_ar: 'قميص بولو S أبيض', name_en: 'Polo S White', type: 'product', unit: 'قطعة', sale_price: '120', cost_price: '50', tax_inclusive: false, track_inventory: true, current_stock: '0', reorder_level: '0', show_in_pos: true, is_active: true },
        { id: 'v2', sku: 'POLO-2026-S-B', name_ar: 'قميص بولو S أسود', name_en: 'Polo S Black', type: 'product', unit: 'قطعة', sale_price: '120', cost_price: '50', tax_inclusive: false, track_inventory: true, current_stock: '0', reorder_level: '0', show_in_pos: true, is_active: true },
        { id: 'v3', sku: 'POLO-2026-M-W', name_ar: 'قميص بولو M أبيض', name_en: 'Polo M White', type: 'product', unit: 'قطعة', sale_price: '120', cost_price: '50', tax_inclusive: false, track_inventory: true, current_stock: '0', reorder_level: '0', show_in_pos: true, is_active: true },
        { id: 'v4', sku: 'POLO-2026-M-B', name_ar: 'قميص بولو M أسود', name_en: 'Polo M Black', type: 'product', unit: 'قطعة', sale_price: '120', cost_price: '50', tax_inclusive: false, track_inventory: true, current_stock: '0', reorder_level: '0', show_in_pos: true, is_active: true },
      ],
    });

    const { container } = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter>
            <ItemsPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await user.click(await screen.findByTestId('new-item-btn'));
    await user.click(await screen.findByTestId('product-kind-variable'));

    expect(screen.getByTestId('variants-matrix-builder')).toBeInTheDocument();
    // Default attributes are 2 sizes (S, M) x 2 colors (أبيض, أسود) = 4 generated rows
    expect(screen.getAllByTestId('generated-variant-row')).toHaveLength(4);

    await user.type(screen.getByLabelText('رمز الصنف'), 'POLO-2026');
    await user.type(screen.getByLabelText('الاسم بالعربية'), 'قميص بولو');
    const priceInput = screen.getByLabelText('سعر البيع');
    await user.clear(priceInput);
    await user.type(priceInput, '120');

    await user.click(screen.getByTestId('save-item-submit-btn'));

    await waitFor(() => {
      expect(matrixSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          sku: 'POLO-2026',
          name_ar: 'قميص بولو',
          sale_price: '120',
          variants: expect.arrayContaining([expect.objectContaining({ sale_price: '120' })]),
        })
      );
      expect(matrixSpy.mock.calls[0]?.[0]?.variants).toHaveLength(4);
    });

    expect(container.textContent ?? '').not.toMatch(BANNED_ARABIC_JARGON);
  });

  it('toggles two-step vs instant transfer mode in StockTransfersPage and creates instant transfer', async () => {
    const user = userEvent.setup();
    const bootstrap = makeInventoryBootstrap();

    vi.spyOn(tenantApi, 'listStockTransfers').mockResolvedValue({ transfers: [] });
    vi.spyOn(tenantApi, 'listBranches').mockResolvedValue({
      branches: [
        { id: 'br-1', code: 'MAIN', name_ar: 'الفرع الرئيسي', name_en: 'Main Branch', is_main: true, is_active: true },
        { id: 'br-2', code: 'JED-02', name_ar: 'فرع جدة', name_en: 'Jeddah Branch', is_main: false, is_active: true },
      ],
    });
    vi.spyOn(tenantApi, 'listItems').mockResolvedValue({
      items: [
        {
          id: 'item-1',
          type: 'product',
          item_structure: 'simple',
          sku: 'PRD-01',
          name_ar: 'جهاز نقاط بيع',
          name_en: 'POS Terminal',
          unit: 'قطعة',
          sale_price: '1500',
          cost_price: '900',
          tax_inclusive: false,
          track_inventory: true,
          current_stock: '15',
          reorder_level: '3',
          show_in_pos: true,
          is_active: true,
        },
      ],
    });

    const createTransferSpy = vi.spyOn(tenantApi, 'createStockTransfer').mockResolvedValue({
      transfer: {
        id: 'trf-1',
        transfer_number: 'TRF-2026-0001',
        from_branch_id: 'br-1',
        to_branch_id: 'br-2',
        transfer_mode: 'instant',
        status: 'received',
        transfer_date: '2026-12-26',
        total_cost: '1800.0000',
      },
    });

    const { container } = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter>
            <StockTransfersPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    const createBtn = await screen.findByRole('button', { name: /تحويل مخزني جديد/ });
    await user.click(createBtn);

    // Switch mode to Instant Transfer
    await user.click(await screen.findByText('تحويل واستلام فوري'));

    await user.selectOptions(screen.getByLabelText('من فرع (المُرسل)'), 'br-1');
    await user.selectOptions(screen.getByLabelText('إلى فرع (المُستلم)'), 'br-2');

    const submitBtn = screen.getByRole('button', { name: /تنفيذ التحويل الفوري|حفظ وإرسال|اعتماد/ });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(createTransferSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          from_branch_id: 'br-1',
          to_branch_id: 'br-2',
          transfer_mode: 'instant',
          auto_execute: true,
        })
      );
    });

    expect(container.textContent ?? '').not.toMatch(BANNED_ARABIC_JARGON);
  });

  it('increments physical count via barcode scan (+1) and computes live drift-safe variance in StocktakesPage', async () => {
    const user = userEvent.setup();
    const bootstrap = makeInventoryBootstrap();

    const stocktakeSummary = {
      id: 'stk-1',
      stocktake_number: 'STK-2026-0001',
      branch_id: 'br-1',
      scope: 'partial' as const,
      status: 'in_progress' as const,
      snapshot_taken_at: '2026-12-26T10:00:00Z',
      total_items_counted: 0,
      total_gain_value: '0.0000',
      total_loss_value: '0.0000',
      net_variance_value: '0.0000',
      branch: { id: 'br-1', code: 'MAIN', name_ar: 'الفرع الرئيسي', name_en: 'Main Branch' },
      lines_count: 1,
    };

    const fullStocktake = {
      ...stocktakeSummary,
      lines: [
        {
          id: 'line-1',
          stocktake_id: 'stk-1',
          item_id: 'item-1',
          system_qty_snapshot: '10.0000',
          movement_delta_during_count: '-2.0000',
          expected_qty_at_post: '8.0000',
          counted_qty: null,
          variance_qty: '0.0000',
          unit_cost: '50.0000',
          variance_value: '0.0000',
          item: {
            id: 'item-1',
            sku: 'PRD-01',
            barcode: '628100009001',
            name_ar: 'منتج الجرد الفوري',
            name_en: 'Stocktake Item',
            unit: 'قطعة',
          },
        },
      ],
    };

    vi.spyOn(tenantApi, 'listStocktakes').mockResolvedValue({ stocktakes: [stocktakeSummary] });
    vi.spyOn(tenantApi, 'listBranches').mockResolvedValue({
      branches: [{ id: 'br-1', code: 'MAIN', name_ar: 'الفرع الرئيسي', name_en: 'Main Branch', is_main: true, is_active: true }],
    });
    vi.spyOn(tenantApi, 'listItemCategories').mockResolvedValue({ categories: [] });
    vi.spyOn(tenantApi, 'getStocktake').mockResolvedValue({ stocktake: fullStocktake });
    vi.spyOn(tenantApi, 'listChatter').mockResolvedValue({ entries: [] });

    const { container } = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter>
            <StocktakesPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    // Open the active stocktake sheet by clicking its stocktake number button
    const openBtn = await screen.findByRole('button', { name: /STK-2026-0001/ });
    await user.click(openBtn);

    const scanInput = await screen.findByLabelText('امسح الباركود هنا لإضافة +1 فوراً');
    await user.type(scanInput, '628100009001{Enter}');
    await user.type(scanInput, '628100009001{Enter}');

    const countInput = screen.getByLabelText('الكمية الفعلية لـ منتج الجرد الفوري');
    expect(countInput).toHaveValue(2);

    // Enter 7 -> against expected 8 (10 snapshot - 2 drift) => variance must be -1.00!
    await user.clear(countInput);
    await user.type(countInput, '7');

    expect(screen.getByText('-1.00')).toBeInTheDocument();
    expect(container.textContent ?? '').not.toMatch(BANNED_ARABIC_JARGON);
  });

  it('keeps InventoryHubPage and BarcodeLabelsPage 100% free of technical English jargon in Arabic mode', async () => {
    const bootstrap = makeInventoryBootstrap();

    vi.spyOn(tenantApi, 'getInventoryOverview').mockResolvedValue({
      summary: {
        total_inventory_value: '12500.0000',
        low_stock_count: 1,
        out_of_stock_count: 0,
        expired_batches_count: 0,
        expiring_30_count: 1,
        expiring_60_count: 1,
        expiring_90_count: 1,
        expiring_window_count: 1,
        window_days: 60,
        in_transit_transfers_count: 2,
        currency: 'SAR',
      },
      low_stock: [],
      out_of_stock: [],
      expired_batches: [],
      expiring_30: [],
      expiring_60: [],
      expiring_90: [],
    });
    vi.spyOn(tenantApi, 'listBranchStocks').mockResolvedValue({ stocks: [] });
    vi.spyOn(tenantApi, 'listBranches').mockResolvedValue({ branches: [] });
    vi.spyOn(tenantApi, 'listItems').mockResolvedValue({ items: [] });

    const hub = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter>
            <InventoryHubPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await waitFor(() => expect(hub.container.textContent).toContain('مركز المخزون ورادار الصلاحية'));
    expect(hub.container.textContent ?? '').not.toMatch(BANNED_ARABIC_JARGON);
    hub.unmount();

    const barcodes = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter>
            <BarcodeLabelsPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await waitFor(() => expect(barcodes.container.textContent).toContain('طباعة ملصقات الباركود'));
    expect(barcodes.container.textContent ?? '').not.toMatch(BANNED_ARABIC_JARGON);
  });
});
