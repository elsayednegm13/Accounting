import { asGccCurrency } from '@accounting/shared';
import { getActivePosTenantSlug, getPosToken } from './tenant';

export { asGccCurrency };

export const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://127.0.0.1:8000'
).replace(/\/+$/, '');

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  errors?: Record<string, string[]>;
}

export class PosApiError extends Error {
  public readonly status: number;
  public readonly errors?: Record<string, string[]>;

  constructor(message: string, status: number, errors?: Record<string, string[]>) {
    super(message);
    this.name = 'PosApiError';
    this.status = status;
    this.errors = errors;
  }
}

export interface PosBootstrapUser {
  tenant: {
    id: string;
    name: string;
    slug: string;
    status: string;
    locale: 'ar' | 'en';
    currency: string;
    settings: {
      name_ar?: string | null;
      name_en?: string | null;
      vat_number?: string | null;
      cr_number?: string | null;
    };
    features: Record<string, boolean>;
    effective_features?: Record<string, boolean>;
    deployment_preset?: string;
    is_pos_only?: boolean;
    branding: {
      primary_color?: string | null;
      accent_color?: string | null;
      radius?: string | null;
    };
  };
  user: {
    id: string;
    name: string;
    email: string;
    branch_access_mode?: 'all' | 'assigned';
    allowed_branches?: Array<{ id: string; code: string; name_ar: string; name_en: string; is_main?: boolean }>;
    default_branch_id?: string | null;
    permissions: string[];
  };
}

export interface PosRegisterDto {
  id: string;
  branch_id: string;
  code: string;
  name_ar: string;
  name_en: string;
  mode: 'retail' | 'fnb' | 'hybrid';
  thermal_width_mm: 58 | 80;
  receipt_header_ar?: string | null;
  receipt_header_en?: string | null;
  receipt_footer_ar?: string | null;
  receipt_footer_en?: string | null;
  max_cashier_discount_percent: string;
  is_active: boolean;
  branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
}

export interface PosSessionDto {
  id: string;
  branch_id: string;
  register_id: string;
  session_number: string;
  status: 'open' | 'closed';
  opened_at: string;
  closed_at?: string | null;
  opening_cash: string;
  cash_in_total?: string;
  cash_out_total?: string;
  expected_cash: string;
  counted_cash?: string | null;
  cash_difference: string;
  gross_sales: string;
  total_refunds: string;
  net_sales: string;
  total_tax: string;
  cash_sales_total: string;
  mada_sales_total: string;
  card_sales_total: string;
  orders_count: number;
  refunds_count: number;
  closing_journal_entry_id?: string | null;
}

export interface PosCounterAccountDto {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  type: string;
  sub_type: string;
}

export interface PosCashMovementDto {
  id: string;
  session_id: string;
  branch_id: string;
  register_id: string;
  movement_type: 'cash_in' | 'cash_out';
  amount: string;
  reason: string;
  counter_account_id: string;
  journal_entry_id?: string | null;
  created_by: string;
  approved_by?: string | null;
  created_at: string;
  counter_account?: { id: string; code: string; name_ar: string; name_en: string } | null;
  creator?: { id: string; name: string } | null;
  approver?: { id: string; name: string } | null;
}

export interface PosXReportDto {
  session_id: string;
  session_number: string;
  status: 'open' | 'closed';
  opening_cash: string;
  cash_in_total?: string;
  cash_out_total?: string;
  cash_movements?: PosCashMovementDto[];
  expected_cash: string;
  gross_sales: string;
  total_refunds: string;
  net_sales: string;
  total_tax: string;
  cash_sales_total: string;
  mada_sales_total: string;
  card_sales_total: string;
  orders_count: number;
  refunds_count: number;
  held_orders_count: number;
}

export interface PosCategoryDto {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  sort_order: number;
}

export interface PosModifierOptionDto {
  id: string;
  modifier_group_id: string;
  name_ar: string;
  name_en: string;
  price_delta: string;
  is_default: boolean;
}

export interface PosModifierGroupDto {
  id: string;
  name_ar: string;
  name_en: string;
  selection_type: 'single' | 'multiple';
  is_required: boolean;
  modifiers?: PosModifierOptionDto[];
}

export interface PosTaxRateDto {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  rate: string;
  is_default: boolean;
}

export interface PosItemBatchSnapshotDto {
  id: string;
  batch_number: string;
  expiry_date?: string | null;
  quantity_remaining: string;
}

