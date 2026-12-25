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
  const fromSubdomain = extractSubdomainSlug();
  if (fromSubdomain) {
    return fromSubdomain;
  }

  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('tenant')?.toLowerCase().trim();
    if (fromQuery && !RESERVED_SUBDOMAINS.has(fromQuery)) {
      safeStorageSet(TENANT_SLUG_STORAGE_KEY, fromQuery);
      return fromQuery;
    }
  }

  const stored = safeStorageGet(TENANT_SLUG_STORAGE_KEY)?.toLowerCase().trim();
  if (stored && !RESERVED_SUBDOMAINS.has(stored)) {
    return stored;
  }

  return ((import.meta.env.VITE_DEFAULT_TENANT_SLUG as string | undefined) ?? 'ofoq-trading').toLowerCase().trim();
}

export function setActiveTenantSlug(slug: string): void {
  const normalized = slug.toLowerCase().trim();
  if (normalized) {
    safeStorageSet(TENANT_SLUG_STORAGE_KEY, normalized);
  }
}

export function getTenantToken(): string | null {
  return safeStorageGet(TENANT_TOKEN_KEY);
}

export function setTenantToken(token: string | null): void {
  if (token) {
    safeStorageSet(TENANT_TOKEN_KEY, token);
  } else {
    safeStorageRemove(TENANT_TOKEN_KEY);
  }
}
