import * as React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AccountingUiProvider, ErrorBoundary } from '@accounting/ui';
import { TenantLayout } from './components/TenantLayout';
import { TenantAuthProvider, useTenantAuth } from './context/TenantAuthContext';
import { sanitizeInternalRedirect } from './lib/safeRedirect';
import { setTenantToken } from './lib/tenant';

const BranchesPage = React.lazy(() => import('./pages/BranchesPage').then((m) => ({ default: m.BranchesPage })));
const ChatPage = React.lazy(() => import('./pages/ChatPage').then((m) => ({ default: m.ChatPage })));
const DashboardPage = React.lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const ExcelHubPage = React.lazy(() => import('./pages/ExcelHubPage').then((m) => ({ default: m.ExcelHubPage })));
const ForgotPasswordPage = React.lazy(() => import('./pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })));
const HandoffLoginPage = React.lazy(() => import('./pages/HandoffLoginPage').then((m) => ({ default: m.HandoffLoginPage })));
const InvoicePaymentPage = React.lazy(() => import('./pages/InvoicePaymentPage').then((m) => ({ default: m.InvoicePaymentPage })));
const LoginPage = React.lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const PosSetupPage = React.lazy(() => import('./pages/PosSetupPage').then((m) => ({ default: m.PosSetupPage })));
const PrintTemplatesPage = React.lazy(() => import('./pages/PrintTemplatesPage').then((m) => ({ default: m.PrintTemplatesPage })));
const ProfilePage = React.lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const ReportsPage = React.lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const ResetPasswordPage = React.lazy(() => import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })));
const SettingsPage = React.lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const SubscriptionBillingPage = React.lazy(() => import('./pages/SubscriptionBillingPage').then((m) => ({ default: m.SubscriptionBillingPage })));
const SupportPage = React.lazy(() => import('./pages/SupportPage').then((m) => ({ default: m.SupportPage })));
const TeamPage = React.lazy(() => import('./pages/TeamPage').then((m) => ({ default: m.TeamPage })));
const AccountingDashboardPage = React.lazy(() => import('./pages/accounting/AccountingDashboardPage').then((m) => ({ default: m.AccountingDashboardPage })));
const AccountingSettingsPage = React.lazy(() => import('./pages/accounting/AccountingSettingsPage').then((m) => ({ default: m.AccountingSettingsPage })));
const ChartOfAccountsPage = React.lazy(() => import('./pages/accounting/ChartOfAccountsPage').then((m) => ({ default: m.ChartOfAccountsPage })));
const CostCentersPage = React.lazy(() => import('./pages/accounting/CostCentersPage').then((m) => ({ default: m.CostCentersPage })));
const JournalsPage = React.lazy(() => import('./pages/accounting/JournalsPage').then((m) => ({ default: m.JournalsPage })));
const PartnersPage = React.lazy(() => import('./pages/accounting/PartnersPage').then((m) => ({ default: m.PartnersPage })));
const TreasuryPage = React.lazy(() => import('./pages/accounting/TreasuryPage').then((m) => ({ default: m.TreasuryPage })));
const BarcodeLabelsPage = React.lazy(() => import('./pages/inventory/BarcodeLabelsPage').then((m) => ({ default: m.BarcodeLabelsPage })));
const InventoryHubPage = React.lazy(() => import('./pages/inventory/InventoryHubPage').then((m) => ({ default: m.InventoryHubPage })));
const StockTransfersPage = React.lazy(() => import('./pages/inventory/StockTransfersPage').then((m) => ({ default: m.StockTransfersPage })));
const StocktakesPage = React.lazy(() => import('./pages/inventory/StocktakesPage').then((m) => ({ default: m.StocktakesPage })));
const ContactsPage = React.lazy(() => import('./pages/operations/ContactsPage').then((m) => ({ default: m.ContactsPage })));
const ExpensesPage = React.lazy(() => import('./pages/operations/ExpensesPage').then((m) => ({ default: m.ExpensesPage })));
const InvoicesPage = React.lazy(() => import('./pages/operations/InvoicesPage').then((m) => ({ default: m.InvoicesPage })));
const ItemsPage = React.lazy(() => import('./pages/operations/ItemsPage').then((m) => ({ default: m.ItemsPage })));
const PaymentsPage = React.lazy(() => import('./pages/operations/PaymentsPage').then((m) => ({ default: m.PaymentsPage })));
const QuotesPage = React.lazy(() => import('./pages/operations/QuotesPage').then((m) => ({ default: m.QuotesPage })));
const PurchaseBillsPage = React.lazy(() => import('./pages/purchasing/PurchaseBillsPage').then((m) => ({ default: m.PurchaseBillsPage })));
const PurchaseOrdersPage = React.lazy(() => import('./pages/purchasing/PurchaseOrdersPage').then((m) => ({ default: m.PurchaseOrdersPage })));
const PurchaseReturnsPage = React.lazy(() => import('./pages/purchasing/PurchaseReturnsPage').then((m) => ({ default: m.PurchaseReturnsPage })));

