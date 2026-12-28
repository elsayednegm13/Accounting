import * as React from 'react';
import { CheckCircle2, Globe, Monitor, Moon, Smartphone, Sparkles, Sun } from 'lucide-react';
import { isValidHexColor } from '@accounting/shared';
import { Badge, Button, SectionCard } from '@accounting/ui';
import type {
  CmsBrandingDraft,
  CmsFaqItem,
  CmsFeatureItem,
  CmsFooterDraft,
  CmsHeroDraft,
  CmsMediaDraft,
  CmsModuleItem,
  CmsVisibilityMap,
} from './types';

export interface LiveSitePreviewTabProps {
  isAr: boolean;
  branding: CmsBrandingDraft;
  media: CmsMediaDraft;
  visibility: CmsVisibilityMap;
  hero: CmsHeroDraft;
  featuresTitleAr: string;
  featuresTitleEn: string;
  features: CmsFeatureItem[];
  modulesTitleAr: string;
  modulesTitleEn: string;
  modules: CmsModuleItem[];
  faqs: CmsFaqItem[];
  footer: CmsFooterDraft;
}

export function LiveSitePreviewTab({
  isAr,
  branding,
  media,
  visibility,
  hero,
  featuresTitleAr,
  featuresTitleEn,
  features,
  modulesTitleAr,
  modulesTitleEn,
  modules,
  faqs,
  footer,
}: LiveSitePreviewTabProps): React.JSX.Element {
  const [viewport, setViewport] = React.useState<'desktop' | 'mobile'>('desktop');
  const [previewLocale, setPreviewLocale] = React.useState<'ar' | 'en'>(isAr ? 'ar' : 'en');
  const [previewDark, setPreviewDark] = React.useState(false);

  const pAr = previewLocale === 'ar';
  const primaryColor = isValidHexColor(branding.primary_color) ? branding.primary_color : '#0F766E';
  const accentColor = isValidHexColor(branding.accent_color) ? branding.accent_color : '#0284C7';
  const activeLogo = previewDark
    ? branding.logo_dark_url || branding.logo_light_url
    : branding.logo_light_url;
  const platformName = pAr ? branding.name_ar : branding.name_en;

  const navLinks = [
    visibility.sectors ? (pAr ? 'القطاعات' : 'Industries') : null,
    visibility.features ? (pAr ? 'المزايا' : 'Capabilities') : null,
    visibility.modules ? (pAr ? 'الوحدات' : 'Modules') : null,
    visibility.pricing ? (pAr ? 'الباقات والأسعار' : 'Pricing') : null,
    visibility.contact ? (pAr ? 'تواصل معنا' : 'Contact') : null,
  ].filter(Boolean) as string[];

  const highlights = (pAr ? hero.highlights_ar : hero.highlights_en).filter((h) => h.trim().length > 0);

  return (
    <SectionCard
      title={isAr ? 'المعاينة الحية التفاعلية للموقع التعريفي' : 'Interactive Live Website Preview'}
      description={
        isAr
          ? 'تتزامن المعاينة لحظياً مع ألوانك وشعاراتك وصورك ومفاتيح إظهار الأقسام قبل الحفظ وبعده.'
          : 'Updates in real time with your colors, logos, uploaded media, and section visibility before saving.'
      }
      headerAction={
        <div className="flex flex-wrap items-center gap-2">
          {/* Viewport Switch */}
          <div className="inline-flex rounded-xl border border-edge-subtle bg-surface-muted p-0.5">
            <Button
              type="button"
              size="sm"
              variant={viewport === 'desktop' ? 'primary' : 'ghost'}
              onClick={() => setViewport('desktop')}
              data-testid="preview-viewport-desktop"
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>{isAr ? 'سطح مكتب' : 'Desktop'}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewport === 'mobile' ? 'primary' : 'ghost'}
              onClick={() => setViewport('mobile')}
              data-testid="preview-viewport-mobile"
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>{isAr ? 'جوال' : 'Mobile'}</span>
            </Button>
          </div>

          {/* Locale Switch */}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setPreviewLocale((prev) => (prev === 'ar' ? 'en' : 'ar'))}
            data-testid="preview-locale-toggle"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{previewLocale === 'ar' ? 'عربي' : 'English'}</span>
          </Button>

          {/* Theme Switch */}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setPreviewDark((prev) => !prev)}
            data-testid="preview-theme-toggle"
          >
            {previewDark ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            <span>
              {previewDark ? (isAr ? 'ليلي' : 'Dark') : isAr ? 'نهاري' : 'Light'}
            </span>
          </Button>
        </div>
      }
    >
      <div className="flex justify-center rounded-2xl border border-edge-subtle bg-surface-muted/60 p-4">
        <div
          dir={pAr ? 'rtl' : 'ltr'}
          data-testid="live-preview-canvas"
          data-viewport={viewport}
          data-theme={previewDark ? 'dark' : 'light'}
          className={`w-full overflow-hidden rounded-2xl border shadow-lg transition-all ${
            viewport === 'mobile' ? 'max-w-[390px]' : 'max-w-5xl'
          } ${
            previewDark
              ? 'border-slate-800 bg-slate-950 text-slate-100'
              : 'border-slate-200 bg-white text-slate-900'
          }`}
        >
          {/* Simulated Browser Chrome with Favicon */}
          <div
            className={`flex items-center justify-between border-b px-3.5 py-2 text-[11px] ${
              previewDark ? 'border-slate-800 bg-slate-900 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-500'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
              <div
                className={`ms-2 flex items-center gap-1.5 rounded-md px-2 py-0.5 ${
                  previewDark ? 'bg-slate-800 text-slate-200' : 'bg-white text-slate-700'
                }`}
              >
                {branding.favicon_url ? (
                  <img
                    src={branding.favicon_url}
                    alt="Favicon"
                    className="h-3.5 w-3.5 rounded-xs object-contain"
                  />
                ) : (
                  <Sparkles className="h-3 w-3" style={{ color: primaryColor }} />
                )}
                <span className="font-semibold">{platformName}</span>
              </div>
            </div>
            <Badge variant="default">{viewport === 'mobile' ? '390px' : '1280px'}</Badge>
          </div>

          {/* Preview Header */}
          <div
            className={`flex items-center justify-between border-b px-4 py-3 ${
              previewDark ? 'border-slate-800 bg-slate-950/90' : 'border-slate-200 bg-white/95'
            }`}
          >
            <div className="flex items-center gap-2">
              {activeLogo ? (
                <img
                  src={activeLogo}
                  alt={platformName}
                  className="h-7 max-w-[110px] rounded-md object-contain"
                />
              ) : (
                <div
                  style={{ background: `linear-gradient(135deg, ${primaryColor}, ${accentColor})` }}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                </div>
              )}
              <span className="text-sm font-extrabold">{platformName}</span>
            </div>

            {viewport === 'desktop' && (
              <div className="flex items-center gap-3 text-xs opacity-80" data-testid="preview-nav-links">
                {navLinks.map((lbl) => (
                  <span key={lbl}>{lbl}</span>
                ))}
              </div>
            )}

            <span
              style={{ backgroundColor: primaryColor, borderRadius: branding.radius }}
              className="px-3 py-1.5 text-[11px] font-bold text-white"
            >
              {pAr ? hero.primary_cta_ar || 'ابدأ الآن' : hero.primary_cta_en || 'Start Now'}
            </span>
          </div>

          {/* Preview Body Sections */}
          <div className="divide-y divide-slate-200/60 dark:divide-slate-800">
            {visibility.hero && (
              <div data-testid="preview-section-hero" className="p-5">
                <div className={`grid gap-5 ${viewport === 'mobile' ? 'grid-cols-1' : 'grid-cols-12 items-center'}`}>
                  <div className={viewport === 'mobile' ? '' : 'col-span-6 space-y-2.5'}>
                    <span
                      style={{ color: primaryColor }}
                      className="inline-block rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold"
                    >
                      {pAr ? hero.badge_ar : hero.badge_en}
                    </span>
                    <h3 className="mt-1.5 text-lg font-extrabold leading-snug">
                      {pAr ? hero.title_ar : hero.title_en}
                    </h3>
                    <p className="mt-1 text-xs opacity-75">
                      {pAr ? hero.subtitle_ar : hero.subtitle_en}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {highlights.slice(0, 3).map((hl, i) => (
                        <span key={i} className="inline-flex items-center gap-1 text-[10px] font-medium opacity-85">
                          <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                          <span>{hl}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className={viewport === 'mobile' ? '' : 'col-span-6'}>
                    <div className="overflow-hidden rounded-xl border border-slate-500/20 bg-slate-500/10 aspect-[16/10]">
                      {media.hero_image ? (
                        <img src={media.hero_image} alt="Hero" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center p-4 text-center text-xs opacity-70">
                          {pAr ? 'صورة الغلاف الافتراضية' : 'Default Hero Visual'}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {visibility.trust_bar && (
              <div data-testid="preview-section-trust_bar" className="px-5 py-3">
                <div className={`grid gap-2 ${viewport === 'mobile' ? 'grid-cols-2' : 'grid-cols-4'}`}>
                  {(pAr
                    ? ['تشغيل فوري', 'فروع مترابطة', 'عمل دون انقطاع', 'تقارير لحظية']
                    : ['Fast Launch', 'Multi-Branch', 'Always-On POS', 'Live Reports']
                  ).map((lbl) => (
                    <div
                      key={lbl}
                      className={`rounded-lg border px-2.5 py-2 text-center text-[11px] font-semibold ${
                        previewDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      {lbl}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {visibility.sectors && (
              <div data-testid="preview-section-sectors" className="p-5">
                <p className="text-xs font-extrabold">{pAr ? 'القطاعات التجارية' : 'Business Sectors'}</p>
                <div className={`mt-2.5 grid gap-2 ${viewport === 'mobile' ? 'grid-cols-2' : 'grid-cols-4'}`}>
                  {[
                    { key: 'sector_retail', label: pAr ? 'التجزئة' : 'Retail', img: media.sector_retail },
                    { key: 'sector_pharmacy', label: pAr ? 'الصيدليات' : 'Pharmacy', img: media.sector_pharmacy },
                    { key: 'sector_fnb', label: pAr ? 'المطاعم' : 'F&B', img: media.sector_fnb },
                    { key: 'sector_services', label: pAr ? 'الخدمات' : 'Services', img: media.sector_services },
                  ].map((s) => (
                    <div
                      key={s.key}
                      className={`overflow-hidden rounded-lg border ${
                        previewDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <div className="h-14 w-full bg-slate-500/10">
                        {s.img && <img src={s.img} alt={s.label} className="h-full w-full object-cover" />}
                      </div>
                      <p className="px-2 py-1.5 text-[11px] font-bold">{s.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {visibility.features && (
              <div data-testid="preview-section-features" className="p-5">
                <p className="text-xs font-extrabold">{pAr ? featuresTitleAr : featuresTitleEn}</p>
                <div className={`mt-2.5 grid gap-2 ${viewport === 'mobile' ? 'grid-cols-1' : 'grid-cols-2'}`}>
                  {features.slice(0, 4).map((f, i) => (
                    <div
                      key={i}
                      className={`rounded-lg border p-2.5 ${
                        previewDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <p className="text-[11px] font-bold">{pAr ? f.title_ar : f.title_en}</p>
                      <p className="mt-0.5 line-clamp-2 text-[10px] opacity-70">
                        {pAr ? f.description_ar : f.description_en}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {visibility.modules && (
              <div data-testid="preview-section-modules" className="p-5">
                <p className="text-xs font-extrabold">{pAr ? modulesTitleAr : modulesTitleEn}</p>
                <div className={`mt-2.5 grid gap-2 ${viewport === 'mobile' ? 'grid-cols-1' : 'grid-cols-4'}`}>
                  {modules.slice(0, 4).map((m) => (
                    <div
                      key={m.key}
                      className={`rounded-lg border p-2.5 ${
                        previewDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <p className="text-[11px] font-bold">{pAr ? m.title_ar : m.title_en}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {visibility.pricing && (
              <div data-testid="preview-section-pricing" className="p-5">
                <p className="text-xs font-extrabold">{pAr ? 'الباقات والأسعار' : 'Plans & Pricing'}</p>
                <div className={`mt-2.5 grid gap-2 ${viewport === 'mobile' ? 'grid-cols-1' : 'grid-cols-3'}`}>
                  {(pAr ? ['باقة البداية', 'باقة الأعمال', 'باقة الفروع'] : ['Startup', 'Business', 'Enterprise']).map(
                    (planName, i) => (
                      <div
                        key={planName}
                        style={i === 1 ? { borderColor: primaryColor } : undefined}
                        className={`rounded-lg border p-3 ${
                          previewDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <p className="text-xs font-bold">{planName}</p>
                        <div
                          style={{ backgroundColor: primaryColor, borderRadius: branding.radius }}
                          className="mt-2 py-1 text-center text-[10px] font-bold text-white"
                        >
                          {pAr ? 'اشترك الآن' : 'Subscribe'}
                        </div>
                      </div>
                    )
                  )}
                </div>
              </div>
            )}

            {visibility.how_it_works && (
              <div data-testid="preview-section-how_it_works" className="px-5 py-4 text-xs font-bold opacity-80">
                {pAr ? '01 اختر الباقة ← 02 أدخل بيانات منشأتك ← 03 ابدأ العمل فوراً' : '01 Choose Plan → 02 Configure Business → 03 Go Live'}
              </div>
            )}

            {visibility.contact && (
              <div data-testid="preview-section-contact" className="px-5 py-4 text-xs opacity-80">
                <p className="font-bold">{pAr ? 'نموذج التواصل وطلب عرض السعر مفعّل' : 'Contact & Quote Form Active'}</p>
              </div>
            )}

            {visibility.faq && (
              <div data-testid="preview-section-faq" className="p-5">
                <p className="text-xs font-extrabold">
                  {pAr ? `الأسئلة الشائعة (${faqs.length})` : `FAQs (${faqs.length})`}
                </p>
              </div>
            )}

            {visibility.final_cta && (
              <div data-testid="preview-section-final_cta" className="p-5">
                <div
                  style={{ backgroundColor: primaryColor, borderRadius: branding.radius }}
                  className="p-4 text-center text-xs font-bold text-white"
                >
                  {pAr ? 'ابدأ اشتراكك المباشر الآن' : 'Start Your Subscription Now'}
                </div>
              </div>
            )}
          </div>

          {/* Preview Footer */}
          <div
            className={`border-t px-5 py-3 text-center text-[10px] opacity-75 ${
              previewDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-50'
            }`}
          >
            {pAr ? footer.copyright_ar : footer.copyright_en}
          </div>
        </div>
      </div>
    </SectionCard>
  );
}
