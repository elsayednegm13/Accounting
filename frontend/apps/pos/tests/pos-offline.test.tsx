import * as React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeZatcaTlvQr } from '@accounting/shared';
import { AccountingUiProvider } from '@accounting/ui';
import { PosAuthProvider } from '../src/context/PosAuthContext';
import {
  posApi,
  type PosBootstrapUser,
  type PosRegisterDto,
  type PosSessionDto,
} from '../src/lib/api';
import { getPosDb, setKvState } from '../src/offline/posDb';
import { KdsPage } from '../src/pages/KdsPage';
import { PosTerminalPage } from '../src/pages/PosTerminalPage';

const TEST_SLUG = 'ofoq-pos-offline-test';

function makePosFixtures(): {
  bootstrap: PosBootstrapUser;
  register: PosRegisterDto;
  session: PosSessionDto;
} {
  return {
    bootstrap: {
      tenant: {
        id: '11111111-1111-1111-1111-111111111111',
        name: 'مقهى نجد للضيافة',
        slug: TEST_SLUG,
        status: 'active',
        locale: 'ar',
        currency: 'SAR',
        settings: {
          name_ar: 'مقهى نجد للضيافة',
          name_en: 'Najd Cafe',
          vat_number: '310123456700003',
        },
        features: { pos_retail: true, pos_fnb: true, inventory: true },
        branding: { primary_color: '#0F766E' },
      },
      user: {
        id: 'u-1',
        name: 'سارة الكاشير',
        email: 'cashier@najd.local',
        default_branch_id: 'br-1',
        permissions: ['pos.access', 'pos.sessions.manage', 'pos.kds.access'],
      },
    },
    register: {
      id: 'reg-1',
      branch_id: 'br-1',
      code: 'POS-01',
      name_ar: 'كاشير الصالة 1',
      name_en: 'Hall Register 1',
      mode: 'fnb',
      thermal_width_mm: 80,
      max_cashier_discount_percent: '5.00',
      is_active: true,
    },
    session: {
      id: 'sess-1',
      branch_id: 'br-1',
      register_id: 'reg-1',
      session_number: 'SHF-2026-0001',
      status: 'open',
      opened_at: '2026-12-25T08:00:00Z',
      opening_cash: '200.0000',
      expected_cash: '200.0000',
      cash_difference: '0.0000',
      gross_sales: '0.0000',
      total_refunds: '0.0000',
      net_sales: '0.0000',
      total_tax: '0.0000',
      cash_sales_total: '0.0000',
      mada_sales_total: '0.0000',
      card_sales_total: '0.0000',
      orders_count: 0,
      refunds_count: 0,
    },
  };
}

