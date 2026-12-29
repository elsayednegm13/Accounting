import type { DeploymentPresetKey } from './client';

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

export type CmsMediaSlot =
  | 'logo_light'
  | 'logo_dark'
  | 'favicon'
  | 'og_image'
  | 'hero_image'
  | 'sector_retail'
  | 'sector_pharmacy'
  | 'sector_fnb'
  | 'sector_services';

export interface CmsMediaUploadResult {
  slot: CmsMediaSlot;
  url: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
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