function RouteLoadingFallback(): React.JSX.Element {
  return (
    <div className="flex min-h-[260px] items-center justify-center text-sm text-ink-secondary">
      جاري تحميل الصفحة...
    </div>
  );
}

export function ProtectedTenantRoutes(): React.JSX.Element {
  const { bootstrap, authStatus, isBillingOnly, unpaidInvoiceId } = useTenantAuth();
  const location = useLocation();

  if (authStatus === 'checking') {
    return (
      <div className="flex h-dvh items-center justify-center bg-surface-canvas text-sm text-ink-secondary">
        جاري تحميل مساحة الشركة...
      </div>
    );
  }

  if (authStatus !== 'authenticated' || !bootstrap) {
    const safeTarget = sanitizeInternalRedirect(location.pathname, '/');
    const incomingParams = new URLSearchParams(location.search);
    const tenantParam = incomingParams.get('tenant');
    const loginQuery = new URLSearchParams();

    if (safeTarget !== '/') {
      loginQuery.set('redirect', safeTarget);
    }
    if (tenantParam) {
      loginQuery.set('tenant', tenantParam);
    }

    const qs = loginQuery.toString();
    return <Navigate to={qs ? `/login?${qs}` : '/login'} replace />;
  }

  // Suspended Billing-Recovery Guard: lock navigation strictly to /billing and /billing/pay/:invoiceId
  if (isBillingOnly) {
    const isAllowedBillingRoute =
      location.pathname === '/billing' || location.pathname.startsWith('/billing/pay/');
    if (!isAllowedBillingRoute) {
      const target = unpaidInvoiceId ? `/billing/pay/${unpaidInvoiceId}` : '/billing';
      return <Navigate to={target} replace />;
    }
  }

  return <TenantLayout />;
}

export function App(): React.JSX.Element {
  const handleEmergencyLogout = (): void => {
    setTenantToken(null);
    if (typeof window !== 'undefined') {
      window.location.assign('/login');
    }
  };

  return (
    <ErrorBoundary onLogout={handleEmergencyLogout}>
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light">
        <TenantAuthProvider>
          <BrowserRouter>
            <React.Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/auth/handoff" element={<HandoffLoginPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route element={<ProtectedTenantRoutes />}>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/operations/items" element={<ItemsPage />} />
                  <Route path="/operations/contacts" element={<ContactsPage />} />
                  <Route path="/operations/quotes" element={<QuotesPage />} />
                  <Route path="/operations/invoices" element={<InvoicesPage />} />
                  <Route path="/operations/expenses" element={<ExpensesPage />} />
                  <Route path="/operations/payments" element={<PaymentsPage />} />
                  <Route path="/inventory" element={<InventoryHubPage />} />
                  <Route path="/inventory/transfers" element={<StockTransfersPage />} />
                  <Route path="/inventory/stocktakes" element={<StocktakesPage />} />
                  <Route path="/inventory/barcodes" element={<BarcodeLabelsPage />} />
                  <Route path="/purchasing/orders" element={<PurchaseOrdersPage />} />
                  <Route path="/purchasing/bills" element={<PurchaseBillsPage />} />
                  <Route path="/purchasing/returns" element={<PurchaseReturnsPage />} />
                  <Route path="/pos/setup" element={<PosSetupPage />} />
                  <Route path="/accounting" element={<AccountingDashboardPage />} />
                  <Route path="/accounting/coa" element={<ChartOfAccountsPage />} />
                  <Route path="/accounting/cost-centers" element={<CostCentersPage />} />
                  <Route path="/accounting/journals" element={<JournalsPage />} />
                  <Route path="/accounting/treasury" element={<TreasuryPage />} />
                  <Route path="/accounting/partners" element={<PartnersPage />} />
                  <Route path="/accounting/settings" element={<AccountingSettingsPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/settings/print-templates" element={<PrintTemplatesPage />} />
                  <Route path="/settings/excel" element={<ExcelHubPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/billing" element={<SubscriptionBillingPage />} />
                  <Route path="/billing/pay/:invoiceId" element={<InvoicePaymentPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/branches" element={<BranchesPage />} />
                  <Route path="/team" element={<TeamPage />} />
                  <Route path="/chat" element={<ChatPage />} />
                  <Route path="/support" element={<SupportPage />} />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </React.Suspense>
          </BrowserRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    </ErrorBoundary>
  );
}
