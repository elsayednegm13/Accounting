import type { PaginationMeta } from './client';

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
    billing_only?: boolean;
    is_readonly?: boolean;
    unpaid_invoice_id?: string | null;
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

export interface UnifiedWorkspaceSummaryDto {
  id: string;
  slug: string;
  name: string;
  name_ar: string;
  name_en: string;
  status: 'trial' | 'active' | 'grace' | 'readonly' | 'suspended';
  billing_only: boolean;
  is_readonly: boolean;
}

export interface UnifiedLoginAuthenticatedDto {
  mode: 'authenticated';
  token_type: string;
  token: string;
  billing_only: boolean;
  is_readonly: boolean;
  unpaid_invoice_id: string | null;
  tenant: {
    id: string;
    name: string;
    name_ar?: string;
    name_en?: string;
    slug: string;
    status: 'trial' | 'active' | 'grace' | 'readonly' | 'suspended';
    billing_only?: boolean;
    is_readonly?: boolean;
    unpaid_invoice_id?: string | null;
  };
  user: {
    id: string;
    tenant_id?: string;
    name: string;
    email: string;
  };
}

export interface UnifiedLoginSelectWorkspaceDto {
  mode: 'select_workspace';
  selection_token: string;
  expires_in_seconds: number;
  workspaces: UnifiedWorkspaceSummaryDto[];
}

export type UnifiedLoginResponseDto =
  | UnifiedLoginAuthenticatedDto
  | UnifiedLoginSelectWorkspaceDto;

