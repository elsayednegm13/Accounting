export interface PublicPlatformBranding {
  name_ar: string;
  name_en: string;
  tagline_ar: string;
  tagline_en: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  radius: string;
  logo_light_url: string | null;
  logo_dark_url: string | null;
  favicon_url: string | null;
  og_image_url: string | null;
  website_url: string;
  support_email: string;
}

export const DEFAULT_PLATFORM_BRANDING: PublicPlatformBranding = {
  name_ar: 'أكيورا ستور',
  name_en: 'Accura Store',
  tagline_ar: 'منظومة المحاسبة والمخزون ونقاط البيع السحابية المتكاملة',
  tagline_en: 'Cloud Accounting, Inventory & POS Platform',
  primary_color: '#0F766E',
  secondary_color: '#0284C7',
  accent_color: '#0284C7',
  radius: '0.75rem',
  logo_light_url: null,
  logo_dark_url: null,
  favicon_url: null,
  og_image_url: '/images/accura-og-banner.jpg',
  website_url: 'https://store-accura.com',
  support_email: 'support@store-accura.com',
};

const BRANDING_CACHE_TTL_MS = 60_000;

let cachedBranding: PublicPlatformBranding = { ...DEFAULT_PLATFORM_BRANDING };
let cachedAtMs = 0;
let cachedEndpoint = '';
let inflightPromise: Promise<PublicPlatformBranding> | null = null;
const listeners = new Set<(branding: PublicPlatformBranding) => void>();

