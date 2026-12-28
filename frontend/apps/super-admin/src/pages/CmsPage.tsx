import * as React from 'react';
import { Eye, FileText, Image as ImageIcon, LayoutGrid, Save } from 'lucide-react';
import { isValidHexColor } from '@accounting/shared';
import {
  Button,
  notify,
  PageHeader,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useAccountingUi,
} from '@accounting/ui';
import { ApiError, superAdminApi, type CmsMediaSlot, type PlatformSettingRecord } from '../lib/api';
import { BrandAndMediaTab } from './cms/BrandAndMediaTab';
import { ContentEditorTab } from './cms/ContentEditorTab';
import { LiveSitePreviewTab } from './cms/LiveSitePreviewTab';
import { SectionVisibilityTab } from './cms/SectionVisibilityTab';
import {
  DEFAULT_CMS_VISIBILITY,
  type CmsBrandingDraft,
  type CmsContactConfigDraft,
  type CmsFaqItem,
  type CmsFeatureItem,
  type CmsFooterDraft,
  type CmsHeroDraft,
  type CmsMediaDraft,
  type CmsModuleItem,
  type CmsVisibilityKey,
  type CmsVisibilityMap,
} from './cms/types';

function toStringArray(input: unknown): string[] {
  if (!Array.isArray(input)) {
    return [];
  }
  return input.map((v) => String(v ?? '')).filter((v) => v.length > 0);
}

