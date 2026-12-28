import { buildThemeCssVariables, calculateLineItem, toDecimal } from '@accounting/shared';
import {
  DEFAULT_CHECKOUT_OPTIONS,
  DEFAULT_CMS_MEDIA,
  DEFAULT_CMS_VISIBILITY,
  DEFAULT_CONTACT_FORM_META,
  DEFAULT_PUBLIC_SITE_PAYLOAD,
} from './default-site-payload';
import type {
  BillingCycle,
  CheckoutSessionRecord,
  CmsMediaMap,
  CmsSectionVisibility,
  CompleteOnboardingResult,
  ConfirmCheckoutSessionResult,
  ContactFormConfigMeta,
  ContactSubmissionPayload,
  CreateCheckoutSessionResult,
  CreatedContactLead,
  CreatedWebsiteTicket,
  PublicCheckoutOptions,
  PublicSitePayload,
  QuoteRequestSubmissionPayload,
  SlugAvailabilityResult,
  WebLocale,
} from './types';

export { asGccCurrency } from '@accounting/shared';

export function getPublicApiBaseUrl(): string {
  if (typeof window === 'undefined') {
    return (
      process.env.API_INTERNAL_BASE_URL?.replace(/\/+$/, '') ||
      process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, '') ||
      'http://127.0.0.1:8000/api/v1'
    );
  }
  return (
    process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, '') ||
    'http://127.0.0.1:8000/api/v1'
  );
}

export function getTenantPortalBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_TENANT_PORTAL_URL?.replace(/\/+$/, '') ||
    'http://localhost:5175'
  );
}

export function getTenantBaseDomain(): string {
  return (
    process.env.NEXT_PUBLIC_TENANT_BASE_DOMAIN ||
    process.env.NEXT_PUBLIC_BASE_DOMAIN ||
    'accounting.sa'
  );
}

export function resolveSiteVisibility(site: PublicSitePayload): CmsSectionVisibility {
  const raw = site.cms.visibility ?? {};
  return {
    hero: raw.hero !== false,
    trust_bar: raw.trust_bar !== false,
    sectors: raw.sectors !== false,
    features: raw.features !== false,
    modules: raw.modules !== false,
    pricing: raw.pricing !== false,
    how_it_works: raw.how_it_works !== false,
    faq: raw.faq !== false,
    contact: raw.contact !== false,
    final_cta: raw.final_cta !== false,
  };
}

export function resolveSiteMedia(site: PublicSitePayload): CmsMediaMap {
  const raw = site.cms.media ?? {};
  return {
    hero_image: raw.hero_image ?? DEFAULT_CMS_MEDIA.hero_image,
    sector_retail: raw.sector_retail ?? DEFAULT_CMS_MEDIA.sector_retail,
    sector_pharmacy: raw.sector_pharmacy ?? DEFAULT_CMS_MEDIA.sector_pharmacy,
    sector_fnb: raw.sector_fnb ?? DEFAULT_CMS_MEDIA.sector_fnb,
    sector_services: raw.sector_services ?? DEFAULT_CMS_MEDIA.sector_services,
  };
}

export function resolveBrandLogo(site: PublicSitePayload, dark: boolean): string | null {
  const meta = site.branding.meta;
  const lightLogo = site.branding.logo_light_url ?? meta?.logo_light_url ?? meta?.logo_url ?? null;
  const darkLogo = site.branding.logo_dark_url ?? meta?.logo_dark_url ?? null;
  if (dark) {
    return (darkLogo || lightLogo) ?? null;
  }
  return lightLogo ?? null;
}

export function resolveBrandFavicon(site: PublicSitePayload): string | null {
  return site.branding.favicon_url ?? site.branding.meta?.favicon_url ?? null;
}

export function calculateSubscriptionPricing(
  subtotalInput: string | number,
  vatRateInput: string | number = '15'
): { subtotal: string; taxAmount: string; total: string; taxRate: string } {
  const computed = calculateLineItem({
    quantity: '1',
    unitPrice: String(subtotalInput || '0'),
    discountType: 'none',
    discountValue: '0',
    taxRate: String(vatRateInput || '15'),
    taxInclusive: false,
  });

  return {
    subtotal: computed.subtotal,
    taxAmount: computed.taxAmount,
    total: computed.total,
    taxRate: toDecimal(String(vatRateInput || '15')).toDecimalPlaces(2).toString(),
  };
}

