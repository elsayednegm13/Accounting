import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { TenantAuthProvider, useTenantAuth } from '../src/context/TenantAuthContext';
import { clearTenantApiCache, type TenantBootstrap } from '../src/lib/api';
import {
  getActiveTenantSlug,
  getTenantToken,
  setActiveTenantSlug,
  setTenantToken,
  TENANT_SLUG_STORAGE_KEY,
} from '../src/lib/tenant';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeBootstrap(name: string): TenantBootstrap {
  return {
    tenant: {
      id: 'ten-p18-1',
      name,
      slug: 'ofoq-trading',
      status: 'active',
      locale: 'ar',
      currency: 'SAR',
      timezone: 'Asia/Riyadh',
      settings: { name_ar: name, name_en: 'Ofoq Trading' },
      features: { accounting_core: true, pos_retail: true, inventory: true },
      branding: { primary_color: '#0F766E' },
    },
    quotas: {
      limits: { max_users: 20, max_branches: 5, max_registers: 10, max_storage_mb: 10240 },
      usage: { users: 1, branches: 1, registers: 1, storage_bytes: 0, storage_mb: '0.00' },
    },
    user: {
      id: 'usr-p18-1',
      name: 'مالك الشركة',
      email: 'owner@ofoq.local',
      locale: 'ar',
      branch_access_mode: 'all',
      allowed_branches: [],
      roles: [],
      permissions: ['company.settings.view'],
    },
    unread_notifications_count: 0,
  };
}

function AuthenticatedShellProbe({ onMount }: { onMount: () => void }): React.JSX.Element {
  const { authStatus, bootstrap, refreshBootstrap } = useTenantAuth();

  if (authStatus === 'checking') {
    return <div data-testid="checking-screen">Loading...</div>;
  }
  if (authStatus !== 'authenticated' || !bootstrap) {
    return <div data-testid="login-screen">Unauthenticated</div>;
  }

  return (
    <ChildMountCounter
      onMount={onMount}
      tenantName={bootstrap.tenant.name}
      onRefresh={() => void refreshBootstrap()}
    />
  );
}

function ChildMountCounter({
  onMount,
  tenantName,
  onRefresh,
}: {
  onMount: () => void;
  tenantName: string;
  onRefresh: () => void;
}): React.JSX.Element {
  React.useEffect(() => {
    onMount();
  }, [onMount]);

  return (
    <div>
      <span data-testid="tenant-name">{tenantName}</span>
      <button type="button" data-testid="refresh-bootstrap-btn" onClick={onRefresh}>
        Refresh
      </button>
    </div>
  );
}

describe('Phase 18 (v2.5) — Silent Tenant Refresh, 5xx Session Preservation & Per-Tab Isolation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    clearTenantApiCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    clearTenantApiCache();
  });

  it('performs silent refreshBootstrap without unmounting active layout and preserves token/session on transient 500 error', async () => {
    const user = userEvent.setup();
    setActiveTenantSlug('ofoq-trading');
    setTenantToken('persistent-ofoq-token', 'ofoq-trading');

    let bootstrapCall = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/api/v1/tenant/notifications')) {
        return Promise.resolve(
          jsonResponse({ success: true, message: 'OK', data: { notifications: [], unread_count: 0 } })
        );
      }
      if (url.includes('/api/v1/tenant/bootstrap')) {
        bootstrapCall += 1;
        if (bootstrapCall === 1) {
          return Promise.resolve(jsonResponse({ success: true, message: 'OK', data: makeBootstrap('شركة أفق 1') }));
        }
        if (bootstrapCall === 2) {
          return Promise.resolve(jsonResponse({ success: true, message: 'OK', data: makeBootstrap('شركة أفق المحدّثة') }));
        }
        return Promise.resolve(
          jsonResponse({ success: false, message: 'Temporary database overload' }, 500)
        );
      }
      return Promise.resolve(jsonResponse({ success: false, message: 'Not Found' }, 404));
    });

    const onMount = vi.fn();

    render(
      <AccountingUiProvider defaultDirection="rtl" disableToaster>
        <TenantAuthProvider>
          <AuthenticatedShellProbe onMount={onMount} />
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    // 1. Initial load authenticates and mounts active layout once
    await waitFor(() => {
      expect(screen.getByTestId('tenant-name')).toHaveTextContent('شركة أفق 1');
    });
    expect(onMount).toHaveBeenCalledTimes(1);

    // 2. Background refreshBootstrap updates data WITHOUT unmounting child (mountCount stays 1!)
    clearTenantApiCache();
    await user.click(screen.getByTestId('refresh-bootstrap-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('tenant-name')).toHaveTextContent('شركة أفق المحدّثة');
    });
    expect(onMount).toHaveBeenCalledTimes(1);

    // 3. Transient 500 error on refreshBootstrap MUST preserve token and keep user authenticated
    clearTenantApiCache();
    await user.click(screen.getByTestId('refresh-bootstrap-btn'));
    await waitFor(() => {
      expect(bootstrapCall).toBe(3);
    });

    expect(getTenantToken('ofoq-trading')).toBe('persistent-ofoq-token');
    expect(screen.getByTestId('tenant-name')).toHaveTextContent('شركة أفق المحدّثة');
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it('isolates active tenant slug per browser tab using sessionStorage without cross-tab hijacking', () => {
    // Tab 1 explicitly activates ofoq-trading
    setActiveTenantSlug('ofoq-trading');
    expect(getActiveTenantSlug()).toBe('ofoq-trading');

    // Simulate Tab 2 switching shared localStorage to najd-cafe
    window.localStorage.setItem(TENANT_SLUG_STORAGE_KEY, 'najd-cafe');

    // Tab 1 MUST stay locked to its own sessionStorage tenant
    expect(getActiveTenantSlug()).toBe('ofoq-trading');

    // Now simulate a fresh Tab 2 opening with ?tenant=branch-b
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/?tenant=branch-b');
    expect(getActiveTenantSlug()).toBe('branch-b');
    expect(window.sessionStorage.getItem(TENANT_SLUG_STORAGE_KEY)).toBe('branch-b');
    // Shared localStorage was NOT overwritten by ?tenant= query param
    expect(window.localStorage.getItem(TENANT_SLUG_STORAGE_KEY)).toBe('najd-cafe');
  });
});
