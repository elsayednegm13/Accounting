import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { clearSuperAdminApiCache, setSuperAdminToken } from '../src/lib/api';
import { TenantsPage } from '../src/pages/TenantsPage';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  window.localStorage.clear();
  clearSuperAdminApiCache();
  setSuperAdminToken('sa-test-token');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 16 (v2.3) — Super Admin Per-Tenant Modular Customization & Quota Overrides', () => {
  it('selects pos_fnb_only preset, overrides a single module & quota, and saves via PUT /super-admin/tenants/{id}/customization', async () => {
    const user = userEvent.setup();
    const captured: { url: string; body: Record<string, unknown> | null } = { url: '', body: null };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.includes('/super-admin/tenants/t-cafe/customization') && method === 'PUT') {
        captured.url = url;
        captured.body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return jsonResponse({
          success: true,
          message: 'Tenant customization updated successfully.',
          data: {
            tenant: { id: 't-cafe', slug: 'najd-cafe', deployment_preset: 'pos_fnb_only' },
            effective_features: captured.body.feature_overrides,
            effective_quotas: { max_registers: 8 },
            is_pos_only: true,
          },
        });
      }

      if (url.includes('/super-admin/tenants')) {
        return jsonResponse({
          success: true,
          message: 'Tenants fetched.',
          data: {
            tenants: [
              {
                id: 't-cafe',
                name: 'مقهى نجد | Najd Cafe',
                slug: 'najd-cafe',
                custom_domain: null,
                status: 'active',
                plan_id: 'plan-1',
                deployment_preset: 'full_suite',
                is_pos_only: false,
                plan: {
                  id: 'plan-1',
                  code: 'business-pos',
                  name_ar: 'باقة الأعمال',
                  name_en: 'Business Plan',
                  price_monthly: '449.0000',
                  currency: 'SAR',
                  quotas: { max_users: 10, max_branches: 2, max_registers: 2, max_storage_mb: 5120 },
                },
                trial_ends_at: null,
                subscription_ends_at: null,
                locale: 'ar',
                currency: 'SAR',
                timezone: 'Asia/Riyadh',
                features: { accounting_suite: true, invoicing_suite: true, pos_retail: true, pos_fnb: true },
                effective_features: { accounting_suite: true, invoicing_suite: true, pos_retail: true, pos_fnb: true },
                feature_overrides: {},
                quota_overrides: {},
                branding: {},
                created_at: '2026-12-27T00:00:00Z',
              },
            ],
            meta: { current_page: 1, last_page: 1, per_page: 15, total: 1, from: 1, to: 1 },
          },
        });
      }

      if (url.includes('/super-admin/plans')) {
        return jsonResponse({
          success: true,
          message: 'Plans fetched.',
          data: {
            plans: [
              {
                id: 'plan-1',
                code: 'business-pos',
                preset_type: 'retail_rewaa',
                name_ar: 'باقة الأعمال',
                name_en: 'Business Plan',
                description_ar: null,
                description_en: null,
                price_monthly: '449.0000',
                price_yearly: '4490.0000',
                currency: 'SAR',
                trial_days: 14,
                is_public: true,
                is_active: true,
                sort_order: 1,
                quotas: { max_users: 10, max_branches: 2, max_registers: 2, max_storage_mb: 5120 },
                features: { accounting_suite: true, invoicing_suite: true, pos_retail: true },
              },
            ],
          },
        });
      }

      return jsonResponse({ success: true, message: 'OK', data: {} });
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantsPage />
      </AccountingUiProvider>
    );

    const customizeBtn = await screen.findByTestId('customize-tenant-najd-cafe');
    await user.click(customizeBtn);

    // Select one-click preset: Cafes & Restaurants POS Only
    const fnbPresetCard = await screen.findByTestId('preset-card-pos_fnb_only');
    await user.click(fnbPresetCard);

    // Override max_registers quota specifically for this tenant
    const maxRegistersInput = screen.getByLabelText(/أقصى أجهزة كاشير/i);
    await user.clear(maxRegistersInput);
    await user.type(maxRegistersInput, '8');

    // Toggle inventory module individually on top of the preset
    const invSwitchCard = screen.getByTestId('feature-switch-inventory');
    const invSwitchBtn = invSwitchCard.querySelector('button[role="switch"]') as HTMLElement;
    await user.click(invSwitchBtn);

    // Save customization
    await user.click(screen.getByTestId('save-tenant-customization'));

    await waitFor(() => {
      expect(captured.body).not.toBeNull();
    });

    expect(captured.url).toContain('/super-admin/tenants/t-cafe/customization');
    expect(captured.body?.deployment_preset).toBe('pos_fnb_only');

    const overrides = captured.body?.feature_overrides as Record<string, boolean>;
    expect(overrides.pos_fnb).toBe(true);
    expect(overrides.pos_retail).toBe(true);
    expect(overrides.accounting_suite).toBe(false);
    expect(overrides.invoicing_suite).toBe(false);
    expect(overrides.inventory).toBe(true);

    const quotas = captured.body?.quota_overrides as Record<string, number>;
    expect(quotas.max_registers).toBe(8);
  });
});