export function calculateYearlySavingsPercent(monthlyPrice: string, yearlyPrice: string): number {
  try {
    const monthly = toDecimal(monthlyPrice || '0');
    const yearly = toDecimal(yearlyPrice || '0');
    const fullYear = monthly.mul(12);
    if (fullYear.lte(0) || yearly.gte(fullYear)) {
      return 0;
    }
    const savedRatio = fullYear.minus(yearly).div(fullYear).mul(100);
    return Math.round(savedRatio.toNumber());
  } catch {
    return 0;
  }
}

export function applySiteBrandingToDocument(
  site: PublicSitePayload,
  locale: WebLocale,
  dark: boolean
): void {
  if (typeof document === 'undefined') {
    return;
  }
  const root = document.documentElement;
  root.dir = locale === 'ar' ? 'rtl' : 'ltr';
  root.lang = locale;
  root.classList.toggle('dark', dark);

  const meta = (site.branding.meta ?? {}) as Record<string, string | undefined>;
  const themeSet = buildThemeCssVariables({
    primary: meta.primary_color || '#0F766E',
    accent: meta.accent_color || '#0284C7',
    radius: meta.radius || '0.75rem',
  });
  const activeVars = dark ? themeSet.dark : themeSet.light;
  Object.entries(activeVars).forEach(([key, value]) => {
    root.style.setProperty(key, value);
  });

  const faviconUrl = resolveBrandFavicon(site);
  if (faviconUrl && document.head) {
    let iconLink = document.head.querySelector<HTMLLinkElement>('link[data-cms-favicon="true"]');
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      iconLink.setAttribute('data-cms-favicon', 'true');
      document.head.appendChild(iconLink);
    }
    iconLink.href = faviconUrl;
  }
}

export function resolveContactFormConfig(site: PublicSitePayload): {
  autoReplyAr: string;
  autoReplyEn: string;
  meta: Required<ContactFormConfigMeta>;
} {
  const raw = site.contact_form_config ?? site.contact_form;
  const metaRaw = (raw?.meta ?? {}) as ContactFormConfigMeta;

  return {
    autoReplyAr:
      raw?.ar?.auto_reply ||
      DEFAULT_PUBLIC_SITE_PAYLOAD.contact_form_config!.ar.auto_reply!,
    autoReplyEn:
      raw?.en?.auto_reply ||
      DEFAULT_PUBLIC_SITE_PAYLOAD.contact_form_config!.en.auto_reply!,
    meta: {
      show_company_field: metaRaw.show_company_field ?? DEFAULT_CONTACT_FORM_META.show_company_field,
      show_phone_field: metaRaw.show_phone_field ?? DEFAULT_CONTACT_FORM_META.show_phone_field,
      show_branches_field: metaRaw.show_branches_field ?? DEFAULT_CONTACT_FORM_META.show_branches_field,
      show_employees_field: metaRaw.show_employees_field ?? DEFAULT_CONTACT_FORM_META.show_employees_field,
      show_plan_selector: metaRaw.show_plan_selector ?? DEFAULT_CONTACT_FORM_META.show_plan_selector,
      notification_email: metaRaw.notification_email ?? DEFAULT_CONTACT_FORM_META.notification_email,
    },
  };
}

/**
 * Fetches live branding, CMS, visibility, uploaded media, contact form config,
 * and public plans from the Laravel Redis-cached endpoint.
 */