function notifyBrandingListeners(): void {
  listeners.forEach((listener) => {
    try {
      listener(cachedBranding);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function normalizePlatformBranding(
  raw: Partial<PublicPlatformBranding> | null | undefined
): PublicPlatformBranding {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PLATFORM_BRANDING };
  }

  return {
    name_ar:
      typeof raw.name_ar === 'string' && raw.name_ar.trim() !== ''
        ? raw.name_ar.trim()
        : DEFAULT_PLATFORM_BRANDING.name_ar,
    name_en:
      typeof raw.name_en === 'string' && raw.name_en.trim() !== ''
        ? raw.name_en.trim()
        : DEFAULT_PLATFORM_BRANDING.name_en,
    tagline_ar:
      typeof raw.tagline_ar === 'string' && raw.tagline_ar.trim() !== ''
        ? raw.tagline_ar.trim()
        : DEFAULT_PLATFORM_BRANDING.tagline_ar,
    tagline_en:
      typeof raw.tagline_en === 'string' && raw.tagline_en.trim() !== ''
        ? raw.tagline_en.trim()
        : DEFAULT_PLATFORM_BRANDING.tagline_en,
    primary_color:
      typeof raw.primary_color === 'string' && /^#[0-9a-f]{6}$/i.test(raw.primary_color.trim())
        ? raw.primary_color.trim()
        : DEFAULT_PLATFORM_BRANDING.primary_color,
    secondary_color:
      typeof raw.secondary_color === 'string' && /^#[0-9a-f]{6}$/i.test(raw.secondary_color.trim())
        ? raw.secondary_color.trim()
        : DEFAULT_PLATFORM_BRANDING.secondary_color,
    accent_color:
      typeof raw.accent_color === 'string' && /^#[0-9a-f]{6}$/i.test(raw.accent_color.trim())
        ? raw.accent_color.trim()
        : DEFAULT_PLATFORM_BRANDING.accent_color,
    radius:
      typeof raw.radius === 'string' && raw.radius.trim() !== ''
        ? raw.radius.trim()
        : DEFAULT_PLATFORM_BRANDING.radius,
    logo_light_url:
      typeof raw.logo_light_url === 'string' && raw.logo_light_url.trim() !== ''
        ? raw.logo_light_url.trim()
        : null,
    logo_dark_url:
      typeof raw.logo_dark_url === 'string' && raw.logo_dark_url.trim() !== ''
        ? raw.logo_dark_url.trim()
        : null,
    favicon_url:
      typeof raw.favicon_url === 'string' && raw.favicon_url.trim() !== ''
        ? raw.favicon_url.trim()
        : null,
    og_image_url:
      typeof raw.og_image_url === 'string' && raw.og_image_url.trim() !== ''
        ? raw.og_image_url.trim()
        : DEFAULT_PLATFORM_BRANDING.og_image_url,
    website_url:
      typeof raw.website_url === 'string' && raw.website_url.trim() !== ''
        ? raw.website_url.trim().replace(/\/+$/, '')
        : DEFAULT_PLATFORM_BRANDING.website_url,
    support_email:
      typeof raw.support_email === 'string' && raw.support_email.trim() !== ''
        ? raw.support_email.trim()
        : DEFAULT_PLATFORM_BRANDING.support_email,
  };
}

export function resolvePublicBrandingUrl(apiBaseUrl?: string | null): string {
  const cleaned = (apiBaseUrl ?? '').trim().replace(/\/+$/, '');
  if (!cleaned) {
    return '/api/v1/public/branding';
  }
  if (cleaned.endsWith('/api/v1')) {
    return `${cleaned}/public/branding`;
  }
  return `${cleaned}/api/v1/public/branding`;
}

export function getCachedPlatformBranding(): PublicPlatformBranding {
  return cachedBranding;
}

export function setCachedPlatformBranding(
  partial: Partial<PublicPlatformBranding>
): PublicPlatformBranding {
  cachedBranding = normalizePlatformBranding({ ...cachedBranding, ...partial });
  cachedAtMs = Date.now();
  notifyBrandingListeners();
  return cachedBranding;
}

export function resetPlatformBrandingCache(): void {
  cachedBranding = { ...DEFAULT_PLATFORM_BRANDING };
  cachedAtMs = 0;
  cachedEndpoint = '';
  inflightPromise = null;
}

export function subscribePlatformBranding(
  listener: (branding: PublicPlatformBranding) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function fetchPublicPlatformBranding(
  apiBaseUrl?: string | null,
  options: { force?: boolean } = {}
): Promise<PublicPlatformBranding> {
  const endpoint = resolvePublicBrandingUrl(apiBaseUrl);
  const now = Date.now();

  if (
    !options.force &&
    cachedEndpoint === endpoint &&
    cachedAtMs > 0 &&
    now - cachedAtMs < BRANDING_CACHE_TTL_MS
  ) {
    return cachedBranding;
  }

  if (!options.force && inflightPromise && cachedEndpoint === endpoint) {
    return inflightPromise;
  }

  cachedEndpoint = endpoint;

  const task = (async (): Promise<PublicPlatformBranding> => {
    try {
      if (typeof fetch !== 'function') {
        return cachedBranding;
      }

      const response = await fetch(endpoint, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        return cachedBranding;
      }

      const json = (await response.json().catch(() => null)) as {
        success?: boolean;
        data?: Partial<PublicPlatformBranding>;
      } | null;

      if (!json?.success || !json.data) {
        return cachedBranding;
      }

      cachedBranding = normalizePlatformBranding(json.data);
      cachedAtMs = Date.now();
      notifyBrandingListeners();
      return cachedBranding;
    } catch {
      return cachedBranding;
    } finally {
      inflightPromise = null;
    }
  })();

  inflightPromise = task;
  return task;
}

export interface DocumentBrandingOptions {
  title?: string;
  faviconUrl?: string | null;
}

/**
 * Dynamically updates document.title and injects/updates browser favicon & apple-touch-icon links.
 */
export function applyDocumentBranding({
  title,
  faviconUrl,
}: DocumentBrandingOptions): void {
  if (typeof document === 'undefined') {
    return;
  }

  if (typeof title === 'string' && title.trim() !== '') {
    document.title = title;
  }

  const trimmedFavicon = typeof faviconUrl === 'string' ? faviconUrl.trim() : '';
  if (trimmedFavicon && document.head) {
    let iconLink = document.head.querySelector<HTMLLinkElement>('link[data-platform-favicon="true"]');
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      iconLink.setAttribute('data-platform-favicon', 'true');
      document.head.appendChild(iconLink);
    }
    iconLink.href = trimmedFavicon;

    let appleLink = document.head.querySelector<HTMLLinkElement>('link[data-platform-apple-icon="true"]');
    if (!appleLink) {
      appleLink = document.createElement('link');
      appleLink.rel = 'apple-touch-icon';
      appleLink.setAttribute('data-platform-apple-icon', 'true');
      document.head.appendChild(appleLink);
    }
    appleLink.href = trimmedFavicon;
  }
}
