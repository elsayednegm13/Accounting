import {
  asGccCurrency,
  createQueryCache,
  extractMutationScope,
  resolveSmartTtlMs,
} from '@accounting/shared';
import { getActiveTenantSlug, getTenantToken } from '../tenant';

export { asGccCurrency };

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from: number | null;
  to: number | null;
}

const tenantQueryCache = createQueryCache({ defaultTtlMs: 0, maxEntries: 300 });

const BRANCH_SCOPED_CACHE_PREFIXES = [
  '/accounting/',
  '/operations/invoices',
  '/operations/quotes',
  '/operations/expenses',
  '/operations/payments',
  '/operations/contacts',
  '/operations/items',
  '/inventory/',
  '/purchasing/',
  '/pos/',
  '/reports/',
];

export function clearTenantApiCache(): void {
  tenantQueryCache.clear();
}

export function invalidateBranchScopedTenantApiCache(): void {
  tenantQueryCache.invalidateMatching(BRANCH_SCOPED_CACHE_PREFIXES);
}

export const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://127.0.0.1:8000'
).replace(/\/+$/, '');

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  errors?: Record<string, string[]>;
}

export class TenantApiError extends Error {
  public readonly status: number;
  public readonly errors?: Record<string, string[]>;

  constructor(message: string, status: number, errors?: Record<string, string[]>) {
    super(message);
    this.name = 'TenantApiError';
    this.status = status;
    this.errors = errors;
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  tenantSlug?: string;
  token?: string | null;
  bypassCache?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const slug = options.tenantSlug ?? getActiveTenantSlug();
  const token = options.token !== undefined ? options.token : getTenantToken(slug);

  const execFetch = async (): Promise<T> => {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(slug !== '' ? { 'X-Tenant-Slug': slug } : {}),
      ...(options.headers ?? {}),
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    let fetchBody: BodyInit | undefined;
    if (options.body instanceof FormData) {
      fetchBody = options.body;
    } else if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      fetchBody = JSON.stringify(options.body);
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: fetchBody,
    });

    const payload = (await response.json().catch(() => ({
      success: false,
      message: `HTTP ${response.status}`,
    }))) as ApiEnvelope<T>;

    if (!response.ok || payload.success === false) {
      throw new TenantApiError(
        payload.message || `Request failed (${response.status})`,
        response.status,
        payload.errors
      );
    }

    return payload.data;
  };

  if (method === 'GET') {
    const cacheKey = `${slug}::${token ? token.slice(0, 12) : 'anon'}::${path}`;
    const ttlMs = resolveSmartTtlMs(path);
    return tenantQueryCache.getOrFetch(cacheKey, execFetch, {
      ttlMs,
      bypassCache: options.bypassCache,
      scope: path.split('?')[0] ?? path,
    });
  }

  const result = await execFetch();
  const scope = extractMutationScope(path);
  tenantQueryCache.invalidate(scope);
  // Transactional mutations affect live item stocks, contact balances, and treasury/ledger accounts
  if (
    path.includes('/invoices') ||
    path.includes('/expenses') ||
    path.includes('/payments') ||
    path.includes('/purchasing/') ||
    path.includes('/inventory/') ||
    path.includes('/accounting/')
  ) {
    tenantQueryCache.invalidateMatching([
      '/operations/items',
      '/operations/contacts',
      '/accounting/accounts',
      '/accounting/treasury',
    ]);
  }
  return result;
}

/**
 * Download or preview a Zero-Trust signed private file using Bearer + X-Tenant-Slug headers.
 */
export async function fetchSignedFileBlobUrl(signedUrl: string): Promise<string> {
  const token = getTenantToken();
  const slug = getActiveTenantSlug();

  const response = await fetch(signedUrl, {
    method: 'GET',
    headers: {
      'X-Tenant-Slug': slug,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (!response.ok) {
    throw new TenantApiError('Unable to access private file.', response.status);
  }

  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export async function downloadSignedFile(signedUrl: string, fileName: string): Promise<void> {
  const objectUrl = await fetchSignedFileBlobUrl(signedUrl);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

/**
 * Fetch an authenticated binary response (Gotenberg PDF or PhpSpreadsheet .xlsx)
 * with Bearer + X-Tenant-Slug headers and either trigger a download or open in a new tab.
 */
export async function downloadAuthenticatedBinary(
  path: string,
  fileName: string,
  options: { openInNewTab?: boolean } = {}
): Promise<void> {
  const token = getTenantToken();
  const slug = getActiveTenantSlug();

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'GET',
    headers: {
      'X-Tenant-Slug': slug,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (!response.ok) {
    let message = `Download failed (${response.status})`;
    try {
      const json = (await response.json()) as { message?: string };
      if (json.message) message = json.message;
    } catch {
      // Binary error response
    }
    throw new TenantApiError(message, response.status);
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);

  if (options.openInNewTab) {
    window.open(objectUrl, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    return;
  }

  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