export async function fetchPublicSite(): Promise<PublicSitePayload> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);

    const response = await fetch(`${getPublicApiBaseUrl()}/public/site`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) {
      return DEFAULT_PUBLIC_SITE_PAYLOAD;
    }

    const json = (await response.json()) as { success?: boolean; data?: Partial<PublicSitePayload> };
    if (!json?.success || !json.data) {
      return DEFAULT_PUBLIC_SITE_PAYLOAD;
    }

    const incomingContact = json.data.contact_form_config ?? json.data.contact_form;
    const mergedMeta = {
      ...DEFAULT_PUBLIC_SITE_PAYLOAD.branding.meta,
      ...(json.data.branding?.meta ?? {}),
    };
    const logoLightUrl =
      json.data.branding?.logo_light_url ?? mergedMeta.logo_light_url ?? mergedMeta.logo_url ?? null;
    const logoDarkUrl = json.data.branding?.logo_dark_url ?? mergedMeta.logo_dark_url ?? null;
    const faviconUrl = json.data.branding?.favicon_url ?? mergedMeta.favicon_url ?? null;

    return {
      branding: {
        ar: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.branding.ar, ...(json.data.branding?.ar ?? {}) },
        en: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.branding.en, ...(json.data.branding?.en ?? {}) },
        meta: {
          ...mergedMeta,
          logo_light_url: logoLightUrl,
          logo_url: logoLightUrl,
          logo_dark_url: logoDarkUrl,
          favicon_url: faviconUrl,
        },
        logo_light_url: logoLightUrl,
        logo_dark_url: logoDarkUrl,
        favicon_url: faviconUrl,
      },
      cms: {
        hero: {
          ar: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms.hero.ar, ...(json.data.cms?.hero?.ar ?? {}) },
          en: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms.hero.en, ...(json.data.cms?.hero?.en ?? {}) },
          meta: json.data.cms?.hero?.meta,
        },
        features: {
          ar: json.data.cms?.features?.ar?.items?.length
            ? json.data.cms.features.ar
            : DEFAULT_PUBLIC_SITE_PAYLOAD.cms.features.ar,
          en: json.data.cms?.features?.en?.items?.length
            ? json.data.cms.features.en
            : DEFAULT_PUBLIC_SITE_PAYLOAD.cms.features.en,
          meta: json.data.cms?.features?.meta,
        },
        modules: {
          ar: json.data.cms?.modules?.ar?.items?.length
            ? json.data.cms.modules.ar
            : DEFAULT_PUBLIC_SITE_PAYLOAD.cms.modules.ar,
          en: json.data.cms?.modules?.en?.items?.length
            ? json.data.cms.modules.en
            : DEFAULT_PUBLIC_SITE_PAYLOAD.cms.modules.en,
          meta: json.data.cms?.modules?.meta,
        },
        faq: {
          ar: json.data.cms?.faq?.ar?.items?.length
            ? json.data.cms.faq.ar
            : DEFAULT_PUBLIC_SITE_PAYLOAD.cms.faq.ar,
          en: json.data.cms?.faq?.en?.items?.length
            ? json.data.cms.faq.en
            : DEFAULT_PUBLIC_SITE_PAYLOAD.cms.faq.en,
          meta: json.data.cms?.faq?.meta,
        },
        footer: {
          ar: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms.footer.ar, ...(json.data.cms?.footer?.ar ?? {}) },
          en: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms.footer.en, ...(json.data.cms?.footer?.en ?? {}) },
          meta: json.data.cms?.footer?.meta,
        },
        seo: {
          ar: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms.seo.ar, ...(json.data.cms?.seo?.ar ?? {}) },
          en: { ...DEFAULT_PUBLIC_SITE_PAYLOAD.cms.seo.en, ...(json.data.cms?.seo?.en ?? {}) },
          meta: json.data.cms?.seo?.meta,
        },
        visibility: {
          ...DEFAULT_CMS_VISIBILITY,
          ...(json.data.cms?.visibility ?? {}),
        },
        media: {
          ...DEFAULT_CMS_MEDIA,
          ...(json.data.cms?.media ?? {}),
        },
      },
      contact_form: incomingContact ?? DEFAULT_PUBLIC_SITE_PAYLOAD.contact_form,
      contact_form_config: incomingContact ?? DEFAULT_PUBLIC_SITE_PAYLOAD.contact_form_config,
      plans:
        Array.isArray(json.data.plans) && json.data.plans.length > 0
          ? json.data.plans
          : DEFAULT_PUBLIC_SITE_PAYLOAD.plans,
    };
  } catch {
    return DEFAULT_PUBLIC_SITE_PAYLOAD;
  }
}

export async function submitPublicContact(
  payload: ContactSubmissionPayload
): Promise<CreatedWebsiteTicket> {
  const response = await fetch(`${getPublicApiBaseUrl()}/public/contact`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    data?: { ticket?: CreatedWebsiteTicket };
  } | null;

  if (!response.ok || !json?.success || !json.data?.ticket) {
    throw new Error(json?.message || `تعذر إرسال الطلب (${response.status})`);
  }

  return json.data.ticket;
}

export async function submitPublicQuoteRequest(
  payload: QuoteRequestSubmissionPayload
): Promise<CreatedContactLead> {
  const response = await fetch(`${getPublicApiBaseUrl()}/public/quote-requests`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    data?: { lead?: CreatedContactLead };
  } | null;

  if (!response.ok || !json?.success || !json.data?.lead) {
    throw new Error(json?.message || `تعذر إرسال طلب عرض السعر (${response.status})`);
  }

  return json.data.lead;
}

