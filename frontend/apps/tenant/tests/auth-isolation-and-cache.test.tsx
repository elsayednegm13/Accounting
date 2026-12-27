import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { TenantAuthProvider, useTenantAuth } from '../src/context/TenantAuthContext';
import { clearTenantApiCache, tenantApi } from '../src/lib/api';
import {
  getTenantToken,
  getTenantTokenStorageKey,
  setActiveTenantSlug,
  setTenantToken,
} from '../src/lib/tenant';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function ProtectedChildProbe({ onChildFetch }: { onChildFetch: () => void }): React.JSX.Element {
  React.useEffect(() => {
    onChildFetch();
  }, [onChildFetch]);

  return <div data-testid="protected-dashboard-content">Protected Content</div>;
}

function TestGateApp({ onChildFetch }: { onChildFetch: () => void }): React.JSX.Element {
  const { authStatus, bootstrap } = useTenantAuth();

  if (authStatus === 'checking') {
    return <div data-testid="auth-checking">Checking...</div>;
  }
  if (authStatus !== 'authenticated' || !bootstrap) {
    return <div data-testid="redirected-to-login">Login Screen</div>;
  }
  return <ProtectedChildProbe onChildFetch={onChildFetch} />;
}

beforeEach(() => {
  window.localStorage.clear();
  clearTenantApiCache();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 15 (v2.2) — Tenant Token Isolation, Auth Gate & Request Deduplication', () => {
  it('isolates auth tokens per tenant slug (tenant_auth_token:{slug}) and prevents sending old tenant token on switch', async () => {
    // User logged in previously to ofoq-trading
    setActiveTenantSlug('ofoq-trading');
    setTenantToken('token-for-ofoq-only', 'ofoq-trading');

    expect(window.localStorage.getItem(getTenantTokenStorageKey('ofoq-trading'))).toBe('token-for-ofoq-only');
    expect(getTenantToken('ofoq-trading')).toBe('token-for-ofoq-only');

    // Now switch active tenant to negm
    setActiveTenantSlug('negm');
    expect(getTenantToken('negm')).toBeNull();
    expect(getTenantToken('ofoq-trading')).toBe('token-for-ofoq-only');

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const childFetchSpy = vi.fn();

    render(
      <AccountingUiProvider defaultDirection="rtl" disableToaster>
        <TenantAuthProvider>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route path="/" element={<TestGateApp onChildFetch={childFetchSpy} />} />
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('redirected-to-login')).toBeInTheDocument();
    });

    // Zero API requests fired (no 401/403 console spam) and child route never mounted
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(childFetchSpy).not.toHaveBeenCalled();
  });

  it('clears invalid token on 403 bootstrap rejection without mounting protected child pages or cascading calls', async () => {
    setActiveTenantSlug('negm');
    setTenantToken('stale-or-foreign-token', 'negm');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({ success: false, message: 'Forbidden cross-tenant token' }, 403)
    );
    const childFetchSpy = vi.fn();

    render(
      <AccountingUiProvider defaultDirection="rtl" disableToaster>
        <TenantAuthProvider>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route path="/" element={<TestGateApp onChildFetch={childFetchSpy} />} />
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('redirected-to-login')).toBeInTheDocument();
    });

    // Only the single bootstrap call ran; token was purged immediately and child never mounted
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(getTenantToken('negm')).toBeNull();
    expect(childFetchSpy).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent identical GET requests (In-Flight Dedup), serves TTL cache, and invalidates on mutation', async () => {
    setActiveTenantSlug('ofoq-trading');
    setTenantToken('valid-ofoq-token', 'ofoq-trading');

    let resolveFirstFetch!: (res: Response) => void;
    let callCount = 0;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      callCount += 1;
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (method === 'POST' && url.includes('/branches')) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            message: 'Created',
            data: { branch: { id: 'br-2', code: 'BR-2', name_ar: 'جدة', name_en: 'Jeddah', is_main: false, is_active: true } },
          }, 201)
        );
      }

      if (callCount === 1) {
        return new Promise<Response>((resolve) => {
          resolveFirstFetch = resolve;
        });
      }

      return Promise.resolve(
        jsonResponse({
          success: true,
          message: 'OK',
          data: {
            branches: [
              { id: 'br-1', code: 'MAIN', name_ar: 'الرياض', name_en: 'Riyadh', is_main: true, is_active: true },
              { id: 'br-2', code: 'BR-2', name_ar: 'جدة', name_en: 'Jeddah', is_main: false, is_active: true },
            ],
          },
        })
      );
    });

    // Fire 3 concurrent identical GET requests (simulating StrictMode + sibling components)
    const p1 = tenantApi.listBranches();
    const p2 = tenantApi.listBranches();
    const p3 = tenantApi.listBranches();

    // Only ONE network call is in flight
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    resolveFirstFetch(
      jsonResponse({
        success: true,
        message: 'OK',
        data: {
          branches: [
            { id: 'br-1', code: 'MAIN', name_ar: 'الرياض', name_en: 'Riyadh', is_main: true, is_active: true },
          ],
        },
      })
    );

    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    expect(r1.branches).toHaveLength(1);
    expect(r2.branches).toHaveLength(1);
    expect(r3.branches).toHaveLength(1);

    // Subsequent read within 45s TTL hits memory cache -> STILL 1 HTTP call total!
    const r4 = await tenantApi.listBranches();
    expect(r4.branches).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Mutation automatically invalidates /branches scope
    await tenantApi.createBranch({ code: 'BR-2', name_ar: 'جدة', name_en: 'Jeddah' });
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    // Next GET fetches fresh list from server
    const r5 = await tenantApi.listBranches();
    expect(r5.branches).toHaveLength(2);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });
});
