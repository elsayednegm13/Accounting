export type WebLocale = 'ar' | 'en';
export type BillingCycle = 'monthly' | 'yearly';

export interface BilingualSection<T> {
  ar: T;
  en: T;
  meta?: Record<string, unknown>;
}

export interface BrandingMeta {
  primary_color?: string;
  secondary_color?: string;
  accent_color?: string;
  logo_url?: string | null;
  logo_light_url?: string | null;
  logo_dark_url?: string | null;
  favicon_url?: string | null;
  og_image_url?: string | null;
  radius?: string;
  vat_number?: string;
  cr_number?: string;
  website_url?: string;
  support_email?: string;
  [key: string]: unknown;
}

export interface PublicPlan {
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
  sort_order: number;
  quotas: Record<string, number>;
  features: Record<string, boolean>;
}

export interface BrandingContent {
  platform_name: string;
  tagline: string;
}

export interface HeroContent {
  badge?: string;
  title?: string;
  subtitle?: string;
  primary_cta?: string;
  secondary_cta?: string;
  highlights?: string[];
}

export interface FeatureListContent {
  title?: string;
  items?: Array<{ title: string; description: string }>;
}

export interface ModuleListContent {
  title?: string;
  items?: Array<{ key: string; title: string; description: string }>;
}

export interface FaqListContent {
  title?: string;
  items?: Array<{ question: string; answer: string }>;
}

export interface FooterContent {
  copyright?: string;
  address?: string;
  email?: string;
  phone?: string;
}

export interface SeoContent {
  title?: string;
  description?: string;
}

export interface PublicSeoConfig {
  meta_title_ar: string;
  meta_title_en: string;
  meta_description_ar: string;
  meta_description_en: string;
  keywords_ar: string;
  keywords_en: string;
  canonical_base_url: string;
  og_image_url: string | null;
  twitter_handle: string;
  google_site_verification: string;
  robots_index: boolean;
}

export interface ContactFormContent {
  auto_reply?: string;
}

export interface ContactFormConfigMeta {
  show_company_field?: boolean;
  show_phone_field?: boolean;
  show_branches_field?: boolean;
  show_employees_field?: boolean;
  show_plan_selector?: boolean;
  notification_email?: string;
}

export interface CmsSectionVisibility {
  hero: boolean;
  trust_bar: boolean;
  sectors: boolean;
  features: boolean;
  modules: boolean;
  pricing: boolean;
  how_it_works: boolean;
  faq: boolean;
  contact: boolean;
  final_cta: boolean;
}

export interface CmsMediaMap {
  hero_image: string | null;
  sector_retail: string | null;
  sector_pharmacy: string | null;
  sector_fnb: string | null;
  sector_services: string | null;
  og_image: string | null;
}

export interface PublicBrandingSection extends BilingualSection<BrandingContent> {
  meta?: BrandingMeta;
  logo_light_url?: string | null;
  logo_dark_url?: string | null;
  favicon_url?: string | null;
  og_image_url?: string | null;
}

export interface PublicSitePayload {
  branding: PublicBrandingSection;
  seo?: Partial<PublicSeoConfig>;
  cms: {
    hero: BilingualSection<HeroContent>;
    features: BilingualSection<FeatureListContent>;
    modules: BilingualSection<ModuleListContent>;
    faq: BilingualSection<FaqListContent>;
    footer: BilingualSection<FooterContent>;
    seo: BilingualSection<SeoContent>;
    visibility?: Partial<CmsSectionVisibility>;
    media?: Partial<CmsMediaMap>;
  };
  contact_form?: BilingualSection<ContactFormContent>;
  contact_form_config?: BilingualSection<ContactFormContent>;
  plans: PublicPlan[];
}

export interface PublicPaymentGateway {
  code: string;
  name_ar: string;
  name_en: string;
  description_ar: string | null;
  description_en: string | null;
  is_default: boolean;
  mode: string;
  supported_currencies: string[];
  public_config: Record<string, unknown>;
}

export interface PublicCheckoutOptions {
  vat_rate: string;
  plans: PublicPlan[];
  gateways: PublicPaymentGateway[];
}

export interface CheckoutSessionRecord {
  id: string;
  session_token: string;
  plan_id: string;
  billing_cycle: BillingCycle;
  gateway_code: string;
  status: string;
  currency: string;
  subtotal: string;
  tax_rate: string;
  tax_amount: string;
  total: string;
  payer_name?: string | null;
  payer_email?: string | null;
  payer_phone?: string | null;
  bank_receipt_original_name?: string | null;
  plan?: Partial<PublicPlan>;
}

export interface CreateCheckoutSessionResult {
  session: CheckoutSessionRecord;
  payment_instructions: Record<string, unknown>;
  idempotent_replay: boolean;
}

export interface ConfirmCheckoutSessionResult {
  session: CheckoutSessionRecord;
  onboarding_token: string | null;
  onboarding_url: string | null;
  paid: boolean;
  message: string;
}

export interface SlugAvailabilityResult {
  slug: string;
  available: boolean;
  reason: 'invalid_format' | 'reserved' | 'taken' | null;
}

export interface CompleteOnboardingResult {
  tenant: {
    id: string;
    name: string;
    slug: string;
    status: string;
  };
  tenant_slug: string;
  portal_url: string;
  handoff_url: string;
  handoff_token: string;
  invoice_number: string;
  invoice_id: string;
  subscription_id: string;
}

export interface CreatedContactLead {
  id: string;
  lead_number: string;
  inquiry_type: string;
  status: string;
  name: string;
  email: string;
}

export interface ContactSubmissionPayload {
  requester_name: string;
  requester_email: string;
  requester_phone?: string;
  requester_company?: string;
  department: 'sales' | 'technical' | 'billing' | 'accounting_support' | 'general';
  subject: string;
  message: string;
}

export interface CreatedWebsiteTicket {
  id: string;
  ticket_number: string;
  source: string;
  department: string;
  status: string;
  subject: string;
}

export interface QuoteRequestSubmissionPayload {
  inquiry_type?: 'quote_request' | 'demo_request' | 'enterprise_inquiry';
  name: string;
  email: string;
  phone?: string;
  company_name?: string;
  employees_count?: string;
  branches_count?: number;
  interested_plan_id?: string;
  subject?: string;
  message: string;
}
