import * as React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FORBIDDEN_ARABIC_TECHNICAL_TERMS } from '@accounting/shared';
import { AccountingUiProvider } from '@accounting/ui';
import { TenantLayout } from '../src/components/TenantLayout';
import { TenantAuthProvider } from '../src/context/TenantAuthContext';
import { clearTenantApiCache, type TenantBootstrap } from '../src/lib/api';
import { DashboardPage } from '../src/pages/DashboardPage';
import { TeamPage } from '../src/pages/TeamPage';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeBootstrap(overrides?: {
  isPosOnly?: boolean;
  deploymentPreset?: string;
  features?: Record<string, boolean>;
  branchAccessMode?: 'all' | 'assigned';
  allowedBranches?: Array<{ id: string; code: string; name_ar: string; name_en: string; is_main?: boolean }>;
}): TenantBootstrap {
  const defaultFeatures: Record<string, boolean> = overrides?.features ?? {
    accounting_core: true,
    accounting_suite: true,
    invoicing_suite: true,
    purchasing_suite: true,
    inventory: true,
    pos_retail: true,
    pos_fnb: true,
    custom_print_templates: true,
    excel_io: true,
    internal_chat: true,
    chat: true,
  };

  const branches = overrides?.allowedBranches ?? [
    { id: 'br-1', code: 'MAIN', name_ar: 'الفرع الرئيسي - الرياض', name_en: 'Main Riyadh Branch', is_main: true },
    { id: 'br-2', code: 'JED-02', name_ar: 'فرع جدة التجاري', name_en: 'Jeddah Commercial Branch', is_main: false },
  ];

  return {
    tenant: {
      id: 'tenant-1',
      name: 'شركة أفق للتجارة | Ofoq Trading Co.',
      slug: 'ofoq-trading',
      status: 'active',
      deployment_preset: overrides?.deploymentPreset ?? 'full_suite',
      is_pos_only: overrides?.isPosOnly ?? false,
      locale: 'ar',
      currency: 'SAR',
      timezone: 'Asia/Riyadh',
      settings: { name_ar: 'شركة أفق للتجارة', name_en: 'Ofoq Trading Co.' },
      features: defaultFeatures,
      effective_features: defaultFeatures,
      branding: { primary_color: '#0F766E', accent_color: '#0284C7' },
      plan: { id: 'p-1', code: 'fnb-enterprise', name_ar: 'باقة المطاعم والفروع', name_en: 'Enterprise' },
    },
    quotas: {
      limits: { max_users: 20, max_branches: 5, max_registers: 10, max_storage_mb: 10240 },
      usage: { users: 3, branches: 2, registers: 2, storage_bytes: 1048576, storage_mb: '1.00' },
    },
    user: {
      id: 'user-1',
      name: 'أحمد المدير',
      email: 'owner@ofoq.local',
      locale: 'ar',
      branch_access_mode: overrides?.branchAccessMode ?? 'all',
      allowed_branches: branches,
      default_branch_id: branches[0]?.id ?? null,
      default_branch: branches[0] ?? null,
      roles: [{ id: 'role-owner', code: 'owner', name_ar: 'مالك', name_en: 'Owner' }],
      permissions: [
        'company.settings.view',
        'branches.view',
        'users.view',
        'users.manage',
        'roles.view',
        'accounting.view',
        'operations.items.view',
        'operations.invoices.view',
        'operations.invoices.manage',
        'operations.expenses.view',
        'purchasing.view',
        'inventory.view',
        'pos.access',
        'reports.view',
        'chat.access',
      ],
    },
    unread_notifications_count: 0,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  clearTenantApiCache();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 16 (v2.3) — 3-Tier Branch Switcher, POS-Only Mode & Team Branch Assignment', () => {
  it('shows a locked single-branch badge for single-branch employees and a topbar branch switcher for multi-branch employees', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({
        success: true,
        message: 'ok',
        data: {
          currency: 'SAR',
          total_liquidity: '50000.0000',
          month_revenue: '12000.0000',
          month_expense: '4000.0000',
          burn_rate: '4000.0000',
          runway_months: '12.50',
          partners_net_balance: '0.0000',
          ledger_balanced: true,
          ledger_total_debit: '0.0000',
          ledger_total_credit: '0.0000',
          periods: { open: 12, locked: 0 },
          treasuries: [],
          partners: [],
        },
      })
    );

    // 1. Single-branch restricted employee -> locked badge ONLY, no branch dropdown
    const singleBranchBootstrap = makeBootstrap({
      branchAccessMode: 'assigned',
      allowedBranches: [
        { id: 'br-2', code: 'JED-02', name_ar: 'فرع جدة التجاري', name_en: 'Jeddah Branch', is_main: false },
      ],
    });

    const { unmount } = render(
      <AccountingUiProvider defaultDirection="rtl" disableToaster>
        <TenantAuthProvider initialBootstrap={singleBranchBootstrap}>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<TenantLayout />}>
                <Route path="/" element={<DashboardPage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    expect(screen.getByTestId('locked-branch-badge')).toHaveTextContent('فرع جدة التجاري');
    expect(screen.queryByTestId('topbar-branch-switcher')).not.toBeInTheDocument();

    unmount();

    // 2. Multi-branch / unrestricted employee -> active topbar branch switcher rendered
    const multiBranchBootstrap = makeBootstrap({ branchAccessMode: 'all' });

    render(
      <AccountingUiProvider defaultDirection="rtl" disableToaster>
        <TenantAuthProvider initialBootstrap={multiBranchBootstrap}>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<TenantLayout />}>
                <Route path="/" element={<DashboardPage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    const switcher = screen.getByTestId('topbar-branch-switcher') as HTMLSelectElement;
    expect(switcher).toBeInTheDocument();
    expect(screen.queryByTestId('locked-branch-badge')).not.toBeInTheDocument();

    fireEvent.change(switcher, { target: { value: 'br-2' } });
    expect(switcher.value).toBe('br-2');
    expect(window.localStorage.getItem('tenant_active_branch:ofoq-trading')).toBe('br-2');
  });

  it('adapts sidebar & dashboard for pos_fnb_only tenants without calling closed accounting endpoints or showing technical jargon', async () => {
    const requestedUrls: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes('/api/v1/tenant/pos/dashboard-summary')) {
        return jsonResponse({
          success: true,
          message: 'ok',
          data: {
            currency: 'SAR',
            branch_id: null,
            today_sales: '2850.0000',
            month_sales: '48200.0000',
            today_orders_count: 34,
            month_orders_count: 612,
            open_sessions_count: 2,
            open_sessions: [],
            active_registers_count: 3,
            fnb_enabled: true,
            tables_summary: { total: 10, available: 6, occupied: 3, reserved: 1, billing: 0 },
            kds_summary: { pending: 2, preparing: 1, ready: 1, active_total: 4 },
          },
        });
      }
      return jsonResponse({ success: false, message: 'Unexpected endpoint' }, 403);
    });

    const posOnlyBootstrap = makeBootstrap({
      isPosOnly: true,
      deploymentPreset: 'pos_fnb_only',
      features: {
        accounting_core: false,
        accounting_suite: false,
        invoicing_suite: false,
        purchasing_suite: false,
        inventory: false,
        pos_retail: true,
        pos_fnb: true,
        custom_print_templates: true,
        excel_io: false,
        internal_chat: true,
        chat: true,
      },
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" disableToaster>
        <TenantAuthProvider initialBootstrap={posOnlyBootstrap}>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<TenantLayout />}>
                <Route path="/" element={<DashboardPage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('pos-only-dashboard')).toBeInTheDocument();
      expect(screen.getByText(/34 طلب مكتمل اليوم/)).toBeInTheDocument();
    });

    // Founder / Accountant switcher MUST be hidden in POS-only mode
    expect(screen.queryByTestId('mode-btn-founder')).not.toBeInTheDocument();
    expect(screen.queryByTestId('mode-btn-accountant')).not.toBeInTheDocument();

    // Closed accounting / invoicing / purchasing sidebar links MUST be hidden
    expect(screen.queryByText('السيولة والمحاسبة')).not.toBeInTheDocument();
    expect(screen.queryByText('الفواتير الضريبية')).not.toBeInTheDocument();
    expect(screen.queryByText('أوامر الشراء')).not.toBeInTheDocument();

    // Prominent POS & Kitchen CTAs MUST be visible
    expect(screen.getByText('فتح شاشة الكاشير')).toBeInTheDocument();
    expect(screen.getByText('فتح شاشة المطبخ')).toBeInTheDocument();
    expect(screen.getByText('حالة الصالة والمطبخ اللحظية')).toBeInTheDocument();

    // ZERO calls to closed /accounting/overview endpoint!
    expect(requestedUrls.some((u) => u.includes('/accounting/overview'))).toBe(false);
    expect(requestedUrls.some((u) => u.includes('/pos/dashboard-summary'))).toBe(true);

    // Strict 100% Arabic business language check (zero forbidden technical jargon)
    const visibleText = document.body.textContent ?? '';
    for (const term of FORBIDDEN_ARABIC_TECHNICAL_TERMS) {
      expect(visibleText).not.toContain(term);
    }
  });

  it('allows assigning specific branches to a team member in TeamPage and submits branch_access_mode + assigned_branch_ids', async () => {
    const user = userEvent.setup();
    const submitted: { payload: Record<string, unknown> | null } = { payload: null };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.includes('/api/v1/tenant/users') && method === 'POST') {
        submitted.payload = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return jsonResponse({ success: true, message: 'created', data: { user: { id: 'u-new', ...submitted.payload } } }, 201);
      }
      if (url.includes('/api/v1/tenant/users')) {
        return jsonResponse({
          success: true,
          message: 'ok',
          data: {
            users: [
              {
                id: 'u-jed',
                name: 'فيصل مدير فرع جدة',
                email: 'jeddah@ofoq.local',
                locale: 'ar',
                is_active: true,
                branch_access_mode: 'assigned',
                assigned_branches: [{ id: 'br-2', code: 'JED-02', name_ar: 'فرع جدة التجاري', name_en: 'Jeddah' }],
                roles: [{ id: 'r-1', code: 'accountant', name_ar: 'محاسب', name_en: 'Accountant' }],
              },
            ],
            quotas: {
              limits: { max_users: 20, max_branches: 5, max_registers: 10, max_storage_mb: 10240 },
              usage: { users: 1, branches: 2, storage_bytes: 0, storage_mb: '0.00' },
            },
          },
        });
      }
      if (url.includes('/api/v1/tenant/branches')) {
        return jsonResponse({
          success: true,
          message: 'ok',
          data: {
            branches: [
              { id: 'br-1', code: 'MAIN', name_ar: 'الفرع الرئيسي - الرياض', name_en: 'Main Riyadh', is_main: true, is_active: true },
              { id: 'br-2', code: 'JED-02', name_ar: 'فرع جدة التجاري', name_en: 'Jeddah Branch', is_main: false, is_active: true },
            ],
          },
        });
      }
      if (url.includes('/api/v1/tenant/roles')) {
        return jsonResponse({
          success: true,
          message: 'ok',
          data: {
            roles: [{ id: 'r-1', code: 'accountant', name_ar: 'محاسب', name_en: 'Accountant', permissions: ['accounting.view'], is_system: true }],
          },
        });
      }
      if (url.includes('/api/v1/tenant/permissions')) {
        return jsonResponse({ success: true, message: 'ok', data: { groups: [], codes: [] } });
      }
      return jsonResponse({ success: true, message: 'ok', data: {} });
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" disableToaster>
        <TenantAuthProvider initialBootstrap={makeBootstrap()}>
          <MemoryRouter initialEntries={['/team']}>
            <TeamPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('فيصل مدير فرع جدة')).toBeInTheDocument();
      expect(screen.getByText('فرع جدة التجاري')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /دعوة موظف جديد/i }));

    await user.type(screen.getByLabelText(/الاسم الكامل/i), 'سالم كاشير جدة');
    await user.type(screen.getByLabelText(/البريد الإلكتروني/i), 'salem@ofoq.local');
    await user.type(screen.getByLabelText(/كلمة المرور المؤقتة/i), 'Password123!');

    // Switch branch scope to "Specific Assigned Branches"
    await user.click(screen.getByTestId('branch-scope-assigned'));
    expect(screen.getByTestId('assigned-branches-selector')).toBeInTheDocument();

    // Submit form
    await user.click(screen.getByRole('button', { name: /^حفظ$/i }));

    await waitFor(() => {
      expect(submitted.payload).not.toBeNull();
    });

    expect(submitted.payload?.branch_access_mode).toBe('assigned');
    expect(Array.isArray(submitted.payload?.assigned_branch_ids)).toBe(true);
    expect((submitted.payload?.assigned_branch_ids as string[]).length).toBeGreaterThanOrEqual(1);
  });
});
