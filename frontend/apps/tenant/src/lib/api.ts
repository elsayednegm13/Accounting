import {
  createQueryCache,
  extractMutationScope,
  resolveSmartTtlMs,
  type GccCurrency,
} from '@accounting/shared';
import { getActiveTenantSlug, getTenantToken } from './tenant';

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from: number | null;
  to: number | null;
}

const tenantQueryCache = createQueryCache({ defaultTtlMs: 0, maxEntries: 300 });

export function clearTenantApiCache(): void {
  tenantQueryCache.clear();
}

export function invalidateTenantApiCache(scopeOrPrefix?: string): void {
  tenantQueryCache.invalidate(scopeOrPrefix);
}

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
  allow_negative_stock?: boolean;
  default_expiry_alert_days?: number;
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
    registers?: number;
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

export interface TenantBranchRef {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  is_main?: boolean;
}

export interface TenantBootstrap {
  tenant: {
    id: string;
    name: string;
    slug: string;
    status: 'trial' | 'active' | 'grace' | 'readonly' | 'suspended';
    deployment_preset?: string;
    is_pos_only?: boolean;
    locale: 'ar' | 'en';
    currency: string;
    timezone: string;
    trial_ends_at?: string | null;
    subscription_ends_at?: string | null;
    settings: TenantSettingsData;
    features: Record<string, boolean>;
    effective_features?: Record<string, boolean>;
    branding: TenantBranding;
    plan?: {
      id: string;
      code: string;
      preset_type?: string;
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
    theme_preference?: 'light' | 'dark' | 'system';
    avatar_url?: string | null;
    has_pos_pin?: boolean;
    branch_access_mode?: 'all' | 'assigned';
    allowed_branches?: TenantBranchRef[];
    default_branch_id?: string | null;
    default_branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
    roles: TenantRoleRef[];
    permissions: string[];
  };
  unread_notifications_count: number;
}

export interface PosDashboardSummaryDto {
  currency: string;
  branch_id: string | null;
  today_sales: string;
  month_sales: string;
  today_orders_count: number;
  month_orders_count: number;
  open_sessions_count: number;
  open_sessions: Array<{
    id: string;
    session_number: string;
    opened_at?: string | null;
    opening_cash?: string;
    register?: { id: string; code: string; name_ar: string; name_en: string; mode: string } | null;
    branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
    opener?: { id: string; name: string } | null;
  }>;
  active_registers_count: number;
  fnb_enabled: boolean;
  tables_summary: {
    total: number;
    available: number;
    occupied: number;
    reserved: number;
    billing: number;
  } | null;
  kds_summary: {
    pending: number;
    preparing: number;
    ready: number;
    active_total: number;
  } | null;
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
  branch_access_mode?: 'all' | 'assigned';
  assigned_branches?: TenantBranchRef[];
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

// Phase 6 — Daily Operations DTOs
export interface ItemCategoryDto {
  id: string;
  parent_id?: string | null;
  code: string;
  name_ar: string;
  name_en: string;
  sort_order: number;
  show_in_pos: boolean;
  is_active: boolean;
  items_count?: number;
}

export interface ItemModifierDto {
  id: string;
  modifier_group_id: string;
  name_ar: string;
  name_en: string;
  price_delta: string;
  is_default: boolean;
  is_active: boolean;
}

export interface ItemModifierGroupDto {
  id: string;
  name_ar: string;
  name_en: string;
  selection_type: 'single' | 'multiple';
  is_required: boolean;
  min_select: number;
  max_select?: number | null;
  is_active: boolean;
  modifiers?: ItemModifierDto[];
}

export interface InventoryMovementDto {
  id: string;
  item_id: string;
  movement_type: 'sale' | 'credit_note_return' | 'purchase' | 'manual_in' | 'manual_out' | 'pos_sale';
  quantity_delta: string;
  unit_cost: string;
  total_cost: string;
  stock_after: string;
  reference_type?: string | null;
  reference_id?: string | null;
  notes?: string | null;
  created_at?: string;
}

export interface BranchItemStockDto {
  id: string;
  branch_id: string;
  item_id: string;
  quantity: string;
  reserved_quantity: string;
  avg_cost: string;
  reorder_level: string;
  last_movement_at?: string | null;
  branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
  item?: Partial<ItemDto> | null;
}

export interface ItemBatchDto {
  id: string;
  branch_id: string;
  item_id: string;
  batch_number: string;
  manufacture_date?: string | null;
  expiry_date?: string | null;
  quantity_received: string;
  quantity_remaining: string;
  unit_cost: string;
  status: 'active' | 'depleted' | 'expired' | 'quarantined';
  notes?: string | null;
  days_remaining?: number;
  branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
  item?: { id: string; sku: string; barcode?: string | null; name_ar: string; name_en: string; unit?: string } | null;
}

export interface ItemBundleComponentDto {
  id: string;
  bundle_item_id: string;
  component_item_id: string;
  quantity: string;
  component_item?: {
    id: string;
    sku: string;
    barcode?: string | null;
    name_ar: string;
    name_en: string;
    current_stock: string;
    cost_price: string;
    sale_price?: string;
  } | null;
}

export interface ItemDto {
  id: string;
  category_id?: string | null;
  type: 'service' | 'product';
  item_structure?: 'simple' | 'variable_parent' | 'variant' | 'composite';
  parent_item_id?: string | null;
  variant_attributes?: Record<string, string>;
  is_sellable?: boolean;
  sku: string;
  barcode?: string | null;
  name_ar: string;
  name_en: string;
  description_ar?: string | null;
  description_en?: string | null;
  unit: string;
  sale_price: string;
  cost_price: string;
  tax_rate_id?: string | null;
  tax_inclusive: boolean;
  revenue_account_id?: string | null;
  cogs_account_id?: string | null;
  inventory_account_id?: string | null;
  track_inventory: boolean;
  track_batch_expiry?: boolean;
  expiry_alert_days?: number;
  allow_negative_stock_override?: boolean | null;
  current_stock: string;
  reorder_level: string;
  show_in_pos: boolean;
  kitchen_station?: string | null;
  is_active: boolean;
  category?: { id: string; code: string; name_ar: string; name_en: string } | null;
  tax_rate?: { id: string; code: string; name_ar: string; name_en: string; rate: string } | null;
  modifier_groups?: ItemModifierGroupDto[];
  inventory_movements?: Array<InventoryMovementDto & { branch?: { id: string; name_ar: string; name_en: string } | null; batch?: { id: string; batch_number: string; expiry_date?: string | null } | null; avg_cost_after?: string }>;
  variants?: Array<Partial<ItemDto> & { id: string; sku: string; name_ar: string; name_en: string }>;
  bundle_components?: ItemBundleComponentDto[];
  branch_stocks?: BranchItemStockDto[];
  batches?: ItemBatchDto[];
}

export interface InventoryOverviewDto {
  summary: {
    total_inventory_value: string;
    low_stock_count: number;
    out_of_stock_count: number;
    expired_batches_count: number;
    expiring_30_count: number;
    expiring_60_count: number;
    expiring_90_count: number;
    expiring_window_count: number;
    window_days: number;
    in_transit_transfers_count: number;
    currency: string;
  };
  low_stock: BranchItemStockDto[];
  out_of_stock: BranchItemStockDto[];
  expired_batches: ItemBatchDto[];
  expiring_30: ItemBatchDto[];
  expiring_60: ItemBatchDto[];
  expiring_90: ItemBatchDto[];
}

export interface StockTransferLineDto {
  id: string;
  line_number: number;
  item_id: string;
  source_batch_id?: string | null;
  batch_number?: string | null;
  expiry_date?: string | null;
  quantity_shipped: string;
  quantity_received: string;
  unit_cost: string;
  total_cost: string;
  notes?: string | null;
  item?: { id: string; sku: string; barcode?: string | null; name_ar: string; name_en: string; unit?: string } | null;
  source_batch?: { id: string; batch_number: string; expiry_date?: string | null } | null;
}

export interface StockTransferDto {
  id: string;
  transfer_number: string;
  from_branch_id: string;
  to_branch_id: string;
  transfer_mode: 'two_step' | 'instant';
  status: 'draft' | 'in_transit' | 'received' | 'cancelled';
  transfer_date: string;
  shipped_at?: string | null;
  received_at?: string | null;
  total_cost: string;
  shipping_journal_entry_id?: string | null;
  receiving_journal_entry_id?: string | null;
  notes?: string | null;
  created_at?: string;
  from_branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
  to_branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
  lines?: StockTransferLineDto[];
  shipping_journal?: { id: string; entry_number: string; status: string } | null;
  receiving_journal?: { id: string; entry_number: string; status: string } | null;
}

export interface StocktakeLineDto {
  id: string;
  stocktake_id: string;
  item_id: string;
  batch_id?: string | null;
  system_qty_snapshot: string;
  movement_delta_during_count: string;
  expected_qty_at_post: string;
  counted_qty?: string | null;
  variance_qty: string;
  unit_cost: string;
  variance_value: string;
  notes?: string | null;
  item?: { id: string; sku: string; barcode?: string | null; name_ar: string; name_en: string; unit?: string } | null;
  batch?: { id: string; batch_number: string; expiry_date?: string | null } | null;
}

export interface StocktakeDto {
  id: string;
  branch_id: string;
  stocktake_number: string;
  scope: 'full' | 'category' | 'partial';
  category_id?: string | null;
  status: 'draft' | 'in_progress' | 'posted' | 'cancelled';
  snapshot_taken_at: string;
  posted_at?: string | null;
  total_items_counted: number;
  total_gain_value: string;
  total_loss_value: string;
  net_variance_value: string;
  adjustment_journal_entry_id?: string | null;
  notes?: string | null;
  lines_count?: number;
  created_at?: string;
  branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
  category?: { id: string; code: string; name_ar: string; name_en: string } | null;
  lines?: StocktakeLineDto[];
  adjustment_journal?: { id: string; entry_number: string; status: string } | null;
}

export interface ContactDto {
  id: string;
  type: 'customer' | 'supplier' | 'both';
  code: string;
  name_ar: string;
  name_en: string;
  contact_person?: string | null;
  email?: string | null;
  phone?: string | null;
  vat_number?: string | null;
  cr_number?: string | null;
  national_address?: Record<string, string>;
  payment_terms_days: number;
  is_walk_in: boolean;
  is_active: boolean;
  notes?: string | null;
  receivable_due?: string;
  payable_due?: string;
  chatter_count?: number;
}

export interface ContactStatementDto {
  contact: ContactDto;
  total_debit: string;
  total_credit: string;
  closing_balance: string;
  entries: Array<{
    id: string;
    date: string;
    type: 'invoice' | 'credit_note' | 'supplier_bill' | 'receipt' | 'payment';
    number: string;
    description: string;
    debit: string;
    credit: string;
    running_balance: string;
  }>;
}

export interface AgingReportDto {
  type: 'customer' | 'supplier';
  as_of_date: string;
  rows: Array<{
    contact_id: string;
    code: string;
    name_ar: string;
    name_en: string;
    phone?: string | null;
    bucket_0_30: string;
    bucket_31_60: string;
    bucket_61_90: string;
    bucket_90_plus: string;
    total_due: string;
  }>;
  totals: {
    bucket_0_30: string;
    bucket_31_60: string;
    bucket_61_90: string;
    bucket_90_plus: string;
    total_due: string;
  };
}

export interface DocumentLineDto {
  id: string;
  line_number: number;
  item_id?: string | null;
  description: string;
  quantity: string;
  unit_price: string;
  discount_type: 'none' | 'percent' | 'fixed';
  discount_value: string;
  tax_rate_id?: string | null;
  tax_rate: string;
  tax_inclusive: boolean;
  subtotal: string;
  discount_amount: string;
  taxable_amount: string;
  tax_amount: string;
  total: string;
  item?: { id: string; sku: string; name_ar: string; name_en: string } | null;
}

export interface QuoteDto {
  id: string;
  branch_id?: string | null;
  contact_id: string;
  quote_number: string;
  issue_date: string;
  expiry_date?: string | null;
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'converted' | 'expired';
  currency: string;
  exchange_rate: string;
  subtotal: string;
  discount_total: string;
  taxable_amount: string;
  tax_total: string;
  total: string;
  notes_ar?: string | null;
  notes_en?: string | null;
  terms_ar?: string | null;
  terms_en?: string | null;
  converted_invoice_id?: string | null;
  chatter_count?: number;
  contact?: ContactDto | null;
  lines?: DocumentLineDto[];
  converted_invoice?: { id: string; invoice_number: string; status: string } | null;
}

export interface ZatcaDecodedDto {
  seller_name: string;
  vat_number: string;
  timestamp_iso: string;
  total_with_vat: string;
  vat_total: string;
}

export interface InvoiceDto {
  id: string;
  branch_id?: string | null;
  contact_id: string;
  document_type: 'invoice' | 'credit_note';
  invoice_type: 'b2b' | 'b2c';
  invoice_number: string;
  original_invoice_id?: string | null;
  quote_id?: string | null;
  issue_date: string;
  issue_time?: string | null;
  due_date?: string | null;
  hijri_date?: string | null;
  status: 'draft' | 'posted' | 'partially_paid' | 'paid' | 'credited';
  currency: string;
  exchange_rate: string;
  subtotal: string;
  discount_total: string;
  taxable_amount: string;
  tax_total: string;
  total: string;
  paid_amount: string;
  balance_due: string;
  zatca_uuid?: string | null;
  zatca_icv?: number | null;
  zatca_pih?: string | null;
  zatca_hash?: string | null;
  zatca_qr_tlv?: string | null;
  zatca_decoded?: ZatcaDecodedDto | null;
  reason?: string | null;
  notes_ar?: string | null;
  notes_en?: string | null;
  journal_entry_id?: string | null;
  chatter_count?: number;
  contact?: ContactDto | null;
  lines?: DocumentLineDto[];
  journal_entry?: { id: string; entry_number: string; status: string; total_debit?: string; total_credit?: string } | null;
  payments?: PaymentDto[];
  credit_notes?: Array<{ id: string; invoice_number: string; status: string; total: string; issue_date: string; zatca_icv?: number | null }>;
  original_invoice?: { id: string; invoice_number: string; total: string; balance_due: string; status: string } | null;
}

export interface ExpenseLineDto {
  id: string;
  line_number: number;
  account_id: string;
  description: string;
  quantity: string;
  unit_price: string;
  tax_rate_id?: string | null;
  tax_rate: string;
  tax_inclusive: boolean;
  taxable_amount: string;
  tax_amount: string;
  total: string;
  account?: { id: string; code: string; name_ar: string; name_en: string } | null;
}

export interface ExpenseDto {
  id: string;
  branch_id?: string | null;
  cost_center_id?: string | null;
  contact_id?: string | null;
  expense_number: string;
  expense_type: 'direct_expense' | 'supplier_bill';
  vendor_invoice_number?: string | null;
  expense_date: string;
  due_date?: string | null;
  status: 'draft' | 'posted' | 'partially_paid' | 'paid';
  payment_source: 'payable' | 'treasury' | 'partner';
  treasury_account_id?: string | null;
  company_partner_id?: string | null;
  receipt_file_id?: string | null;
  currency: string;
  subtotal: string;
  tax_total: string;
  total: string;
  paid_amount: string;
  balance_due: string;
  notes?: string | null;
  journal_entry_id?: string | null;
  chatter_count?: number;
  contact?: ContactDto | null;
  treasury_account?: { id: string; name_ar: string; name_en: string; type: string } | null;
  partner?: { id: string; name_ar: string; name_en: string } | null;
  receipt_file?: TenantFileDto | null;
  lines?: ExpenseLineDto[];
  journal_entry?: { id: string; entry_number: string; status: string } | null;
  payments?: PaymentDto[];
}

export interface PaymentDto {
  id: string;
  payment_number: string;
  direction: 'inbound' | 'outbound';
  contact_id: string;
  treasury_account_id: string;
  payment_method: 'cash' | 'bank_transfer' | 'mada' | 'card' | 'cheque';
  payment_date: string;
  amount: string;
  currency: string;
  reference?: string | null;
  notes?: string | null;
  invoice_id?: string | null;
  expense_id?: string | null;
  purchase_bill_id?: string | null;
  journal_entry_id?: string | null;
  contact?: { id: string; code: string; name_ar: string; name_en: string } | null;
  treasury_account?: { id: string; name_ar: string; name_en: string; type: string } | null;
  invoice?: { id: string; invoice_number: string; status: string; paid_amount?: string; balance_due?: string } | null;
  expense?: { id: string; expense_number: string; status: string; paid_amount?: string; balance_due?: string } | null;
  purchase_bill?: { id: string; bill_number: string; status: string } | null;
  journal_entry?: { id: string; entry_number: string; status: string } | null;
}

// Phase 7 — Dual POS Setup DTOs
export interface PosRegisterSetupDto {
  id: string;
  branch_id: string;
  code: string;
  name_ar: string;
  name_en: string;
  mode: 'retail' | 'fnb' | 'hybrid';
  cash_treasury_account_id: string;
  mada_treasury_account_id?: string | null;
  card_treasury_account_id?: string | null;
  thermal_width_mm: 58 | 80;
  max_cashier_discount_percent: string;
  is_active: boolean;
  branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
  cash_treasury?: { id: string; name_ar: string; name_en: string; type: string } | null;
  mada_treasury?: { id: string; name_ar: string; name_en: string; type: string } | null;
}

export interface PosSessionSetupDto {
  id: string;
  session_number: string;
  status: 'open' | 'closed';
  opened_at: string;
  closed_at?: string | null;
  opening_cash: string;
  expected_cash: string;
  counted_cash?: string | null;
  cash_difference: string;
  net_sales: string;
  total_tax: string;
  orders_count: number;
  register?: { id: string; code: string; name_ar: string; name_en: string } | null;
  closing_journal_entry?: { id: string; entry_number: string; status: string } | null;
}

export interface PosDiningAreaSetupDto {
  id: string;
  branch_id: string;
  name_ar: string;
  name_en: string;
  tables?: Array<{
    id: string;
    code: string;
    name_ar: string;
    name_en: string;
    capacity: number;
    status: string;
  }>;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  tenantSlug?: string;
  token?: string | null;
  bypassCache?: boolean;
}

async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const slug = options.tenantSlug ?? getActiveTenantSlug();
  const token = options.token !== undefined ? options.token : getTenantToken(slug);

