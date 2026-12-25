import type { GccCurrency } from '@accounting/shared';
import { getActiveTenantSlug, getTenantToken } from './tenant';

const GCC_CURRENCY_SET = new Set<GccCurrency>(['SAR', 'AED', 'KWD', 'BHD', 'QAR', 'OMR', 'USD']);

export function asGccCurrency(value?: string | null): GccCurrency {
  const upper = (value ?? 'SAR').toUpperCase() as GccCurrency;
  return GCC_CURRENCY_SET.has(upper) ? upper : 'SAR';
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

export interface TenantBranding {
  primary_color?: string | null;
  accent_color?: string | null;
  radius?: string | null;
  logo_file_id?: string | null;
  logo_url?: string | null;
}

export interface TenantSettingsData {
  name_ar?: string | null;
  name_en?: string | null;
  vat_number?: string | null;
  cr_number?: string | null;
  national_address?: {
    building_no?: string;
    street?: string;
    district?: string;
    city?: string;
    postal_code?: string;
    short_address?: string;
  } | null;
  hijri_enabled?: boolean;
  vat_rate?: string | number | null;
}

export interface TenantQuotaSummary {
  limits: {
    max_users: number;
    max_branches: number;
    max_registers: number;
    max_storage_mb: number;
  };
  usage: {
    users: number;
    branches: number;
    storage_bytes: number;
    storage_mb: string;
  };
}

export interface TenantRoleRef {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
}

export interface TenantBranch {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  phone?: string | null;
  email?: string | null;
  address_ar?: string | null;
  address_en?: string | null;
  city?: string | null;
  is_main: boolean;
  is_active: boolean;
  created_at?: string;
}

export interface TenantBootstrap {
  tenant: {
    id: string;
    name: string;
    slug: string;
    status: 'trial' | 'active' | 'grace' | 'readonly' | 'suspended';
    locale: 'ar' | 'en';
    currency: string;
    timezone: string;
    trial_ends_at?: string | null;
    settings: TenantSettingsData;
    features: Record<string, boolean>;
    branding: TenantBranding;
    plan?: {
      id: string;
      code: string;
      name_ar: string;
      name_en: string;
    } | null;
  };
  quotas: TenantQuotaSummary;
  user: {
    id: string;
    name: string;
    email: string;
    phone?: string | null;
    job_title?: string | null;
    locale: 'ar' | 'en';
    default_branch_id?: string | null;
    default_branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
    roles: TenantRoleRef[];
    permissions: string[];
  };
  unread_notifications_count: number;
}

export interface TenantRoleDto extends TenantRoleRef {
  permissions: string[];
  is_system: boolean;
  users_count?: number;
}

export interface PermissionGroupDto {
  group: string;
  label_ar: string;
  label_en: string;
  permissions: Array<{
    code: string;
    label_ar: string;
    label_en: string;
  }>;
}

export interface TenantUserDto {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  job_title?: string | null;
  locale: 'ar' | 'en';
  is_active: boolean;
  default_branch_id?: string | null;
  default_branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
  roles: TenantRoleRef[];
  created_at?: string;
}

export interface TenantFileDto {
  id: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  category?: string;
  signed_url: string;
}

export interface ChatMemberDto {
  user_id: string;
  role: 'admin' | 'member';
  name?: string | null;
  email?: string | null;
  job_title?: string | null;
}

export interface ChatChannelDto {
  id: string;
  type: 'direct' | 'group';
  name?: string | null;
  description?: string | null;
  last_message_at?: string | null;
  unread_count: number;
  members: ChatMemberDto[];
}

export interface ChatMentionDto {
  type: string;
  ref: string;
}

export interface ChatReactionSummaryDto {
  emoji: string;
  count: number;
  user_ids: string[];
}

export interface ChatMessageDto {
  id: string;
  channel_id: string;
  sender_id: string;
  sender: {
    id: string;
    name: string;
    email: string;
    job_title?: string | null;
  } | null;
  reply_to_message_id?: string | null;
  reply_to?: {
    id: string;
    body?: string | null;
    sender_name?: string | null;
  } | null;
  body?: string | null;
  mentions: ChatMentionDto[];
  attachment?: TenantFileDto | null;
  reactions: ChatReactionSummaryDto[];
  created_at?: string | null;
}

export interface ChatterEntryDto {
  id: string;
  entity_type: string;
  entity_id: string;
  entry_type: 'note' | 'activity' | 'system_log';
  body: string;
  author?: {
    id: string;
    name: string;
    email: string;
    job_title?: string | null;
  } | null;
  attachment?: TenantFileDto | null;
  meta: Record<string, unknown>;
  created_at?: string | null;
}

export interface TenantNotificationDto {
  id: string;
  type: string;
  title_ar: string;
  title_en: string;
  body_ar?: string | null;
  body_en?: string | null;
  action_url?: string | null;
  data?: Record<string, unknown>;
  read_at?: string | null;
  created_at?: string | null;
}

export interface TenantTicketMessageDto {
  id: string;
  sender_type: 'visitor' | 'tenant_user' | 'super_admin';
  sender_name: string;
  body: string;
  created_at?: string;
}

export interface TenantTicketDto {
  id: string;
  ticket_number: string;
  source: 'website' | 'tenant';
  department: 'sales' | 'technical' | 'billing' | 'accounting_support' | 'general';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'waiting_customer' | 'resolved' | 'closed';
  subject: string;
  last_reply_at?: string | null;
  created_at?: string | null;
  messages?: TenantTicketMessageDto[];
}

// Phase 5 — Accounting Core DTOs
export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
export type CoaTemplate = 'services_startup' | 'retail_pos' | 'fnb_restaurant';

export interface AccountDto {
  id: string;
  parent_id?: string | null;
  code: string;
  name_ar: string;
  name_en: string;
  type: AccountType;
  sub_type: string;
  normal_balance: 'debit' | 'credit';
  is_group: boolean;
  is_system: boolean;
  is_active: boolean;
  currency: string;
  description_ar?: string | null;
  description_en?: string | null;
  balance?: string;
}

export interface AccountLedgerDto {
  account: {
    id: string;
    code: string;
    name_ar: string;
    name_en: string;
    type: AccountType;
    normal_balance: 'debit' | 'credit';
    currency: string;
  };
  from_date?: string | null;
  to_date?: string | null;
  opening_balance: string;
  closing_balance: string;
  total_debit: string;
  total_credit: string;
  movements: Array<{
    id: string;
    journal_entry_id: string;
    entry_number: string;
    entry_date: string;
    source_type: string;
    status: string;
    reference?: string | null;
    description?: string | null;
    debit: string;
    credit: string;
    running_balance: string;
  }>;
}

export interface AccountingPeriodDto {
  id: string;
  fiscal_year_id: string;
  period_number: number;
  name_ar: string;
  name_en: string;
  start_date: string;
  end_date: string;
  status: 'open' | 'locked';
  locked_at?: string | null;
  locked_by?: { id: string; name: string } | null;
  journal_entries_count?: number;
}

export interface FiscalYearDto {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  status: 'open' | 'closed';
  periods: AccountingPeriodDto[];
}

export interface TaxRateDto {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  rate: string;
  category: 'standard' | 'zero_rated' | 'exempt' | 'out_of_scope';
  zatca_code: 'S' | 'Z' | 'E' | 'O';
  scope: 'sales' | 'purchases' | 'both';
  output_account_id?: string | null;
  input_account_id?: string | null;
  output_account?: { id: string; code: string; name_ar: string; name_en: string } | null;
  input_account?: { id: string; code: string; name_ar: string; name_en: string } | null;
  is_default: boolean;
  is_active: boolean;
}

export interface TreasuryAccountDto {
  id: string;
  branch_id?: string | null;
  account_id: string;
  type: 'cash' | 'bank' | 'mada_wallet';
  name_ar: string;
  name_en: string;
  bank_name?: string | null;
  iban?: string | null;
  account_number?: string | null;
  currency: string;
  opening_balance: string;
  is_default: boolean;
  is_active: boolean;
  balance?: string;
  account?: { id: string; code: string; name_ar: string; name_en: string } | null;
  branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
}

export interface CompanyPartnerDto {
  id: string;
  name_ar: string;
  name_en: string;
  national_id?: string | null;
  ownership_percentage: string;
  current_account_id: string;
  is_active: boolean;
  net_balance: string;
  balance_position: 'owed_to_partner' | 'owed_by_partner' | 'settled';
  current_account?: { id: string; code: string; name_ar: string; name_en: string } | null;
}

export interface JournalEntryLineDto {
  id: string;
  line_number: number;
  account_id: string;
  branch_id?: string | null;
  description?: string | null;
  debit: string;
  credit: string;
  base_debit: string;
  base_credit: string;
  account?: { id: string; code: string; name_ar: string; name_en: string; type: AccountType } | null;
}

export interface JournalEntryDto {
  id: string;
  branch_id?: string | null;
  entry_number: string;
  entry_date: string;
  period_id: string;
  source_type: string;
  source_id?: string | null;
  status: 'draft' | 'posted' | 'reversed';
  description: string;
  reference?: string | null;
  currency: string;
  exchange_rate: string;
  total_debit: string;
  total_credit: string;
  reversed_entry_id?: string | null;
  reversal_entry_id?: string | null;
  posted_at?: string | null;
  lines_count?: number;
  chatter_count?: number;
  lines?: JournalEntryLineDto[];
  period?: { id: string; name_ar: string; name_en: string; status: 'open' | 'locked' } | null;
  created_by?: { id: string; name: string } | null;
  posted_by?: { id: string; name: string } | null;
  reversed_entry?: { id: string; entry_number: string; entry_date: string } | null;
  reversal_entry?: { id: string; entry_number: string; entry_date: string } | null;
}

export interface TrialBalanceDto {
  from_date?: string | null;
  to_date?: string | null;
  is_balanced: boolean;
  totals: {
    total_debit: string;
    total_credit: string;
    debit_balance: string;
    credit_balance: string;
  };
  rows: Array<{
    account_id: string;
    code: string;
    name_ar: string;
    name_en: string;
    type: AccountType;
    total_debit: string;
    total_credit: string;
    debit_balance: string;
    credit_balance: string;
  }>;
}

export interface AccountingOverviewDto {
  currency: string;
  total_liquidity: string;
  month_revenue: string;
  month_expense: string;
  burn_rate: string;
  runway_months: string | null;
  partners_net_balance: string;
  ledger_balanced: boolean;
  ledger_total_debit: string;
  ledger_total_credit: string;
  periods: { open: number; locked: number };
  treasuries: Array<{
    id: string;
    account_id: string;
    account_code?: string | null;
    type: 'cash' | 'bank' | 'mada_wallet';
    name_ar: string;
    name_en: string;
    bank_name?: string | null;
    currency: string;
    is_default: boolean;
    balance: string;
  }>;
  partners: Array<{
    id: string;
    name_ar: string;
    name_en: string;
    ownership_percentage: string;
    current_account_id: string;
    account_code?: string | null;
    net_balance: string;
  }>;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  tenantSlug?: string;
  token?: string | null;
}

async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const slug = options.tenantSlug ?? getActiveTenantSlug();
  const token = options.token !== undefined ? options.token : getTenantToken();

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Tenant-Slug': slug,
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
    method: options.method ?? 'GET',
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

export const tenantApi = {
  // Auth
  login: (payload: { email: string; password: string; tenantSlug: string }) =>
    apiRequest<{ token: string; user: { id: string; name: string; email: string } }>('/api/v1/tenant/auth/login', {
      method: 'POST',
      body: { email: payload.email, password: payload.password, device_name: 'tenant-portal-web' },
      tenantSlug: payload.tenantSlug,
      token: null,
    }),

  logout: () => apiRequest<null>('/api/v1/tenant/auth/logout', { method: 'POST' }),

  forgotPassword: (payload: { email: string; tenantSlug: string }) =>
    apiRequest<null>('/api/v1/tenant/auth/forgot-password', {
      method: 'POST',
      body: { email: payload.email },
      tenantSlug: payload.tenantSlug,
      token: null,
    }),

  resetPassword: (payload: {
    email: string;
    token: string;
    password: string;
    password_confirmation: string;
    tenantSlug: string;
  }) =>
    apiRequest<null>('/api/v1/tenant/auth/reset-password', {
      method: 'POST',
      body: {
        email: payload.email,
        token: payload.token,
        password: payload.password,
        password_confirmation: payload.password_confirmation,
      },
      tenantSlug: payload.tenantSlug,
      token: null,
    }),

  // Bootstrap & Settings
  getBootstrap: () => apiRequest<TenantBootstrap>('/api/v1/tenant/bootstrap'),

  getSettings: () =>
    apiRequest<{ tenant: TenantBootstrap['tenant'] }>('/api/v1/tenant/settings'),

  updateSettings: (payload: {
    name?: string;
    locale?: 'ar' | 'en';
    currency?: string;
    timezone?: string;
    settings?: TenantSettingsData;
    branding?: Omit<TenantBranding, 'logo_url'>;
  }) =>
    apiRequest<{ tenant: TenantBootstrap['tenant'] }>('/api/v1/tenant/settings', {
      method: 'PUT',
      body: payload,
    }),

  // Branches
  listBranches: () => apiRequest<{ branches: TenantBranch[] }>('/api/v1/tenant/branches'),
  createBranch: (payload: Partial<TenantBranch>) =>
    apiRequest<{ branch: TenantBranch }>('/api/v1/tenant/branches', { method: 'POST', body: payload }),
  updateBranch: (id: string, payload: Partial<TenantBranch>) =>
    apiRequest<{ branch: TenantBranch }>(`/api/v1/tenant/branches/${id}`, { method: 'PUT', body: payload }),
  deleteBranch: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/branches/${id}`, { method: 'DELETE' }),

  // Roles & Permissions
  listPermissions: () =>
    apiRequest<{ groups: PermissionGroupDto[]; codes: string[] }>('/api/v1/tenant/permissions'),
  listRoles: () => apiRequest<{ roles: TenantRoleDto[] }>('/api/v1/tenant/roles'),
  createRole: (payload: { code: string; name_ar: string; name_en: string; permissions: string[] }) =>
    apiRequest<{ role: TenantRoleDto }>('/api/v1/tenant/roles', { method: 'POST', body: payload }),
  updateRole: (id: string, payload: { name_ar?: string; name_en?: string; permissions?: string[] }) =>
    apiRequest<{ role: TenantRoleDto }>(`/api/v1/tenant/roles/${id}`, { method: 'PUT', body: payload }),
  deleteRole: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/roles/${id}`, { method: 'DELETE' }),

  // Team Users
  listUsers: () =>
    apiRequest<{ users: TenantUserDto[]; quotas: TenantQuotaSummary }>('/api/v1/tenant/users'),
  createUser: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    job_title?: string;
    default_branch_id?: string | null;
    role_ids: string[];
  }) => apiRequest<{ user: TenantUserDto }>('/api/v1/tenant/users', { method: 'POST', body: payload }),
  updateUser: (
    id: string,
    payload: {
      name?: string;
      phone?: string;
      job_title?: string;
      is_active?: boolean;
      default_branch_id?: string | null;
      role_ids?: string[];
    }
  ) => apiRequest<{ user: TenantUserDto }>(`/api/v1/tenant/users/${id}`, { method: 'PUT', body: payload }),
  deleteUser: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/users/${id}`, { method: 'DELETE' }),

  // Private Tenant Files
  uploadFile: (file: File, category: 'logo' | 'avatar' | 'chat' | 'chatter' | 'document' = 'document') => {
    const form = new FormData();
    form.append('file', file);
    form.append('category', category);
    return apiRequest<{ file: TenantFileDto }>('/api/v1/tenant/files', {
      method: 'POST',
      body: form,
    });
  },

  // Internal Real-Time Chat
  listChatChannels: () =>
    apiRequest<{
      channels: ChatChannelDto[];
      colleagues: Array<{ id: string; name: string; email: string; job_title?: string | null }>;
    }>('/api/v1/tenant/chat/channels'),

  createChatChannel: (payload: {
    type: 'direct' | 'group';
    name?: string;
    description?: string;
    member_ids: string[];
  }) => apiRequest<{ channel: ChatChannelDto }>('/api/v1/tenant/chat/channels', { method: 'POST', body: payload }),

  listChatMessages: (channelId: string) =>
    apiRequest<{
      messages: ChatMessageDto[];
      pagination: { current_page: number; last_page: number; total: number };
    }>(`/api/v1/tenant/chat/channels/${channelId}/messages`),

  sendChatMessage: (
    channelId: string,
    payload: { body?: string; reply_to_message_id?: string | null; attachment_file_id?: string | null }
  ) =>
    apiRequest<{ message: ChatMessageDto }>(`/api/v1/tenant/chat/channels/${channelId}/messages`, {
      method: 'POST',
      body: payload,
    }),

  markChatChannelRead: (channelId: string) =>
    apiRequest<{ last_read_at: string | null }>(`/api/v1/tenant/chat/channels/${channelId}/read`, {
      method: 'POST',
    }),

  toggleChatReaction: (messageId: string, emoji: string) =>
    apiRequest<{ action: 'added' | 'removed'; reactions: ChatReactionSummaryDto[] }>(
      `/api/v1/tenant/chat/messages/${messageId}/reactions`,
      { method: 'POST', body: { emoji } }
    ),

  // Odoo DocumentChatter
  listChatter: (entityType: string, entityId: string) =>
    apiRequest<{ entries: ChatterEntryDto[] }>(`/api/v1/tenant/chatter/${entityType}/${entityId}`),

  addChatterEntry: (
    entityType: string,
    entityId: string,
    payload: { body: string; entry_type?: 'note' | 'activity'; attachment_file_id?: string | null }
  ) =>
    apiRequest<{ entry: ChatterEntryDto }>(`/api/v1/tenant/chatter/${entityType}/${entityId}`, {
      method: 'POST',
      body: payload,
    }),

  // Notifications
  listNotifications: () =>
    apiRequest<{ notifications: TenantNotificationDto[]; unread_count: number }>('/api/v1/tenant/notifications'),

  markNotificationRead: (id: string) =>
    apiRequest<{ notification: TenantNotificationDto }>(`/api/v1/tenant/notifications/${id}/read`, {
      method: 'POST',
    }),

  markAllNotificationsRead: () =>
    apiRequest<null>('/api/v1/tenant/notifications/read-all', { method: 'POST' }),

  // Support Tickets
  listTickets: () => apiRequest<{ tickets: TenantTicketDto[] }>('/api/v1/tenant/tickets'),
  getTicket: (id: string) => apiRequest<{ ticket: TenantTicketDto }>(`/api/v1/tenant/tickets/${id}`),
  createTicket: (payload: {
    department: TenantTicketDto['department'];
    priority: TenantTicketDto['priority'];
    subject: string;
    message: string;
  }) => apiRequest<{ ticket: TenantTicketDto }>('/api/v1/tenant/tickets', { method: 'POST', body: payload }),
  replyTicket: (id: string, body: string) =>
    apiRequest<{ ticket: TenantTicketDto }>(`/api/v1/tenant/tickets/${id}/replies`, {
      method: 'POST',
      body: { body },
    }),

  // Accounting Core (Phase 5)
  getAccountingOverview: () =>
    apiRequest<AccountingOverviewDto>('/api/v1/tenant/accounting/overview'),

  getTrialBalance: (params?: { from_date?: string; to_date?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from_date) qs.set('from_date', params.from_date);
    if (params?.to_date) qs.set('to_date', params.to_date);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<TrialBalanceDto>(`/api/v1/tenant/accounting/trial-balance${suffix}`);
  },

  listAccounts: (params?: { type?: AccountType; postable_only?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.type) qs.set('type', params.type);
    if (params?.postable_only) qs.set('postable_only', '1');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ accounts: AccountDto[]; templates: CoaTemplate[] }>(
      `/api/v1/tenant/accounting/accounts${suffix}`
    );
  },

  createAccount: (payload: {
    parent_id?: string | null;
    code: string;
    name_ar: string;
    name_en: string;
    type: AccountType;
    sub_type?: string;
    is_group?: boolean;
    description_ar?: string;
    description_en?: string;
  }) =>
    apiRequest<{ account: AccountDto }>('/api/v1/tenant/accounting/accounts', {
      method: 'POST',
      body: payload,
    }),

  updateAccount: (id: string, payload: Partial<AccountDto>) =>
    apiRequest<{ account: AccountDto }>(`/api/v1/tenant/accounting/accounts/${id}`, {
      method: 'PUT',
      body: payload,
    }),

  deleteAccount: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/accounting/accounts/${id}`, { method: 'DELETE' }),

  applyCoaTemplate: (template: CoaTemplate) =>
    apiRequest<{ template: CoaTemplate; created: number; total: number }>(
      '/api/v1/tenant/accounting/accounts/apply-template',
      { method: 'POST', body: { template } }
    ),

  getAccountLedger: (accountId: string, params?: { from_date?: string; to_date?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from_date) qs.set('from_date', params.from_date);
    if (params?.to_date) qs.set('to_date', params.to_date);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<AccountLedgerDto>(
      `/api/v1/tenant/accounting/accounts/${accountId}/ledger${suffix}`
    );
  },

  listJournals: (params?: { status?: string; source_type?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.source_type) qs.set('source_type', params.source_type);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ journals: JournalEntryDto[] }>(
      `/api/v1/tenant/accounting/journals${suffix}`
    );
  },

  getJournal: (id: string) =>
    apiRequest<{ journal: JournalEntryDto }>(`/api/v1/tenant/accounting/journals/${id}`),

  createJournal: (payload: {
    entry_date: string;
    description: string;
    reference?: string;
    post_immediately?: boolean;
    idempotency_key?: string;
    lines: Array<{
      account_id: string;
      description?: string;
      debit: string;
      credit: string;
    }>;
  }) =>
    apiRequest<{ journal: JournalEntryDto }>('/api/v1/tenant/accounting/journals', {
      method: 'POST',
      body: payload,
    }),

  postJournal: (id: string) =>
    apiRequest<{ journal: JournalEntryDto }>(`/api/v1/tenant/accounting/journals/${id}/post`, {
      method: 'POST',
    }),

  reverseJournal: (id: string, payload: { reversal_date: string; reason: string }) =>
    apiRequest<{ reversal_journal: JournalEntryDto; original_journal: JournalEntryDto }>(
      `/api/v1/tenant/accounting/journals/${id}/reverse`,
      { method: 'POST', body: payload }
    ),

  deleteJournal: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/accounting/journals/${id}`, { method: 'DELETE' }),

  listTreasuries: () =>
    apiRequest<{ treasuries: TreasuryAccountDto[] }>('/api/v1/tenant/accounting/treasury'),

  createTreasury: (payload: {
    type: 'cash' | 'bank' | 'mada_wallet';
    name_ar: string;
    name_en: string;
    bank_name?: string;
    iban?: string;
    account_number?: string;
    opening_balance?: string;
    opening_date?: string;
    is_default?: boolean;
  }) =>
    apiRequest<{ treasury: TreasuryAccountDto; opening_journal: JournalEntryDto | null }>(
      '/api/v1/tenant/accounting/treasury',
      { method: 'POST', body: payload }
    ),

  transferTreasury: (payload: {
    from_treasury_id: string;
    to_treasury_id: string;
    amount: string;
    entry_date: string;
    description?: string;
  }) =>
    apiRequest<{ journal: JournalEntryDto }>('/api/v1/tenant/accounting/treasury/transfer', {
      method: 'POST',
      body: payload,
    }),

  listPartners: () =>
    apiRequest<{ partners: CompanyPartnerDto[] }>('/api/v1/tenant/accounting/partners'),

  createPartner: (payload: {
    name_ar: string;
    name_en: string;
    national_id?: string;
    ownership_percentage?: string;
  }) =>
    apiRequest<{ partner: CompanyPartnerDto }>('/api/v1/tenant/accounting/partners', {
      method: 'POST',
      body: payload,
    }),

  recordPartnerMovement: (
    partnerId: string,
    payload: {
      direction: 'contribution' | 'withdrawal';
      treasury_account_id: string;
      amount: string;
      entry_date: string;
      description?: string;
    }
  ) =>
    apiRequest<{ journal: JournalEntryDto; net_balance: string }>(
      `/api/v1/tenant/accounting/partners/${partnerId}/movements`,
      { method: 'POST', body: payload }
    ),

  listTaxRates: () =>
    apiRequest<{ tax_rates: TaxRateDto[] }>('/api/v1/tenant/accounting/tax-rates'),

  createTaxRate: (payload: {
    code: string;
    name_ar: string;
    name_en: string;
    rate: string;
    category: TaxRateDto['category'];
    zatca_code: TaxRateDto['zatca_code'];
    scope: TaxRateDto['scope'];
    output_account_id?: string | null;
    input_account_id?: string | null;
    is_default?: boolean;
  }) =>
    apiRequest<{ tax_rate: TaxRateDto }>('/api/v1/tenant/accounting/tax-rates', {
      method: 'POST',
      body: payload,
    }),

  updateTaxRate: (id: string, payload: Partial<TaxRateDto>) =>
    apiRequest<{ tax_rate: TaxRateDto }>(`/api/v1/tenant/accounting/tax-rates/${id}`, {
      method: 'PUT',
      body: payload,
    }),

  listAccountingPeriods: () =>
    apiRequest<{ fiscal_years: FiscalYearDto[] }>('/api/v1/tenant/accounting/periods'),

  lockAccountingPeriod: (periodId: string) =>
    apiRequest<{ period: AccountingPeriodDto }>(
      `/api/v1/tenant/accounting/periods/${periodId}/lock`,
      { method: 'POST' }
    ),

  unlockAccountingPeriod: (periodId: string) =>
    apiRequest<{ period: AccountingPeriodDto }>(
      `/api/v1/tenant/accounting/periods/${periodId}/unlock`,
      { method: 'POST' }
    ),
};
