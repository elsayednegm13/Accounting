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
});
