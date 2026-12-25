import * as React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AccountingUiProvider } from '@accounting/ui';
import { TenantLayout } from './components/TenantLayout';
import { TenantAuthProvider, useTenantAuth } from './context/TenantAuthContext';
import { BranchesPage } from './pages/BranchesPage';
import { ChatPage } from './pages/ChatPage';
import { DashboardPage } from './pages/DashboardPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LoginPage } from './pages/LoginPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SettingsPage } from './pages/SettingsPage';
import { SupportPage } from './pages/SupportPage';
import { TeamPage } from './pages/TeamPage';

function ProtectedTenantRoutes(): React.JSX.Element {
  const { bootstrap, loading } = useTenantAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface-canvas text-sm text-ink-secondary">
        جاري تحميل مساحة الشركة...
      </div>
    );
  }

  if (!bootstrap) {
    return <Navigate to="/login" replace />;
  }

  return <TenantLayout />;
}

export function App(): React.JSX.Element {
  return (
    <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light">
      <TenantAuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route element={<ProtectedTenantRoutes />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/settings" element={<SettingsPage />} />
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
  );
}