export interface PosItemDto {
  id: string;
  category_id?: string | null;
  type: 'service' | 'product';
  sku: string;
  barcode?: string | null;
  name_ar: string;
  name_en: string;
  sale_price: string;
  cost_price: string;
  tax_rate_id?: string | null;
  tax_inclusive: boolean;
  track_inventory: boolean;
  track_batch_expiry?: boolean;
  current_stock: string;
  branch_stock_qty?: string | null;
  nearest_expiry_date?: string | null;
  active_batches?: PosItemBatchSnapshotDto[];
  kitchen_station?: string | null;
  tax_rate?: PosTaxRateDto | null;
  modifier_groups?: PosModifierGroupDto[];
}

export interface PosContactDto {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  phone?: string | null;
  vat_number?: string | null;
  is_walk_in: boolean;
}

export interface PosDiningAreaDto {
  id: string;
  branch_id: string;
  name_ar: string;
  name_en: string;
  sort_order: number;
}

export interface PosTableDto {
  id: string;
  branch_id: string;
  dining_area_id: string;
  code: string;
  name_ar: string;
  name_en: string;
  capacity: number;
  status: 'available' | 'occupied' | 'reserved' | 'cleaning';
  current_order_id?: string | null;
}

export interface PosOrderPaymentPayload {
  method: 'cash' | 'mada' | 'card';
  amount: string;
  tendered_amount?: string;
  reference?: string;
}

export interface PosOrderLinePayload {
  item_id?: string | null;
  item_name: string;
  barcode?: string | null;
  quantity: string;
  unit_price: string;
  modifier_ids?: string[];
  modifiers?: Array<{ id: string; name_ar: string; name_en: string; price_delta: string }>;
  discount_type?: 'none' | 'percent' | 'fixed';
  discount_value?: string;
  tax_rate_id?: string | null;
  tax_rate: string;
  tax_inclusive?: boolean;
  kitchen_station?: string | null;
  notes?: string;
}

export interface PosOrderDto {
  id: string;
  order_number: string;
  order_kind: 'sale' | 'refund';
  service_type: 'counter' | 'dine_in' | 'takeaway' | 'delivery';
  status: 'held' | 'completed' | 'refunded' | 'voided';
  currency: string;
  subtotal: string;
  discount_total: string;
  taxable_amount: string;
  tax_total: string;
  total: string;
  paid_total: string;
  change_amount: string;
  zatca_uuid?: string | null;
  zatca_icv?: number | null;
  zatca_qr_tlv?: string | null;
  client_uuid?: string | null;
  idempotency_key?: string | null;
  is_offline_synced?: boolean;
  offline_stock_warning?: string | null;
  created_at?: string;
  contact?: PosContactDto | null;
  table?: PosTableDto | null;
  lines?: Array<{
    id: string;
    item_id?: string | null;
    item_name: string;
    quantity: string;
    unit_price: string;
    modifiers_json?: Array<{ name_ar: string; name_en: string; price_delta: string }>;
    modifiers_total: string;
    tax_amount: string;
    total: string;
  }>;
  payments?: Array<{
    id: string;
    method: 'cash' | 'mada' | 'card';
    amount: string;
    tendered_amount: string;
    change_amount: string;
  }>;
}

export interface PosKitchenTicketDto {
  id: string;
  branch_id: string;
  pos_order_id: string;
  ticket_number: string;
  station: string;
  service_type: string;
  table_label?: string | null;
  status: 'pending' | 'preparing' | 'ready' | 'served' | 'cancelled';
  items_snapshot: Array<{
    item_name: string;
    quantity: string;
    modifiers?: Array<{ name_ar: string; name_en: string; price_delta?: string }>;
    notes?: string | null;
  }>;
  notes?: string | null;
  created_at: string;
  started_at?: string | null;
  ready_at?: string | null;
  served_at?: string | null;
  order?: { id: string; order_number: string; service_type: string; notes?: string | null } | null;
}

export interface PosThermalTemplateBlock {
  id: string;
  type: string;
  visible: boolean;
  props: Record<string, unknown>;
}

export interface PosThermalTemplateSchema {
  theme?: {
    primary_color?: string;
    font_size_px?: number;
    header_align?: 'start' | 'center' | 'end';
    show_borders?: boolean;
  };
  blocks: PosThermalTemplateBlock[];
}

export interface PosThermalTemplateDto {
  id: string;
  document_type: string;
  paper_size: '80mm' | '58mm' | 'A4';
  language_mode: 'bilingual' | 'ar' | 'en';
  is_default: boolean;
  schema_json: PosThermalTemplateSchema;
}

