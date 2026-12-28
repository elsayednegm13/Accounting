import {
  asGccCurrency,
  createQueryCache,
  extractMutationScope,
  RESERVED_SUBDOMAINS,
  resolveSmartTtlMs,
} from '@accounting/shared';

export { asGccCurrency, RESERVED_SUBDOMAINS };

export const SA_TOKEN_STORAGE_KEY = 'sa_auth_token';

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from: number | null;
  to: number | null;
}

const superAdminQueryCache = createQueryCache({ defaultTtlMs: 0, maxEntries: 150 });

export function clearSuperAdminApiCache(): void {
  superAdminQueryCache.clear();
}

export const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;

export interface SlugValidationResult {
  valid: boolean;
  reason: 'empty' | 'format' | 'reserved' | null;
  normalized: string;
}

export function validateTenantSlug(raw: string): SlugValidationResult {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) {
    return { valid: false, reason: 'empty', normalized };
  }
  if ((RESERVED_SUBDOMAINS as readonly string[]).includes(normalized)) {
    return { valid: false, reason: 'reserved', normalized };
  }
  if (!SLUG_REGEX.test(normalized)) {
    return { valid: false, reason: 'format', normalized };
  }
  return { valid: true, reason: null, normalized };
}

export type DeploymentPresetKey =
  | 'full_suite'
  | 'retail_rewaa'
  | 'pos_fnb_only'
  | 'pos_retail_only'
  | 'services_accounting'
  | 'custom';

export const TENANT_FEATURE_KEYS = [
  { key: 'accounting_suite', labelAr: 'المحاسبة والقيود والسيولة', labelEn: 'Accounting & General Ledger' },
  { key: 'invoicing_suite', labelAr: 'الفواتير الضريبية والمصروفات والسندات', labelEn: 'Invoicing, Quotes & Expenses' },
  { key: 'purchasing_suite', labelAr: 'المشتريات وأوامر الشراء', labelEn: 'Purchasing & Supplier Bills' },
  { key: 'inventory', labelAr: 'المخزون متعدد الفروع والجرد', labelEn: 'Multi-Branch Inventory & Counts' },
  { key: 'pos_retail', labelAr: 'كاشير التجزئة', labelEn: 'Retail Point of Sale' },
  { key: 'pos_fnb', labelAr: 'كاشير المطاعم وشاشة المطبخ', labelEn: 'Cafes, Restaurants & Kitchen Display' },
  { key: 'custom_print_templates', labelAr: 'استوديو قوالب الطباعة', labelEn: 'Print Templates Studio' },
  { key: 'excel_io', labelAr: 'استيراد وتصدير جداول إكسل', labelEn: 'Excel Import & Export' },
  { key: 'internal_chat', labelAr: 'التواصل الداخلي للفريق', labelEn: 'Internal Team Chat' },
] as const;

export interface DeploymentPresetDef {
  key: DeploymentPresetKey;
  labelAr: string;
  labelEn: string;
  descriptionAr: string;
  descriptionEn: string;
  features: Record<string, boolean> | null;
}