export function CmsPage(): React.JSX.Element {
  const { direction, setBrandTheme } = useAccountingUi();
  const isAr = direction === 'rtl';

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [uploadingSlot, setUploadingSlot] = React.useState<CmsMediaSlot | null>(null);
  const [slotErrors, setSlotErrors] = React.useState<Partial<Record<CmsMediaSlot, string | null>>>({});

  const [branding, setBranding] = React.useState<CmsBrandingDraft>({
    name_ar: 'Accounting',
    tagline_ar: '',
    name_en: 'Accounting',
    tagline_en: '',
    primary_color: '#0F766E',
    accent_color: '#0284C7',
    radius: '0.75rem',
    vat_number: '310000000000003',
    cr_number: '',
    logo_light_url: null,
    logo_dark_url: null,
    favicon_url: null,
  });

  const [media, setMedia] = React.useState<CmsMediaDraft>({
    hero_image: null,
    sector_retail: null,
    sector_pharmacy: null,
    sector_fnb: null,
    sector_services: null,
  });

  const [visibility, setVisibility] = React.useState<CmsVisibilityMap>({ ...DEFAULT_CMS_VISIBILITY });

  const [hero, setHero] = React.useState<CmsHeroDraft>({
    badge_ar: '',
    title_ar: '',
    subtitle_ar: '',
    primary_cta_ar: '',
    secondary_cta_ar: '',
    highlights_ar: [],
    badge_en: '',
    title_en: '',
    subtitle_en: '',
    primary_cta_en: '',
    secondary_cta_en: '',
    highlights_en: [],
  });

  const [featuresTitleAr, setFeaturesTitleAr] = React.useState('');
  const [featuresTitleEn, setFeaturesTitleEn] = React.useState('');
  const [features, setFeatures] = React.useState<CmsFeatureItem[]>([]);

  const [modulesTitleAr, setModulesTitleAr] = React.useState('');
  const [modulesTitleEn, setModulesTitleEn] = React.useState('');
  const [modules, setModules] = React.useState<CmsModuleItem[]>([]);

  const [faqs, setFaqs] = React.useState<CmsFaqItem[]>([]);

  const [footer, setFooter] = React.useState<CmsFooterDraft>({
    copyright_ar: '',
    address_ar: '',
    copyright_en: '',
    address_en: '',
    email: '',
    phone: '',
  });

  const [contactConfig, setContactConfig] = React.useState<CmsContactConfigDraft>({
    auto_reply_ar: '',
    auto_reply_en: '',
    notification_email: 'sales@accounting.local',
    show_company_field: true,
    show_phone_field: true,
    show_branches_field: true,
    show_employees_field: true,
    show_plan_selector: true,
  });

  const hydrateFromSettings = React.useCallback(
    (s: Record<string, PlatformSettingRecord>, preview?: Record<string, unknown>) => {
      const b = s.branding;
      const previewBranding = (preview?.branding ?? {}) as Record<string, unknown>;
      const previewBrandingMeta = (previewBranding.meta ?? {}) as Record<string, unknown>;
      const bMeta = { ...previewBrandingMeta, ...(b?.meta ?? {}) } as Record<string, unknown>;
      const bAr = { ...((previewBranding.ar ?? {}) as Record<string, unknown>), ...(b?.value_ar ?? {}) };
      const bEn = { ...((previewBranding.en ?? {}) as Record<string, unknown>), ...(b?.value_en ?? {}) };

      const lightLogo = (bMeta.logo_light_url ?? bMeta.logo_url ?? null) as string | null;
      setBranding({
        name_ar: String(bAr.platform_name ?? 'Accounting'),
        tagline_ar: String(bAr.tagline ?? ''),
        name_en: String(bEn.platform_name ?? 'Accounting'),
        tagline_en: String(bEn.tagline ?? ''),
        primary_color: String(bMeta.primary_color ?? '#0F766E'),
        accent_color: String(bMeta.accent_color ?? '#0284C7'),
        radius: String(bMeta.radius ?? '0.75rem'),
        vat_number: String(bMeta.vat_number ?? '310000000000003'),
        cr_number: String(bMeta.cr_number ?? ''),
        logo_light_url: lightLogo ? String(lightLogo) : null,
        logo_dark_url: bMeta.logo_dark_url ? String(bMeta.logo_dark_url) : null,
        favicon_url: bMeta.favicon_url ? String(bMeta.favicon_url) : null,
      });

      const previewCms = (preview?.cms ?? {}) as Record<string, unknown>;
      const previewMedia = (previewCms.media ?? {}) as Record<string, unknown>;
      const mMeta = { ...previewMedia, ...(s.cms_media?.meta ?? {}) } as Record<string, unknown>;
      setMedia({
        hero_image: mMeta.hero_image ? String(mMeta.hero_image) : null,
        sector_retail: mMeta.sector_retail ? String(mMeta.sector_retail) : null,
        sector_pharmacy: mMeta.sector_pharmacy ? String(mMeta.sector_pharmacy) : null,
        sector_fnb: mMeta.sector_fnb ? String(mMeta.sector_fnb) : null,
        sector_services: mMeta.sector_services ? String(mMeta.sector_services) : null,
      });

      const rawVis = {
        ...DEFAULT_CMS_VISIBILITY,
        ...((previewCms.visibility ?? {}) as Record<string, unknown>),
        ...((s.cms_layout?.meta?.visibility ?? {}) as Record<string, unknown>),
      } as Record<string, unknown>;
      const nextVis: CmsVisibilityMap = { ...DEFAULT_CMS_VISIBILITY };
      (Object.keys(DEFAULT_CMS_VISIBILITY) as CmsVisibilityKey[]).forEach((k) => {
        nextVis[k] = rawVis[k] !== undefined ? Boolean(rawVis[k]) : DEFAULT_CMS_VISIBILITY[k];
      });
      setVisibility(nextVis);

      const previewHero = (previewCms.hero ?? {}) as Record<string, Record<string, unknown>>;
      const hAr = { ...(previewHero.ar ?? {}), ...(s.cms_hero?.value_ar ?? {}) };
      const hEn = { ...(previewHero.en ?? {}), ...(s.cms_hero?.value_en ?? {}) };
      setHero({
        badge_ar: String(hAr.badge ?? ''),
        title_ar: String(hAr.title ?? ''),
        subtitle_ar: String(hAr.subtitle ?? ''),
        primary_cta_ar: String(hAr.primary_cta ?? ''),
        secondary_cta_ar: String(hAr.secondary_cta ?? ''),
        highlights_ar: toStringArray(hAr.highlights),
        badge_en: String(hEn.badge ?? ''),
        title_en: String(hEn.title ?? ''),
        subtitle_en: String(hEn.subtitle ?? ''),
        primary_cta_en: String(hEn.primary_cta ?? ''),
        secondary_cta_en: String(hEn.secondary_cta ?? ''),
        highlights_en: toStringArray(hEn.highlights),
      });

      const previewFeatures = (previewCms.features ?? {}) as Record<string, Record<string, unknown>>;
      const fAr = { ...(previewFeatures.ar ?? {}), ...(s.cms_features?.value_ar ?? {}) };
      const fEn = { ...(previewFeatures.en ?? {}), ...(s.cms_features?.value_en ?? {}) };
      setFeaturesTitleAr(String(fAr.title ?? ''));
      setFeaturesTitleEn(String(fEn.title ?? ''));
      const featArItems = (Array.isArray(fAr.items) ? fAr.items : []) as Array<Record<string, string>>;
      const featEnItems = (Array.isArray(fEn.items) ? fEn.items : []) as Array<Record<string, string>>;
      setFeatures(
        featArItems.map((item, idx) => ({
          title_ar: item.title ?? '',
          description_ar: item.description ?? '',
          title_en: featEnItems[idx]?.title ?? '',
          description_en: featEnItems[idx]?.description ?? '',
        }))
      );

      const previewModules = (previewCms.modules ?? {}) as Record<string, Record<string, unknown>>;
      const modAr = { ...(previewModules.ar ?? {}), ...(s.cms_modules?.value_ar ?? {}) };
      const modEn = { ...(previewModules.en ?? {}), ...(s.cms_modules?.value_en ?? {}) };
      setModulesTitleAr(String(modAr.title ?? ''));
      setModulesTitleEn(String(modEn.title ?? ''));
      const modArItems = (Array.isArray(modAr.items) ? modAr.items : []) as Array<Record<string, string>>;
      const modEnItems = (Array.isArray(modEn.items) ? modEn.items : []) as Array<Record<string, string>>;
      setModules(
        modArItems.map((item, idx) => ({
          key: item.key ?? `mod-${idx}`,
          title_ar: item.title ?? '',
          description_ar: item.description ?? '',
          title_en: modEnItems[idx]?.title ?? '',
          description_en: modEnItems[idx]?.description ?? '',
        }))
      );

      const previewFaq = (previewCms.faq ?? {}) as Record<string, Record<string, unknown>>;
      const faqAr = { ...(previewFaq.ar ?? {}), ...(s.cms_faq?.value_ar ?? {}) };
      const faqEn = { ...(previewFaq.en ?? {}), ...(s.cms_faq?.value_en ?? {}) };
      const faqArItems = (Array.isArray(faqAr.items) ? faqAr.items : []) as Array<Record<string, string>>;
      const faqEnItems = (Array.isArray(faqEn.items) ? faqEn.items : []) as Array<Record<string, string>>;
      setFaqs(
        faqArItems.map((item, idx) => ({
          question_ar: item.question ?? '',
          answer_ar: item.answer ?? '',
          question_en: faqEnItems[idx]?.question ?? '',
          answer_en: faqEnItems[idx]?.answer ?? '',
        }))
      );

      const previewFooter = (previewCms.footer ?? {}) as Record<string, Record<string, unknown>>;
      const ftAr = { ...(previewFooter.ar ?? {}), ...(s.cms_footer?.value_ar ?? {}) };
      const ftEn = { ...(previewFooter.en ?? {}), ...(s.cms_footer?.value_en ?? {}) };
      setFooter({
        copyright_ar: String(ftAr.copyright ?? ''),
        address_ar: String(ftAr.address ?? ''),
        copyright_en: String(ftEn.copyright ?? ''),
        address_en: String(ftEn.address ?? ''),
        email: String(ftAr.email ?? ftEn.email ?? ''),
        phone: String(ftAr.phone ?? ftEn.phone ?? ''),
      });

      const previewContact = (preview?.contact_form_config ?? preview?.contact_form ?? {}) as Record<
        string,
        Record<string, unknown>
      >;
      const cfAr = { ...(previewContact.ar ?? {}), ...(s.contact_form_config?.value_ar ?? {}) };
      const cfEn = { ...(previewContact.en ?? {}), ...(s.contact_form_config?.value_en ?? {}) };
      const cfMeta = { ...(previewContact.meta ?? {}), ...(s.contact_form_config?.meta ?? {}) };
      setContactConfig({
        auto_reply_ar: String(cfAr.auto_reply ?? ''),
        auto_reply_en: String(cfEn.auto_reply ?? ''),
        notification_email: String(cfMeta.notification_email ?? 'sales@accounting.local'),
        show_company_field: cfMeta.show_company_field !== false,
        show_phone_field: cfMeta.show_phone_field !== false,
        show_branches_field: cfMeta.show_branches_field !== false,
        show_employees_field: cfMeta.show_employees_field !== false,
        show_plan_selector: cfMeta.show_plan_selector !== false,
      });
    },
    []
  );

  const loadCms = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const res = await superAdminApi.getCms({ bypassCache: true });
      hydrateFromSettings(res.settings ?? {}, res.public_preview);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load CMS');
    } finally {
      setLoading(false);
    }
  }, [hydrateFromSettings]);

  React.useEffect(() => {
    void loadCms();
  }, [loadCms]);

  const handleUploadMedia = async (slot: CmsMediaSlot, file: File): Promise<void> => {
    setUploadingSlot(slot);
    setSlotErrors((prev) => ({ ...prev, [slot]: null }));
    try {
      const res = await superAdminApi.uploadCmsMedia(slot, file);
      hydrateFromSettings(res.settings ?? {}, res.public_preview);
      notify.success(
        isAr ? 'تم رفع الصورة وتحديث الموقع التعريفي بنجاح.' : 'Media uploaded and synced with website.'
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.errors
            ? Object.values(err.errors)[0]?.[0] || err.message
            : err.message
          : isAr
            ? 'تعذر رفع الصورة.'
            : 'Failed to upload media.';
      setSlotErrors((prev) => ({ ...prev, [slot]: msg }));
      notify.error(msg);
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleDeleteMedia = async (slot: CmsMediaSlot): Promise<void> => {
    setUploadingSlot(slot);
    setSlotErrors((prev) => ({ ...prev, [slot]: null }));
    try {
      const res = await superAdminApi.deleteCmsMedia(slot);
      hydrateFromSettings(res.settings ?? {}, res.public_preview);
      notify.success(
        isAr ? 'تمت استعادة الصورة الافتراضية بنجاح.' : 'Restored default asset successfully.'
      );
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : isAr ? 'تعذر حذف الصورة.' : 'Failed to remove asset.';
      setSlotErrors((prev) => ({ ...prev, [slot]: msg }));
      notify.error(msg);
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSaveAll = async (): Promise<void> => {
    setSaving(true);
    const safePrimary = isValidHexColor(branding.primary_color) ? branding.primary_color : '#0F766E';
    const safeAccent = isValidHexColor(branding.accent_color) ? branding.accent_color : '#0284C7';
    try {
      const res = await superAdminApi.updateCms([
        {
          key: 'branding',
          group: 'branding',
          value_ar: { platform_name: branding.name_ar, tagline: branding.tagline_ar },
          value_en: { platform_name: branding.name_en, tagline: branding.tagline_en },
          meta: {
            primary_color: safePrimary,
            accent_color: safeAccent,
            radius: branding.radius,
            vat_number: branding.vat_number.trim(),
            cr_number: branding.cr_number.trim(),
            logo_light_url: branding.logo_light_url,
            logo_url: branding.logo_light_url,
            logo_dark_url: branding.logo_dark_url,
            favicon_url: branding.favicon_url,
          },
        },
        {
          key: 'cms_layout',
          group: 'cms_layout',
          value_ar: { title: 'إعدادات ظهور أقسام الموقع التعريفي' },
          value_en: { title: 'Marketing Website Section Visibility' },
          meta: { visibility },
        },
        {
          key: 'cms_hero',
          group: 'cms_hero',
          value_ar: {
            badge: hero.badge_ar,
            title: hero.title_ar,
            subtitle: hero.subtitle_ar,
            primary_cta: hero.primary_cta_ar,
            secondary_cta: hero.secondary_cta_ar,
            highlights: hero.highlights_ar.map((x) => x.trim()).filter(Boolean),
          },
          value_en: {
            badge: hero.badge_en,
            title: hero.title_en,
            subtitle: hero.subtitle_en,
            primary_cta: hero.primary_cta_en,
            secondary_cta: hero.secondary_cta_en,
            highlights: hero.highlights_en.map((x) => x.trim()).filter(Boolean),
          },
          meta: {},
        },
        {
          key: 'cms_features',
          group: 'cms_features',
          value_ar: {
            title: featuresTitleAr,
            items: features.map((f) => ({ title: f.title_ar, description: f.description_ar })),
          },
          value_en: {
            title: featuresTitleEn,
            items: features.map((f) => ({ title: f.title_en, description: f.description_en })),
          },
          meta: {},
        },
        {
          key: 'cms_modules',
          group: 'cms_modules',
          value_ar: {
            title: modulesTitleAr,
            items: modules.map((m) => ({
              key: m.key,
              title: m.title_ar,
              description: m.description_ar,
            })),
          },
          value_en: {
            title: modulesTitleEn,
            items: modules.map((m) => ({
              key: m.key,
              title: m.title_en,
              description: m.description_en,
            })),
          },
          meta: {},
        },
        {
          key: 'cms_faq',
          group: 'cms_faq',
          value_ar: {
            title: 'الأسئلة الشائعة',
            items: faqs.map((q) => ({ question: q.question_ar, answer: q.answer_ar })),
          },
          value_en: {
            title: 'Frequently Asked Questions',
            items: faqs.map((q) => ({ question: q.question_en, answer: q.answer_en })),
          },
          meta: {},
        },
        {
          key: 'cms_footer',
          group: 'cms_footer',
          value_ar: {
            copyright: footer.copyright_ar,
            address: footer.address_ar,
            email: footer.email,
            phone: footer.phone,
          },
          value_en: {
            copyright: footer.copyright_en,
            address: footer.address_en,
            email: footer.email,
            phone: footer.phone,
          },
          meta: {},
        },
        {
          key: 'contact_form_config',
          group: 'contact_form',
          value_ar: { auto_reply: contactConfig.auto_reply_ar },
          value_en: { auto_reply: contactConfig.auto_reply_en },
          meta: {
            notification_email: contactConfig.notification_email.trim(),
            show_company_field: contactConfig.show_company_field,
            show_phone_field: contactConfig.show_phone_field,
            show_branches_field: contactConfig.show_branches_field,
            show_employees_field: contactConfig.show_employees_field,
            show_plan_selector: contactConfig.show_plan_selector,
          },
        },
      ]);

      setBrandTheme({ primary: safePrimary, accent: safeAccent, radius: branding.radius });
      if (res.settings) {
        hydrateFromSettings(res.settings, res.public_preview);
      }
      notify.success(
        isAr
          ? 'تم حفظ كافة إعدادات الموقع والهوية والوسائط وتحديث الذاكرة بنجاح.'
          : 'Website identity, visibility, and content saved successfully.'
      );
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : isAr ? 'تعذر حفظ التغييرات.' : 'Failed to save CMS');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={isAr ? 'استوديو الهوية والموقع التعريفي' : 'Website & Brand Media Studio'}
        subtitle={
          isAr
            ? 'تحكّم كامل بالهوية البصرية، الشعارات، أيقونة المتصفح، صور القطاعات، إظهار وإخفاء الأقسام، والمعاينة الحية.'
            : 'Full control over brand identity, logos, browser icon, sector visuals, section visibility, and live preview.'
        }
        actions={
          <Button onClick={() => void handleSaveAll()} loading={saving} data-testid="cms-save-all-btn">
            <Save className="h-4 w-4" />
            <span>{isAr ? 'حفظ ونشر التغييرات' : 'Save & Publish Changes'}</span>
          </Button>
        }
      />

      <Tabs defaultValue="brand-media">
        <TabsList className="flex-wrap">
          <TabsTrigger value="brand-media" data-testid="cms-tab-brand-media">
            <ImageIcon className="me-1.5 h-4 w-4" />
            <span>{isAr ? 'الهوية والوسائط' : 'Brand & Media'}</span>
          </TabsTrigger>
          <TabsTrigger value="visibility" data-testid="cms-tab-visibility">
            <LayoutGrid className="me-1.5 h-4 w-4" />
            <span>{isAr ? 'إظهار وإخفاء الأقسام' : 'Section Visibility'}</span>
          </TabsTrigger>
          <TabsTrigger value="content" data-testid="cms-tab-content">
            <FileText className="me-1.5 h-4 w-4" />
            <span>{isAr ? 'المحتوى والنصوص' : 'Content & Copy'}</span>
          </TabsTrigger>
          <TabsTrigger value="preview" data-testid="cms-tab-preview">
            <Eye className="me-1.5 h-4 w-4" />
            <span>{isAr ? 'المعاينة الحية' : 'Live Preview'}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="brand-media">
          <BrandAndMediaTab
            isAr={isAr}
            branding={branding}
            media={media}
            uploadingSlot={uploadingSlot}
            slotErrors={slotErrors}
            onChangeBranding={setBranding}
            onUploadMedia={handleUploadMedia}
            onDeleteMedia={handleDeleteMedia}
          />
        </TabsContent>

        <TabsContent value="visibility">
          <SectionVisibilityTab
            isAr={isAr}
            visibility={visibility}
            onChangeVisibility={setVisibility}
          />
        </TabsContent>

        <TabsContent value="content">
          <ContentEditorTab
            isAr={isAr}
            hero={hero}
            featuresTitleAr={featuresTitleAr}
            featuresTitleEn={featuresTitleEn}
            features={features}
            modulesTitleAr={modulesTitleAr}
            modulesTitleEn={modulesTitleEn}
            modules={modules}
            faqs={faqs}
            footer={footer}
            contactConfig={contactConfig}
            onChangeHero={setHero}
            onChangeFeaturesTitleAr={setFeaturesTitleAr}
            onChangeFeaturesTitleEn={setFeaturesTitleEn}
            onChangeFeatures={setFeatures}
            onChangeModulesTitleAr={setModulesTitleAr}
            onChangeModulesTitleEn={setModulesTitleEn}
            onChangeModules={setModules}
            onChangeFaqs={setFaqs}
            onChangeFooter={setFooter}
            onChangeContactConfig={setContactConfig}
          />
        </TabsContent>

        <TabsContent value="preview">
          <LiveSitePreviewTab
            isAr={isAr}
            branding={branding}
            media={media}
            visibility={visibility}
            hero={hero}
            featuresTitleAr={featuresTitleAr}
            featuresTitleEn={featuresTitleEn}
            features={features}
            modulesTitleAr={modulesTitleAr}
            modulesTitleEn={modulesTitleEn}
            modules={modules}
            faqs={faqs}
            footer={footer}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
