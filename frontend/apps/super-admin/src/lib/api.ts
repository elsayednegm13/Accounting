export const SA_TOKEN_STORAGE_KEY = 'sa_auth_token';

export const RESERVED_SUBDOMAINS = [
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
] as const;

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

export const TENANT_FEATURE_KEYS = [
  { key: 'accounting_core', labelAr: 'المحاسبة والفوترة الأساسية', labelEn: 'Accounting Core' },
  { key: 'pos_retail', labelAr: 'كاشير التجزئة (Offline POS)', labelEn: 'Retail POS' },
  { key: 'pos_fnb', labelAr: 'كاشير المطاعم وشاشة KDS', labelEn: 'F&B POS & KDS' },
  { key: 'inventory', labelAr: 'المخزون والمستودعات و COGS', labelEn: 'Inventory & COGS' },
  { key: 'internal_chat', labelAr: 'التواصل الداخلي (Reverb Chat)', labelEn: 'Internal Chat' },
  { key: 'custom_print_templates', labelAr: 'محرر قوالب الطباعة (Craft.js)', labelEn: 'Print Designer' },
  { key: 'excel_io', labelAr: 'استيراد وتصدير Excel', labelEn: 'Excel Import/Export' },
] as const;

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

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getSuperAdminToken();
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');

  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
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
}

// Domain types
export interface SuperAdminProfile {
  id: string;
  name: string;
  email: string;
  is_active: boolean;
  last_login_at: string | null;
}

export interface PlanRecord {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  description_ar: string | null;
  description_en: string | null;
  price_monthly: string;
  price_yearly: string;
  currency: string;
  trial_days: number;
  is_public: boolean;
  is_active: boolean;
  sort_order: number;
  quotas: Record<string, number>;
  features: Record<string, boolean>;
  tenants_count?: number;
}

export type TenantStatus = 'trial' | 'active' | 'grace' | 'readonly' | 'suspended';

export interface TenantRecord {
  id: string;
  name: string;
  slug: string;
  custom_domain: string | null;
  status: TenantStatus;
  plan_id: string | null;
  plan?: Pick<PlanRecord, 'id' | 'code' | 'name_ar' | 'name_en' | 'price_monthly' | 'currency'> | null;
  trial_ends_at: string | null;
  subscription_ends_at: string | null;
  locale: string;
  currency: string;
  timezone: string;
  features: Record<string, boolean>;
  branding: Record<string, string>;
  created_at: string;
}

export interface SupportTicketMessageRecord {
  id: string;
  ticket_id: string;
  sender_type: 'visitor' | 'tenant_user' | 'super_admin';
  sender_name: string;
  body: string;
  is_internal_note: boolean;
  created_at: string;
}

export interface SupportTicketRecord {
  id: string;
  ticket_number: string;
  source: 'website' | 'tenant';
  tenant_id: string | null;
  tenant?: { id: string; name: string; slug: string } | null;
  requester_name: string;
  requester_email: string;
  requester_phone: string | null;
  requester_company: string | null;
  department: 'sales' | 'technical' | 'billing' | 'accounting_support' | 'general';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'waiting_customer' | 'resolved' | 'closed';
  subject: string;
  last_reply_at: string | null;
  created_at: string;
  messages_count?: number;
  messages?: SupportTicketMessageRecord[];
}

export interface EmailCampaignRecord {
  id: string;
  title: string;
  subject_ar: string;
  subject_en: string;
  body_ar: string;
  body_en: string;
  audience: 'all_tenants' | 'active_tenants' | 'trial_tenants' | 'plan';
  plan_id: string | null;
  plan?: { id: string; code: string; name_ar: string; name_en: string } | null;
  status: 'draft' | 'queued' | 'sending' | 'sent' | 'failed';
  recipients_count: number;
  sent_count: number;
  failed_count: number;
  sent_at: string | null;
  created_at: string;
}

export interface PlatformSettingRecord {
  id: string;
  key: string;
  group: string;
  value_ar: Record<string, unknown>;
  value_en: Record<string, unknown>;
  meta: Record<string, unknown>;
}

