import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import {
  apiRequest,
  getSuperAdminToken,
  RESERVED_SUBDOMAINS,
  SA_TOKEN_STORAGE_KEY,
  setSuperAdminToken,
  validateTenantSlug,
} from '../src/lib/api';
import { DashboardPage } from '../src/pages/DashboardPage';
import { TenantsPage } from '../src/pages/TenantsPage';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('@accounting/super-admin API client & slug validation', () => {
  it('stores token under isolated sa_auth_token key and attaches Bearer header on requests', async () => {
    setSuperAdminToken('sa-secret-token-123');
    expect(window.localStorage.getItem(SA_TOKEN_STORAGE_KEY)).toBe('sa-secret-token-123');
    expect(getSuperAdminToken()).toBe('sa-secret-token-123');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({ success: true, message: 'OK', data: { ok: true }, errors: null }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const result = await apiRequest<{ ok: boolean }>('/super-admin/dashboard');
    expect(result.ok).toBe(true);

    const [, init] = fetchSpy.mock.calls[0]!;
    const headers = init?.headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer sa-secret-token-123');
  });

  it('rejects all 13 reserved subdomains and invalid formats while accepting valid company slugs', () => {
    expect(RESERVED_SUBDOMAINS).toHaveLength(13);

    for (const reserved of RESERVED_SUBDOMAINS) {
      const res = validateTenantSlug(reserved);
      expect(res.valid).toBe(false);
      expect(res.reason).toBe('reserved');
    }

    expect(validateTenantSlug('ab').valid).toBe(false);
    expect(validateTenantSlug('-bad').valid).toBe(false);
    expect(validateTenantSlug('bad_slug').valid).toBe(false);

    expect(validateTenantSlug('al-nukhba-01')).toEqual({
      valid: true,
      reason: null,
      normalized: 'al-nukhba-01',
    });
  });

  it('shows live subdomain preview and blocks reserved subdomains inside Provision Tenant dialog', async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/super-admin/tenants')) {
        return new Response(JSON.stringify({ success: true, message: 'OK', data: { tenants: [] }, errors: null }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ success: true, message: 'OK', data: { plans: [] }, errors: null }), {
        status: 200,
      });
    });

    render(
      <AccountingUiProvider defaultDirection="ltr" defaultThemeMode="light" disableToaster>
        <TenantsPage />
      </AccountingUiProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Provision Tenant/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Provision Tenant/i }));

    const slugInput = await screen.findByLabelText(/Subdomain Slug/i);
    await user.type(slugInput, 'superadmin');

    expect(screen.getByTestId('slug-validation-error')).toBeInTheDocument();

    await user.clear(slugInput);
    await user.type(slugInput, 'riyadh-mart');

    expect(screen.queryByTestId('slug-validation-error')).not.toBeInTheDocument();
    expect(screen.getByText(/https:\/\/riyadh-mart\./i)).toBeInTheDocument();
  });

  it('renders DashboardPage cleanly against the verbatim live /super-admin/dashboard JSON contract', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          message: 'Platform dashboard loaded.',
          data: {
            metrics: {
              total_tenants: 2,
              active_tenants: 1,
              trial_tenants: 1,
              suspended_tenants: 0,
              open_tickets: 3,
              mrr: '449.0000',
              mrr_currency: 'SAR',
              plans_total: 3,
              plans_active: 3,
            },
            tenants_by_status: { active: 1, trial: 1 },
            open_tickets_by_department: { accounting_support: 1, sales: 1, technical: 1 },
            tickets_by_source: { tenant: 1, website: 2 },
            recent_tenants: [
              {
                id: '01a2af15-2a0a-7f37-abb6-201c675f6a44',
                name: 'شركة أفق للتجارة | Ofoq Trading Co.',
                slug: 'ofoq-trading',
                custom_domain: null,
                status: 'active',
                plan_id: '01a2af15-2986-7f9d-b318-e3adaf2ca954',
                trial_ends_at: null,
                subscription_ends_at: null,
                locale: 'ar',
                currency: 'SAR',
                timezone: 'Asia/Riyadh',
                features: { accounting_core: true, pos_retail: true },
                branding: { primary_color: '#0F766E', accent_color: '#0284C7' },
                created_at: '2026-12-25T21:22:09.000000Z',
              },
            ],
            recent_tickets: [
              {
                id: '01a2af15-3fe2-7c31-98e7-1327c2773ff1',
                ticket_number: 'TKT-2026-0004',
                source: 'tenant',
                tenant_id: '01a2af15-2a0a-7f37-abb6-201c675f6a44',
                requester_name: 'أحمد المدير',
                requester_email: 'owner@ofoq.local',
                requester_phone: null,
                requester_company: 'شركة أفق للتجارة | Ofoq Trading Co.',
                department: 'accounting_support',
                priority: 'medium',
                status: 'open',
                subject: 'تفعيل قوالب الطباعة ثنائية اللغة لـ ZATCA',
                last_reply_at: '2026-12-25T21:22:15.000000Z',
                created_at: '2026-12-25T21:22:15.000000Z',
              },
            ],
          },
          errors: null,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <DashboardPage />
      </AccountingUiProvider>
    );

    expect(await screen.findByText('شركة أفق للتجارة | Ofoq Trading Co.')).toBeInTheDocument();
    expect(screen.getByText('TKT-2026-0004')).toBeInTheDocument();
    expect(screen.getByText(/449\.00/)).toBeInTheDocument();
  });
});
