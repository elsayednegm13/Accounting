import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { clearSuperAdminApiCache, setSuperAdminToken } from '../src/lib/api';
import { CmsPage } from '../src/pages/CmsPage';

const MOCK_CMS_RESPONSE = {
  success: true,
  message: 'Platform CMS settings fetched.',
  data: {
    settings: {
      branding: {
        id: 'set-branding',
        key: 'branding',
        group: 'branding',
        value_ar: { platform_name: 'منصة أفق السحابية', tagline: 'منظومة الأعمال المتكاملة' },
        value_en: { platform_name: 'Ofoq Cloud', tagline: 'Unified Business Platform' },
        meta: {
          primary_color: '#0F766E',
          accent_color: '#0284C7',
          radius: '0.75rem',
          vat_number: '310555666700003',
          cr_number: '1010445566',
          logo_light_url: 'http://127.0.0.1:8000/api/v1/public/cms-media/logo_light-01.png',
          logo_dark_url: null,
          favicon_url: null,
        },
      },
      cms_layout: {
        id: 'set-layout',
        key: 'cms_layout',
        group: 'cms_layout',
        value_ar: { title: 'إعدادات ظهور الأقسام' },
        value_en: { title: 'Section Visibility' },
        meta: {
          visibility: {
            hero: true,
            trust_bar: true,
            sectors: true,
            features: true,
            modules: true,
            pricing: true,
            how_it_works: true,
            faq: true,
            contact: true,
            final_cta: true,
          },
        },
      },
      cms_media: {
        id: 'set-media',
        key: 'cms_media',
        group: 'cms_media',
        value_ar: { title: 'وسائط الموقع' },
        value_en: { title: 'Site Media' },
        meta: {
          hero_image: null,
          sector_retail: null,
          sector_pharmacy: null,
          sector_fnb: null,
          sector_services: null,
        },
      },
      cms_hero: {
        id: 'set-hero',
        key: 'cms_hero',
        group: 'cms_hero',
        value_ar: {
          badge: 'متوافق ضريبياً',
          title: 'إدارة أعمالك بدقة',
          subtitle: 'مبيعات ومخزون ومحاسبة',
          primary_cta: 'ابدأ الآن',
          secondary_cta: 'اطلب عرض سعر',
          highlights: ['ميزة محفوظة 1', 'ميزة محفوظة 2'],
        },
        value_en: {
          badge: 'Tax Compliant',
          title: 'Manage Your Business',
          subtitle: 'Sales, Inventory & Accounting',
          primary_cta: 'Start Now',
          secondary_cta: 'Request Quote',
          highlights: ['Highlight 1', 'Highlight 2'],
        },
        meta: {},
      },
      cms_features: {
        id: 'set-feat',
        key: 'cms_features',
        group: 'cms_features',
        value_ar: { title: 'المزايا', items: [{ title: 'محاسبة فورية', description: 'قيود تلقائية' }] },
        value_en: { title: 'Features', items: [{ title: 'Auto Accounting', description: 'Instant entries' }] },
        meta: {},
      },
      cms_modules: {
        id: 'set-mod',
        key: 'cms_modules',
        group: 'cms_modules',
        value_ar: { title: 'الوحدات', items: [{ key: 'accounting_core', title: 'المحاسبة', description: 'شاملة' }] },
        value_en: { title: 'Modules', items: [{ key: 'accounting_core', title: 'Accounting', description: 'Complete' }] },
        meta: {},
      },
      cms_faq: {
        id: 'set-faq',
        key: 'cms_faq',
        group: 'cms_faq',
        value_ar: { title: 'الأسئلة الشائعة', items: [{ question: 'سؤال 1', answer: 'إجابة 1' }] },
        value_en: { title: 'FAQs', items: [{ question: 'Q1', answer: 'A1' }] },
        meta: {},
      },
      cms_footer: {
        id: 'set-footer',
        key: 'cms_footer',
        group: 'cms_footer',
        value_ar: { copyright: 'حقوق 2026', address: 'الرياض', email: 'sales@ofoq.sa', phone: '+966110000000' },
        value_en: { copyright: '2026 Rights', address: 'Riyadh', email: 'sales@ofoq.sa', phone: '+966110000000' },
        meta: {},
      },
    },
    public_preview: {},
  },
  errors: null,
};

