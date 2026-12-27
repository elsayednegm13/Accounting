import * as React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AccountingUiProvider, ErrorBoundary } from '@accounting/ui';
import { SuperAdminLayout } from './components/SuperAdminLayout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { setSuperAdminToken } from './lib/api';
import { BillingInvoicesPage } from './pages/BillingInvoicesPage';
import { CampaignsPage } from './pages/CampaignsPage';
import { CmsPage } from './pages/CmsPage';
import { DashboardPage } from './pages/DashboardPage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { LeadsInboxPage } from './pages/LeadsInboxPage';
import { LoginPage } from './pages/LoginPage';
import { PlansPage } from './pages/PlansPage';
import { ProfilePage } from './pages/ProfilePage';
import { SubscriptionsPage } from './pages/SubscriptionsPage';
import { TenantsPage } from './pages/TenantsPage';
import { TicketsPage } from './pages/TicketsPage';

function ProtectedRoutes(): React.JSX.Element {
  const { admin, authStatus } = useAuth();

  if (authStatus === 'checking') {
    return (
      <div className="flex h-screen items-center justify-center bg-surface-canvas text-sm text-ink-secondary">
        جاري تحميل بوابة إدارة المنصة...
      </div>
    );
  }

  if (authStatus !== 'authenticated' || !admin) {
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
                <Route path="/subscriptions" element={<SubscriptionsPage />} />
                <Route path="/billing" element={<BillingInvoicesPage />} />
                <Route path="/leads" element={<LeadsInboxPage />} />
                <Route path="/tickets" element={<TicketsPage />} />
                <Route path="/campaigns" element={<CampaignsPage />} />
                <Route path="/cms" element={<CmsPage />} />
                <Route path="/integrations" element={<IntegrationsPage />} />
                <Route path="/profile" element={<ProfilePage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </AccountingUiProvider>
    </ErrorBoundary>
  );
}
