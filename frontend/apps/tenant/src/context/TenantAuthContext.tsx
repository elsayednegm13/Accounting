import * as React from 'react';
import { getCachedPlatformBranding, subscribePlatformBranding } from '@accounting/shared';
import { notify, useAccountingUi } from '@accounting/ui';
import {
  clearTenantApiCache,
  fetchSignedFileBlobUrl,
  invalidateBranchScopedTenantApiCache,
  tenantApi,
  TenantApiError,
  type TenantBootstrap,
  type TenantBranchRef,
  type TenantNotificationDto,
  type UnifiedWorkspaceSummaryDto,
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

function activeBranchStorageKey(slug: string): string {
  return `tenant_active_branch:${slug.toLowerCase().trim() || 'default'}`;
}

function readStoredActiveBranch(slug: string): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.getItem === 'function') {
      const val = window.localStorage.getItem(activeBranchStorageKey(slug));
      if (val && val.trim() !== '') {
        return val.trim();
      }
    }
  } catch {
    // Ignore storage issues
  }
  return 'all';
}

function writeStoredActiveBranch(slug: string, branchId: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.setItem === 'function') {
      window.localStorage.setItem(activeBranchStorageKey(slug), branchId);
    }
  } catch {
    // Ignore storage write issues
  }
}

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

export interface TenantLoginOutcome {
  slug: string;
  billingOnly: boolean;
  isReadOnly: boolean;
  unpaidInvoiceId: string | null;
}

export type UnifiedLoginOutcome =
  | ({ mode: 'authenticated' } & TenantLoginOutcome)
  | {
      mode: 'select_workspace';
      selectionToken: string;
      workspaces: UnifiedWorkspaceSummaryDto[];
    };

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
  allowedBranches: TenantBranchRef[];
  activeBranchId: string;
  activeBranchFilter: string | undefined;
  lockedBranchId: string | null;
  isBranchRestricted: boolean;
  setActiveBranchId: (branchId: string) => void;
  isPosOnly: boolean;
  isBillingOnly: boolean;
  unpaidInvoiceId: string | null;
  hasPermission: (code: string) => boolean;
  hasFeature: (feature: string) => boolean;
  isReadOnly: boolean;
  login: (email: string, password: string, slug: string) => Promise<TenantLoginOutcome>;
  unifiedLogin: (email: string, password: string, preferredSlug?: string) => Promise<UnifiedLoginOutcome>;
  selectWorkspace: (selectionToken: string, slug: string) => Promise<TenantLoginOutcome>;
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
  initialActiveBranchId?: string;
}