beforeEach(() => {
  window.localStorage.clear();
  clearSuperAdminApiCache();
  setSuperAdminToken('sa-token-cms');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 22 — Super Admin CMS Media Studio', () => {
  it('renders Brand & Media tab with preserved VAT number, toggles section visibility, syncs Live Preview, and sends intact payload on Save', async () => {
    const user = userEvent.setup();
    let capturedSavePayload: {
      settings: Array<{
        key: string;
        meta?: Record<string, unknown>;
        value_ar?: Record<string, unknown>;
      }>;
    } | null = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.includes('/super-admin/cms') && method === 'GET') {
        return new Response(JSON.stringify(MOCK_CMS_RESPONSE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.includes('/super-admin/cms') && method === 'PUT') {
        capturedSavePayload = JSON.parse(String(init?.body ?? '{}')) as typeof capturedSavePayload;
        return new Response(
          JSON.stringify({
            success: true,
            message: 'Updated',
            data: {
              updated_keys: ['branding', 'cms_layout', 'cms_hero'],
              settings: MOCK_CMS_RESPONSE.data.settings,
              public_preview: {},
            },
            errors: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <CmsPage />
      </AccountingUiProvider>
    );

    // 1. VAT number is visible and preserved in Brand & Media tab
    const vatInput = await screen.findByTestId('cms-vat-number-input');
    expect(vatInput).toHaveValue('310555666700003');
    expect(screen.getByTestId('dropzone-logo_light')).toBeInTheDocument();
    expect(screen.getByTestId('dropzone-favicon')).toBeInTheDocument();
    expect(screen.getByTestId('dropzone-hero_image')).toBeInTheDocument();

    // 2. Switch to Section Visibility tab and disable Pricing
    await user.click(screen.getByTestId('cms-tab-visibility'));
    const pricingCard = await screen.findByTestId('visibility-switch-pricing');
    const pricingSwitch = pricingCard.querySelector('[role="switch"]') as HTMLElement;
    expect(pricingSwitch).toHaveAttribute('aria-checked', 'true');
    await user.click(pricingSwitch);
    expect(pricingSwitch).toHaveAttribute('aria-checked', 'false');

    // 3. Switch to Live Preview tab: Pricing section is hidden and viewport/theme toggle works
    await user.click(screen.getByTestId('cms-tab-preview'));
    expect(await screen.findByTestId('live-preview-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId('preview-section-pricing')).not.toBeInTheDocument();
    expect(screen.getByTestId('preview-section-hero')).toBeInTheDocument();

    await user.click(screen.getByTestId('preview-viewport-mobile'));
    expect(screen.getByTestId('live-preview-canvas')).toHaveAttribute('data-viewport', 'mobile');

    await user.click(screen.getByTestId('preview-theme-toggle'));
    expect(screen.getByTestId('live-preview-canvas')).toHaveAttribute('data-theme', 'dark');

    // 4. Save all and verify VAT number, highlights, and pricing:false are all transmitted intact
    await user.click(screen.getByTestId('cms-save-all-btn'));

    await waitFor(() => {
      expect(capturedSavePayload).not.toBeNull();
    });

    const settingsList = (
      capturedSavePayload as unknown as {
        settings: Array<{
          key: string;
          meta?: Record<string, unknown>;
          value_ar?: Record<string, unknown>;
        }>;
      }
    ).settings;
    const savedBranding = settingsList.find((x) => x.key === 'branding');
    const savedLayout = settingsList.find((x) => x.key === 'cms_layout');
    const savedHero = settingsList.find((x) => x.key === 'cms_hero');

    expect(savedBranding?.meta?.vat_number).toBe('310555666700003');
    expect((savedLayout?.meta?.visibility as Record<string, boolean>)?.pricing).toBe(false);
    expect(savedHero?.value_ar?.highlights).toEqual(['ميزة محفوظة 1', 'ميزة محفوظة 2']);
  });

  it('Phase 23: exposes og_image dropzone, 5th SEO tab with live Google Search Preview, robots_index switch, and saves SEO payload intact', async () => {
    const user = userEvent.setup();
    let capturedSavePayload: {
      settings: Array<{
        key: string;
        group?: string;
        meta?: Record<string, unknown>;
        value_ar?: Record<string, unknown>;
        value_en?: Record<string, unknown>;
      }>;
    } | null = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.includes('/super-admin/cms') && method === 'GET') {
        return new Response(
          JSON.stringify({
            ...MOCK_CMS_RESPONSE,
            data: {
              ...MOCK_CMS_RESPONSE.data,
              settings: {
                ...MOCK_CMS_RESPONSE.data.settings,
                seo: {
                  id: 'set-seo',
                  key: 'seo',
                  group: 'seo',
                  value_ar: {
                    meta_title: 'أكيورا ستور | منظومة المحاسبة والمخزون',
                    meta_description: 'منظومة سحابية متكاملة لإدارة الأعمال.',
                    keywords: 'أكيورا ستور, محاسبة',
                  },
                  value_en: {
                    meta_title: 'Accura Store | Cloud Accounting',
                    meta_description: 'Unified cloud business platform.',
                    keywords: 'Accura Store, accounting',
                  },
                  meta: {
                    canonical_base_url: 'https://store-accura.com',
                    twitter_handle: '@accurastore',
                    google_site_verification: '',
                    robots_index: true,
                  },
                },
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/super-admin/cms') && method === 'PUT') {
        capturedSavePayload = JSON.parse(String(init?.body ?? '{}')) as typeof capturedSavePayload;
        return new Response(
          JSON.stringify({
            success: true,
            message: 'Updated',
            data: {
              updated_keys: ['branding', 'seo'],
              settings: MOCK_CMS_RESPONSE.data.settings,
              public_preview: {},
            },
            errors: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <CmsPage />
      </AccountingUiProvider>
    );

    // 1. og_image dropzone appears inside Brand & Media tab
    expect(await screen.findByTestId('dropzone-og_image')).toBeInTheDocument();

    // 2. Switch to 5th SEO Settings tab
    await user.click(screen.getByTestId('cms-tab-seo'));
    expect(await screen.findByTestId('cms-seo-tab-panel')).toBeInTheDocument();

    // 3. Edit AR Meta Title & Description and verify Live Google Search Preview updates immediately
    const titleInput = screen.getByTestId('seo-meta-title-ar');
    await user.clear(titleInput);
    await user.type(titleInput, 'أكيورا ستور | إدارة المحاسبة والمخزون');
    expect(screen.getByTestId('seo-google-preview-title')).toHaveTextContent(
      'أكيورا ستور | إدارة المحاسبة والمخزون'
    );

    const descInput = screen.getByTestId('seo-meta-description-ar');
    await user.clear(descInput);
    await user.type(descInput, 'وصف مباشر لمعاينة نتيجة البحث في جوجل');
    expect(screen.getByTestId('seo-google-preview-description')).toHaveTextContent(
      'وصف مباشر لمعاينة نتيجة البحث في جوجل'
    );

    // 4. Toggle robots_index off
    const robotsCard = screen.getByTestId('seo-robots-index-switch');
    const robotsSwitch = robotsCard.querySelector('[role="switch"]') as HTMLElement;
    expect(robotsSwitch).toHaveAttribute('aria-checked', 'true');
    await user.click(robotsSwitch);
    expect(robotsSwitch).toHaveAttribute('aria-checked', 'false');

    // 5. Save and verify SEO payload + preserved VAT/highlights
    await user.click(screen.getByTestId('cms-save-all-btn'));
    await waitFor(() => {
      expect(capturedSavePayload).not.toBeNull();
    });

    const settingsList = capturedSavePayload!.settings;
    const savedSeo = settingsList.find((x) => x.key === 'seo');
    const savedBranding = settingsList.find((x) => x.key === 'branding');
    const savedHero = settingsList.find((x) => x.key === 'cms_hero');

    expect(savedSeo?.group).toBe('seo');
    expect(savedSeo?.value_ar?.meta_title).toBe('أكيورا ستور | إدارة المحاسبة والمخزون');
    expect(savedSeo?.value_ar?.meta_description).toBe('وصف مباشر لمعاينة نتيجة البحث في جوجل');
    expect(savedSeo?.meta?.robots_index).toBe(false);
    expect(savedBranding?.meta?.vat_number).toBe('310555666700003');
    expect(savedHero?.value_ar?.highlights).toEqual(['ميزة محفوظة 1', 'ميزة محفوظة 2']);
  });
});
