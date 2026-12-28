const RESERVED_SUBDOMAINS = new Set([
  'www',
  'api',
  'superadmin',
  'admin',
  'pos',
  'app',
  'mail',
  'support',
  'billing',
  'cdn',
  'ws',
  'status',
  'static',
]);

export const TENANT_TOKEN_KEY = 'tenant_auth_token';
export const TENANT_SLUG_STORAGE_KEY = 'tenant_active_slug';

function safeStorageGet(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.getItem === 'function') {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return null;
}

function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.setItem === 'function') {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage write errors
  }
}

function safeStorageRemove(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.removeItem === 'function') {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}

function safeSessionGet(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage && typeof window.sessionStorage.getItem === 'function') {
      return window.sessionStorage.getItem(key);
    }
  } catch {
    // Ignore sessionStorage read errors
  }
  return null;
}

function safeSessionSet(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage && typeof window.sessionStorage.setItem === 'function') {
      window.sessionStorage.setItem(key, value);
    }
  } catch {
    // Ignore sessionStorage write errors
  }
}

export function getTenantTokenStorageKey(slug?: string): string {
  const normalized = (slug ?? getActiveTenantSlug()).toLowerCase().trim() || 'default';
  return `${TENANT_TOKEN_KEY}:${normalized}`;
}

/**
 * Extract tenant slug from host subdomain (e.g. `ofoq-trading.localhost` or `ofoq-trading.domain.com`).
 */
export function extractSubdomainSlug(hostname?: string, baseDomain?: string): string | null {
  const host = (hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '')).toLowerCase().trim();
  if (!host || host === 'localhost' || host === '127.0.0.1' || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return null;
  }

  const configuredBase = (
    baseDomain ??
    (import.meta.env.VITE_BASE_DOMAIN as string | undefined) ??
    'localhost'
  )
    .toLowerCase()
    .trim();

  if (host.endsWith(`.${configuredBase}`)) {
    const candidate = host.slice(0, -(configuredBase.length + 1));
    if (candidate && !candidate.includes('.') && !RESERVED_SUBDOMAINS.has(candidate)) {
      return candidate;
    }
  }

  // Generic subdomain fallback when running under custom multi-label domain (e.g. slug.app.sa)
  const parts = host.split('.');
  if (parts.length >= 3) {
    const first = parts[0] ?? '';
    if (first && !RESERVED_SUBDOMAINS.has(first)) {
      return first;
    }
  }

  return null;
}

export function isSubdomainTenant(): boolean {
  return extractSubdomainSlug() !== null;
}

export function getActiveTenantSlug(): string {
  const previousSessionSlug = safeSessionGet(TENANT_SLUG_STORAGE_KEY)?.toLowerCase().trim() ?? null;
  const previousLocalSlug = safeStorageGet(TENANT_SLUG_STORAGE_KEY)?.toLowerCase().trim() ?? null;

  // 1. Subdomain is authoritative and cannot be overridden by query params or other tabs
  const fromSubdomain = extractSubdomainSlug();
  if (fromSubdomain) {
    if (previousLocalSlug && previousLocalSlug !== fromSubdomain) {
      safeStorageRemove(TENANT_TOKEN_KEY);
    }
    safeSessionSet(TENANT_SLUG_STORAGE_KEY, fromSubdomain);
    return fromSubdomain;
  }

  // 2. Per-tab ?tenant= query parameter — persisted ONLY in sessionStorage so other open tabs never switch silently
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('tenant')?.toLowerCase().trim();
    if (fromQuery && !RESERVED_SUBDOMAINS.has(fromQuery)) {
      if (previousLocalSlug && previousLocalSlug !== fromQuery) {
        safeStorageRemove(TENANT_TOKEN_KEY);
      }
      safeSessionSet(TENANT_SLUG_STORAGE_KEY, fromQuery);
      return fromQuery;
    }
  }

  // 3. Per-tab sessionStorage isolates this tab from cross-tab localStorage changes
  if (previousSessionSlug && !RESERVED_SUBDOMAINS.has(previousSessionSlug)) {
    return previousSessionSlug;
  }

  // 4. Shared localStorage fallback for brand-new tabs (latched into this tab's sessionStorage)
  if (previousLocalSlug && !RESERVED_SUBDOMAINS.has(previousLocalSlug)) {
    safeSessionSet(TENANT_SLUG_STORAGE_KEY, previousLocalSlug);
    return previousLocalSlug;
  }

  return ((import.meta.env.VITE_DEFAULT_TENANT_SLUG as string | undefined) ?? 'ofoq-trading').toLowerCase().trim();
}

export function setActiveTenantSlug(slug: string): void {
  const normalized = slug.toLowerCase().trim();
  if (!normalized) {
    return;
  }
  const previous =
    safeSessionGet(TENANT_SLUG_STORAGE_KEY)?.toLowerCase().trim() ??
    safeStorageGet(TENANT_SLUG_STORAGE_KEY)?.toLowerCase().trim();
  if (previous && previous !== normalized) {
    safeStorageRemove(TENANT_TOKEN_KEY);
  }
  safeSessionSet(TENANT_SLUG_STORAGE_KEY, normalized);
  safeStorageSet(TENANT_SLUG_STORAGE_KEY, normalized);
}

/**
 * Retrieve the Sanctum Bearer token strictly isolated by tenant slug (`tenant_auth_token:{slug}`).
 * Safely migrates an old unscoped `tenant_auth_token` ONLY if no cross-tenant switch occurred.
 */
export function getTenantToken(slug?: string): string | null {
  const targetSlug = (slug ?? getActiveTenantSlug()).toLowerCase().trim();
  const scopedKey = getTenantTokenStorageKey(targetSlug);
  const scopedToken = safeStorageGet(scopedKey);
  if (scopedToken) {
    return scopedToken;
  }

  const legacyToken = safeStorageGet(TENANT_TOKEN_KEY);
  if (!legacyToken) {
    return null;
  }

  // Only migrate legacy unscoped token when the stored slug matches (or was never set)
  const storedSlug = safeStorageGet(TENANT_SLUG_STORAGE_KEY)?.toLowerCase().trim();
  if (!storedSlug || storedSlug === targetSlug) {
    safeStorageSet(scopedKey, legacyToken);
    safeStorageRemove(TENANT_TOKEN_KEY);
    return legacyToken;
  }

  // Cross-tenant mismatch: discard legacy unscoped token to prevent 403 cross-tenant requests
  safeStorageRemove(TENANT_TOKEN_KEY);
  return null;
}

export function setTenantToken(token: string | null, slug?: string): void {
  const scopedKey = getTenantTokenStorageKey(slug);
  if (token) {
    safeStorageSet(scopedKey, token);
    safeStorageRemove(TENANT_TOKEN_KEY);
  } else {
    safeStorageRemove(scopedKey);
    safeStorageRemove(TENANT_TOKEN_KEY);
  }
}
