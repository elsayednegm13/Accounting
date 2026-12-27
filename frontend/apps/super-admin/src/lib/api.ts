import {
  createQueryCache,
  extractMutationScope,
  resolveSmartTtlMs,
  type GccCurrency,
} from '@accounting/shared';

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

export function invalidateSuperAdminApiCache(scopeOrPrefix?: string): void {
  superAdminQueryCache.invalidate(scopeOrPrefix);
}

const GCC_CURRENCY_SET = new Set<GccCurrency>(['SAR', 'AED', 'KWD', 'BHD', 'QAR', 'OMR', 'USD']);

export function asGccCurrency(value?: string | null): GccCurrency {
  const upper = (value ?? 'SAR').toUpperCase() as GccCurrency;
  return GCC_CURRENCY_SET.has(upper) ? upper : 'SAR';
}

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

    if (fetchOptions.body && !headers.has('Content-Type')) {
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
  if (path.includes('/plans') || path.includes('/tenants') || path.includes('/invoices') || path.includes('/leads')) {
    superAdminQueryCache.invalidateMatching(['/super-admin/plans', '/super-admin/tenants', '/super-admin/dashboard']);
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

// Domain types
export interface SuperAdminProfile {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  job_title?: string | null;
  locale?: 'ar' | 'en';
  theme_preference?: 'light' | 'dark' | 'system';
  avatar_url?: string | null;
  is_active: boolean;
  last_login_at: string | null;
  active_sessions_count?: number;
}

export interface ActiveSessionRecord {
  id: string;
  name: string;
  device_label: string;
  device_type: 'desktop' | 'mobile' | 'tablet' | string;
  ip_address: string | null;
  last_used_at: string | null;
  created_at: string | null;
  is_current: boolean;
}

export interface MonthlyRevenuePoint {
  month: string;
  label_ar: string;
  label_en: string;
  revenue: string;
  invoices_count: number;
  new_tenants: number;
}

export interface PlanRecord {
  id: string;
  code: string;
  preset_type?: DeploymentPresetKey;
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
  deployment_preset?: DeploymentPresetKey;
  is_pos_only?: boolean;
  plan?: Pick<PlanRecord, 'id' | 'code' | 'name_ar' | 'name_en' | 'price_monthly' | 'currency' | 'quotas' | 'features'> | null;
  trial_ends_at: string | null;
  subscription_ends_at: string | null;
  locale: string;
  currency: string;
  timezone: string;
  features: Record<string, boolean>;
  feature_overrides?: Record<string, boolean>;
  effective_features?: Record<string, boolean>;
  quota_overrides?: Record<string, number>;
  effective_quotas?: Record<string, number>;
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
    collected_revenue?: string;
    pending_bank_transfers?: number;
    new_leads_count?: number;
    plans_total: number;
    plans_active: number;
  };
  tenants_by_status: Record<string, number>;
  open_tickets_by_department: Record<string, number>;
  tickets_by_source: Record<string, number>;
  monthly_revenue_trend?: MonthlyRevenuePoint[];
  recent_tenants: TenantRecord[];
  recent_tickets: SupportTicketRecord[];
}

// Phase 11 — Platform Commerce Types
export type SubscriptionStatus = 'trial' | 'active' | 'past_due' | 'cancelled' | 'expired';

export interface PlatformSubscriptionRecord {
  id: string;
  tenant_id: string;
  plan_id: string;
  billing_cycle: 'monthly' | 'yearly';
  status: SubscriptionStatus;
  price_amount: string;
  currency: string;
  starts_at: string;
  ends_at: string;
  auto_renew: boolean;
  cancelled_at: string | null;
  notes: string | null;
  created_at: string;
  tenant?: { id: string; name: string; slug: string; status: string; currency?: string } | null;
  plan?: { id: string; code: string; name_ar: string; name_en: string; currency: string } | null;
}

export type CheckoutSessionStatus =
  | 'pending'
  | 'awaiting_bank_approval'
  | 'paid'
  | 'completed'
  | 'failed'
  | 'expired';

export interface CheckoutSessionRecord {
  id: string;
  session_token: string;
  plan_id: string;
  billing_cycle: 'monthly' | 'yearly';
  gateway_code: string;
  status: CheckoutSessionStatus;
  currency: string;
  subtotal: string;
  tax_rate: string;
  tax_amount: string;
  total: string;
  payer_name: string | null;
  payer_email: string | null;
  payer_phone: string | null;
  gateway_payment_id: string | null;
  bank_receipt_original_name: string | null;
  has_bank_receipt?: boolean;
  bank_reviewed_at: string | null;
  bank_rejection_reason: string | null;
  created_at: string;
  plan?: { id: string; code: string; name_ar: string; name_en: string; currency: string } | null;
  provisioned_tenant?: { id: string; name: string; slug: string } | null;
  platform_invoice?: { id: string; invoice_number: string; total: string; currency: string; status: string } | null;
}

export type PlatformInvoiceStatus = 'draft' | 'issued' | 'paid' | 'overdue' | 'void';

export interface PlatformInvoiceLineItem {
  description_ar: string;
  description_en: string;
  quantity: string;
  unit_price: string;
  subtotal?: string;
  total?: string;
}

export interface PlatformInvoiceRecord {
  id: string;
  invoice_number: string;
  tenant_id: string;
  subscription_id: string | null;
  plan_id: string | null;
  plan_change_request_id?: string | null;
  status: PlatformInvoiceStatus;
  invoice_purpose?: 'subscription' | 'renewal' | 'plan_change' | 'custom';
  billing_cycle?: 'monthly' | 'yearly';
  issue_date: string;
  due_date: string;
  paid_at: string | null;
  currency: string;
  subtotal: string;
  tax_rate: string;
  tax_amount: string;
  total: string;
  recipient_email: string;
  payment_gateway_code: string | null;
  payment_reference: string | null;
  line_items: PlatformInvoiceLineItem[];
  notes_ar: string | null;
  notes_en: string | null;
  zatca_qr_tlv: string | null;
  last_emailed_at: string | null;
  reminder_count?: number;
  last_reminded_at?: string | null;
  bank_transfer_status?: 'pending_review' | 'approved' | 'rejected' | null;
  bank_receipt_original_name?: string | null;
  bank_rejection_reason?: string | null;
  has_bank_receipt?: boolean;
  payment_url?: string;
  created_at: string;
  tenant?: { id: string; name: string; slug: string; status: string; settings?: Record<string, unknown> } | null;
  plan?: { id: string; code: string; name_ar: string; name_en: string } | null;
}

export interface PlatformInvoicesSummary {
  collected_total: string;
  outstanding_total: string;
  overdue_total: string;
  total_count: number;
  pending_bank_count?: number;
  currency: string;
}

export interface PlanChangeQuotaConflict {
  metric: string;
  current: number;
  target_limit: number;
}

export interface PlanChangeRequestRecord {
  id: string;
  request_number: string;
  tenant_id: string;
  current_plan_id: string | null;
  requested_plan_id: string;
  billing_cycle: 'monthly' | 'yearly';
  change_type: 'upgrade' | 'downgrade' | 'preset_switch' | 'custom_request';
  approval_mode: 'auto_self_serve' | 'admin_review';
  status: 'pending' | 'approved_awaiting_payment' | 'completed' | 'rejected' | 'cancelled';
  quota_conflicts: PlanChangeQuotaConflict[];
  custom_price_override: string | null;
  tenant_notes: string | null;
  admin_notes: string | null;
  rejection_reason: string | null;
  platform_invoice_id: string | null;
  reviewed_at: string | null;
  completed_at: string | null;
  created_at: string;
  tenant?: { id: string; name: string; slug: string; status: string; currency: string } | null;
  current_plan?: { id: string; code: string; name_ar: string; name_en: string; price_monthly: string; price_yearly: string; currency: string } | null;
  requested_plan?: { id: string; code: string; name_ar: string; name_en: string; price_monthly: string; price_yearly: string; currency: string; preset_type?: string } | null;
  platform_invoice?: { id: string; invoice_number: string; status: string; total: string; currency: string; paid_at: string | null } | null;
}

export interface BillingAutomationConfigRecord {
  allow_self_serve_upgrades: boolean;
  auto_renewal_days_before: number;
  reminder_schedule_days: number[];
  max_reminders_per_invoice: number;
  auto_suspend_overdue_days: number;
}

export interface BillingAutomationRunSummary {
  marked_overdue: number;
  renewal_invoices_created: number;
  reminders_sent: number;
  tenants_suspended: number;
  ran_at: string;
}

export interface PaymentGatewayRecord {
  id: string;
  code: 'moyasar' | 'tap' | 'stripe' | 'paytabs' | 'bank_transfer' | 'sandbox';
  name_ar: string;
  name_en: string;
  description_ar: string | null;
  description_en: string | null;
  is_enabled: boolean;
  is_default: boolean;
  mode: 'sandbox' | 'live';
  supported_currencies: string[];
  public_config: Record<string, string>;
  has_secret_key: boolean;
  secret_key_preview: string | null;
  has_webhook_secret: boolean;
  webhook_secret_preview: string | null;
  sort_order: number;
  updated_at: string | null;
}

export interface PlatformMailConfigRecord {
  id: string;
  driver: 'resend' | 'smtp' | 'log';
  is_active: boolean;
  from_name: string;
  from_email: string;
  reply_to_email: string | null;
  domain_name: string | null;
  domain_verified: boolean;
  has_api_key: boolean;
  api_key_preview: string | null;
  smtp_host: string | null;
  smtp_port: string | number | null;
  smtp_username: string | null;
  has_smtp_password: boolean;
  last_tested_at: string | null;
  last_test_status: string | null;
  last_test_message: string | null;
  updated_at: string | null;
}

export interface EmailDeliveryLogRecord {
  id: string;
  tenant_id: string | null;
  recipient_email: string;
  subject: string;
  template_key: string;
  provider: string;
  status: 'queued' | 'sent' | 'failed';
  provider_message_id: string | null;
  error_message: string | null;
  sent_at: string | null;
  created_at: string;
  tenant?: { id: string; name: string; slug: string } | null;
}

export type ContactLeadType = 'quote_request' | 'sales' | 'demo_request' | 'support' | 'general';
export type ContactLeadStatus = 'new' | 'contacted' | 'quoted' | 'converted' | 'archived';

export interface ContactLeadRecord {
  id: string;
  lead_number: string;
  inquiry_type: ContactLeadType;
  name: string;
  email: string;
  phone: string | null;
  company_name: string | null;
  employees_count: string | null;
  branches_count: number | null;
  interested_plan_id: string | null;
  subject: string;
  message: string;
  status: ContactLeadStatus;
  internal_notes: string | null;
  last_replied_at: string | null;
  created_at: string;
  interested_plan?: { id: string; code: string; name_ar: string; name_en: string; price_monthly?: string; currency?: string } | null;
  converted_tenant?: { id: string; name: string; slug: string } | null;
  converted_invoice?: { id: string; invoice_number: string; total: string; currency: string; status: string } | null;
}

export interface ContactFormConfigRecord {
  show_company_field: boolean;
  show_phone_field: boolean;
  show_branches_field: boolean;
  show_employees_field: boolean;
  show_plan_selector: boolean;
  notification_email: string;
  auto_reply_ar: string;
  auto_reply_en: string;
}

export interface SuperAdminNotificationRecord {
  id: string;
  type:
    | 'new_lead'
    | 'new_ticket'
    | 'bank_transfer_pending'
    | 'new_subscription'
    | 'payment_received'
    | 'invoice_emailed'
    | 'system';
  title_ar: string;
  title_en: string;
  body_ar: string | null;
  body_en: string | null;
  action_url: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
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

  listTenants: (params?: { search?: string; status?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.status) qs.set('status', params.status);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ tenants: TenantRecord[]; meta?: PaginationMeta }>(`/super-admin/tenants${suffix}`, {
      bypassCache: params?.bypassCache,
    });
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
  updateTenantCustomization: (
    id: string,
    body: {
      deployment_preset: DeploymentPresetKey;
      apply_preset_defaults?: boolean;
      feature_overrides: Record<string, boolean>;
      quota_overrides: Record<string, number | null>;
    }
  ) =>
    apiRequest<{
      tenant: TenantRecord;
      effective_features: Record<string, boolean>;
      effective_quotas: Record<string, number>;
      is_pos_only: boolean;
    }>(`/super-admin/tenants/${id}/customization`, {
      method: 'PUT',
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

  listTickets: (params?: { source?: string; department?: string; priority?: string; status?: string; search?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.source) qs.set('source', params.source);
    if (params?.department) qs.set('department', params.department);
    if (params?.priority) qs.set('priority', params.priority);
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ tickets: SupportTicketRecord[]; meta?: PaginationMeta }>(`/super-admin/tickets${suffix}`, {
      bypassCache: params?.bypassCache,
    });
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

  // Phase 11 — Subscriptions & Bank Transfers
  listSubscriptions: (params?: { status?: string; tenant_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.tenant_id) qs.set('tenant_id', params.tenant_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ subscriptions: PlatformSubscriptionRecord[] }>(`/super-admin/subscriptions${suffix}`);
  },
  createSubscription: (body: Record<string, unknown>) =>
    apiRequest<{ subscription: PlatformSubscriptionRecord }>('/super-admin/subscriptions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateSubscription: (id: string, body: Record<string, unknown>) =>
    apiRequest<{ subscription: PlatformSubscriptionRecord }>(`/super-admin/subscriptions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  listCheckoutSessions: (params?: { status?: string; gateway_code?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.gateway_code) qs.set('gateway_code', params.gateway_code);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ sessions: CheckoutSessionRecord[] }>(`/super-admin/checkout-sessions${suffix}`);
  },
  approveBankTransfer: (sessionId: string) =>
    apiRequest<{ session: CheckoutSessionRecord; emailed_to: string }>(
      `/super-admin/checkout-sessions/${sessionId}/approve-bank`,
      { method: 'POST' }
    ),
  rejectBankTransfer: (sessionId: string, reason: string) =>
    apiRequest<{ session: CheckoutSessionRecord }>(
      `/super-admin/checkout-sessions/${sessionId}/reject-bank`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),
  fetchBankReceiptBlobUrl: (sessionId: string) =>
    apiFetchBlobUrl(`/super-admin/checkout-sessions/${sessionId}/receipt`),

  // Phase 11 — Platform Billing Invoices
  listInvoices: (params?: { status?: string; search?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ invoices: PlatformInvoiceRecord[]; summary: PlatformInvoicesSummary; meta?: PaginationMeta }>(
      `/super-admin/invoices${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  createInvoice: (body: Record<string, unknown>) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>('/super-admin/invoices', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getInvoice: (id: string) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>(`/super-admin/invoices/${id}`),
  fetchInvoicePdfBlobUrl: (id: string) =>
    apiFetchBlobUrl(`/super-admin/invoices/${id}/pdf`),
  sendInvoiceEmail: (id: string, recipientEmail?: string) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>(`/super-admin/invoices/${id}/send-email`, {
      method: 'POST',
      body: JSON.stringify(recipientEmail ? { recipient_email: recipientEmail } : {}),
    }),
  sendInvoiceReminder: (id: string) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>(`/super-admin/invoices/${id}/send-reminder`, {
      method: 'POST',
    }),
  markInvoicePaid: (id: string, body: { payment_gateway_code?: string; payment_reference?: string }) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>(`/super-admin/invoices/${id}/mark-paid`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  approveInvoiceBank: (id: string, paymentReference?: string) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>(`/super-admin/invoices/${id}/approve-bank`, {
      method: 'POST',
      body: JSON.stringify(paymentReference ? { payment_reference: paymentReference } : {}),
    }),
  rejectInvoiceBank: (id: string, reason: string) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>(`/super-admin/invoices/${id}/reject-bank`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  fetchInvoiceReceiptBlobUrl: (id: string) =>
    apiFetchBlobUrl(`/super-admin/invoices/${id}/receipt`),
  voidInvoice: (id: string) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>(`/super-admin/invoices/${id}/void`, {
      method: 'POST',
    }),

  // Phase 17 — Hybrid Plan Change Requests & Billing Automation
  listPlanChangeRequests: (params?: { status?: string; search?: string; page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      requests: PlanChangeRequestRecord[];
      meta?: PaginationMeta;
      summary: { pending_count: number; awaiting_payment_count: number; completed_count: number };
    }>(`/super-admin/plan-change-requests${suffix}`);
  },
  approvePlanChangeRequest: (
    id: string,
    body: {
      custom_subtotal?: string | number | null;
      activate_immediately?: boolean;
      force_with_quota_conflicts?: boolean;
      admin_notes?: string;
    }
  ) =>
    apiRequest<{ request: PlanChangeRequestRecord; invoice: PlatformInvoiceRecord; payment_url: string }>(
      `/super-admin/plan-change-requests/${id}/approve`,
      { method: 'POST', body: JSON.stringify(body) }
    ),
  rejectPlanChangeRequest: (id: string, body: { reason: string; admin_notes?: string }) =>
    apiRequest<{ request: PlanChangeRequestRecord }>(
      `/super-admin/plan-change-requests/${id}/reject`,
      { method: 'POST', body: JSON.stringify(body) }
    ),
  getBillingAutomationSettings: () =>
    apiRequest<{ config: BillingAutomationConfigRecord }>('/super-admin/billing/automation-settings'),
  updateBillingAutomationSettings: (body: Partial<BillingAutomationConfigRecord>) =>
    apiRequest<{ config: BillingAutomationConfigRecord }>('/super-admin/billing/automation-settings', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  runBillingReminders: () =>
    apiRequest<BillingAutomationRunSummary>('/super-admin/billing/run-reminders', {
      method: 'POST',
    }),

  // Phase 11 — Payment Gateways & Mail (Resend)
  listPaymentGateways: () =>
    apiRequest<{ gateways: PaymentGatewayRecord[] }>('/super-admin/payment-gateways'),
  updatePaymentGateway: (code: string, body: Record<string, unknown>) =>
    apiRequest<{ gateway: PaymentGatewayRecord }>(`/super-admin/payment-gateways/${code}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  getMailConfig: () =>
    apiRequest<{ config: PlatformMailConfigRecord }>('/super-admin/integrations/mail'),
  updateMailConfig: (body: Record<string, unknown>) =>
    apiRequest<{ config: PlatformMailConfigRecord }>('/super-admin/integrations/mail', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  sendTestEmail: (toEmail: string) =>
    apiRequest<{ config: PlatformMailConfigRecord; log: EmailDeliveryLogRecord }>(
      '/super-admin/integrations/mail/test',
      { method: 'POST', body: JSON.stringify({ to_email: toEmail }) }
    ),
  listMailLogs: (params?: { status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ logs: EmailDeliveryLogRecord[] }>(`/super-admin/integrations/mail/logs${suffix}`);
  },

  // Phase 11 — Leads & Contact Form Config
  listLeads: (params?: { inquiry_type?: string; status?: string; search?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.inquiry_type) qs.set('inquiry_type', params.inquiry_type);
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ leads: ContactLeadRecord[]; meta?: PaginationMeta }>(`/super-admin/leads${suffix}`, {
      bypassCache: params?.bypassCache,
    });
  },
  updateLead: (id: string, body: Record<string, unknown>) =>
    apiRequest<{ lead: ContactLeadRecord }>(`/super-admin/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  replyLead: (id: string, body: { subject: string; body: string; status?: string }) =>
    apiRequest<{ lead: ContactLeadRecord }>(`/super-admin/leads/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  convertLeadToInvoice: (id: string, body: Record<string, unknown>) =>
    apiRequest<{
      lead: ContactLeadRecord;
      tenant: TenantRecord;
      subscription: PlatformSubscriptionRecord;
      invoice: PlatformInvoiceRecord;
    }>(`/super-admin/leads/${id}/convert-to-invoice`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getContactFormConfig: () =>
    apiRequest<{ config: ContactFormConfigRecord }>('/super-admin/contact-form-config'),
  updateContactFormConfig: (body: ContactFormConfigRecord) =>
    apiRequest<{ config: ContactFormConfigRecord }>('/super-admin/contact-form-config', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  // Phase 11 — Super Admin Notifications
  listNotifications: () =>
    apiRequest<{ notifications: SuperAdminNotificationRecord[]; unread_count: number }>(
      '/super-admin/notifications'
    ),
  markNotificationRead: (id: string) =>
    apiRequest<{ notification: SuperAdminNotificationRecord }>(
      `/super-admin/notifications/${id}/read`,
      { method: 'POST' }
    ),
  markAllNotificationsRead: () =>
    apiRequest<{ marked_count: number }>('/super-admin/notifications/read-all', {
      method: 'POST',
    }),

  // Phase 13 — Super Admin Profile, Avatar & Active Sessions
  getProfile: () => apiRequest<{ profile: SuperAdminProfile }>('/super-admin/profile'),
  updateProfile: (body: {
    name?: string;
    phone?: string | null;
    job_title?: string | null;
    locale?: 'ar' | 'en';
    theme_preference?: 'light' | 'dark' | 'system';
  }) =>
    apiRequest<{ profile: SuperAdminProfile }>('/super-admin/profile', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  uploadAvatar: async (file: File): Promise<{ avatar_url: string | null; profile: SuperAdminProfile }> => {
    const token = getSuperAdminToken();
    const form = new FormData();
    form.append('avatar', file);
    const headers = new Headers();
    headers.set('Accept', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const response = await fetch(`${getApiBaseUrl()}/super-admin/profile/avatar`, {
      method: 'POST',
      headers,
      body: form,
    });
    const payload = (await response.json().catch(() => null)) as ApiEnvelope<{
      avatar_url: string | null;
      profile: SuperAdminProfile;
    }> | null;
    if (!response.ok || !payload?.success) {
      throw new ApiError(
        payload?.message || `Upload failed (${response.status})`,
        response.status,
        payload?.errors ?? null
      );
    }
    return payload.data;
  },
  updatePassword: (body: {
    current_password: string;
    password: string;
    password_confirmation: string;
    revoke_other_sessions?: boolean;
  }) =>
    apiRequest<{ revoked_sessions_count: number }>('/super-admin/profile/password', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  listSessions: () => apiRequest<{ sessions: ActiveSessionRecord[] }>('/super-admin/profile/sessions'),
  revokeSession: (tokenId: string) =>
    apiRequest<null>(`/super-admin/profile/sessions/${tokenId}`, { method: 'DELETE' }),
  revokeOtherSessions: () =>
    apiRequest<{ revoked_count: number }>('/super-admin/profile/sessions/revoke-others', {
      method: 'POST',
    }),
};