export interface PosBootstrapSnapshotDto {
  snapshot_at: string;
  tenant_tax_profile: {
    name_ar: string;
    name_en: string;
    vat_number: string;
    cr_number: string;
    currency: string;
    features: Record<string, boolean>;
    branding: Record<string, string | null | undefined>;
  };
  thermal_template?: PosThermalTemplateDto | null;
  registers: PosRegisterDto[];
  active_register: PosRegisterDto | null;
  open_session: PosSessionDto | null;
  categories: PosCategoryDto[];
  items: PosItemDto[];
  counter_accounts?: PosCounterAccountDto[];
  modifier_groups: PosModifierGroupDto[];
  tax_rates: PosTaxRateDto[];
  contacts: PosContactDto[];
  dining_areas: PosDiningAreaDto[];
  tables: PosTableDto[];
  held_orders: PosOrderDto[];
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  tenantSlug?: string;
  token?: string | null;
}

export interface PosUnifiedWorkspaceDto {
  id: string;
  slug: string;
  name: string;
  name_ar: string;
  name_en: string;
  status: string;
  billing_only: boolean;
  is_readonly: boolean;
}

export type PosUnifiedLoginResponseDto =
  | {
      mode: 'authenticated';
      token: string;
      tenant: { id: string; slug: string; name: string; status: string };
      user: { id: string; name: string; email: string };
    }
  | {
      mode: 'select_workspace';
      selection_token: string;
      expires_in_seconds: number;
      workspaces: PosUnifiedWorkspaceDto[];
    };

async function posRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const slug = options.tenantSlug !== undefined ? options.tenantSlug : getActivePosTenantSlug();
  const token = options.token !== undefined ? options.token : getPosToken();

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(slug !== '' ? { 'X-Tenant-Slug': slug } : {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  let body: BodyInit | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body,
  });

  const payload = (await res.json().catch(() => ({
    success: false,
    message: `HTTP ${res.status}`,
  }))) as ApiEnvelope<T>;

  if (!res.ok || payload.success === false) {
    throw new PosApiError(payload.message || `HTTP ${res.status}`, res.status, payload.errors);
  }

  return payload.data;
}

