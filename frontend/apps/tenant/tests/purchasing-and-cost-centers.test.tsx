import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { TenantAuthProvider } from '../src/context/TenantAuthContext';
import { tenantApi, type TenantBootstrap } from '../src/lib/api';
import { CostCentersPage } from '../src/pages/accounting/CostCentersPage';
import { PurchaseBillsPage } from '../src/pages/purchasing/PurchaseBillsPage';
import { PurchaseOrdersPage } from '../src/pages/purchasing/PurchaseOrdersPage';
import { PurchaseReturnsPage } from '../src/pages/purchasing/PurchaseReturnsPage';

const BANNED_ARABIC_JARGON = /(\bPO\b|\bWAC\b|\bFEFO\b|\bBatch\b|Cost Center|\bSKU\b)/i;

function makePurchasingBootstrap(): TenantBootstrap {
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
        'accounting.cost_centers.manage',
        'branches.view',
        'operations.items.view',
        'operations.contacts.view',
        'operations.payments.manage',
        'inventory.view',
        'purchasing.view',
        'purchasing.manage',
        'purchasing.post',
        'purchasing.return',
      ],
    },
    unread_notifications_count: 0,
  };
}

describe('Phase 12B — Purchasing Cycle & Cost Centers UI (Strict 100% Arabic)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('auto-reveals mandatory lot & expiry fields in PurchaseBillsPage when selecting an expiry-tracked product and submits exact payload', async () => {
    const user = userEvent.setup();
    const bootstrap = makePurchasingBootstrap();

    vi.spyOn(tenantApi, 'listPurchaseBills').mockResolvedValue({ bills: [] });
    vi.spyOn(tenantApi, 'listBranches').mockResolvedValue({
      branches: [{ id: 'br-1', code: 'MAIN', name_ar: 'الفرع الرئيسي', name_en: 'Main Branch', is_main: true, is_active: true }],
    });
    vi.spyOn(tenantApi, 'listContacts').mockResolvedValue({
      contacts: [{ id: 'sup-1', type: 'supplier', code: 'SUP-01', name_ar: 'مورد التغذية المتحدة', name_en: 'United Foods', payment_terms_days: 30, is_walk_in: false, is_active: true }],
    });
    vi.spyOn(tenantApi, 'listItems').mockResolvedValue({
      items: [
        {
          id: 'item-exp-1',
          type: 'product',
          item_structure: 'simple',
          sku: 'PRD-EXP-01',
          name_ar: 'حبوب قهوة مختصة',
          name_en: 'Specialty Coffee Beans',
          unit: 'كجم',
          sale_price: '180.0000',
          cost_price: '95.0000',
          tax_inclusive: false,
          track_inventory: true,
          track_batch_expiry: true,
          current_stock: '5.0000',
          reorder_level: '2.0000',
          show_in_pos: true,
          is_active: true,
        },
      ],
    });
    vi.spyOn(tenantApi, 'listTreasuries').mockResolvedValue({ treasuries: [] });
    vi.spyOn(tenantApi, 'listPartners').mockResolvedValue({ partners: [] });
    vi.spyOn(tenantApi, 'listCostCenters').mockResolvedValue({ cost_centers: [] });

    const createBillSpy = vi.spyOn(tenantApi, 'createPurchaseBill').mockResolvedValue({
      bill: {
        id: 'pb-1',
        branch_id: 'br-1',
        contact_id: 'sup-1',
        bill_number: 'PB-2026-0001',
        payment_source: 'payable',
        status: 'posted',
        bill_date: '2026-12-26',
        currency: 'SAR',
        subtotal: '950.0000',
        discount_total: '0.0000',
        taxable_amount: '950.0000',
        tax_total: '142.5000',
        total: '1092.5000',
        paid_amount: '0.0000',
        returned_amount: '0.0000',
        balance_due: '1092.5000',
      },
    });

    const { container } = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter>
            <PurchaseBillsPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await user.click(await screen.findByTestId('new-pb-btn'));

    // Lot/expiry section must NOT appear before selecting an expiry-tracked product
    expect(screen.queryByTestId('pb-batch-fields-0')).not.toBeInTheDocument();

    await user.selectOptions(await screen.findByLabelText(/^المورد/), 'sup-1');
    await user.selectOptions(screen.getByLabelText('المنتج 1'), 'item-exp-1');

    // Lot/expiry fields MUST appear automatically!
    expect(await screen.findByTestId('pb-batch-fields-0')).toBeInTheDocument();

    const qtyInput = screen.getByLabelText('الكمية 1');
    await user.clear(qtyInput);
    await user.type(qtyInput, '10');

    await user.type(screen.getByLabelText('رقم التشغيلة 1'), 'LOT-2026-A');
    await user.type(screen.getByLabelText('تاريخ انتهاء الصلاحية 1'), '2027-06-30');

    await user.click(screen.getByTestId('save-post-pb-btn'));

    await waitFor(() => {
      expect(createBillSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          contact_id: 'sup-1',
          post_immediately: true,
          lines: [
            expect.objectContaining({
              item_id: 'item-exp-1',
              quantity: '10',
              batch_number: 'LOT-2026-A',
              expiry_date: '2027-06-30',
            }),
          ],
        })
      );
    });

    expect(container.textContent ?? '').not.toMatch(BANNED_ARABIC_JARGON);
  });

  it('creates a new cost center in CostCentersPage and renders PurchaseOrdersPage & PurchaseReturnsPage without Arabic jargon', async () => {
    const user = userEvent.setup();
    const bootstrap = makePurchasingBootstrap();

    vi.spyOn(tenantApi, 'listCostCenters').mockResolvedValue({ cost_centers: [] });
    vi.spyOn(tenantApi, 'listBranches').mockResolvedValue({
      branches: [{ id: 'br-1', code: 'MAIN', name_ar: 'الفرع الرئيسي', name_en: 'Main Branch', is_main: true, is_active: true }],
    });
    const createCcSpy = vi.spyOn(tenantApi, 'createCostCenter').mockResolvedValue({
      cost_center: {
        id: 'cc-1',
        code: 'CC-ONLINE',
        name_ar: 'المتجر الإلكتروني',
        name_en: 'Online Store',
        is_active: true,
      },
    });

    const ccView = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter>
            <CostCentersPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await user.click(await screen.findByTestId('new-cc-btn'));
    await user.type(await screen.findByLabelText(/الرمز/), 'CC-ONLINE');
    await user.type(screen.getByLabelText(/الاسم بالعربية/), 'المتجر الإلكتروني');
    await user.click(screen.getByTestId('save-cc-btn'));

    await waitFor(() => {
      expect(createCcSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'CC-ONLINE',
          name_ar: 'المتجر الإلكتروني',
        })
      );
    });
    expect(ccView.container.textContent ?? '').not.toMatch(BANNED_ARABIC_JARGON);
    ccView.unmount();

    // Verify PurchaseOrdersPage & PurchaseReturnsPage render cleanly with zero banned technical jargon
    vi.spyOn(tenantApi, 'listPurchaseOrders').mockResolvedValue({ orders: [] });
    vi.spyOn(tenantApi, 'listContacts').mockResolvedValue({ contacts: [] });
    vi.spyOn(tenantApi, 'listItems').mockResolvedValue({ items: [] });

    const poView = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter>
            <PurchaseOrdersPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );
    await waitFor(() => expect(poView.container.textContent).toContain('أوامر الشراء المخزنية'));
    expect(poView.container.textContent ?? '').not.toMatch(BANNED_ARABIC_JARGON);
    poView.unmount();

    vi.spyOn(tenantApi, 'listPurchaseReturns').mockResolvedValue({ returns: [] });
    vi.spyOn(tenantApi, 'listPurchaseBills').mockResolvedValue({ bills: [] });
    vi.spyOn(tenantApi, 'listTreasuries').mockResolvedValue({ treasuries: [] });

    const prView = render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter>
            <PurchaseReturnsPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );
    await waitFor(() => expect(prView.container.textContent).toContain('مرتجعات المشتريات للموردين'));
    expect(prView.container.textContent ?? '').not.toMatch(BANNED_ARABIC_JARGON);
  });
});