  const execFetch = async (): Promise<T> => {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Tenant-Slug': slug,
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

// Phase 8 — Financial Reports, Print Templates Studio & Smart Excel I/O DTOs

export interface FinancialReportAccountLineDto {
  account_id: string;
  code: string;
  name_ar: string;
  name_en: string;
  sub_type: string;
  amount?: string;
  balance?: string;
}

export interface IncomeStatementDto {
  report_type: 'income_statement';
  currency: string;
  from_date: string;
  to_date: string;
  branch_id: string | null;
  cost_center_id?: string | null;
  revenues: FinancialReportAccountLineDto[];
  total_revenue: string;
  cogs_lines: FinancialReportAccountLineDto[];
  total_cogs: string;
  gross_profit: string;
  operating_expenses: FinancialReportAccountLineDto[];
  total_operating_expenses: string;
  net_income: string;
}

export interface BalanceSheetDto {
  report_type: 'balance_sheet';
  currency: string;
  as_of_date: string;
  branch_id: string | null;
  assets: FinancialReportAccountLineDto[];
  total_assets: string;
  liabilities: FinancialReportAccountLineDto[];
  total_liabilities: string;
  equity: FinancialReportAccountLineDto[];
  total_equity: string;
  current_period_net_income: string;
  total_equity_with_net_income: string;
  total_liabilities_and_equity: string;
  difference: string;
  is_balanced: boolean;
}

export interface CashFlowSectionDto {
  inflows: string;
  outflows: string;
  net: string;
  items: Array<{
    source_type: string;
    label_ar: string;
    label_en: string;
    amount: string;
  }>;
}

export interface CashFlowStatementDto {
  report_type: 'cash_flow';
  currency: string;
  from_date: string;
  to_date: string;
  branch_id: string | null;
  opening_cash_balance: string;
  operating: CashFlowSectionDto;
  investing: CashFlowSectionDto;
  financing: CashFlowSectionDto;
  net_cash_change: string;
  closing_cash_balance: string;
  is_reconciled: boolean;
}

export interface VatReturnReportDto {
  report_type: 'vat_return';
  currency: string;
  from_date: string;
  to_date: string;
  branch_id: string | null;
  sales: {
    standard_rated: {
      taxable_amount: string;
      vat_amount: string;
      by_rate: Array<{ rate: string; taxable_amount: string; vat_amount: string }>;
    };
    credit_notes_and_refunds: { taxable_amount: string; vat_amount: string };
    zero_rated: { taxable_amount: string; vat_amount: string };
    exempt: { taxable_amount: string; vat_amount: string };
    total_taxable_amount: string;
    total_output_vat: string;
  };
  purchases: {
    standard_rated: { taxable_amount: string; vat_amount: string };
    zero_rated: { taxable_amount: string; vat_amount: string };
    exempt: { taxable_amount: string; vat_amount: string };
    total_taxable_amount: string;
    total_input_vat: string;
  };
  summary: {
    total_output_vat: string;
    total_input_vat: string;
    net_vat_due: string;
    status: 'payable' | 'refundable' | 'zero';
  };
}

export interface BranchesPosReportDto {
  report_type: 'branches_pos';
  currency: string;
  from_date: string;
  to_date: string;
  branch_id: string | null;
  branches: Array<{
    branch_id: string;
    code: string;
    name_ar: string;
    name_en: string;
    is_main: boolean;
    invoice_revenue: string;
    pos_revenue: string;
    total_revenue: string;
    expenses_total: string;
    net_contribution: string;
    pos_orders_count: number;
  }>;
  pos_shifts: Array<{
    session_id: string;
    session_number: string;
    status: string;
    branch_name_ar?: string | null;
    branch_name_en?: string | null;
    register_name_ar?: string | null;
    register_name_en?: string | null;
    opened_by_name?: string | null;
    opened_at?: string | null;
    closed_at?: string | null;
    gross_sales: string;
    total_refunds: string;
    net_sales: string;
    total_tax: string;
    cash_sales: string;
    mada_sales: string;
    card_sales: string;
    cash_difference: string;
    orders_count: number;
    refunds_count: number;
  }>;
  pos_totals: {
    gross_sales: string;
    total_refunds: string;
    net_sales: string;
    total_tax: string;
    cash_sales: string;
    mada_sales: string;
    card_sales: string;
    cash_difference: string;
    orders_count: number;
    refunds_count: number;
  };
}

export type PrintDocumentType =
  | 'invoice_a4'
  | 'quote_a4'
  | 'thermal_receipt_80mm'
  | 'financial_report_a4';

export type PrintBlockType =
  | 'company_header'
  | 'document_meta'
  | 'customer_info'
  | 'items_table'
  | 'totals_and_qr'
  | 'bank_details'
  | 'stamp_and_signature'
  | 'footer_notes'
  | 'report_tables';

export interface PrintTemplateBlockDto {
  id: string;
  type: PrintBlockType;
  visible: boolean;
  props: Record<string, unknown>;
}

export interface PrintTemplateSchemaDto {
  theme: {
    primary_color: string;
    font_size_px: number;
    header_align: 'start' | 'center' | 'end';
    show_borders: boolean;
  };
  blocks: PrintTemplateBlockDto[];
}

export interface PrintTemplateDto {
  id: string;
  document_type: PrintDocumentType;
  code: string;
  name_ar: string;
  name_en: string;
  preset_key: 'classic_zatca' | 'modern_minimal' | 'executive_compact' | 'thermal_standard';
  paper_size: 'A4' | '80mm' | '58mm';
  orientation: 'portrait' | 'landscape';
  language_mode: 'bilingual' | 'ar' | 'en';
  is_default: boolean;
  is_system: boolean;
  schema_json: PrintTemplateSchemaDto;
  stamp_file_id?: string | null;
  signature_file_id?: string | null;
  updated_at?: string;
}

export type ExcelImportDataset = 'accounts' | 'items' | 'contacts';

export type ExcelExportDataset =
  | 'invoices'
  | 'expenses'
  | 'purchase_bills'
  | 'contacts'
  | 'items'
  | 'trial_balance'
  | 'income_statement'
  | 'balance_sheet'
  | 'vat_return'
  | 'pos_shifts';

// Phase 12B — Cost Centers & Purchasing Cycle DTOs
export interface CostCenterDto {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  parent_id?: string | null;
  branch_id?: string | null;
  description?: string | null;
  is_active: boolean;
  parent?: { id: string; code: string; name_ar: string; name_en: string } | null;
  branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
}

export interface PurchaseOrderLineDto {
  id: string;
  purchase_order_id: string;
  line_number: number;
  item_id: string;
  description: string;
  quantity: string;
  received_quantity: string;
  unit_cost: string;
  discount_type: 'none' | 'percent' | 'fixed';
  discount_value: string;
  tax_rate_id?: string | null;
  tax_rate: string;
  tax_inclusive: boolean;
  subtotal: string;
  discount_amount: string;
  taxable_amount: string;
  tax_amount: string;
  total: string;
  item?: {
    id: string;
    sku: string;
    barcode?: string | null;
    name_ar: string;
    name_en: string;
    unit?: string;
    track_batch_expiry?: boolean;
  } | null;
}

export interface PurchaseOrderDto {
  id: string;
  branch_id: string;
  contact_id: string;
  cost_center_id?: string | null;
  po_number: string;
  status: 'draft' | 'approved' | 'partially_received' | 'received' | 'cancelled';
  order_date: string;
  expected_date?: string | null;
  currency: string;
  subtotal: string;
  discount_total: string;
  taxable_amount: string;
  tax_total: string;
  total: string;
  notes?: string | null;
  approved_at?: string | null;
  lines_count?: number;
  branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
  contact?: { id: string; code: string; name_ar: string; name_en: string; vat_number?: string | null; phone?: string | null } | null;
  cost_center?: { id: string; code: string; name_ar: string; name_en: string } | null;
  lines?: PurchaseOrderLineDto[];
  purchase_bills?: Array<{ id: string; bill_number: string; status: string; total: string; bill_date: string }>;
  creator?: { id: string; name: string } | null;
  approver?: { id: string; name: string } | null;
}

export interface PurchaseBillLineDto {
  id: string;
  purchase_bill_id: string;
  purchase_order_line_id?: string | null;
  line_number: number;
  item_id: string;
  description: string;
  quantity: string;
  returned_quantity: string;
  unit_cost: string;
  discount_type: 'none' | 'percent' | 'fixed';
  discount_value: string;
  tax_rate_id?: string | null;
  tax_rate: string;
  tax_inclusive: boolean;
  subtotal: string;
  discount_amount: string;
  taxable_amount: string;
  tax_amount: string;
  total: string;
  batch_number?: string | null;
  manufacture_date?: string | null;
  expiry_date?: string | null;
  batch_id?: string | null;
  item?: {
    id: string;
    sku: string;
    barcode?: string | null;
    name_ar: string;
    name_en: string;
    unit?: string;
    track_batch_expiry?: boolean;
    cost_price?: string;
  } | null;
  batch?: { id: string; batch_number: string; expiry_date?: string | null; quantity_remaining: string } | null;
}

export interface PurchaseBillDto {
  id: string;
  branch_id: string;
  contact_id: string;
  purchase_order_id?: string | null;
  cost_center_id?: string | null;
  bill_number: string;
  supplier_invoice_number?: string | null;
  status: 'draft' | 'posted' | 'partially_paid' | 'paid' | 'cancelled';
  payment_source: 'payable' | 'treasury' | 'partner';
  treasury_account_id?: string | null;
  partner_id?: string | null;
  bill_date: string;
  due_date?: string | null;
  currency: string;
  subtotal: string;
  discount_total: string;
  taxable_amount: string;
  tax_total: string;
  total: string;
  paid_amount: string;
  returned_amount: string;
  balance_due: string;
  journal_entry_id?: string | null;
  notes?: string | null;
  posted_at?: string | null;
  lines_count?: number;
  branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
  contact?: { id: string; code: string; name_ar: string; name_en: string; vat_number?: string | null; phone?: string | null } | null;
  cost_center?: { id: string; code: string; name_ar: string; name_en: string } | null;
  purchase_order?: { id: string; po_number: string; status: string } | null;
  treasury_account?: { id: string; name_ar: string; name_en: string; type: string } | null;
  partner?: { id: string; name_ar: string; name_en: string } | null;
  journal_entry?: { id: string; entry_number: string; status: string } | null;
  lines?: PurchaseBillLineDto[];
  payments?: Array<{ id: string; payment_number: string; payment_date: string; amount: string; payment_method: string }>;
  returns?: Array<{ id: string; return_number: string; return_date: string; status: string; total: string }>;
}

export interface PurchaseReturnLineDto {
  id: string;
  purchase_return_id: string;
  purchase_bill_line_id?: string | null;
  line_number: number;
  item_id: string;
  batch_id?: string | null;
  description: string;
  quantity: string;
  unit_cost: string;
  tax_rate_id?: string | null;
  tax_rate: string;
  tax_inclusive: boolean;
  taxable_amount: string;
  tax_amount: string;
  total: string;
  wac_unit_cost: string;
  wac_total: string;
  item?: { id: string; sku: string; name_ar: string; name_en: string; cost_price?: string } | null;
  batch?: { id: string; batch_number: string; expiry_date?: string | null } | null;
}

export interface PurchaseReturnDto {
  id: string;
  branch_id: string;
  contact_id: string;
  purchase_bill_id?: string | null;
  cost_center_id?: string | null;
  return_number: string;
  status: 'draft' | 'posted' | 'cancelled';
  settlement_mode: 'payable_credit' | 'treasury_refund';
  treasury_account_id?: string | null;
  return_date: string;
  currency: string;
  subtotal: string;
  taxable_amount: string;
  tax_total: string;
  total: string;
  wac_cost_total: string;
  cost_variance_amount: string;
  journal_entry_id?: string | null;
  reason?: string | null;
  notes?: string | null;
  posted_at?: string | null;
  lines_count?: number;
  branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
  contact?: { id: string; code: string; name_ar: string; name_en: string; vat_number?: string | null } | null;
  purchase_bill?: { id: string; bill_number: string; status: string; total?: string; balance_due?: string } | null;
  cost_center?: { id: string; code: string; name_ar: string; name_en: string } | null;
  treasury_account?: { id: string; name_ar: string; name_en: string; type: string } | null;
  journal_entry?: { id: string; entry_number: string; status: string } | null;
  lines?: PurchaseReturnLineDto[];
}

export interface ExcelImportRowErrorDto {
  row: number;
  column: string;
  code: string;
  message_ar: string;
  message_en: string;
}

export interface ExcelImportJobDto {
  id: string;
  dataset: ExcelImportDataset;
  original_filename: string;
  status: 'previewed' | 'queued' | 'processing' | 'completed' | 'failed';
  total_rows: number;
  valid_rows: number;
  error_rows: number;
  imported_rows: number;
  skipped_rows: number;
  validation_summary: Record<string, unknown>;
  row_errors: ExcelImportRowErrorDto[];
  error_message?: string | null;
  created_at?: string;
  completed_at?: string | null;
  creator?: { id: string; name: string } | null;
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

  handoffExchange: (payload: { token: string; tenantSlug: string }) =>
    apiRequest<{
      token_type: string;
      token: string;
      tenant: { id: string; name: string; slug: string };
      user: { id: string; name: string; email: string };
    }>('/api/v1/tenant/auth/handoff-exchange', {
      method: 'POST',
      body: { token: payload.token },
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
    branch_access_mode?: 'all' | 'assigned';
    assigned_branch_ids?: string[];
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
      branch_access_mode?: 'all' | 'assigned';
      assigned_branch_ids?: string[];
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
  getAccountingOverview: (params?: { branch_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<AccountingOverviewDto>(`/api/v1/tenant/accounting/overview${suffix}`);
  },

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

  listJournals: (params?: { status?: string; source_type?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.source_type) qs.set('source_type', params.source_type);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ journals: JournalEntryDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/accounting/journals${suffix}`,
      { bypassCache: params?.bypassCache }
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
      cost_center_id?: string | null;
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

  // Daily Operations Engine (Phase 6)
  listItemCategories: () =>
    apiRequest<{ categories: ItemCategoryDto[] }>('/api/v1/tenant/operations/item-categories'),
  createItemCategory: (payload: {
    code: string;
    name_ar: string;
    name_en: string;
    show_in_pos?: boolean;
    sort_order?: number;
  }) =>
    apiRequest<{ category: ItemCategoryDto }>('/api/v1/tenant/operations/item-categories', {
      method: 'POST',
      body: payload,
    }),
  deleteItemCategory: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/operations/item-categories/${id}`, { method: 'DELETE' }),

  listItems: (params?: { type?: 'service' | 'product'; search?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.type) qs.set('type', params.type);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ items: ItemDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/operations/items${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getItem: (id: string) =>
    apiRequest<{ item: ItemDto; available_quantity?: string }>(`/api/v1/tenant/operations/items/${id}`),
  createItem: (payload: {
    category_id?: string | null;
    type: 'service' | 'product';
    item_structure?: 'simple' | 'variable_parent' | 'variant' | 'composite';
    sku: string;
    barcode?: string | null;
    name_ar: string;
    name_en?: string;
    unit?: string;
    sale_price: string;
    cost_price?: string;
    tax_rate_id?: string | null;
    tax_inclusive?: boolean;
    track_inventory?: boolean;
    track_batch_expiry?: boolean;
    expiry_alert_days?: number;
    opening_stock?: string;
    opening_branch_id?: string | null;
    opening_batch_number?: string | null;
    opening_expiry_date?: string | null;
    reorder_level?: string;
    show_in_pos?: boolean;
    kitchen_station?: string | null;
    modifier_group_ids?: string[];
  }) =>
    apiRequest<{ item: ItemDto }>('/api/v1/tenant/operations/items', {
      method: 'POST',
      body: payload,
    }),
  updateItem: (id: string, payload: Record<string, unknown>) =>
    apiRequest<{ item: ItemDto }>(`/api/v1/tenant/operations/items/${id}`, {
      method: 'PUT',
      body: payload,
    }),
  deleteItem: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/operations/items/${id}`, { method: 'DELETE' }),
  adjustItemStock: (
    id: string,
    payload: {
      movement_type: 'manual_in' | 'manual_out';
      quantity: string;
      unit_cost?: string;
      branch_id?: string | null;
      batch_number?: string | null;
      expiry_date?: string | null;
      notes?: string;
    }
  ) =>
    apiRequest<{ item: ItemDto; movement: InventoryMovementDto }>(
      `/api/v1/tenant/operations/items/${id}/adjust-stock`,
      { method: 'POST', body: payload }
    ),

  listModifierGroups: () =>
    apiRequest<{ modifier_groups: ItemModifierGroupDto[] }>('/api/v1/tenant/operations/modifier-groups'),
  createModifierGroup: (payload: {
    name_ar: string;
    name_en: string;
    selection_type: 'single' | 'multiple';
    is_required?: boolean;
    modifiers: Array<{ name_ar: string; name_en?: string; price_delta?: string }>;
  }) =>
    apiRequest<{ modifier_group: ItemModifierGroupDto }>('/api/v1/tenant/operations/modifier-groups', {
      method: 'POST',
      body: payload,
    }),
  deleteModifierGroup: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/operations/modifier-groups/${id}`, { method: 'DELETE' }),

  listContacts: (params?: { type?: 'customer' | 'supplier' | 'both'; search?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.type) qs.set('type', params.type);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ contacts: ContactDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/operations/contacts${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  createContact: (payload: {
    type: 'customer' | 'supplier' | 'both';
    code?: string;
    name_ar: string;
    name_en?: string;
    phone?: string;
    email?: string;
    vat_number?: string;
    cr_number?: string;
    payment_terms_days?: number;
    notes?: string;
  }) =>
    apiRequest<{ contact: ContactDto }>('/api/v1/tenant/operations/contacts', {
      method: 'POST',
      body: payload,
    }),
  updateContact: (id: string, payload: Partial<ContactDto>) =>
    apiRequest<{ contact: ContactDto }>(`/api/v1/tenant/operations/contacts/${id}`, {
      method: 'PUT',
      body: payload,
    }),
  deleteContact: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/operations/contacts/${id}`, { method: 'DELETE' }),
  getContactStatement: (id: string) =>
    apiRequest<ContactStatementDto>(`/api/v1/tenant/operations/contacts/${id}/statement`),
  getAgingReport: (params?: { type?: 'customer' | 'supplier'; as_of_date?: string }) => {
    const qs = new URLSearchParams();
    if (params?.type) qs.set('type', params.type);
    if (params?.as_of_date) qs.set('as_of_date', params.as_of_date);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<AgingReportDto>(`/api/v1/tenant/operations/contacts/aging${suffix}`);
  },

  listQuotes: (params?: { status?: string; branch_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ quotes: QuoteDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/operations/quotes${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getQuote: (id: string) =>
    apiRequest<{ quote: QuoteDto }>(`/api/v1/tenant/operations/quotes/${id}`),
  createQuote: (payload: {
    branch_id?: string | null;
    contact_id: string;
    issue_date: string;
    expiry_date?: string;
    notes_ar?: string;
    lines: Array<{
      item_id?: string | null;
      description: string;
      quantity: string;
      unit_price: string;
      discount_type?: string;
      discount_value?: string;
      tax_rate?: string;
      tax_inclusive?: boolean;
    }>;
  }) =>
    apiRequest<{ quote: QuoteDto }>('/api/v1/tenant/operations/quotes', {
      method: 'POST',
      body: payload,
    }),
  updateQuoteStatus: (id: string, status: QuoteDto['status']) =>
    apiRequest<{ quote: QuoteDto }>(`/api/v1/tenant/operations/quotes/${id}/status`, {
      method: 'PATCH',
      body: { status },
    }),
  convertQuoteToInvoice: (id: string, invoiceType: 'b2b' | 'b2c' = 'b2b') =>
    apiRequest<{ quote: QuoteDto; invoice: InvoiceDto }>(
      `/api/v1/tenant/operations/quotes/${id}/convert`,
      { method: 'POST', body: { invoice_type: invoiceType } }
    ),

  listInvoices: (params?: { document_type?: string; status?: string; branch_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.document_type) qs.set('document_type', params.document_type);
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ invoices: InvoiceDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/operations/invoices${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getInvoice: (id: string) =>
    apiRequest<{ invoice: InvoiceDto }>(`/api/v1/tenant/operations/invoices/${id}`),
  createInvoice: (payload: {
    branch_id?: string | null;
    contact_id: string;
    cost_center_id?: string | null;
    invoice_type: 'b2b' | 'b2c';
    issue_date: string;
    due_date?: string;
    notes_ar?: string;
    post_immediately?: boolean;
    lines: Array<{
      item_id?: string | null;
      description: string;
      quantity: string;
      unit_price: string;
      discount_type?: string;
      discount_value?: string;
      tax_rate?: string;
      tax_inclusive?: boolean;
    }>;
  }) =>
    apiRequest<{ invoice: InvoiceDto }>('/api/v1/tenant/operations/invoices', {
      method: 'POST',
      body: payload,
    }),
  postInvoice: (id: string) =>
    apiRequest<{ invoice: InvoiceDto }>(`/api/v1/tenant/operations/invoices/${id}/post`, {
      method: 'POST',
    }),
  deleteInvoice: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/operations/invoices/${id}`, { method: 'DELETE' }),
  issueCreditNote: (id: string, payload: { reason: string; post_immediately?: boolean }) =>
    apiRequest<{ credit_note: InvoiceDto }>(`/api/v1/tenant/operations/invoices/${id}/credit-note`, {
      method: 'POST',
      body: payload,
    }),

  listExpenses: (params?: { payment_source?: string; status?: string; branch_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.payment_source) qs.set('payment_source', params.payment_source);
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ expenses: ExpenseDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/operations/expenses${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getExpense: (id: string) =>
    apiRequest<{ expense: ExpenseDto }>(`/api/v1/tenant/operations/expenses/${id}`),
  createExpense: (payload: {
    branch_id?: string | null;
    contact_id?: string | null;
    cost_center_id?: string | null;
    expense_type: 'direct_expense' | 'supplier_bill';
    vendor_invoice_number?: string;
    expense_date: string;
    due_date?: string;
    payment_source: 'payable' | 'treasury' | 'partner';
    treasury_account_id?: string | null;
    company_partner_id?: string | null;
    receipt_file_id?: string | null;
    notes?: string;
    post_immediately?: boolean;
    lines: Array<{
      account_id: string;
      description: string;
      quantity?: string;
      unit_price: string;
      tax_rate?: string;
      tax_inclusive?: boolean;
    }>;
  }) =>
    apiRequest<{ expense: ExpenseDto }>('/api/v1/tenant/operations/expenses', {
      method: 'POST',
      body: payload,
    }),
  postExpense: (id: string) =>
    apiRequest<{ expense: ExpenseDto }>(`/api/v1/tenant/operations/expenses/${id}/post`, {
      method: 'POST',
    }),

  listPayments: (params?: { direction?: 'inbound' | 'outbound'; branch_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.direction) qs.set('direction', params.direction);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      payments: PaymentDto[];
      meta?: PaginationMeta;
      summary: { total_inbound: string; total_outbound: string; net_flow: string };
    }>(`/api/v1/tenant/operations/payments${suffix}`, { bypassCache: params?.bypassCache });
  },
  recordPayment: (payload: {
    branch_id?: string | null;
    direction: 'inbound' | 'outbound';
    contact_id?: string | null;
    invoice_id?: string | null;
    expense_id?: string | null;
    purchase_bill_id?: string | null;
    treasury_account_id: string;
    payment_method: PaymentDto['payment_method'];
    payment_date: string;
    amount: string;
    reference?: string;
    notes?: string;
    idempotency_key?: string;
  }) =>
    apiRequest<{ payment: PaymentDto }>('/api/v1/tenant/operations/payments', {
      method: 'POST',
      body: payload,
    }),

  // Phase 7 & 16 — POS Setup, Dashboard Summary & Monitoring
  getPosDashboardSummary: (params?: { branch_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<PosDashboardSummaryDto>(`/api/v1/tenant/pos/dashboard-summary${suffix}`);
  },
  listPosRegisters: (params?: { branch_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      registers: PosRegisterSetupDto[];
      treasury_options?: TreasuryAccountDto[];
      quotas: TenantQuotaSummary;
    }>(`/api/v1/tenant/pos/registers${suffix}`);
  },
  createPosRegister: (payload: {
    branch_id: string;
    code: string;
    name_ar: string;
    name_en?: string;
    mode: 'retail' | 'fnb' | 'hybrid';
    cash_treasury_account_id: string;
    mada_treasury_account_id?: string | null;
    thermal_width_mm?: 58 | 80;
    max_cashier_discount_percent?: string;
  }) =>
    apiRequest<{ register: PosRegisterSetupDto }>('/api/v1/tenant/pos/registers', {
      method: 'POST',
      body: payload,
    }),
  deletePosRegister: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/pos/registers/${id}`, { method: 'DELETE' }),
  listPosSessions: (params?: { branch_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ sessions: PosSessionSetupDto[] }>(`/api/v1/tenant/pos/sessions${suffix}`);
  },
  listPosDiningAreas: (params?: { branch_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ dining_areas: PosDiningAreaSetupDto[] }>(`/api/v1/tenant/pos/dining-areas${suffix}`);
  },
  createPosDiningArea: (payload: { branch_id: string; name_ar: string; name_en?: string }) =>
    apiRequest<{ dining_area: PosDiningAreaSetupDto }>('/api/v1/tenant/pos/dining-areas', {
      method: 'POST',
      body: payload,
    }),
  createPosTable: (payload: { dining_area_id: string; code: string; name_ar: string; name_en?: string; capacity?: number }) =>
    apiRequest<{ table: Record<string, unknown> }>('/api/v1/tenant/pos/tables', {
      method: 'POST',
      body: payload,
    }),
  setPosPin: (pin: string) =>
    apiRequest<{ user_id: string; has_pin: boolean }>('/api/v1/tenant/pos/pin/set', {
      method: 'POST',
      body: { pin },
    }),

  // Phase 8 — Financial & ZATCA VAT Reports
  getIncomeStatement: (params: { from_date: string; to_date: string; branch_id?: string; cost_center_id?: string }) => {
    const qs = new URLSearchParams({ from_date: params.from_date, to_date: params.to_date });
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    if (params.cost_center_id) qs.set('cost_center_id', params.cost_center_id);
    return apiRequest<IncomeStatementDto>(`/api/v1/tenant/reports/income-statement?${qs.toString()}`);
  },
  getBalanceSheet: (params: { as_of_date: string; branch_id?: string }) => {
    const qs = new URLSearchParams({ as_of_date: params.as_of_date });
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    return apiRequest<BalanceSheetDto>(`/api/v1/tenant/reports/balance-sheet?${qs.toString()}`);
  },
  getCashFlow: (params: { from_date: string; to_date: string; branch_id?: string }) => {
    const qs = new URLSearchParams({ from_date: params.from_date, to_date: params.to_date });
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    return apiRequest<CashFlowStatementDto>(`/api/v1/tenant/reports/cash-flow?${qs.toString()}`);
  },
  getVatReturn: (params: { from_date: string; to_date: string; branch_id?: string }) => {
    const qs = new URLSearchParams({ from_date: params.from_date, to_date: params.to_date });
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    return apiRequest<VatReturnReportDto>(`/api/v1/tenant/reports/vat-return?${qs.toString()}`);
  },
  getBranchesPosReport: (params: { from_date: string; to_date: string; branch_id?: string }) => {
    const qs = new URLSearchParams({ from_date: params.from_date, to_date: params.to_date });
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    return apiRequest<BranchesPosReportDto>(`/api/v1/tenant/reports/branches-pos?${qs.toString()}`);
  },

  // Phase 8 — Print Templates Studio & Gotenberg PDF Downloads
  listPrintTemplates: (documentType?: PrintDocumentType) => {
    const qs = documentType ? `?document_type=${encodeURIComponent(documentType)}` : '';
    return apiRequest<{
      templates: PrintTemplateDto[];
      presets: Array<Omit<PrintTemplateDto, 'id' | 'is_default' | 'is_system'>>;
    }>(`/api/v1/tenant/print-templates${qs}`);
  },
  createPrintTemplate: (payload: {
    document_type: PrintDocumentType;
    name_ar: string;
    name_en: string;
    preset_key?: PrintTemplateDto['preset_key'];
    paper_size?: PrintTemplateDto['paper_size'];
    orientation?: PrintTemplateDto['orientation'];
    language_mode?: PrintTemplateDto['language_mode'];
    is_default?: boolean;
    schema_json: PrintTemplateSchemaDto;
    stamp_file_id?: string | null;
    signature_file_id?: string | null;
  }) =>
    apiRequest<PrintTemplateDto>('/api/v1/tenant/print-templates', {
      method: 'POST',
      body: payload,
    }),
  updatePrintTemplate: (
    id: string,
    payload: Partial<{
      name_ar: string;
      name_en: string;
      preset_key: PrintTemplateDto['preset_key'];
      paper_size: PrintTemplateDto['paper_size'];
      orientation: PrintTemplateDto['orientation'];
      language_mode: PrintTemplateDto['language_mode'];
      is_default: boolean;
      schema_json: PrintTemplateSchemaDto;
      stamp_file_id: string | null;
      signature_file_id: string | null;
    }>
  ) =>
    apiRequest<PrintTemplateDto>(`/api/v1/tenant/print-templates/${id}`, {
      method: 'PUT',
      body: payload,
    }),
  deletePrintTemplate: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/print-templates/${id}`, { method: 'DELETE' }),
  setDefaultPrintTemplate: (id: string) =>
    apiRequest<PrintTemplateDto>(`/api/v1/tenant/print-templates/${id}/set-default`, { method: 'POST' }),
  duplicatePrintTemplate: (id: string) =>
    apiRequest<PrintTemplateDto>(`/api/v1/tenant/print-templates/${id}/duplicate`, { method: 'POST' }),

  downloadInvoicePdf: (invoiceId: string, invoiceNumber: string, templateId?: string) => {
    const qs = templateId ? `?template_id=${encodeURIComponent(templateId)}` : '';
    return downloadAuthenticatedBinary(
      `/api/v1/tenant/print/invoices/${invoiceId}/pdf${qs}`,
      `${invoiceNumber}.pdf`
    );
  },
  downloadQuotePdf: (quoteId: string, quoteNumber: string, templateId?: string) => {
    const qs = templateId ? `?template_id=${encodeURIComponent(templateId)}` : '';
    return downloadAuthenticatedBinary(
      `/api/v1/tenant/print/quotes/${quoteId}/pdf${qs}`,
      `${quoteNumber}.pdf`
    );
  },
  downloadReportPdf: (
    reportType: 'income_statement' | 'balance_sheet' | 'cash_flow' | 'vat_return' | 'branches_pos',
    params: { from_date?: string; to_date?: string; as_of_date?: string; branch_id?: string; template_id?: string }
  ) => {
    const qs = new URLSearchParams();
    if (params.from_date) qs.set('from_date', params.from_date);
    if (params.to_date) qs.set('to_date', params.to_date);
    if (params.as_of_date) qs.set('as_of_date', params.as_of_date);
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    if (params.template_id) qs.set('template_id', params.template_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return downloadAuthenticatedBinary(
      `/api/v1/tenant/print/reports/${reportType}/pdf${suffix}`,
      `${reportType}.pdf`
    );
  },

  // Phase 8 — Smart Excel Import / Export
  downloadExcelTemplate: (dataset: ExcelImportDataset, locale: 'ar' | 'en' = 'ar') =>
    downloadAuthenticatedBinary(
      `/api/v1/tenant/excel/templates/${dataset}?locale=${locale}`,
      `template_${dataset}.xlsx`
    ),
  previewExcelImport: (dataset: ExcelImportDataset, file: File) => {
    const form = new FormData();
    form.append('dataset', dataset);
    form.append('file', file);
    return apiRequest<ExcelImportJobDto>('/api/v1/tenant/excel/import/preview', {
      method: 'POST',
      body: form,
    });
  },
  listExcelImportJobs: () => apiRequest<ExcelImportJobDto[]>('/api/v1/tenant/excel/import/jobs'),
  commitExcelImport: (jobId: string, payload: { skip_errors: boolean; async?: boolean }) =>
    apiRequest<{ job: ExcelImportJobDto; queued: boolean }>(
      `/api/v1/tenant/excel/import/jobs/${jobId}/commit`,
      { method: 'POST', body: payload }
    ),
  exportExcelDataset: (
    dataset: ExcelExportDataset,
    params: { from_date?: string; to_date?: string; as_of_date?: string; branch_id?: string; locale?: 'ar' | 'en' }
  ) => {
    const qs = new URLSearchParams();
    if (params.from_date) qs.set('from_date', params.from_date);
    if (params.to_date) qs.set('to_date', params.to_date);
    if (params.as_of_date) qs.set('as_of_date', params.as_of_date);
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    if (params.locale) qs.set('locale', params.locale);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return downloadAuthenticatedBinary(
      `/api/v1/tenant/excel/export/${dataset}${suffix}`,
      `${dataset}_export.xlsx`
    );
  },

  // Phase 12A — Advanced Multi-Branch Inventory Engine
  getInventoryOverview: (params?: { branch_id?: string; days?: number }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.days) qs.set('days', String(params.days));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<InventoryOverviewDto>(`/api/v1/tenant/inventory/overview${suffix}`);
  },
  listBranchStocks: (params?: { branch_id?: string; health?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.health) qs.set('health', params.health);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ stocks: BranchItemStockDto[] }>(`/api/v1/tenant/inventory/branch-stocks${suffix}`);
  },
  listItemBatches: (params?: { branch_id?: string; item_id?: string; status?: string; expiring_within_days?: number }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.item_id) qs.set('item_id', params.item_id);
    if (params?.status) qs.set('status', params.status);
    if (params?.expiring_within_days !== undefined) qs.set('expiring_within_days', String(params.expiring_within_days));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ batches: ItemBatchDto[] }>(`/api/v1/tenant/inventory/batches${suffix}`);
  },
  createItemBatch: (payload: {
    item_id: string;
    branch_id?: string | null;
    batch_number: string;
    manufacture_date?: string | null;
    expiry_date: string;
    quantity: string;
    unit_cost: string;
    notes?: string;
  }) =>
    apiRequest<{ batch: ItemBatchDto; movement: InventoryMovementDto }>('/api/v1/tenant/inventory/batches', {
      method: 'POST',
      body: payload,
    }),
  createVariantsMatrix: (payload: Record<string, unknown>) =>
    apiRequest<{ parent: ItemDto; variants: ItemDto[] }>('/api/v1/tenant/inventory/items/variants-matrix', {
      method: 'POST',
      body: payload,
    }),
  syncItemBundle: (itemId: string, components: Array<{ component_item_id: string; quantity: string }>) =>
    apiRequest<{ item: ItemDto; available_quantity: string }>(`/api/v1/tenant/inventory/items/${itemId}/bundle`, {
      method: 'PUT',
      body: { components },
    }),

  listStockTransfers: (params?: { status?: string; branch_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ transfers: StockTransferDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/inventory/transfers${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getStockTransfer: (id: string) =>
    apiRequest<{ transfer: StockTransferDto }>(`/api/v1/tenant/inventory/transfers/${id}`),
  createStockTransfer: (payload: {
    from_branch_id: string;
    to_branch_id: string;
    transfer_mode: 'two_step' | 'instant';
    auto_execute?: boolean;
    transfer_date?: string;
    notes?: string;
    lines: Array<{ item_id: string; source_batch_id?: string | null; quantity: string; notes?: string }>;
  }) =>
    apiRequest<{ transfer: StockTransferDto }>('/api/v1/tenant/inventory/transfers', {
      method: 'POST',
      body: payload,
    }),
  shipStockTransfer: (id: string) =>
    apiRequest<{ transfer: StockTransferDto }>(`/api/v1/tenant/inventory/transfers/${id}/ship`, { method: 'POST' }),
  receiveStockTransfer: (id: string) =>
    apiRequest<{ transfer: StockTransferDto }>(`/api/v1/tenant/inventory/transfers/${id}/receive`, { method: 'POST' }),
  cancelStockTransfer: (id: string) =>
    apiRequest<{ transfer: StockTransferDto }>(`/api/v1/tenant/inventory/transfers/${id}/cancel`, { method: 'POST' }),

  listStocktakes: (params?: { status?: string; branch_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ stocktakes: StocktakeDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/inventory/stocktakes${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getStocktake: (id: string) =>
    apiRequest<{ stocktake: StocktakeDto }>(`/api/v1/tenant/inventory/stocktakes/${id}`),
  startStocktake: (payload: {
    branch_id: string;
    scope: 'full' | 'category' | 'partial';
    category_id?: string | null;
    item_ids?: string[];
    notes?: string;
  }) =>
    apiRequest<{ stocktake: StocktakeDto }>('/api/v1/tenant/inventory/stocktakes', {
      method: 'POST',
      body: payload,
    }),
  updateStocktakeCounts: (
    id: string,
    lines: Array<{ line_id?: string; item_id?: string; batch_id?: string | null; counted_qty: string; notes?: string }>
  ) =>
    apiRequest<{ stocktake: StocktakeDto }>(`/api/v1/tenant/inventory/stocktakes/${id}/counts`, {
      method: 'PUT',
      body: { lines },
    }),
  postStocktake: (id: string) =>
    apiRequest<{ stocktake: StocktakeDto }>(`/api/v1/tenant/inventory/stocktakes/${id}/post`, { method: 'POST' }),

  previewBarcodeLabels: (payload: {
    label_size: '50x25mm' | '40x30mm' | 'a4';
    show_company_name: boolean;
    show_item_name: boolean;
    show_price: boolean;
    show_expiry: boolean;
    items: Array<{ item_id: string; quantity: number; expiry_date?: string | null }>;
  }) =>
    apiRequest<{ html: string }>('/api/v1/tenant/inventory/barcode-labels/preview', {
      method: 'POST',
      body: payload,
    }),

  downloadBarcodeLabelsPdf: async (payload: {
    label_size: '50x25mm' | '40x30mm' | 'a4';
    show_company_name: boolean;
    show_item_name: boolean;
    show_price: boolean;
    show_expiry: boolean;
    items: Array<{ item_id: string; quantity: number; expiry_date?: string | null }>;
  }): Promise<void> => {
    const token = getTenantToken();
    const slug = getActiveTenantSlug();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/pdf',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (slug) headers['X-Tenant-Slug'] = slug;

    const res = await fetch(`${API_BASE_URL}/api/v1/tenant/inventory/barcode-labels/pdf`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new TenantApiError('تعذر توليد ملف طباعة الملصقات', res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'barcode-labels.pdf';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },

  // Phase 12B — Cost Centers & Purchasing Cycle
  listCostCenters: (params?: { is_active?: boolean; branch_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.is_active !== undefined) qs.set('is_active', params.is_active ? '1' : '0');
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ cost_centers: CostCenterDto[] }>(`/api/v1/tenant/accounting/cost-centers${suffix}`);
  },
  createCostCenter: (payload: {
    code: string;
    name_ar: string;
    name_en?: string;
    parent_id?: string | null;
    branch_id?: string | null;
    description?: string | null;
    is_active?: boolean;
  }) =>
    apiRequest<{ cost_center: CostCenterDto }>('/api/v1/tenant/accounting/cost-centers', {
      method: 'POST',
      body: payload,
    }),
  updateCostCenter: (id: string, payload: Partial<CostCenterDto>) =>
    apiRequest<{ cost_center: CostCenterDto }>(`/api/v1/tenant/accounting/cost-centers/${id}`, {
      method: 'PUT',
      body: payload,
    }),
  deleteCostCenter: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/accounting/cost-centers/${id}`, { method: 'DELETE' }),

  listPurchaseOrders: (params?: { status?: string; branch_id?: string; contact_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.contact_id) qs.set('contact_id', params.contact_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ orders: PurchaseOrderDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/purchasing/orders${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getPurchaseOrder: (id: string) =>
    apiRequest<{ order: PurchaseOrderDto }>(`/api/v1/tenant/purchasing/orders/${id}`),
  createPurchaseOrder: (payload: Record<string, unknown>) =>
    apiRequest<{ order: PurchaseOrderDto }>('/api/v1/tenant/purchasing/orders', { method: 'POST', body: payload }),
  approvePurchaseOrder: (id: string) =>
    apiRequest<{ order: PurchaseOrderDto }>(`/api/v1/tenant/purchasing/orders/${id}/approve`, { method: 'POST' }),
  cancelPurchaseOrder: (id: string) =>
    apiRequest<{ order: PurchaseOrderDto }>(`/api/v1/tenant/purchasing/orders/${id}/cancel`, { method: 'POST' }),
  convertPurchaseOrderToBill: (id: string, payload?: Record<string, unknown>) =>
    apiRequest<{ bill: PurchaseBillDto }>(`/api/v1/tenant/purchasing/orders/${id}/convert-to-bill`, {
      method: 'POST',
      body: payload ?? {},
    }),
  downloadPurchaseOrderPdf: (id: string, poNumber: string) =>
    downloadAuthenticatedBinary(`/api/v1/tenant/print/purchase-orders/${id}/pdf`, `${poNumber}.pdf`),

  listPurchaseBills: (params?: { status?: string; branch_id?: string; contact_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.contact_id) qs.set('contact_id', params.contact_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ bills: PurchaseBillDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/purchasing/bills${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getPurchaseBill: (id: string) =>
    apiRequest<{ bill: PurchaseBillDto }>(`/api/v1/tenant/purchasing/bills/${id}`),
  createPurchaseBill: (payload: Record<string, unknown>) =>
    apiRequest<{ bill: PurchaseBillDto }>('/api/v1/tenant/purchasing/bills', { method: 'POST', body: payload }),
  postPurchaseBill: (id: string) =>
    apiRequest<{ bill: PurchaseBillDto }>(`/api/v1/tenant/purchasing/bills/${id}/post`, { method: 'POST' }),
  cancelPurchaseBill: (id: string) =>
    apiRequest<{ bill: PurchaseBillDto }>(`/api/v1/tenant/purchasing/bills/${id}/cancel`, { method: 'POST' }),
  downloadPurchaseBillPdf: (id: string, billNumber: string) =>
    downloadAuthenticatedBinary(`/api/v1/tenant/print/purchase-bills/${id}/pdf`, `${billNumber}.pdf`),

  listPurchaseReturns: (params?: { status?: string; branch_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ returns: PurchaseReturnDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/purchasing/returns${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getPurchaseReturn: (id: string) =>
    apiRequest<{ return: PurchaseReturnDto }>(`/api/v1/tenant/purchasing/returns/${id}`),
  createPurchaseReturn: (payload: Record<string, unknown>) =>
    apiRequest<{ return: PurchaseReturnDto }>('/api/v1/tenant/purchasing/returns', { method: 'POST', body: payload }),
  postPurchaseReturn: (id: string) =>
    apiRequest<{ return: PurchaseReturnDto }>(`/api/v1/tenant/purchasing/returns/${id}/post`, { method: 'POST' }),
  cancelPurchaseReturn: (id: string) =>
    apiRequest<{ return: PurchaseReturnDto }>(`/api/v1/tenant/purchasing/returns/${id}/cancel`, { method: 'POST' }),

  // Phase 13 — Tenant User Profile, Signed Avatar & Active Sessions
  getProfile: () => apiRequest<{ profile: TenantUserProfileDto }>('/api/v1/tenant/profile'),
  updateProfile: (payload: {
    name?: string;
    phone?: string | null;
    job_title?: string | null;
    locale?: 'ar' | 'en';
    theme_preference?: 'light' | 'dark' | 'system';
  }) =>
    apiRequest<{ profile: TenantUserProfileDto }>('/api/v1/tenant/profile', {
      method: 'PUT',
      body: payload,
    }),
  uploadProfileAvatar: (file: File) => {
    const formData = new FormData();
    formData.append('avatar', file);
    return apiRequest<{ avatar_file_id: string; avatar_url: string; profile: TenantUserProfileDto }>(
      '/api/v1/tenant/profile/avatar',
      { method: 'POST', body: formData }
    );
  },
  updateProfilePassword: (payload: {
    current_password: string;
    password: string;
    password_confirmation: string;
    revoke_other_sessions?: boolean;
  }) =>
    apiRequest<{ revoked_sessions_count: number }>('/api/v1/tenant/profile/password', {
      method: 'PUT',
      body: payload,
    }),
  listProfileSessions: () =>
    apiRequest<{ sessions: TenantActiveSessionDto[] }>('/api/v1/tenant/profile/sessions'),
  revokeProfileSession: (tokenId: string) =>
    apiRequest<null>(`/api/v1/tenant/profile/sessions/${tokenId}`, { method: 'DELETE' }),
  revokeOtherProfileSessions: () =>
    apiRequest<{ revoked_count: number }>('/api/v1/tenant/profile/sessions/revoke-others', {
      method: 'POST',
    }),

  // Phase 13 & 17 — Tenant Subscription, Hybrid Plan Changes & Direct Invoice Payment
  listBillingInvoices: () =>
    apiRequest<{
      invoices: TenantBillingInvoiceDto[];
      subscription?: TenantSubscriptionDto | null;
    }>('/api/v1/tenant/billing/invoices'),
  getBillingOverview: () =>
    apiRequest<TenantBillingOverviewDto>('/api/v1/tenant/billing/overview'),
  submitPlanChangeRequest: (payload: {
    requested_plan_id: string;
    billing_cycle: 'monthly' | 'yearly';
    tenant_notes?: string;
    request_custom_quote?: boolean;
  }) =>
    apiRequest<{
      request: PlanChangeRequestDto;
      invoice: TenantBillingInvoiceDto | null;
      payment_url: string | null;
      immediate_payment_required: boolean;
      evaluation: PlanChangeEvaluationDto;
    }>('/api/v1/tenant/billing/plan-change-requests', {
      method: 'POST',
      body: payload,
    }),
  cancelPlanChangeRequest: (requestId: string) =>
    apiRequest<{ request: PlanChangeRequestDto }>(
      `/api/v1/tenant/billing/plan-change-requests/${requestId}/cancel`,
      { method: 'POST' }
    ),
  getBillingInvoice: (invoiceId: string) =>
    apiRequest<TenantBillingInvoiceDetailDto>(`/api/v1/tenant/billing/invoices/${invoiceId}`),
  payBillingInvoice: (
    invoiceId: string,
    payload: { gateway_code: string; simulate_result?: 'paid' | 'failed'; idempotency_key?: string },
    idempotencyKey?: string
  ) =>
    apiRequest<{
      invoice: TenantBillingInvoiceDto;
      paid: boolean;
      idempotent_replay: boolean;
      message: string;
    }>(`/api/v1/tenant/billing/invoices/${invoiceId}/pay`, {
      method: 'POST',
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
      body: payload,
    }),
  uploadBillingInvoiceReceipt: async (
    invoiceId: string,
    file: File
  ): Promise<{ invoice: TenantBillingInvoiceDto }> => {
    const form = new FormData();
    form.append('receipt', file);
    return apiRequest<{ invoice: TenantBillingInvoiceDto }>(
      `/api/v1/tenant/billing/invoices/${invoiceId}/bank-receipt`,
      {
        method: 'POST',
        body: form,
      }
    );
  },
  downloadBillingInvoicePdf: (invoiceId: string, invoiceNumber: string) =>
    downloadAuthenticatedBinary(`/api/v1/tenant/billing/invoices/${invoiceId}/pdf`, `${invoiceNumber}.pdf`),
};

export interface TenantUserProfileDto {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  job_title?: string | null;
  locale: 'ar' | 'en';
  theme_preference: 'light' | 'dark' | 'system';
  avatar_file_id?: string | null;
  avatar_url?: string | null;
  default_branch_id?: string | null;
  default_branch?: { id: string; code: string; name_ar: string; name_en: string } | null;
  roles: TenantRoleRef[];
  can_override_pos: boolean;
  has_pos_pin: boolean;
  active_sessions_count: number;
}

export interface TenantActiveSessionDto {
  id: string;
  name: string;
  device_label: string;
  device_type: 'desktop' | 'mobile' | 'tablet' | string;
  ip_address?: string | null;
  last_used_at?: string | null;
  created_at?: string | null;
  is_current: boolean;
}

export interface TenantSubscriptionDto {
  id: string;
  billing_cycle: 'monthly' | 'yearly';
  status: 'trial' | 'active' | 'past_due' | 'cancelled' | 'expired';
  price_amount: string;
  currency: string;
  starts_at: string;
  ends_at: string;
  auto_renew: boolean;
  plan?: { id: string; code: string; name_ar: string; name_en: string; price_monthly?: string; price_yearly?: string; currency?: string; preset_type?: string } | null;
}

export interface TenantBillingInvoiceDto {
  id: string;
  invoice_number: string;
  status: 'draft' | 'issued' | 'paid' | 'overdue' | 'void';
  invoice_purpose?: 'subscription' | 'renewal' | 'plan_change' | 'custom';
  billing_cycle?: 'monthly' | 'yearly';
  plan_change_request_id?: string | null;
  issue_date: string;
  due_date: string;
  paid_at?: string | null;
  currency: string;
  subtotal: string;
  tax_rate: string;
  tax_amount: string;
  total: string;
  recipient_email: string;
  payment_gateway_code?: string | null;
  payment_reference?: string | null;
  reminder_count?: number;
  last_reminded_at?: string | null;
  bank_transfer_status?: 'pending_review' | 'approved' | 'rejected' | null;
  bank_receipt_original_name?: string | null;
  bank_rejection_reason?: string | null;
  has_bank_receipt?: boolean;
  payment_url?: string;
  line_items: Array<{
    description_ar: string;
    description_en: string;
    quantity: string;
    unit_price: string;
    subtotal?: string;
    total?: string;
  }>;
  notes_ar?: string | null;
  notes_en?: string | null;
  plan?: { id: string; code: string; name_ar: string; name_en: string } | null;
  plan_change_request?: { id: string; request_number: string; status: string; change_type: string } | null;
}

export interface QuotaConflictDto {
  metric: 'users' | 'branches' | 'registers' | 'storage_mb' | string;
  current: number;
  target_limit: number;
}

export interface PlanChangeEvaluationDto {
  change_type: 'upgrade' | 'downgrade' | 'preset_switch' | 'custom_request';
  approval_mode: 'auto_self_serve' | 'admin_review';
  current_price: string;
  target_price: string;
  price_delta: string;
  currency: string;
  quota_conflicts: QuotaConflictDto[];
  allow_self_serve_upgrades: boolean;
  has_custom_overrides: boolean;
  preset_differs: boolean;
}

export interface AvailablePlanDto {
  id: string;
  code: string;
  preset_type?: string;
  name_ar: string;
  name_en: string;
  description_ar?: string | null;
  description_en?: string | null;
  price_monthly: string;
  price_yearly: string;
  currency: string;
  quotas: {
    max_users?: number;
    max_branches?: number;
    max_registers?: number;
    max_storage_mb?: number;
  };
  features: Record<string, boolean>;
  is_current: boolean;
  evaluation_monthly: PlanChangeEvaluationDto;
  evaluation_yearly: PlanChangeEvaluationDto;
}

export interface PlanChangeRequestDto {
  id: string;
  request_number: string;
  billing_cycle: 'monthly' | 'yearly';
  change_type: 'upgrade' | 'downgrade' | 'preset_switch' | 'custom_request';
  approval_mode: 'auto_self_serve' | 'admin_review';
  status: 'pending' | 'approved_awaiting_payment' | 'completed' | 'rejected' | 'cancelled';
  quota_conflicts: QuotaConflictDto[];
  custom_price_override?: string | null;
  tenant_notes?: string | null;
  admin_notes?: string | null;
  rejection_reason?: string | null;
  platform_invoice_id?: string | null;
  payment_url?: string | null;
  reviewed_at?: string | null;
  completed_at?: string | null;
  created_at: string;
  current_plan?: { id: string; code: string; name_ar: string; name_en: string } | null;
  requested_plan?: { id: string; code: string; name_ar: string; name_en: string; price_monthly?: string; price_yearly?: string; currency?: string } | null;
  platform_invoice?: { id: string; invoice_number: string; status: string; total: string; currency: string; paid_at?: string | null; bank_transfer_status?: string | null } | null;
}

export interface TenantBillingOverviewDto {
  tenant_status: string;
  current_plan?: { id: string; code: string; name_ar: string; name_en: string } | null;
  subscription?: TenantSubscriptionDto | null;
  expiry_date?: string | null;
  days_remaining?: number | null;
  quotas: TenantBootstrap['quotas'];
  allow_self_serve_upgrades: boolean;
  available_plans: AvailablePlanDto[];
  plan_change_requests: PlanChangeRequestDto[];
  open_invoices: TenantBillingInvoiceDto[];
}

export interface TenantPaymentGatewayOptionDto {
  code: string;
  name_ar: string;
  name_en: string;
  description_ar?: string | null;
  description_en?: string | null;
  is_default: boolean;
  mode: 'sandbox' | 'live' | string;
  supported_currencies: string[];
  public_config: Record<string, string | boolean | number | null>;
}

export interface TenantBillingInvoiceDetailDto {
  invoice: TenantBillingInvoiceDto;
  payment_url: string;
  payment_gateways: TenantPaymentGatewayOptionDto[];
}
