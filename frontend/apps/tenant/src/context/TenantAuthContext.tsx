import * as React from 'react';
import { notify, useAccountingUi } from '@accounting/ui';
import {
  clearTenantApiCache,
  fetchSignedFileBlobUrl,
  tenantApi,
  TenantApiError,
  type TenantBootstrap,
  type TenantNotificationDto,
} from '../lib/api';
import { createTenantEcho, type TenantEchoInstance } from '../lib/echo';
import {
  getActiveTenantSlug,
  getTenantToken,
  setActiveTenantSlug,
  setTenantToken,
} from '../lib/tenant';

export type WorkspaceMode = 'founder' | 'accountant';
export type TenantAuthStatus = 'checking' | 'authenticated' | 'unauthenticated';

const WORKSPACE_MODE_KEY = 'tenant_workspace_mode';

function readStoredWorkspaceMode(): WorkspaceMode {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.getItem === 'function') {
      const val = window.localStorage.getItem(WORKSPACE_MODE_KEY);
      if (val === 'founder' || val === 'accountant') {
        return val;
      }
    }
  } catch {
    // Ignore storage issues
  }
  return 'founder';
}

export interface TenantAuthContextValue {
  bootstrap: TenantBootstrap | null;
  authStatus: TenantAuthStatus;
  loading: boolean;
  tenantSlug: string;
  logoObjectUrl: string | null;
  avatarObjectUrl: string | null;
  notifications: TenantNotificationDto[];
  unreadCount: number;
  echo: TenantEchoInstance | null;
  workspaceMode: WorkspaceMode;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  toggleWorkspaceMode: () => void;
  hasPermission: (code: string) => boolean;
  hasFeature: (feature: string) => boolean;
  isReadOnly: boolean;
  login: (email: string, password: string, slug: string) => Promise<void>;
  loginWithHandoff: (handoffToken: string, slug: string) => Promise<{ tenantName: string; userName: string }>;
  logout: () => Promise<void>;
  refreshBootstrap: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const TenantAuthContext = React.createContext<TenantAuthContextValue | null>(null);

export interface TenantAuthProviderProps {
  children: React.ReactNode;
  initialBootstrap?: TenantBootstrap | null;
  initialWorkspaceMode?: WorkspaceMode;
}

export function TenantAuthProvider({
  children,
  initialBootstrap,
  initialWorkspaceMode,
}: TenantAuthProviderProps): React.JSX.Element {
  const { direction, setBrandTheme, setDirection } = useAccountingUi();
  const [tenantSlug, setTenantSlugState] = React.useState<string>(() => getActiveTenantSlug());
  const [bootstrap, setBootstrap] = React.useState<TenantBootstrap | null>(initialBootstrap ?? null);
  const [authStatus, setAuthStatus] = React.useState<TenantAuthStatus>(() => {
    if (initialBootstrap !== undefined) {
      return initialBootstrap ? 'authenticated' : 'unauthenticated';
    }
    return getTenantToken(getActiveTenantSlug()) ? 'checking' : 'unauthenticated';
  });
  const [logoObjectUrl, setLogoObjectUrl] = React.useState<string | null>(null);
  const [avatarObjectUrl, setAvatarObjectUrl] = React.useState<string | null>(null);
  const [notifications, setNotifications] = React.useState<TenantNotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = React.useState<number>(
    initialBootstrap?.unread_notifications_count ?? 0
  );
  const [echo, setEcho] = React.useState<TenantEchoInstance | null>(null);
  const [workspaceMode, setWorkspaceModeState] = React.useState<WorkspaceMode>(
    () => initialWorkspaceMode ?? readStoredWorkspaceMode()
  );

  const loading = authStatus === 'checking';

  const setWorkspaceMode = React.useCallback((mode: WorkspaceMode): void => {
    setWorkspaceModeState(mode);
    try {
      if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.setItem === 'function') {
        window.localStorage.setItem(WORKSPACE_MODE_KEY, mode);
      }
    } catch {
      // Ignore storage write issues
    }
  }, []);

  const toggleWorkspaceMode = React.useCallback((): void => {
    setWorkspaceMode(workspaceMode === 'founder' ? 'accountant' : 'founder');
  }, [workspaceMode, setWorkspaceMode]);

  const applyCompanyBranding = React.useCallback(
    (data: TenantBootstrap): void => {
      const branding = data.tenant.branding ?? {};
      setBrandTheme({
        primary: branding.primary_color || '#0F766E',
        accent: branding.accent_color || '#0284C7',
        radius: branding.radius || '0.5rem',
      });

      if (data.user.locale === 'en' || data.user.locale === 'ar') {
        setDirection(data.user.locale === 'en' ? 'ltr' : 'rtl');
      }

      if (typeof document !== 'undefined') {
        document.title = `${data.tenant.name} — Accounting`;
      }
    },
    [setBrandTheme, setDirection]
  );

