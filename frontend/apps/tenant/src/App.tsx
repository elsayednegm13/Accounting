import * as React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AccountingUiProvider, ErrorBoundary } from '@accounting/ui';
import { TenantLayout } from './components/TenantLayout';
import { TenantAuthProvider, useTenantAuth } from './context/TenantAuthContext';
import { setTenantToken } from './lib/tenant';
import { BranchesPage } from './pages/BranchesPage';
import { ChatPage } from './pages/ChatPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExcelHubPage } from './pages/ExcelHubPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HandoffLoginPage } from './pages/HandoffLoginPage';
import { LoginPage } from './pages/LoginPage';
import { PosSetupPage } from './pages/PosSetupPage';
import { PrintTemplatesPage } from './pages/PrintTemplatesPage';
import { ProfilePage } from './pages/ProfilePage';
import { ReportsPage } from './pages/ReportsPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SettingsPage } from './pages/SettingsPage';
import { SubscriptionBillingPage } from './pages/SubscriptionBillingPage';
import { SupportPage } from './pages/SupportPage';
import { TeamPage } from './pages/TeamPage';
import { AccountingDashboardPage } from './pages/accounting/AccountingDashboardPage';
import { AccountingSettingsPage } from './pages/accounting/AccountingSettingsPage';
import { ChartOfAccountsPage } from './pages/accounting/ChartOfAccountsPage';
import { CostCentersPage } from './pages/accounting/CostCentersPage';
import { JournalsPage } from './pages/accounting/JournalsPage';
import { PartnersPage } from './pages/accounting/PartnersPage';
import { TreasuryPage } from './pages/accounting/TreasuryPage';
import { BarcodeLabelsPage } from './pages/inventory/BarcodeLabelsPage';
import { InventoryHubPage } from './pages/inventory/InventoryHubPage';
import { StockTransfersPage } from './pages/inventory/StockTransfersPage';
import { StocktakesPage } from './pages/inventory/StocktakesPage';
import { ContactsPage } from './pages/operations/ContactsPage';
import { ExpensesPage } from './pages/operations/ExpensesPage';
import { InvoicesPage } from './pages/operations/InvoicesPage';
import { ItemsPage } from './pages/operations/ItemsPage';
import { PaymentsPage } from './pages/operations/PaymentsPage';
import { QuotesPage } from './pages/operations/QuotesPage';
import { PurchaseBillsPage } from './pages/purchasing/PurchaseBillsPage';
import { PurchaseOrdersPage } from './pages/purchasing/PurchaseOrdersPage';
import { PurchaseReturnsPage } from './pages/purchasing/PurchaseReturnsPage';

function ProtectedTenantRoutes(): React.JSX.Element {
  const { bootstrap, authStatus } = useTenantAuth();

  if (authStatus === 'checking') {
    return (
      <div className="flex h-screen items-center justify-center bg-surface-canvas text-sm text-ink-secondary">
        جاري تحميل مساحة الشركة...
      </div>
    );
  }

  if (authStatus !== 'authenticated' || !bootstrap) {
    return <Navigate to="/login" replace />;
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
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/branches" element={<BranchesPage />} />
                <Route path="/team" element={<TeamPage />} />
                <Route path="/chat" element={<ChatPage />} />
                <Route path="/support" element={<SupportPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    </ErrorBoundary>
  );
}
