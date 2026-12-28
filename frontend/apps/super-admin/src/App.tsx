import * as React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AccountingUiProvider, ErrorBoundary } from '@accounting/ui';
import { SuperAdminLayout } from './components/SuperAdminLayout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { setSuperAdminToken } from './lib/api';

const BillingInvoicesPage = React.lazy(() => import('./pages/BillingInvoicesPage').then((m) => ({ default: m.BillingInvoicesPage })));
const CampaignsPage = React.lazy(() => import('./pages/CampaignsPage').then((m) => ({ default: m.CampaignsPage })));
const CmsPage = React.lazy(() => import('./pages/CmsPage').then((m) => ({ default: m.CmsPage })));
const DashboardPage = React.lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const IntegrationsPage = React.lazy(() => import('./pages/IntegrationsPage').then((m) => ({ default: m.IntegrationsPage })));
const LeadsInboxPage = React.lazy(() => import('./pages/LeadsInboxPage').then((m) => ({ default: m.LeadsInboxPage })));
const LoginPage = React.lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const PlansPage = React.lazy(() => import('./pages/PlansPage').then((m) => ({ default: m.PlansPage })));
const ProfilePage = React.lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const SubscriptionsPage = React.lazy(() => import('./pages/SubscriptionsPage').then((m) => ({ default: m.SubscriptionsPage })));
const TenantsPage = React.lazy(() => import('./pages/TenantsPage').then((m) => ({ default: m.TenantsPage })));
const TicketsPage = React.lazy(() => import('./pages/TicketsPage').then((m) => ({ default: m.TicketsPage })));

function RouteLoadingFallback(): React.JSX.Element {
  return (
    <div className="flex min-h-[260px] items-center justify-center text-sm text-ink-secondary">
      جاري تحميل الصفحة...
    </div>
  );
}

function ProtectedRoutes(): React.JSX.Element {
  const { admin, authStatus } = useAuth();

  if (authStatus === 'checking') {
    return (
      <div className="flex h-dvh items-center justify-center bg-surface-canvas text-sm text-ink-secondary">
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
            <React.Suspense fallback={<RouteLoadingFallback />}>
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
            </React.Suspense>
          </BrowserRouter>
        </AuthProvider>
      </AccountingUiProvider>
    </ErrorBoundary>
  );
}