describe('Dual POS Offline-First PWA & Live KDS (Phase 7)', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true });
    const db = getPosDb(TEST_SLUG);
    await Promise.all([
      db.items.clear(),
      db.categories.clear(),
      db.contacts.clear(),
      db.pendingSyncOrders.clear(),
      db.receipts.clear(),
      db.heldOrders.clear(),
      db.kvState.clear(),
    ]);
    window.localStorage.clear();
  });

  it('completes full offline sale (barcode + paid modifier + split payment), generates local ZATCA TLV QR in Dexie, locks Z-Report until synced, and unlocks after online sync', async () => {
    const user = userEvent.setup();
    const { bootstrap, register, session } = makePosFixtures();
    window.localStorage.setItem('pos_tenant_slug', TEST_SLUG);

    // Pre-hydrate Dexie IndexedDB snapshot
    const db = getPosDb(TEST_SLUG);
    await db.items.put({
      id: 'item-latte',
      type: 'product',
      sku: 'COF-01',
      barcode: '6281111222233',
      name_ar: 'لاتيه مثلج',
      name_en: 'Iced Latte',
      sale_price: '20.0000',
      cost_price: '5.0000',
      tax_inclusive: false,
      track_inventory: false,
      current_stock: '0.0000',
      kitchen_station: 'barista',
      tax_rate: { id: 'tax-15', code: 'VAT15', name_ar: 'ضريبة 15%', name_en: 'VAT 15%', rate: '15.0000', is_default: true },
      modifier_groups: [
        {
          id: 'grp-milk',
          name_ar: 'نوع الحليب',
          name_en: 'Milk Choice',
          selection_type: 'multiple',
          is_required: false,
          modifiers: [
            {
              id: 'mod-oat',
              modifier_group_id: 'grp-milk',
              name_ar: 'حليب شوفان',
              name_en: 'Oat Milk',
              price_delta: '10.0000',
              is_default: false,
            },
          ],
        },
      ],
    });
    await db.contacts.put({
      id: 'walk-in-1',
      code: 'WALK-IN',
      name_ar: 'عميل نقدي',
      name_en: 'Walk-in Customer',
      is_walk_in: true,
    });
    await setKvState(db, 'tax_profile', {
      name_ar: 'مقهى نجد للضيافة',
      name_en: 'Najd Cafe',
      vat_number: '310123456700003',
      cr_number: '1010101010',
      currency: 'SAR',
      features: bootstrap.tenant.features,
      branding: bootstrap.tenant.branding,
    });

    // 1. Go OFFLINE before selling
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false });

    const syncSpy = vi.spyOn(posApi, 'syncOrders').mockImplementation(async (orders) => ({
      results: orders.map((o) => ({
        client_uuid: String(o.client_uuid),
        idempotency_key: String(o.idempotency_key),
        status: 'synced' as const,
        order: {
          id: 'srv-ord-1',
          order_number: 'POS-2026-0001',
          order_kind: 'sale' as const,
          service_type: 'dine_in' as const,
          status: 'completed' as const,
          currency: 'SAR',
          subtotal: '30.0000',
          discount_total: '0.0000',
          taxable_amount: '30.0000',
          tax_total: '4.5000',
          total: '34.5000',
          paid_total: '34.5000',
          change_amount: '0.0000',
          zatca_icv: 1,
        },
        error: null,
      })),
      summary: { synced: 1, duplicate: 0, failed: 0 },
    }));

    vi.spyOn(posApi, 'getXReport').mockResolvedValue({
      x_report: {
        session_id: session.id,
        session_number: session.session_number,
        status: 'open',
        opening_cash: '200.0000',
        expected_cash: '214.5000',
        gross_sales: '34.5000',
        total_refunds: '0.0000',
        net_sales: '34.5000',
        total_tax: '4.5000',
        cash_sales_total: '14.5000',
        mada_sales_total: '20.0000',
        card_sales_total: '0.0000',
        orders_count: 1,
        refunds_count: 0,
        held_orders_count: 0,
      },
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <PosAuthProvider initialBootstrap={bootstrap} initialRegister={register} initialSession={session}>
          <MemoryRouter initialEntries={['/pos']}>
            <PosTerminalPage />
          </MemoryRouter>
        </PosAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByTestId('pos-item-card-COF-01')).toBeInTheDocument();
    expect(screen.getByTestId('pos-online-status')).toHaveTextContent('غير متصل');

    // 2. Simulate Hardware Barcode Scanner burst for `6281111222233` + Enter
    for (const ch of '6281111222233') {
      fireEvent.keyDown(window, { key: ch });
    }
    fireEvent.keyDown(window, { key: 'Enter' });

    // Modifiers modal opens -> choose Oat Milk (+10 SAR) -> unit price = 30 + 15% VAT (4.50) = 34.50
    await user.click(await screen.findByTestId('modifier-opt-mod-oat'));
    await user.click(screen.getByTestId('confirm-modifiers-btn'));

    expect(screen.getByTestId('cart-grand-total')).toHaveTextContent('34.50');

    // 3. Checkout with Split Payment (Cash 14.50 + Mada 20.00 = 34.50) while OFFLINE
    await user.click(screen.getByTestId('open-checkout-btn'));
    const amt1 = await screen.findByLabelText('Payment amount 1');
    await user.clear(amt1);
    await user.type(amt1, '14.50');
    await user.click(screen.getByTestId('add-split-mada'));
    await user.click(screen.getByTestId('confirm-checkout-btn'));

    // 4. Verify Thermal Receipt renders immediately with valid locally-encoded ZATCA TLV QR!
    expect(await screen.findByTestId('thermal-receipt')).toBeInTheDocument();
    expect(screen.getByTestId('receipt-zatca-decoded')).toHaveTextContent('310123456700003');
    expect(screen.getByTestId('receipt-zatca-decoded')).toHaveTextContent('34.50 / 4.50');

    // Verify Dexie IndexedDB holds exactly 1 pending sync order with valid local ZATCA TLV QR
    const pendingRows = await db.pendingSyncOrders.toArray();
    expect(pendingRows).toHaveLength(1);
    const decodedLocal = decodeZatcaTlvQr(pendingRows[0]!.localZatcaQrTlv);
    expect(decodedLocal.sellerName).toBe('مقهى نجد للضيافة');
    expect(decodedLocal.totalWithVat).toBe('34.50');
    expect(decodedLocal.vatTotal).toBe('4.50');

    // Close thermal receipt modal
    await user.click(screen.getByRole('button', { name: 'إغلاق' }));

    // 5. Open Shift Report Modal while offline with pending order -> Z-Report Close button MUST be LOCKED!
    await user.click(screen.getByTestId('open-shift-report-btn'));
    expect(await screen.findByTestId('z-report-offline-gate-alert')).toBeInTheDocument();
    expect(screen.getByTestId('close-shift-submit-btn')).toBeDisabled();

    // 6. Restore ONLINE connectivity -> auto-sync runs -> pending queue clears -> Z-Report UNLOCKS!
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true });
    fireEvent(window, new Event('online'));

    await waitFor(() => {
      expect(syncSpy).toHaveBeenCalledTimes(1);
    });

    await waitFor(async () => {
      expect(await db.pendingSyncOrders.count()).toBe(0);
    });

    await waitFor(() => {
      expect(screen.getByTestId('close-shift-submit-btn')).toBeEnabled();
    });
  });

  it('displays active kitchen tickets on Live KDS screen and advances ticket status in one tap', async () => {
    const user = userEvent.setup();
    const { bootstrap, register, session } = makePosFixtures();

    vi.spyOn(posApi, 'listKdsTickets').mockResolvedValue({
      tickets: [
        {
          id: 'tkt-1',
          branch_id: 'br-1',
          pos_order_id: 'ord-1',
          ticket_number: 'KDS-0001-1',
          station: 'barista',
          service_type: 'dine_in',
          table_label: 'T-01 — طاولة 1',
          status: 'pending',
          items_snapshot: [
            {
              item_name: 'لاتيه مثلج',
              quantity: '2.0000',
              modifiers: [{ name_ar: 'حليب شوفان', name_en: 'Oat Milk' }],
              notes: 'سكر خفيف',
            },
          ],
          created_at: new Date().toISOString(),
        },
      ],
    });

    const updateSpy = vi.spyOn(posApi, 'updateKdsTicketStatus').mockResolvedValue({
      ticket: {
        id: 'tkt-1',
        branch_id: 'br-1',
        pos_order_id: 'ord-1',
        ticket_number: 'KDS-0001-1',
        station: 'barista',
        service_type: 'dine_in',
        table_label: 'T-01 — طاولة 1',
        status: 'preparing',
        items_snapshot: [
          {
            item_name: 'لاتيه مثلج',
            quantity: '2.0000',
            modifiers: [{ name_ar: 'حليب شوفان', name_en: 'Oat Milk' }],
            notes: 'سكر خفيف',
          },
        ],
        created_at: new Date().toISOString(),
      },
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <PosAuthProvider initialBootstrap={bootstrap} initialRegister={register} initialSession={session}>
          <MemoryRouter initialEntries={['/kds']}>
            <KdsPage />
          </MemoryRouter>
        </PosAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByText('KDS-0001-1')).toBeInTheDocument();
    expect(screen.getByText('لاتيه مثلج')).toBeInTheDocument();
    expect(screen.getByText(/حليب شوفان/)).toBeInTheDocument();

    await user.click(screen.getByTestId('kds-action-tkt-1'));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('tkt-1', 'preparing');
    });
    expect(screen.getByTestId('kds-status-tkt-1')).toHaveAttribute('data-status', 'preparing');
    expect(screen.getByTestId('kds-status-tkt-1')).toHaveTextContent('جاري التحضير');
  });

  it('shows branch stock & nearest expiry badges on item cards, requires Manager PIN on Cash Out, and displays Cash In/Out totals in ShiftReportModal', async () => {
    const user = userEvent.setup();
    const { bootstrap, register, session } = makePosFixtures();
    window.localStorage.setItem('pos_tenant_slug', TEST_SLUG);

    const db = getPosDb(TEST_SLUG);
    await db.items.put({
      id: 'item-milk',
      type: 'product',
      sku: 'MLK-01',
      name_ar: 'حليب طازج',
      name_en: 'Fresh Milk',
      sale_price: '12.0000',
      cost_price: '6.0000',
      tax_inclusive: false,
      track_inventory: true,
      track_batch_expiry: true,
      current_stock: '4.0000',
      branch_stock_qty: '4.0000',
      nearest_expiry_date: '2027-01-15',
      active_batches: [
        { id: 'b-1', batch_number: 'LOT-01', expiry_date: '2027-01-15', quantity_remaining: '4.0000' },
      ],
    });
    await setKvState(db, 'counter_accounts', [
      { id: 'acc-exp', code: '5200', name_ar: 'مصروفات نثرية', name_en: 'Petty Expenses', type: 'expense', sub_type: 'general' },
    ]);

    vi.spyOn(posApi, 'listCashMovements').mockResolvedValue({
      movements: [],
      cash_in_total: '0.0000',
      cash_out_total: '0.0000',
    });

    const createMovementSpy = vi.spyOn(posApi, 'createCashMovement').mockResolvedValue({
      movement: {
        id: 'mv-1',
        session_id: session.id,
        branch_id: session.branch_id,
        register_id: session.register_id,
        movement_type: 'cash_out',
        amount: '50.0000',
        reason: 'مصروفات ضيافة',
        counter_account_id: 'acc-exp',
        created_by: 'u-1',
        created_at: new Date().toISOString(),
      },
      session: {
        ...session,
        cash_in_total: '200.0000',
        cash_out_total: '50.0000',
        expected_cash: '350.0000',
      },
    });

    vi.spyOn(posApi, 'getXReport').mockResolvedValue({
      x_report: {
        session_id: session.id,
        session_number: session.session_number,
        status: 'open',
        opening_cash: '200.0000',
        cash_in_total: '200.0000',
        cash_out_total: '50.0000',
        cash_movements: [],
        expected_cash: '350.0000',
        gross_sales: '0.0000',
        total_refunds: '0.0000',
        net_sales: '0.0000',
        total_tax: '0.0000',
        cash_sales_total: '0.0000',
        mada_sales_total: '0.0000',
        card_sales_total: '0.0000',
        orders_count: 0,
        refunds_count: 0,
        held_orders_count: 0,
      },
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <PosAuthProvider initialBootstrap={bootstrap} initialRegister={register} initialSession={session}>
          <MemoryRouter initialEntries={['/pos']}>
            <PosTerminalPage />
          </MemoryRouter>
        </PosAuthProvider>
      </AccountingUiProvider>
    );

    // 1. Branch stock & nearest expiry badges render on catalog card
    expect(await screen.findByTestId('pos-item-stock-MLK-01')).toHaveTextContent('متاح: 4');
    expect(screen.getByTestId('pos-item-expiry-MLK-01')).toBeInTheDocument();

    // 2. Open Cash In/Out Modal -> select Cash Out -> Manager PIN input appears -> submit
    await user.click(screen.getByTestId('pos-cash-movement-btn'));
    expect(screen.queryByTestId('cash-movement-pin-input')).not.toBeInTheDocument();

    await user.click(await screen.findByTestId('cash-movement-type-out'));
    expect(await screen.findByTestId('cash-movement-pin-input')).toBeInTheDocument();

    await user.type(screen.getByTestId('cash-movement-amount-input'), '50');
    await user.selectOptions(screen.getByTestId('cash-movement-account-select'), 'acc-exp');
    await user.type(screen.getByTestId('cash-movement-reason-input'), 'مصروفات ضيافة');
    await user.type(screen.getByTestId('cash-movement-pin-input'), '4567');
    await user.click(screen.getByTestId('cash-movement-submit-btn'));

    await waitFor(() => {
      expect(createMovementSpy).toHaveBeenCalledWith(
        session.id,
        expect.objectContaining({
          movement_type: 'cash_out',
          amount: '50',
          reason: 'مصروفات ضيافة',
          counter_account_id: 'acc-exp',
          manager_pin: '4567',
        })
      );
    });

    // 3. Open ShiftReportModal -> verify Cash In / Cash Out rows render cleanly
    await user.click(screen.getByTestId('open-shift-report-btn'));
    expect(await screen.findByTestId('xreport-cash-in-row')).toHaveTextContent('200.00');
    expect(screen.getByTestId('xreport-cash-out-row')).toHaveTextContent('50.00');
  });

  it('keeps POS Arabic UI 100% free of forbidden technical jargon (Offline, ZATCA TLV, X-Report, Z-Report, PIN, KDS, SKU)', async () => {
    const BANNED_POS_ARABIC_JARGON = /(\bOffline\b|ZATCA TLV|X-Report|Z-Report|\bPIN\b|\bKDS\b|\bSKU\b)/i;
    const user = userEvent.setup();
    const { bootstrap, register, session } = makePosFixtures();
    window.localStorage.setItem('pos_tenant_slug', TEST_SLUG);
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false });

    const db = getPosDb(TEST_SLUG);
    await db.items.put({
      id: 'item-clean',
      type: 'product',
      sku: 'ITM-901',
      name_ar: 'قهوة عربية فاخرة',
      name_en: 'Arabic Coffee',
      sale_price: '25.0000',
      cost_price: '10.0000',
      tax_inclusive: false,
      track_inventory: true,
      current_stock: '12.0000',
      branch_stock_qty: '12.0000',
    });

    const { container } = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <PosAuthProvider initialBootstrap={bootstrap} initialRegister={register} initialSession={session}>
          <MemoryRouter initialEntries={['/pos']}>
            <PosTerminalPage />
          </MemoryRouter>
        </PosAuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByTestId('pos-item-card-ITM-901')).toBeInTheDocument();
    expect(container.textContent ?? '').not.toMatch(BANNED_POS_ARABIC_JARGON);

    // Also open Shift Report modal and verify zero technical jargon inside dialog
    await user.click(screen.getByTestId('open-shift-report-btn'));
    expect(await screen.findByTestId('z-report-offline-gate-alert')).toBeInTheDocument();
    expect(document.body.textContent ?? '').not.toMatch(BANNED_POS_ARABIC_JARGON);
  });
});
