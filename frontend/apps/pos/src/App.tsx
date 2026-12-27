import * as React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AccountingUiProvider, ErrorBoundary } from '@accounting/ui';
import { PosAuthProvider, usePosAuth } from './context/PosAuthContext';
import { setPosToken } from './lib/tenant';
import { KdsPage } from './pages/KdsPage';
import { LoginPage } from './pages/LoginPage';
import { PosTerminalPage } from './pages/PosTerminalPage';
import { ShiftPage } from './pages/ShiftPage';

function RequirePosAuth({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { bootstrap, authStatus } = usePosAuth();

  if (authStatus === 'checking') {
    return (
      <div className="flex h-screen items-center justify-center bg-surface-canvas text-sm text-ink-secondary">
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
          </BrowserRouter>
        </PosAuthProvider>
      </AccountingUiProvider>
    </ErrorBoundary>
  );
}