export function TenantAuthProvider({
  children,
  initialBootstrap,
  initialWorkspaceMode,
  initialActiveBranchId,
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
  const [rawActiveBranchId, setRawActiveBranchId] = React.useState<string>(() => {
    if (initialActiveBranchId) return initialActiveBranchId;
    const slug = initialBootstrap?.tenant.slug ?? getActiveTenantSlug();
    return readStoredActiveBranch(slug);
  });

  const loading = authStatus === 'checking';

  // Refs prevent background refreshes from unmounting the shell and avoid Echo reconnects on locale toggle
  const bootstrapRef = React.useRef<TenantBootstrap | null>(bootstrap);
  bootstrapRef.current = bootstrap;
  const directionRef = React.useRef(direction);
  directionRef.current = direction;

  const allowedBranches = React.useMemo<TenantBranchRef[]>(() => {
    if (!bootstrap) return [];
    if (Array.isArray(bootstrap.user.allowed_branches) && bootstrap.user.allowed_branches.length > 0) {
      return bootstrap.user.allowed_branches;
    }
    if (bootstrap.user.default_branch) {
      return [bootstrap.user.default_branch];
    }
    return [];
  }, [bootstrap]);

  const isBranchRestricted = bootstrap?.user.branch_access_mode === 'assigned';
  const lockedBranchId = allowedBranches.length === 1 ? allowedBranches[0]!.id : null;

  const activeBranchId = React.useMemo<string>(() => {
    if (lockedBranchId) {
      return lockedBranchId;
    }
    if (rawActiveBranchId && rawActiveBranchId !== 'all') {
      const stillAllowed = allowedBranches.some((b) => b.id === rawActiveBranchId);
      if (stillAllowed) {
        return rawActiveBranchId;
      }
    }
    return 'all';
  }, [allowedBranches, lockedBranchId, rawActiveBranchId]);

  const activeBranchFilter = activeBranchId && activeBranchId !== 'all' ? activeBranchId : undefined;

  const setActiveBranchId = React.useCallback(
    (nextBranchId: string): void => {
      if (lockedBranchId) {
        return;
      }
      const slug = bootstrap?.tenant.slug ?? tenantSlug;
      const normalized = nextBranchId && nextBranchId !== 'all' ? nextBranchId : 'all';
      setRawActiveBranchId(normalized);
      writeStoredActiveBranch(slug, normalized);
      invalidateBranchScopedTenantApiCache();
    },
    [bootstrap?.tenant.slug, lockedBranchId, tenantSlug]
  );

  // Hydrate stored branch selection whenever tenant slug changes
  React.useEffect(() => {
    if (initialActiveBranchId) return;
    const slug = bootstrap?.tenant.slug ?? tenantSlug;
    if (!slug) return;
    setRawActiveBranchId(readStoredActiveBranch(slug));
  }, [bootstrap?.tenant.slug, initialActiveBranchId, tenantSlug]);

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
        const pb = getCachedPlatformBranding();
        const isEnglish = data.user.locale === 'en';
        const brandLabel = isEnglish ? pb.name_en : pb.name_ar;
        document.title = `${data.tenant.name} — ${brandLabel}`;
      }
    },
    [setBrandTheme, setDirection]
  );

  // Keep document.title synced if platform branding updates dynamically after bootstrap
  React.useEffect(() => {
    const unsubscribe = subscribePlatformBranding((pb) => {
      if (typeof document === 'undefined' || !bootstrap) {
        return;
      }
      const isEnglish = bootstrap.user.locale === 'en';
      document.title = `${bootstrap.tenant.name} — ${isEnglish ? pb.name_en : pb.name_ar}`;
    });
    return unsubscribe;
  }, [bootstrap]);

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
        bootstrapRef.current = null;
        setBootstrap(null);
        setNotifications([]);
        setUnreadCount(0);
        setAuthStatus('unauthenticated');
        return;
      }

      const hasLoadedSameTenant =
        bootstrapRef.current !== null &&
        bootstrapRef.current.tenant.slug.toLowerCase() === activeSlug;

      // Silent background refresh when already authenticated — never unmount <TenantLayout>/active page
      if (!hasLoadedSameTenant) {
        setAuthStatus('checking');
      }

      try {
        const data = await tenantApi.getBootstrap();
        bootstrapRef.current = data;
        setBootstrap(data);
        setTenantSlugState(data.tenant.slug);
        setUnreadCount(data.unread_notifications_count);
        applyCompanyBranding(data);
        setAuthStatus('authenticated');
        const isSuspendedRecovery = Boolean(data.tenant.billing_only || data.tenant.status === 'suspended');
        if (!isSuspendedRecovery) {
          void refreshNotifications();
        }
      } catch (err) {
        if (err instanceof TenantApiError && (err.status === 401 || err.status === 403)) {
          setTenantToken(null, activeSlug);
          clearTenantApiCache();
          bootstrapRef.current = null;
          setBootstrap(null);
          setNotifications([]);
          setUnreadCount(0);
          setAuthStatus('unauthenticated');
          return;
        }

        // Transient network / 5xx error: NEVER wipe the user's token or force logout of an active session
        if (!hasLoadedSameTenant) {
          setAuthStatus('unauthenticated');
        }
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

  // Subscribe to isolated personal Reverb notification channel ONLY when authenticated (and not in suspended billing-only recovery)
  React.useEffect(() => {
    const suspendedRecovery = Boolean(bootstrap?.tenant.billing_only || bootstrap?.tenant.status === 'suspended');
    if (authStatus !== 'authenticated' || !bootstrap || suspendedRecovery) {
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
        const isRtl = directionRef.current === 'rtl';
        setNotifications((prev) => [incoming, ...prev.slice(0, 39)]);
        setUnreadCount((c) => c + 1);
        notify.info(isRtl ? incoming.title_ar : incoming.title_en, {
          description: (isRtl ? incoming.body_ar : incoming.body_en) ?? undefined,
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
  }, [authStatus, bootstrap?.tenant.id, bootstrap?.tenant.slug, bootstrap?.user.id]);

  const completeAuthenticatedLogin = React.useCallback(
    async (
      slug: string,
      token: string,
      hints?: { billing_only?: boolean; is_readonly?: boolean; unpaid_invoice_id?: string | null }
    ): Promise<TenantLoginOutcome> => {
      const normalizedSlug = slug.toLowerCase().trim();
      clearTenantApiCache();
      setActiveTenantSlug(normalizedSlug);
      setTenantSlugState(normalizedSlug);
      setTenantToken(token, normalizedSlug);
      await refreshBootstrap(normalizedSlug);

      const loaded = bootstrapRef.current;
      return {
        slug: normalizedSlug,
        billingOnly: Boolean(
          hints?.billing_only ?? loaded?.tenant.billing_only ?? loaded?.tenant.status === 'suspended'
        ),
        isReadOnly: Boolean(
          hints?.is_readonly ?? loaded?.tenant.is_readonly ?? loaded?.tenant.status === 'readonly'
        ),
        unpaidInvoiceId: hints?.unpaid_invoice_id ?? loaded?.tenant.unpaid_invoice_id ?? null,
      };
    },
    [refreshBootstrap]
  );

  const login = React.useCallback(
    async (email: string, password: string, slug: string): Promise<TenantLoginOutcome> => {
      const normalizedSlug = slug.toLowerCase().trim();
      const res = await tenantApi.login({ email, password, tenantSlug: normalizedSlug });
      return completeAuthenticatedLogin(normalizedSlug, res.token, res);
    },
    [completeAuthenticatedLogin]
  );

  const unifiedLogin = React.useCallback(
    async (email: string, password: string, preferredSlug?: string): Promise<UnifiedLoginOutcome> => {
      const res = await tenantApi.unifiedLogin({
        email,
        password,
        portal: 'tenant',
        ...(preferredSlug ? { tenant_slug: preferredSlug.toLowerCase().trim() } : {}),
      });

      if (res.mode === 'select_workspace') {
        return {
          mode: 'select_workspace',
          selectionToken: res.selection_token,
          workspaces: res.workspaces,
        };
      }

      const outcome = await completeAuthenticatedLogin(res.tenant.slug, res.token, res);
      return { mode: 'authenticated', ...outcome };
    },
    [completeAuthenticatedLogin]
  );

  const selectWorkspace = React.useCallback(
    async (selectionToken: string, slug: string): Promise<TenantLoginOutcome> => {
      const res = await tenantApi.selectWorkspace({
        selection_token: selectionToken,
        tenant_slug: slug.toLowerCase().trim(),
      });
      return completeAuthenticatedLogin(res.tenant.slug, res.token, res);
    },
    [completeAuthenticatedLogin]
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
      bootstrapRef.current = null;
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

  const effectiveFeatures = React.useMemo<Record<string, boolean>>(() => {
    return bootstrap?.tenant.effective_features ?? bootstrap?.tenant.features ?? {};
  }, [bootstrap?.tenant.effective_features, bootstrap?.tenant.features]);

  const hasFeature = React.useCallback(
    (feature: string): boolean => {
      if (feature === 'accounting_suite' || feature === 'accounting_core') {
        if (effectiveFeatures.accounting_suite !== undefined) {
          return Boolean(effectiveFeatures.accounting_suite);
        }
        if (effectiveFeatures.accounting_core !== undefined) {
          return Boolean(effectiveFeatures.accounting_core);
        }
        return true;
      }
      if (feature === 'invoicing_suite') {
        return effectiveFeatures.invoicing_suite !== undefined
          ? Boolean(effectiveFeatures.invoicing_suite)
          : true;
      }
      if (feature === 'purchasing_suite') {
        return effectiveFeatures.purchasing_suite !== undefined
          ? Boolean(effectiveFeatures.purchasing_suite)
          : true;
      }
      if (feature === 'chat' || feature === 'internal_chat') {
        if (effectiveFeatures.internal_chat !== undefined) {
          return Boolean(effectiveFeatures.internal_chat);
        }
        if (effectiveFeatures.chat !== undefined) {
          return Boolean(effectiveFeatures.chat);
        }
        return false;
      }
      return Boolean(effectiveFeatures[feature]);
    },
    [effectiveFeatures]
  );

  const isPosOnly = React.useMemo<boolean>(() => {
    if (bootstrap?.tenant.is_pos_only !== undefined) {
      return Boolean(bootstrap.tenant.is_pos_only);
    }
    return (
      (hasFeature('pos_retail') || hasFeature('pos_fnb')) &&
      !hasFeature('accounting_suite') &&
      !hasFeature('invoicing_suite')
    );
  }, [bootstrap?.tenant.is_pos_only, hasFeature]);

  const isBillingOnly = Boolean(bootstrap?.tenant.billing_only || bootstrap?.tenant.status === 'suspended');
  const unpaidInvoiceId = bootstrap?.tenant.unpaid_invoice_id ?? null;
  const isReadOnly = Boolean(bootstrap?.tenant.is_readonly || bootstrap?.tenant.status === 'readonly');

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
      allowedBranches,
      activeBranchId,
      activeBranchFilter,
      lockedBranchId,
      isBranchRestricted,
      setActiveBranchId,
      isPosOnly,
      isBillingOnly,
      unpaidInvoiceId,
      hasPermission,
      hasFeature,
      isReadOnly,
      login,
      unifiedLogin,
      selectWorkspace,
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
      allowedBranches,
      activeBranchId,
      activeBranchFilter,
      lockedBranchId,
      isBranchRestricted,
      setActiveBranchId,
      isPosOnly,
      isBillingOnly,
      unpaidInvoiceId,
      hasPermission,
      hasFeature,
      isReadOnly,
      login,
      unifiedLogin,
      selectWorkspace,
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
