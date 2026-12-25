const POS_TOKEN_KEY = 'pos_auth_token';
const POS_SLUG_KEY = 'pos_tenant_slug';
const POS_REGISTER_KEY = 'pos_register_id';

export const RESERVED_SUBDOMAINS = new Set([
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

export function getActivePosTenantSlug(): string {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('tenant')?.trim().toLowerCase();
    if (fromQuery && !RESERVED_SUBDOMAINS.has(fromQuery)) {
      window.localStorage.setItem(POS_SLUG_KEY, fromQuery);
      return fromQuery;
    }

    const baseDomain = (import.meta.env.VITE_TENANT_BASE_DOMAIN as string | undefined) ?? 'localhost';
    const fromHost = extractSubdomainSlug(window.location.hostname, baseDomain);
    if (fromHost) {
      return fromHost;
    }

    const stored = window.localStorage.getItem(POS_SLUG_KEY);
    if (stored) {
      return stored;
    }
  }

  return (import.meta.env.VITE_DEFAULT_TENANT_SLUG as string | undefined) ?? 'ofoq-trading';
}

export function setPosTenantSlug(slug: string): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(POS_SLUG_KEY, slug.trim().toLowerCase());
  }
}

export function getPosToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(POS_TOKEN_KEY);
}

export function setPosToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) {
    window.localStorage.setItem(POS_TOKEN_KEY, token);
  } else {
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
