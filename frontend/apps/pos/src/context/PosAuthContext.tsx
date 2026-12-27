import * as React from 'react';
import { notify, useAccountingUi } from '@accounting/ui';
import {
  posApi,
  PosApiError,
  type PosBootstrapUser,
  type PosRegisterDto,
  type PosSessionDto,
} from '../lib/api';
import {
  getActivePosTenantSlug,
  getPosToken,
  getSavedRegisterId,
  setPosTenantSlug,
  setPosToken,
  setSavedRegisterId,
} from '../lib/tenant';
import { getKvState, getPosDb, setKvState } from '../offline/posDb';
import { downloadSnapshot, getPendingSyncCount, syncPendingOrders } from '../offline/syncEngine';

export type PosAuthStatus = 'checking' | 'authenticated' | 'unauthenticated';

export interface PosAuthContextValue {
  tenantSlug: string;
  bootstrap: PosBootstrapUser | null;
  authStatus: PosAuthStatus;
  registers: PosRegisterDto[];
  activeRegister: PosRegisterDto | null;
  openSession: PosSessionDto | null;
  loading: boolean;
  isOnline: boolean;
  pendingCount: number;
  syncing: boolean;
  hasFeature: (key: string) => boolean;
  hasPermission: (code: string) => boolean;
  login: (email: string, password: string, tenantSlug: string) => Promise<void>;
  logout: () => Promise<void>;
  selectRegister: (register: PosRegisterDto) => Promise<void>;
  setOpenSessionState: (session: PosSessionDto | null) => Promise<void>;
  refreshSnapshot: (registerId?: string | null) => Promise<void>;
  refreshPendingCount: () => Promise<number>;
  runSyncNow: () => Promise<void>;
}

const PosAuthContext = React.createContext<PosAuthContextValue | null>(null);

export interface PosAuthProviderProps {
  children: React.ReactNode;
  initialBootstrap?: PosBootstrapUser | null;
  initialRegister?: PosRegisterDto | null;
  initialSession?: PosSessionDto | null;
}

