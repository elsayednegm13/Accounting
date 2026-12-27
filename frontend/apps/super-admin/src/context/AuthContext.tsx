import * as React from 'react';
import {
  clearSuperAdminApiCache,
  getSuperAdminToken,
  setSuperAdminToken,
  superAdminApi,
  type SuperAdminProfile,
} from '../lib/api';

export type SuperAdminAuthStatus = 'checking' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  admin: SuperAdminProfile | null;
  authStatus: SuperAdminAuthStatus;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshAdmin: () => Promise<void>;
  setAdminProfile: (profile: SuperAdminProfile) => void;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [admin, setAdmin] = React.useState<SuperAdminProfile | null>(null);
  const [authStatus, setAuthStatus] = React.useState<SuperAdminAuthStatus>(() =>
    getSuperAdminToken() ? 'checking' : 'unauthenticated'
  );

  const loading = authStatus === 'checking';

  React.useEffect(() => {
    const token = getSuperAdminToken();
    if (!token) {
      setAuthStatus('unauthenticated');
      return;
    }

    let cancelled = false;
    setAuthStatus('checking');

    superAdminApi
      .me()
      .then((res) => {
        if (!cancelled) {
          setAdmin(res.super_admin);
          setAuthStatus('authenticated');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSuperAdminToken(null);
          clearSuperAdminApiCache();
          setAdmin(null);
          setAuthStatus('unauthenticated');
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = React.useCallback(async (email: string, password: string): Promise<void> => {
    clearSuperAdminApiCache();
    const res = await superAdminApi.login(email, password);
    setSuperAdminToken(res.token);
    setAdmin(res.super_admin);
    setAuthStatus('authenticated');
  }, []);

  const logout = React.useCallback(async (): Promise<void> => {
    try {
      await superAdminApi.logout();
    } catch {
      // Clear local session even if server token already expired.
    } finally {
      setSuperAdminToken(null);
      clearSuperAdminApiCache();
      setAdmin(null);
      setAuthStatus('unauthenticated');
    }
  }, []);

  const refreshAdmin = React.useCallback(async (): Promise<void> => {
    const token = getSuperAdminToken();
    if (!token) return;
    try {
      const res = await superAdminApi.me();
      setAdmin(res.super_admin);
      setAuthStatus('authenticated');
    } catch {
      // Ignore transient refresh failures
    }
  }, []);

  const setAdminProfile = React.useCallback((profile: SuperAdminProfile): void => {
    setAdmin(profile);
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({ admin, authStatus, loading, login, logout, refreshAdmin, setAdminProfile }),
    [admin, authStatus, loading, login, logout, refreshAdmin, setAdminProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return ctx;
}
