import { RESERVED_SUBDOMAINS as SHARED_RESERVED_SUBDOMAINS } from '@accounting/shared';

const POS_TOKEN_KEY = 'pos_auth_token';
const POS_SLUG_KEY = 'pos_tenant_slug';
const POS_REGISTER_KEY = 'pos_register_id';

export const RESERVED_SUBDOMAINS = new Set<string>(SHARED_RESERVED_SUBDOMAINS);

export function getPosTokenStorageKey(slug?: string): string {
  const normalized = (slug ?? getActivePosTenantSlug()).trim().toLowerCase() || 'default';
  return `${POS_TOKEN_KEY}:${normalized}`;
}

export function extractSubdomainSlug(hostname: string, baseDomain = 'localhost'): string | null {
  const host = hostname.toLowerCase().trim();
  const base = baseDomain.toLowerCase().trim();

  if (host === base || host === '127.0.0.1' || host === '::1') {
    return null;
  }

  if (host.endsWith(`.${base}`)) {
    const candidate = host.slice(0, -(base.length + 1));
    if (candidate && !candidate.includes('.') && !RESERVED_SUBDOMAINS.has(candidate)) {
      return candidate;
    }
  }

  return null;
}

export function getPosSubdomainSlug(): string | null {
  if (typeof window === 'undefined') return null;
  const baseDomain =
    (import.meta.env.VITE_BASE_DOMAIN as string | undefined) ||
    (import.meta.env.VITE_TENANT_BASE_DOMAIN as string | undefined) ||
    'localhost';
  return extractSubdomainSlug(window.location.hostname, baseDomain);
}

export function isSubdomainPosTenant(): boolean {
  return getPosSubdomainSlug() !== null;
}

function safeSessionGet(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage && typeof window.sessionStorage.getItem === 'function') {
      return window.sessionStorage.getItem(key);
    }
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return null;
}

function safeSessionSet(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage && typeof window.sessionStorage.setItem === 'function') {
      window.sessionStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage write errors
  }
}

export function getActivePosTenantSlug(): string {
  if (typeof window !== 'undefined') {
    const previousSessionSlug = safeSessionGet(POS_SLUG_KEY)?.trim().toLowerCase() ?? null;
    const previousLocalSlug = window.localStorage.getItem(POS_SLUG_KEY)?.trim().toLowerCase() ?? null;
    const baseDomain =
      (import.meta.env.VITE_BASE_DOMAIN as string | undefined) ||
      (import.meta.env.VITE_TENANT_BASE_DOMAIN as string | undefined) ||
      'localhost';

    // 1. Subdomain is authoritative and cannot be overridden by query params or other tabs
    const fromHost = extractSubdomainSlug(window.location.hostname, baseDomain);
    if (fromHost) {
      if (previousLocalSlug && previousLocalSlug !== fromHost) {
        window.localStorage.removeItem(POS_TOKEN_KEY);
      }
      safeSessionSet(POS_SLUG_KEY, fromHost);
      return fromHost;
    }

    // 2. Per-tab ?tenant= query parameter — stored ONLY in sessionStorage so other open tabs stay isolated
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('tenant')?.trim().toLowerCase();
    if (fromQuery && !RESERVED_SUBDOMAINS.has(fromQuery)) {
      if (previousLocalSlug && previousLocalSlug !== fromQuery) {
        window.localStorage.removeItem(POS_TOKEN_KEY);
      }
      safeSessionSet(POS_SLUG_KEY, fromQuery);
      return fromQuery;
    }

    // 3. Per-tab sessionStorage takes precedence over shared localStorage
    if (previousSessionSlug && !RESERVED_SUBDOMAINS.has(previousSessionSlug)) {
      return previousSessionSlug;
    }

    // 4. Shared localStorage fallback for brand-new tabs (latched into this tab's sessionStorage)
    if (previousLocalSlug && !RESERVED_SUBDOMAINS.has(previousLocalSlug)) {
      safeSessionSet(POS_SLUG_KEY, previousLocalSlug);
      return previousLocalSlug;
    }
  }

  return (import.meta.env.VITE_DEFAULT_TENANT_SLUG as string | undefined) ?? 'ofoq-trading';
}

export function setPosTenantSlug(slug: string): void {
  if (typeof window !== 'undefined') {
    const normalized = slug.trim().toLowerCase();
    if (!normalized) return;
    const previous =
      safeSessionGet(POS_SLUG_KEY)?.trim().toLowerCase() ??
      window.localStorage.getItem(POS_SLUG_KEY)?.trim().toLowerCase();
    if (previous && previous !== normalized) {
      window.localStorage.removeItem(POS_TOKEN_KEY);
    }
    safeSessionSet(POS_SLUG_KEY, normalized);
    window.localStorage.setItem(POS_SLUG_KEY, normalized);
  }
}

export function getPosToken(slug?: string): string | null {
  if (typeof window === 'undefined') return null;
  const targetSlug = (slug ?? getActivePosTenantSlug()).trim().toLowerCase();
  const scopedKey = getPosTokenStorageKey(targetSlug);
  const scoped = window.localStorage.getItem(scopedKey);
  if (scoped) {
    return scoped;
  }

  const legacy = window.localStorage.getItem(POS_TOKEN_KEY);
  if (!legacy) {
    return null;
  }

  const storedSlug = window.localStorage.getItem(POS_SLUG_KEY)?.trim().toLowerCase();
  if (!storedSlug || storedSlug === targetSlug) {
    window.localStorage.setItem(scopedKey, legacy);
    window.localStorage.removeItem(POS_TOKEN_KEY);
    return legacy;
  }

  window.localStorage.removeItem(POS_TOKEN_KEY);
  return null;
}

export function setPosToken(token: string | null, slug?: string): void {
  if (typeof window === 'undefined') return;
  const scopedKey = getPosTokenStorageKey(slug);
  if (token) {
    window.localStorage.setItem(scopedKey, token);
    window.localStorage.removeItem(POS_TOKEN_KEY);
  } else {
    window.localStorage.removeItem(scopedKey);
    window.localStorage.removeItem(POS_TOKEN_KEY);
  }
}

export function getSavedRegisterId(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(POS_REGISTER_KEY);
}

export function setSavedRegisterId(registerId: string | null): void {
  if (typeof window === 'undefined') return;
  if (registerId) {
    window.localStorage.setItem(POS_REGISTER_KEY, registerId);
  } else {
    window.localStorage.removeItem(POS_REGISTER_KEY);
  }
}