  // Sync branding immediately when initialBootstrap is injected (e.g. unit tests)
  React.useEffect(() => {
    if (initialBootstrap) {
      applyCompanyBranding(initialBootstrap);
    }
  }, [initialBootstrap, applyCompanyBranding]);

  // Securely load private company logo via Bearer + X-Tenant-Slug blob fetch
  React.useEffect(() => {
    const signedUrl = bootstrap?.tenant.branding?.logo_url;
    if (!signedUrl || authStatus !== 'authenticated') {
      setLogoObjectUrl(null);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;

    void fetchSignedFileBlobUrl(signedUrl)
      .then((blobUrl) => {
        if (cancelled) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        createdUrl = blobUrl;
        setLogoObjectUrl(blobUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setLogoObjectUrl(null);
        }
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [authStatus, bootstrap?.tenant.branding?.logo_url]);

  // Securely load private user avatar via Bearer + X-Tenant-Slug blob fetch
  React.useEffect(() => {
    const signedUrl = bootstrap?.user.avatar_url;
    if (!signedUrl || authStatus !== 'authenticated') {
      setAvatarObjectUrl(null);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;

    void fetchSignedFileBlobUrl(signedUrl)
      .then((blobUrl) => {
        if (cancelled) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        createdUrl = blobUrl;
        setAvatarObjectUrl(blobUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setAvatarObjectUrl(null);
        }
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [authStatus, bootstrap?.user.avatar_url]);

  const refreshNotifications = React.useCallback(async (): Promise<void> => {
    const activeSlug = getActiveTenantSlug();
    if (!getTenantToken(activeSlug)) {
      return;
    }
    try {
      const res = await tenantApi.listNotifications();
      setNotifications(res.notifications);
      setUnreadCount(res.unread_count);
    } catch {
      // Non-blocking
    }
  }, []);

  const refreshBootstrap = React.useCallback(
    async (slugOverride?: string): Promise<void> => {
      const activeSlug = (slugOverride ?? getActiveTenantSlug()).toLowerCase().trim();
      setTenantSlugState(activeSlug);
      const token = getTenantToken(activeSlug);

      if (!token) {
        setBootstrap(null);
        setNotifications([]);
        setUnreadCount(0);
        setAuthStatus('unauthenticated');
        return;
      }

      setAuthStatus('checking');
      try {
        const data = await tenantApi.getBootstrap();
        setBootstrap(data);
        setTenantSlugState(data.tenant.slug);
        setUnreadCount(data.unread_notifications_count);
        applyCompanyBranding(data);
        setAuthStatus('authenticated');
        void refreshNotifications();
      } catch (err) {
        // Immediately purge invalid / expired / cross-tenant token so zero cascading 401/403 calls fire
        if (err instanceof TenantApiError && (err.status === 401 || err.status === 403)) {
          setTenantToken(null, activeSlug);
        } else {
          setTenantToken(null, activeSlug);
        }
        clearTenantApiCache();
        setBootstrap(null);
        setNotifications([]);
        setUnreadCount(0);
        setAuthStatus('unauthenticated');
      }
    },
    [applyCompanyBranding, refreshNotifications]
  );

  React.useEffect(() => {
    if (initialBootstrap !== undefined) {
      return;
    }
    void refreshBootstrap();
  }, [initialBootstrap, refreshBootstrap]);

  // Subscribe to isolated personal Reverb notification channel ONLY when authenticated
  React.useEffect(() => {
    if (authStatus !== 'authenticated' || !bootstrap) {
      setEcho(null);
      return;
    }
    const token = getTenantToken(bootstrap.tenant.slug);
    if (!token) {
      setEcho(null);
      return;
    }

    const instance = createTenantEcho({ token, tenantSlug: bootstrap.tenant.slug });
    setEcho(instance);

    if (!instance) {
      return;
    }

    const channelName = `tenant.${bootstrap.tenant.id}.user.${bootstrap.user.id}`;
    try {
      const channel = instance.private(channelName);

      channel.listen('.notification.created', (event: { notification?: TenantNotificationDto }) => {
        if (!event?.notification) {
          return;
        }
        const incoming = event.notification;
        setNotifications((prev) => [incoming, ...prev.slice(0, 39)]);
        setUnreadCount((c) => c + 1);
        notify.info(direction === 'rtl' ? incoming.title_ar : incoming.title_en, {
          description: (direction === 'rtl' ? incoming.body_ar : incoming.body_en) ?? undefined,
        });
      });
    } catch {
      // Non-blocking fallback when Reverb socket is unavailable
    }

    return () => {
      try {
        instance.leave(channelName);
        instance.disconnect();
      } catch {
        // Ignore teardown issues when offline
      }
    };
  }, [authStatus, bootstrap?.tenant.id, bootstrap?.tenant.slug, bootstrap?.user.id, direction]);

  const login = React.useCallback(
    async (email: string, password: string, slug: string): Promise<void> => {
      const normalizedSlug = slug.toLowerCase().trim();
      clearTenantApiCache();
      setActiveTenantSlug(normalizedSlug);
      setTenantSlugState(normalizedSlug);

      const res = await tenantApi.login({ email, password, tenantSlug: normalizedSlug });
      setTenantToken(res.token, normalizedSlug);
      await refreshBootstrap(normalizedSlug);
    },
    [refreshBootstrap]
  );

  const loginWithHandoff = React.useCallback(
    async (handoffToken: string, slug: string): Promise<{ tenantName: string; userName: string }> => {
      const normalizedSlug = slug.toLowerCase().trim();
      clearTenantApiCache();
      setActiveTenantSlug(normalizedSlug);
      setTenantSlugState(normalizedSlug);

      const res = await tenantApi.handoffExchange({ token: handoffToken, tenantSlug: normalizedSlug });
      setTenantToken(res.token, normalizedSlug);
      await refreshBootstrap(normalizedSlug);

      return {
        tenantName: res.tenant.name,
        userName: res.user.name,
      };
    },
    [refreshBootstrap]
  );

  const logout = React.useCallback(async (): Promise<void> => {
    const activeSlug = bootstrap?.tenant.slug ?? getActiveTenantSlug();
    try {
      await tenantApi.logout();
    } catch {
      // Clear local session regardless of network outcome
    } finally {
      setTenantToken(null, activeSlug);
      clearTenantApiCache();
      setBootstrap(null);
      setNotifications([]);
      setUnreadCount(0);
      setAuthStatus('unauthenticated');
    }
  }, [bootstrap?.tenant.slug]);

  const markNotificationRead = React.useCallback(async (id: string): Promise<void> => {
    await tenantApi.markNotificationRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
  }, []);

  const markAllNotificationsRead = React.useCallback(async (): Promise<void> => {
    await tenantApi.markAllNotificationsRead();
    const now = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? now })));
    setUnreadCount(0);
  }, []);

  const permissionsSet = React.useMemo(
    () => new Set(bootstrap?.user.permissions ?? []),
    [bootstrap?.user.permissions]
  );

  const hasPermission = React.useCallback(
    (code: string): boolean => permissionsSet.has(code),
    [permissionsSet]
  );

  const hasFeature = React.useCallback(
    (feature: string): boolean => Boolean(bootstrap?.tenant.features?.[feature]),
    [bootstrap?.tenant.features]
  );

  const isReadOnly = bootstrap?.tenant.status === 'readonly';

  const value = React.useMemo<TenantAuthContextValue>(
    () => ({
      bootstrap,
      authStatus,
      loading,
      tenantSlug,
      logoObjectUrl,
      avatarObjectUrl,
      notifications,
      unreadCount,
      echo,
      workspaceMode,
      setWorkspaceMode,
      toggleWorkspaceMode,
      hasPermission,
      hasFeature,
      isReadOnly,
      login,
      loginWithHandoff,
      logout,
      refreshBootstrap,
      refreshNotifications,
      markNotificationRead,
      markAllNotificationsRead,
    }),
    [
      bootstrap,
      authStatus,
      loading,
      tenantSlug,
      logoObjectUrl,
      avatarObjectUrl,
      notifications,
      unreadCount,
      echo,
      workspaceMode,
      setWorkspaceMode,
      toggleWorkspaceMode,
      hasPermission,
      hasFeature,
      isReadOnly,
      login,
      loginWithHandoff,
      logout,
      refreshBootstrap,
      refreshNotifications,
      markNotificationRead,
      markAllNotificationsRead,
    ]
  );

  return <TenantAuthContext.Provider value={value}>{children}</TenantAuthContext.Provider>;
}

export function useTenantAuth(): TenantAuthContextValue {
  const ctx = React.useContext(TenantAuthContext);
  if (!ctx) {
    throw new Error('useTenantAuth must be used inside <TenantAuthProvider>.');
  }
  return ctx;
}
