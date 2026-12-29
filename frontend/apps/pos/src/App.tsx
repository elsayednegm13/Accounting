import * as React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AccountingUiProvider, ErrorBoundary, useAccountingUi, usePlatformBranding } from '@accounting/ui';
import { PosAuthProvider, usePosAuth } from './context/PosAuthContext';
import { API_BASE_URL } from './lib/api';
import { setPosToken } from './lib/tenant';

const KdsPage = React.lazy(() => import('./pages/KdsPage').then((m) => ({ default: m.KdsPage })));
const LoginPage = React.lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const PosTerminalPage = React.lazy(() => import('./pages/PosTerminalPage').then((m) => ({ default: m.PosTerminalPage })));
const ShiftPage = React.lazy(() => import('./pages/ShiftPage').then((m) => ({ default: m.ShiftPage })));

function RouteLoadingFallback(): React.JSX.Element {
  return (
    <div className="flex h-dvh items-center justify-center bg-surface-canvas text-sm text-ink-secondary">
      جاري تحميل الشاشة...
    </div>
  );
}

function RequirePosAuth({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { bootstrap, authStatus } = usePosAuth();
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const { branding } = usePlatformBranding({ apiBaseUrl: API_BASE_URL });

  React.useEffect(() => {
    if (typeof document !== 'undefined' && bootstrap) {
      const brandLabel = isAr ? branding.name_ar : branding.name_en;
      document.title = `${bootstrap.tenant.name} — ${brandLabel}`;
    }
  }, [bootstrap, isAr, branding.name_ar, branding.name_en]);

  if (authStatus === 'checking') {
    return (
      <div className="flex h-dvh items-center justify-center bg-surface-canvas text-sm text-ink-secondary">
        جاري تحميل نظام نقاط البيع...
      </div>
    );
  }

  if (authStatus !== 'authenticated' || !bootstrap) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

export function App(): React.JSX.Element {
  const routerBasename = import.meta.env.BASE_URL.replace(/\/+$/, '') || undefined;

  const handleEmergencyLogout = (): void => {
    setPosToken(null);
    if (typeof window !== 'undefined') {
      const loginPath = routerBasename ? `${routerBasename}/login` : '/login';
      window.location.assign(loginPath);
    }
  };

  return (
    <ErrorBoundary onLogout={handleEmergencyLogout}>
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light">
        <PosAuthProvider>
          <BrowserRouter basename={routerBasename}>
            <React.Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route
                  path="/shift"
                  element={
                    <RequirePosAuth>
                      <ShiftPage />
                    </RequirePosAuth>
                  }
                />
                <Route
                  path="/pos"
                  element={
                    <RequirePosAuth>
                      <PosTerminalPage />
                    </RequirePosAuth>
                  }
                />
                <Route
                  path="/kds"
                  element={
                    <RequirePosAuth>
                      <KdsPage />
                    </RequirePosAuth>
                  }
                />
                <Route path="*" element={<Navigate to="/shift" replace />} />
              </Routes>
            </React.Suspense>
          </BrowserRouter>
        </PosAuthProvider>
      </AccountingUiProvider>
    </ErrorBoundary>
  );
}