export const DEPLOYMENT_PRESETS: ReadonlyArray<DeploymentPresetDef> = [
  {
    key: 'full_suite',
    labelAr: 'المنظومة الشاملة',
    labelEn: 'Full Suite',
    descriptionAr: 'تفعيل كافة وحدات المحاسبة والفوترة والمخزون ونقاط البيع والمطاعم.',
    descriptionEn: 'Enable all accounting, invoicing, inventory, retail & restaurant POS modules.',
    features: {
      accounting_suite: true,
      invoicing_suite: true,
      purchasing_suite: true,
      inventory: true,
      pos_retail: true,
      pos_fnb: true,
      custom_print_templates: true,
      excel_io: true,
      internal_chat: true,
    },
  },
  {
    key: 'retail_rewaa',
    labelAr: 'تجزئة ومخزون متكامل',
    labelEn: 'Retail & Inventory',
    descriptionAr: 'متاجر التجزئة مع مخزون متعدد الفروع، مشتريات، محاسبة، وكاشير تجزئة.',
    descriptionEn: 'Retail stores with multi-branch stock, purchasing, accounting, and retail POS.',
    features: {
      accounting_suite: true,
      invoicing_suite: true,
      purchasing_suite: true,
      inventory: true,
      pos_retail: true,
      pos_fnb: false,
      custom_print_templates: true,
      excel_io: true,
      internal_chat: true,
    },
  },
  {
    key: 'pos_fnb_only',
    labelAr: 'كاشير مقاهي ومطاعم فقط',
    labelEn: 'Cafes & Restaurants POS Only',
    descriptionAr: 'كاشير الصالات والطاولات وشاشة المطبخ والإضافات بواجهة مركّزة دون قوائم محاسبة.',
    descriptionEn: 'Focused POS with dining tables, kitchen display & modifiers — no accounting menus.',
    features: {
      accounting_suite: false,
      invoicing_suite: false,
      purchasing_suite: false,
      inventory: false,
      pos_retail: true,
      pos_fnb: true,
      custom_print_templates: true,
      excel_io: false,
      internal_chat: true,
    },
  },
  {
    key: 'pos_retail_only',
    labelAr: 'كاشير تجزئة فقط',
    labelEn: 'Retail POS Only',
    descriptionAr: 'نقطة بيع سريعة للباركود والورديات والإيصالات الحرارية دون قوائم محاسبة.',
    descriptionEn: 'Fast barcode checkout, shifts, and thermal receipts without accounting clutter.',
    features: {
      accounting_suite: false,
      invoicing_suite: false,
      purchasing_suite: false,
      inventory: false,
      pos_retail: true,
      pos_fnb: false,
      custom_print_templates: true,
      excel_io: false,
      internal_chat: true,
    },
  },
  {
    key: 'services_accounting',
    labelAr: 'شركات وخدمات ومحاسبة',
    labelEn: 'Services & Accounting',
    descriptionAr: 'مكاتب وشركات الخدمات: فواتير ضريبية، عروض أسعار، مصروفات، ومحاسبة كاملة.',
    descriptionEn: 'Service businesses: tax invoices, quotes, expenses, and complete accounting.',
    features: {
      accounting_suite: true,
      invoicing_suite: true,
      purchasing_suite: false,
      inventory: false,
      pos_retail: false,
      pos_fnb: false,
      custom_print_templates: true,
      excel_io: true,
      internal_chat: true,
    },
  },
  {
    key: 'custom',
    labelAr: 'تخصيص حر',
    labelEn: 'Custom Mix',
    descriptionAr: 'تشغيل أو إيقاف كل وحدة منفرداً حسب احتياج هذه المنشأة.',
    descriptionEn: 'Toggle individual modules freely for this specific company.',
    features: null,
  },
];

export function getDeploymentPresetLabel(preset: string | undefined, isAr: boolean): string {
  const found = DEPLOYMENT_PRESETS.find((p) => p.key === preset);
  if (found) {
    return isAr ? found.labelAr : found.labelEn;
  }
  return isAr ? 'المنظومة الشاملة' : 'Full Suite';
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  errors: Record<string, string[]> | null;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly errors: Record<string, string[]> | null = null
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getApiBaseUrl(): string {
  return (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || 'http://127.0.0.1:8000/api/v1';
}

export function getBaseDomain(): string {
  return (import.meta.env.VITE_BASE_DOMAIN as string | undefined)?.trim() || 'domain.com';
}

export function getSuperAdminToken(): string | null {
  try {
    return window.localStorage.getItem(SA_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setSuperAdminToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(SA_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(SA_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export interface ApiRequestOptions extends RequestInit {
  bypassCache?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { bypassCache, ...fetchOptions } = options;
  const method = (fetchOptions.method ?? 'GET').toUpperCase();
  const token = getSuperAdminToken();

  const execFetch = async (): Promise<T> => {
    const headers = new Headers(fetchOptions.headers);
    headers.set('Accept', 'application/json');

    if (fetchOptions.body && !(fetchOptions.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...fetchOptions,
      headers,
    });

    const payload = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;

    if (!response.ok || !payload?.success) {
      throw new ApiError(
        payload?.message || `Request failed with status ${response.status}`,
        response.status,
        payload?.errors ?? null
      );
    }

    return payload.data;
  };

  if (method === 'GET') {
    const cacheKey = `${token ? token.slice(0, 12) : 'anon'}::${path}`;
    const ttlMs = resolveSmartTtlMs(path);
    return superAdminQueryCache.getOrFetch(cacheKey, execFetch, {
      ttlMs,
      bypassCache,
      scope: path.split('?')[0] ?? path,
    });
  }

  const result = await execFetch();
  superAdminQueryCache.invalidate(extractMutationScope(path));
  if (path.includes('/plans') || path.includes('/tenants') || path.includes('/invoices') || path.includes('/leads') || path.includes('/cms')) {
    superAdminQueryCache.invalidateMatching(['/super-admin/plans', '/super-admin/tenants', '/super-admin/dashboard', '/super-admin/cms']);
  }
  return result;
}

export async function apiFetchBlobUrl(path: string): Promise<{ url: string; mimeType: string }> {
  const token = getSuperAdminToken();
  const headers = new Headers();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, { headers });
  if (!response.ok) {
    throw new ApiError(`Failed to download file (${response.status})`, response.status);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  return { url, mimeType: blob.type || 'application/pdf' };
}