export async function fetchCheckoutOptions(): Promise<PublicCheckoutOptions> {
  try {
    const response = await fetch(`${getPublicApiBaseUrl()}/public/checkout/options`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });

    const json = (await response.json().catch(() => null)) as {
      success?: boolean;
      data?: Partial<PublicCheckoutOptions>;
    } | null;

    if (!response.ok || !json?.success || !json.data) {
      return DEFAULT_CHECKOUT_OPTIONS;
    }

    return {
      vat_rate: json.data.vat_rate ?? DEFAULT_CHECKOUT_OPTIONS.vat_rate,
      plans:
        Array.isArray(json.data.plans) && json.data.plans.length > 0
          ? json.data.plans
          : DEFAULT_CHECKOUT_OPTIONS.plans,
      gateways:
        Array.isArray(json.data.gateways) && json.data.gateways.length > 0
          ? json.data.gateways
          : DEFAULT_CHECKOUT_OPTIONS.gateways,
    };
  } catch {
    return DEFAULT_CHECKOUT_OPTIONS;
  }
}

export async function createCheckoutSession(
  payload: {
    plan_id: string;
    billing_cycle: BillingCycle;
    gateway_code: string;
    payer_name?: string;
    payer_email?: string;
    payer_phone?: string;
    locale: WebLocale;
  },
  idempotencyKey: string
): Promise<CreateCheckoutSessionResult> {
  const response = await fetch(`${getPublicApiBaseUrl()}/public/checkout/sessions`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({ ...payload, idempotency_key: idempotencyKey }),
  });

  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    data?: CreateCheckoutSessionResult;
  } | null;

  if (!response.ok || !json?.success || !json.data?.session) {
    throw new Error(json?.message || `تعذر بدء عملية الدفع (${response.status})`);
  }

  return json.data;
}

export async function confirmCheckoutSession(
  sessionToken: string,
  payload: {
    payer_name?: string;
    payer_email?: string;
    payer_phone?: string;
  }
): Promise<ConfirmCheckoutSessionResult> {
  const response = await fetch(
    `${getPublicApiBaseUrl()}/public/checkout/sessions/${encodeURIComponent(sessionToken)}/confirm`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );

  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    data?: ConfirmCheckoutSessionResult;
  } | null;

  if (!response.ok || !json?.success || !json.data) {
    throw new Error(json?.message || `تعذر تأكيد الدفع (${response.status})`);
  }

  return json.data;
}

export async function uploadCheckoutBankReceipt(
  sessionToken: string,
  payload: {
    payer_name: string;
    payer_email: string;
    payer_phone?: string;
    receipt: File;
  }
): Promise<CheckoutSessionRecord> {
  const formData = new FormData();
  formData.append('payer_name', payload.payer_name);
  formData.append('payer_email', payload.payer_email);
  if (payload.payer_phone) {
    formData.append('payer_phone', payload.payer_phone);
  }
  formData.append('receipt', payload.receipt);

  const response = await fetch(
    `${getPublicApiBaseUrl()}/public/checkout/sessions/${encodeURIComponent(sessionToken)}/bank-receipt`,
    {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: formData,
    }
  );

  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    data?: { session?: CheckoutSessionRecord };
  } | null;

  if (!response.ok || !json?.success || !json.data?.session) {
    throw new Error(json?.message || `تعذر رفع إيصال التحويل (${response.status})`);
  }

  return json.data.session;
}

export async function checkOnboardingSlug(slug: string): Promise<SlugAvailabilityResult> {
  const response = await fetch(
    `${getPublicApiBaseUrl()}/public/onboarding/check-slug?slug=${encodeURIComponent(slug)}`,
    {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    }
  );

  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: SlugAvailabilityResult;
  } | null;

  if (!response.ok || !json?.success || !json.data) {
    return { slug, available: false, reason: 'invalid_format' };
  }

  return json.data;
}

export async function completeOnboarding(payload: {
  onboarding_token: string;
  company_name: string;
  company_name_ar?: string;
  company_name_en?: string;
  slug: string;
  industry_template:
    | 'services'
    | 'retail'
    | 'pharmacy'
    | 'fnb'
    | 'services_startup'
    | 'retail_pos'
    | 'fnb_restaurant';
  locale: WebLocale;
  currency?: string;
  vat_number?: string;
  cr_number?: string;
  admin_name: string;
  admin_email: string;
  admin_password: string;
}): Promise<CompleteOnboardingResult> {
  const response = await fetch(`${getPublicApiBaseUrl()}/public/onboarding/complete`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const json = (await response.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    errors?: Record<string, string[]>;
    data?: CompleteOnboardingResult;
  } | null;

  if (!response.ok || !json?.success || !json.data) {
    const firstErr = json?.errors ? Object.values(json.errors)[0]?.[0] : undefined;
    throw new Error(firstErr || json?.message || `تعذر إكمال تأسيس المنشأة (${response.status})`);
  }

  return json.data;
}