export function PosAuthProvider({
  children,
  initialBootstrap,
  initialRegister,
  initialSession,
}: PosAuthProviderProps): React.JSX.Element {
  const { setBrandTheme, direction } = useAccountingUi();
  const isAr = direction === 'rtl';

  const [tenantSlug, setTenantSlugState] = React.useState<string>(() => getActivePosTenantSlug());
  const [bootstrap, setBootstrap] = React.useState<PosBootstrapUser | null>(initialBootstrap ?? null);
  const [registers, setRegisters] = React.useState<PosRegisterDto[]>(initialRegister ? [initialRegister] : []);
  const [activeRegister, setActiveRegister] = React.useState<PosRegisterDto | null>(initialRegister ?? null);
  const [openSession, setOpenSession] = React.useState<PosSessionDto | null>(initialSession ?? null);
  const [authStatus, setAuthStatus] = React.useState<PosAuthStatus>(() => {
    if (initialBootstrap !== undefined) {
      return initialBootstrap ? 'authenticated' : 'unauthenticated';
    }
    return getPosToken(getActivePosTenantSlug()) ? 'checking' : 'unauthenticated';
  });
  const loading = authStatus === 'checking';
  const [isOnline, setIsOnline] = React.useState<boolean>(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [pendingCount, setPendingCount] = React.useState<number>(0);
  const [syncing, setSyncing] = React.useState<boolean>(false);

  const applyBranding = React.useCallback(
    (b: PosBootstrapUser | null) => {
      if (!b) return;
      setBrandTheme({
        primary: b.tenant.branding?.primary_color || '#0F766E',
        accent: b.tenant.branding?.accent_color || '#0284C7',
        radius: b.tenant.branding?.radius || '0.5rem',
      });
    },
    [setBrandTheme]
  );

  const refreshPendingCount = React.useCallback(async (): Promise<number> => {
    const count = await getPendingSyncCount(tenantSlug);
    setPendingCount(count);
    return count;
  }, [tenantSlug]);

  const filterAllowedRegisters = React.useCallback(
    (list: PosRegisterDto[], b: PosBootstrapUser | null): PosRegisterDto[] => {
      if (!b || b.user.branch_access_mode !== 'assigned') {
        return list;
      }
      const allowedIds = new Set((b.user.allowed_branches ?? []).map((br) => br.id));
      if (allowedIds.size === 0 && b.user.default_branch_id) {
        allowedIds.add(b.user.default_branch_id);
      }
      if (allowedIds.size === 0) {
        return [];
      }
      return list.filter((reg) => allowedIds.has(reg.branch_id));
    },
    []
  );

  const refreshSnapshot = React.useCallback(
    async (registerId?: string | null, bootstrapOverride?: PosBootstrapUser | null) => {
      const targetRegId = registerId ?? getSavedRegisterId();
      const activeBootstrap = bootstrapOverride !== undefined ? bootstrapOverride : bootstrap;
      try {
        const snap = await downloadSnapshot(tenantSlug, targetRegId);
        const scopedRegisters = filterAllowedRegisters(snap.registers, activeBootstrap);
        const scopedActive =
          snap.active_register && scopedRegisters.some((r) => r.id === snap.active_register?.id)
            ? snap.active_register
            : scopedRegisters[0] ?? null;
        setRegisters(scopedRegisters);
        setActiveRegister(scopedActive);
        setOpenSession(
          snap.open_session && scopedActive && snap.open_session.register_id === scopedActive.id
            ? snap.open_session
            : null
        );
        if (scopedActive) {
          setSavedRegisterId(scopedActive.id);
        }
      } catch {
        // Offline fallback: hydrate register & open session directly from IndexedDB
        const db = getPosDb(tenantSlug);
        const cachedRegs = filterAllowedRegisters(
          (await getKvState<PosRegisterDto[]>(db, 'registers')) ?? [],
          activeBootstrap
        );
        const cachedReg = await getKvState<PosRegisterDto>(db, 'active_register');
        const cachedSess = await getKvState<PosSessionDto>(db, 'open_session');
        if (cachedRegs.length > 0) setRegisters(cachedRegs);
        const safeActive =
          cachedReg && cachedRegs.some((r) => r.id === cachedReg.id) ? cachedReg : cachedRegs[0] ?? null;
        if (safeActive) setActiveRegister(safeActive);
        if (cachedSess && safeActive && cachedSess.register_id === safeActive.id) {
          setOpenSession(cachedSess);
        }
      }
      await refreshPendingCount();
    },
    [bootstrap, filterAllowedRegisters, refreshPendingCount, tenantSlug]
  );

  const runSyncNow = React.useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await syncPendingOrders(tenantSlug);
      setPendingCount(res.remaining);
      if (res.synced > 0 || res.duplicate > 0) {
        notify.success(
          isAr
            ? `تمت مزامنة ${res.synced} فاتورة بنجاح${res.duplicate > 0 ? ` (${res.duplicate} مكررة مسبقاً)` : ''}`
            : `Synced ${res.synced} offline order(s)`
        );
      }
      if (res.failed > 0) {
        notify.error(
          isAr
            ? `تعذرت مزامنة ${res.failed} فاتورة — يرجى المراجعة`
            : `${res.failed} order(s) failed sync`
        );
      }
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل الاتصال بالمزامنة' : 'Sync failed');
    } finally {
      setSyncing(false);
    }
  }, [isAr, syncing, tenantSlug]);

  // Listen to browser online/offline connectivity events & auto-sync when restored
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = (): void => {
      setIsOnline(true);
      void runSyncNow();
    };
    const handleOffline = (): void => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [runSyncNow]);

  // Initial hydrate
  React.useEffect(() => {
    if (initialBootstrap !== undefined) {
      applyBranding(initialBootstrap);
      void refreshPendingCount();
      return;
    }

    const token = getPosToken(tenantSlug);
    if (!token) {
      setAuthStatus('unauthenticated');
      return;
    }

    (async () => {
      setAuthStatus('checking');
      const db = getPosDb(tenantSlug);
      try {
        const b = await posApi.getBootstrap();
        setBootstrap(b);
        applyBranding(b);
        await setKvState(db, 'bootstrap', b);
        await refreshSnapshot(undefined, b);
        setAuthStatus('authenticated');
      } catch (err) {
        // Explicit 401/403 from server means token is invalid/revoked or belongs to another tenant
        if (err instanceof PosApiError && (err.status === 401 || err.status === 403)) {
          setPosToken(null, tenantSlug);
          setBootstrap(null);
          setAuthStatus('unauthenticated');
        } else {
          // Offline launch: resume from cached IndexedDB bootstrap & session!
          const cachedB = await getKvState<PosBootstrapUser>(db, 'bootstrap');
          if (cachedB) {
            setBootstrap(cachedB);
            applyBranding(cachedB);
            const cachedRegs = (await getKvState<PosRegisterDto[]>(db, 'registers')) ?? [];
            const cachedReg = await getKvState<PosRegisterDto>(db, 'active_register');
            const cachedSess = await getKvState<PosSessionDto>(db, 'open_session');
            setRegisters(cachedRegs);
            setActiveRegister(cachedReg);
            setOpenSession(cachedSess);
            setAuthStatus('authenticated');
          } else {
            setPosToken(null, tenantSlug);
            setBootstrap(null);
            setAuthStatus('unauthenticated');
          }
        }
      } finally {
        await refreshPendingCount();
      }
    })();
  }, [applyBranding, initialBootstrap, refreshPendingCount, refreshSnapshot, tenantSlug]);

  const login = async (email: string, password: string, slug: string): Promise<void> => {
    const cleanSlug = slug.trim().toLowerCase();
    const res = await posApi.login({ email, password, tenantSlug: cleanSlug });
    setPosTenantSlug(cleanSlug);
    setTenantSlugState(cleanSlug);
    setPosToken(res.token, cleanSlug);
    const b = await posApi.getBootstrap();
    setBootstrap(b);
    applyBranding(b);
    setAuthStatus('authenticated');
    const db = getPosDb(cleanSlug);
    await setKvState(db, 'bootstrap', b);
    const snap = await downloadSnapshot(cleanSlug);
    const scopedRegs = filterAllowedRegisters(snap.registers, b);
    const scopedActive =
      snap.active_register && scopedRegs.some((r) => r.id === snap.active_register?.id)
        ? snap.active_register
        : scopedRegs[0] ?? null;
    setRegisters(scopedRegs);
    setActiveRegister(scopedActive);
    setOpenSession(
      snap.open_session && scopedActive && snap.open_session.register_id === scopedActive.id
        ? snap.open_session
        : null
    );
    if (scopedActive) {
      setSavedRegisterId(scopedActive.id);
    }
    const cnt = await getPendingSyncCount(cleanSlug);
    setPendingCount(cnt);
  };

  const logout = async (): Promise<void> => {
    try {
      await posApi.logout();
    } catch {
      // ignore if offline
    }
    setPosToken(null, tenantSlug);
    setBootstrap(null);
    setOpenSession(null);
    setAuthStatus('unauthenticated');
  };

  const selectRegister = async (register: PosRegisterDto): Promise<void> => {
    setActiveRegister(register);
    setSavedRegisterId(register.id);
    const db = getPosDb(tenantSlug);
    await setKvState(db, 'active_register', register);
    await refreshSnapshot(register.id);
  };

  const setOpenSessionState = async (session: PosSessionDto | null): Promise<void> => {
    setOpenSession(session);
    const db = getPosDb(tenantSlug);
    await setKvState(db, 'open_session', session);
  };

  const hasFeature = React.useCallback(
    (key: string): boolean => {
      const map = bootstrap?.tenant.effective_features ?? bootstrap?.tenant.features;
      return Boolean(map?.[key]);
    },
    [bootstrap]
  );

  const hasPermission = React.useCallback(
    (code: string): boolean => Boolean(bootstrap?.user.permissions?.includes(code)),
    [bootstrap]
  );

  const value: PosAuthContextValue = {
    tenantSlug,
    bootstrap,
    authStatus,
    registers,
    activeRegister,
    openSession,
    loading,
    isOnline,
    pendingCount,
    syncing,
    hasFeature,
    hasPermission,
    login,
    logout,
    selectRegister,
    setOpenSessionState,
    refreshSnapshot,
    refreshPendingCount,
    runSyncNow,
  };

  return <PosAuthContext.Provider value={value}>{children}</PosAuthContext.Provider>;
}

export function usePosAuth(): PosAuthContextValue {
  const ctx = React.useContext(PosAuthContext);
  if (!ctx) {
    throw new Error('usePosAuth must be used inside PosAuthProvider');
  }
  return ctx;
}