export interface DashboardResponse {
  metrics: {
    total_tenants: number;
    active_tenants: number;
    trial_tenants: number;
    suspended_tenants: number;
    open_tickets: number;
    mrr: string;
    mrr_currency: string;
    plans_total: number;
    plans_active: number;
  };
  tenants_by_status: Record<string, number>;
  open_tickets_by_department: Record<string, number>;
  tickets_by_source: Record<string, number>;
  recent_tenants: TenantRecord[];
  recent_tickets: SupportTicketRecord[];
}

export const superAdminApi = {
  login: (email: string, password: string) =>
    apiRequest<{ token: string; super_admin: SuperAdminProfile }>('/super-admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, device_name: 'super-admin-web' }),
    }),
  me: () => apiRequest<{ super_admin: SuperAdminProfile }>('/super-admin/auth/me'),
  logout: () => apiRequest<null>('/super-admin/auth/logout', { method: 'POST' }),

  dashboard: () => apiRequest<DashboardResponse>('/super-admin/dashboard'),

  listPlans: () => apiRequest<{ plans: PlanRecord[] }>('/super-admin/plans'),
  createPlan: (body: Record<string, unknown>) =>
    apiRequest<{ plan: PlanRecord }>('/super-admin/plans', { method: 'POST', body: JSON.stringify(body) }),
  updatePlan: (id: string, body: Record<string, unknown>) =>
    apiRequest<{ plan: PlanRecord }>(`/super-admin/plans/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deletePlan: (id: string) =>
    apiRequest<null>(`/super-admin/plans/${id}`, { method: 'DELETE' }),

  listTenants: (params?: { search?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ tenants: TenantRecord[] }>(`/super-admin/tenants${suffix}`);
  },
  createTenant: (body: Record<string, unknown>) =>
    apiRequest<{ tenant: TenantRecord; admin_user: { id: string; name: string; email: string } }>(
      '/super-admin/tenants',
      { method: 'POST', body: JSON.stringify(body) }
    ),
  updateTenant: (id: string, body: Record<string, unknown>) =>
    apiRequest<{ tenant: TenantRecord }>(`/super-admin/tenants/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  getCms: () =>
    apiRequest<{ settings: Record<string, PlatformSettingRecord>; public_preview: Record<string, unknown> }>(
      '/super-admin/cms'
    ),
  updateCms: (settings: Array<{ key: string; group: string; value_ar: Record<string, unknown>; value_en: Record<string, unknown>; meta?: Record<string, unknown> }>) =>
    apiRequest<{ updated_keys: string[]; settings: Record<string, PlatformSettingRecord> }>(
      '/super-admin/cms',
      { method: 'PUT', body: JSON.stringify({ settings }) }
    ),

  listTickets: (params?: { source?: string; department?: string; priority?: string; status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.source) qs.set('source', params.source);
    if (params?.department) qs.set('department', params.department);
    if (params?.priority) qs.set('priority', params.priority);
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ tickets: SupportTicketRecord[] }>(`/super-admin/tickets${suffix}`);
  },
  getTicket: (id: string) =>
    apiRequest<{ ticket: SupportTicketRecord }>(`/super-admin/tickets/${id}`),
  updateTicket: (id: string, body: Record<string, unknown>) =>
    apiRequest<{ ticket: SupportTicketRecord }>(`/super-admin/tickets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  replyTicket: (id: string, body: { body: string; is_internal_note: boolean; status?: string }) =>
    apiRequest<{ message: SupportTicketMessageRecord; ticket: SupportTicketRecord }>(
      `/super-admin/tickets/${id}/replies`,
      { method: 'POST', body: JSON.stringify(body) }
    ),

  listCampaigns: () => apiRequest<{ campaigns: EmailCampaignRecord[] }>('/super-admin/campaigns'),
  createCampaign: (body: Record<string, unknown>) =>
    apiRequest<{ campaign: EmailCampaignRecord }>('/super-admin/campaigns', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  sendCampaign: (id: string) =>
    apiRequest<{ campaign: EmailCampaignRecord }>(`/super-admin/campaigns/${id}/send`, {
      method: 'POST',
    }),
};