export const posApi = {
  unifiedLogin: (payload: { email: string; password: string; tenant_slug?: string }) =>
    posRequest<PosUnifiedLoginResponseDto>('/api/v1/auth/unified-login', {
      method: 'POST',
      body: {
        email: payload.email,
        password: payload.password,
        portal: 'pos',
        ...(payload.tenant_slug ? { tenant_slug: payload.tenant_slug } : {}),
        device_name: 'pos-pwa',
      },
      tenantSlug: '',
      token: null,
    }),

  selectWorkspace: (payload: { selection_token: string; tenant_slug: string }) =>
    posRequest<{
      mode: 'authenticated';
      token: string;
      tenant: { id: string; slug: string; name: string; status: string };
      user: { id: string; name: string; email: string };
    }>('/api/v1/auth/select-workspace', {
      method: 'POST',
      body: {
        selection_token: payload.selection_token,
        tenant_slug: payload.tenant_slug,
        device_name: 'pos-pwa',
      },
      tenantSlug: '',
      token: null,
    }),

  login: (payload: { email: string; password: string; tenantSlug: string }) =>
    posRequest<{ token: string; user: { id: string; name: string; email: string } }>('/api/v1/tenant/auth/login', {
      method: 'POST',
      body: { email: payload.email, password: payload.password, device_name: 'pos-pwa' },
      tenantSlug: payload.tenantSlug,
      token: null,
    }),

  logout: () => posRequest<null>('/api/v1/tenant/auth/logout', { method: 'POST' }),

  getBootstrap: () => posRequest<PosBootstrapUser>('/api/v1/tenant/bootstrap'),

  getBootstrapSnapshot: (registerId?: string | null) => {
    const qs = registerId ? `?register_id=${encodeURIComponent(registerId)}` : '';
    return posRequest<PosBootstrapSnapshotDto>(`/api/v1/tenant/pos/bootstrap-snapshot${qs}`);
  },

  listRegisters: () => posRequest<{ registers: PosRegisterDto[] }>('/api/v1/tenant/pos/registers'),

  openSession: (payload: { register_id: string; opening_cash: string; notes?: string }) =>
    posRequest<{ session: PosSessionDto }>('/api/v1/tenant/pos/sessions/open', {
      method: 'POST',
      body: payload,
    }),

  getXReport: (sessionId: string) =>
    posRequest<{ x_report: PosXReportDto }>(`/api/v1/tenant/pos/sessions/${sessionId}/x-report`),

  listCashMovements: (sessionId: string) =>
    posRequest<{
      movements: PosCashMovementDto[];
      cash_in_total: string;
      cash_out_total: string;
    }>(`/api/v1/tenant/pos/sessions/${sessionId}/cash-movements`),

  createCashMovement: (
    sessionId: string,
    payload: {
      movement_type: 'cash_in' | 'cash_out';
      amount: string;
      reason: string;
      counter_account_id: string;
      manager_pin?: string;
    }
  ) =>
    posRequest<{ movement: PosCashMovementDto; session: PosSessionDto }>(
      `/api/v1/tenant/pos/sessions/${sessionId}/cash-movements`,
      {
        method: 'POST',
        body: payload,
      }
    ),

  closeSession: (
    sessionId: string,
    payload: { counted_cash: string; pending_offline_count: number; notes?: string }
  ) =>
    posRequest<{ session: PosSessionDto }>(`/api/v1/tenant/pos/sessions/${sessionId}/close`, {
      method: 'POST',
      body: payload,
    }),

  listOrders: (params?: { session_id?: string; status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.session_id) qs.set('session_id', params.session_id);
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return posRequest<{ orders: PosOrderDto[] }>(`/api/v1/tenant/pos/orders${suffix}`);
  },

  createOrder: (payload: {
    session_id: string;
    contact_id?: string | null;
    service_type: 'counter' | 'dine_in' | 'takeaway' | 'delivery';
    table_id?: string | null;
    hold?: boolean;
    client_uuid?: string;
    idempotency_key?: string;
    manager_pin?: string;
    override_reason?: string;
    notes?: string;
    lines: PosOrderLinePayload[];
    payments?: PosOrderPaymentPayload[];
  }) =>
    posRequest<{ order: PosOrderDto; duplicate: boolean }>('/api/v1/tenant/pos/orders', {
      method: 'POST',
      body: payload,
    }),

  completeHeldOrder: (orderId: string, payments: PosOrderPaymentPayload[]) =>
    posRequest<{ order: PosOrderDto }>(`/api/v1/tenant/pos/orders/${orderId}/complete-held`, {
      method: 'POST',
      body: { payments },
    }),

  voidOrder: (orderId: string) =>
    posRequest<{ order: PosOrderDto }>(`/api/v1/tenant/pos/orders/${orderId}/void`, {
      method: 'POST',
    }),

  refundOrder: (
    orderId: string,
    payload: { manager_pin: string; session_id?: string; refund_method?: 'cash' | 'mada' | 'card'; reason?: string }
  ) =>
    posRequest<{ order: PosOrderDto }>(`/api/v1/tenant/pos/orders/${orderId}/refund`, {
      method: 'POST',
      body: payload,
    }),

  syncOrders: (orders: Array<Record<string, unknown>>) =>
    posRequest<{
      results: Array<{
        client_uuid: string;
        idempotency_key: string;
        status: 'synced' | 'duplicate' | 'failed';
        order: PosOrderDto | null;
        error: string | null;
      }>;
      summary: { synced: number; duplicate: number; failed: number };
    }>('/api/v1/tenant/pos/sync/orders', {
      method: 'POST',
      body: { orders },
    }),

  verifyPin: (pin: string) =>
    posRequest<{ authorized: boolean; manager: { id: string; name: string } }>('/api/v1/tenant/pos/pin/verify', {
      method: 'POST',
      body: { pin },
    }),

  listTables: (branchId?: string) => {
    const qs = branchId ? `?branch_id=${encodeURIComponent(branchId)}` : '';
    return posRequest<{ tables: PosTableDto[] }>(`/api/v1/tenant/pos/tables${qs}`);
  },

  updateTableStatus: (tableId: string, status: PosTableDto['status']) =>
    posRequest<{ table: PosTableDto }>(`/api/v1/tenant/pos/tables/${tableId}/status`, {
      method: 'PATCH',
      body: { status },
    }),

  listKdsTickets: (params?: { branch_id?: string; station?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.station) qs.set('station', params.station);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return posRequest<{ tickets: PosKitchenTicketDto[] }>(`/api/v1/tenant/pos/kds/tickets${suffix}`);
  },

  updateKdsTicketStatus: (ticketId: string, status: PosKitchenTicketDto['status']) =>
    posRequest<{ ticket: PosKitchenTicketDto }>(`/api/v1/tenant/pos/kds/tickets/${ticketId}/status`, {
      method: 'PATCH',
      body: { status },
    }),
};
