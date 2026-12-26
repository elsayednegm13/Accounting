import * as React from 'react';
import {
  getSuperAdminToken,
  setSuperAdminToken,
  superAdminApi,
  type SuperAdminProfile,
} from '../lib/api';

interface AuthContextValue {
  admin: SuperAdminProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshAdmin: () => Promise<void>;
  setAdminProfile: (profile: SuperAdminProfile) => void;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [admin, setAdmin] = React.useState<SuperAdminProfile | null>(null);
  const [loading, setLoading] = React.useState<boolean>(() => Boolean(getSuperAdminToken()));

  React.useEffect(() => {
    const token = getSuperAdminToken();
    if (!token) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    superAdminApi
      .me()
      .then((res) => {
        if (!cancelled) {
          setAdmin(res.super_admin);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSuperAdminToken(null);
          setAdmin(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = React.useCallback(async (email: string, password: string): Promise<void> => {
    const res = await superAdminApi.login(email, password);
    setSuperAdminToken(res.token);
    setAdmin(res.super_admin);
  }, []);

  const logout = React.useCallback(async (): Promise<void> => {
    try {
      await superAdminApi.logout();
    } catch {
      // Clear local session even if server token already expired.
    } finally {
      setSuperAdminToken(null);
      setAdmin(null);
    }
  }, []);

  const refreshAdmin = React.useCallback(async (): Promise<void> => {
    const token = getSuperAdminToken();
    if (!token) return;
    try {
      const res = await superAdminApi.me();
      setAdmin(res.super_admin);
    } catch {
      // Ignore transient refresh failures
    }
  }, []);

  const setAdminProfile = React.useCallback((profile: SuperAdminProfile): void => {
    setAdmin(profile);
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({ admin, loading, login, logout, refreshAdmin, setAdminProfile }),
    [admin, loading, login, logout, refreshAdmin, setAdminProfile]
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
