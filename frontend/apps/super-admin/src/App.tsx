import * as React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AccountingUiProvider, ErrorBoundary } from '@accounting/ui';
import { SuperAdminLayout } from './components/SuperAdminLayout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { setSuperAdminToken } from './lib/api';
import { CampaignsPage } from './pages/CampaignsPage';
import { CmsPage } from './pages/CmsPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { PlansPage } from './pages/PlansPage';
import { TenantsPage } from './pages/TenantsPage';
import { TicketsPage } from './pages/TicketsPage';

function ProtectedRoutes(): React.JSX.Element {
  const { admin, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface-canvas text-sm text-ink-secondary">
        Loading Super Admin...
      </div>
    );
  }

  if (!admin) {
    return <Navigate to="/login" replace />;
  }

  return <SuperAdminLayout />;
}

export function App(): React.JSX.Element {
  const handleEmergencyLogout = (): void => {
    setSuperAdminToken(null);
    if (typeof window !== 'undefined') {
      window.location.assign('/login');
    }
  };

  return (
    <ErrorBoundary onLogout={handleEmergencyLogout}>
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light">
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<ProtectedRoutes />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/tenants" element={<TenantsPage />} />
                <Route path="/plans" element={<PlansPage />} />
                <Route path="/cms" element={<CmsPage />} />
                <Route path="/tickets" element={<TicketsPage />} />
                <Route path="/campaigns" element={<CampaignsPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </AccountingUiProvider>
    </ErrorBoundary>
  );
}
