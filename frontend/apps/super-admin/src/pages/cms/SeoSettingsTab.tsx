import * as React from 'react';
import { Globe, Search, Sparkles } from 'lucide-react';
import {
  Badge,
  Button,
  FormField,
  Grid,
  GridItem,
  Input,
  SectionCard,
  SwitchCard,
  Textarea,
} from '@accounting/ui';
import type { CmsBrandingDraft, CmsSeoDraft } from './types';

export interface SeoSettingsTabProps {
  isAr: boolean;
  seo: CmsSeoDraft;
  branding: CmsBrandingDraft;
  onChangeSeo: React.Dispatch<React.SetStateAction<CmsSeoDraft>>;
}

function counterTone(len: number, minIdeal: number, maxIdeal: number): 'success' | 'warning' | 'danger' {
  if (len >= minIdeal && len <= maxIdeal) return 'success';
  if (len > maxIdeal + 15 || len === 0) return 'danger';
  return 'warning';
}

export function SeoSettingsTab({
  isAr,
  seo,
  branding,
  onChangeSeo,
}: SeoSettingsTabProps): React.JSX.Element {
  const [previewLang, setPreviewLang] = React.useState<'ar' | 'en'>(isAr ? 'ar' : 'en');
  const pAr = previewLang === 'ar';

  const titleArLen = seo.meta_title_ar.trim().length;
  const titleEnLen = seo.meta_title_en.trim().length;
  const descArLen = seo.meta_description_ar.trim().length;
  const descEnLen = seo.meta_description_en.trim().length;

  const previewTitle = pAr
    ? seo.meta_title_ar.trim() || `${branding.name_ar} | منظومة المحاسبة والمخزون ونقاط البيع`
    : seo.meta_title_en.trim() || `${branding.name_en} | Cloud Accounting, Inventory & POS`;

  const previewDescription = pAr
    ? seo.meta_description_ar.trim() || branding.tagline_ar
    : seo.meta_description_en.trim() || branding.tagline_en;

  const cleanDomain = (seo.canonical_base_url || branding.website_url || 'https://store-accura.com')
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');

  return (
    <div className="flex flex-col gap-6" data-testid="cms-seo-tab-panel">
      {/* 1. Live Google Search Result Preview Card */}
      <SectionCard
        title={isAr ? 'معاينة نتيجة البحث الحية في جوجل' : 'Live Google Search Result Preview'}
        description={
          isAr
            ? 'هكذا سيظهر موقعك في نتائج بحث جوجل عند حفظ هذه الإعدادات.'
            : 'Preview how your website will appear in Google Search results before saving.'
        }
        headerAction={
          <div className="flex items-center gap-2">
            <Badge variant={seo.robots_index ? 'success' : 'warning'} dot>
              {seo.robots_index
                ? isAr
                  ? 'مسموح بالفهرسة'
                  : 'Indexable'
                : isAr
                  ? 'مخفي عن الفهرسة'
                  : 'No-Index Active'}
            </Badge>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setPreviewLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
              data-testid="seo-preview-lang-toggle"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{pAr ? 'معاينة بالعربية' : 'English Preview'}</span>
            </Button>
          </div>
        }
      >
        <div
          dir={pAr ? 'rtl' : 'ltr'}
          data-testid="seo-google-preview-card"
          className="mx-auto max-w-2xl rounded-2xl border border-edge-subtle bg-white p-5 text-start shadow-xs dark:bg-slate-900"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
              {branding.favicon_url ? (
                <img
                  src={branding.favicon_url}
                  alt={branding.name_en}
                  className="h-4 w-4 object-contain"
                />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-brand-primary" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                {pAr ? branding.name_ar : branding.name_en}
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400" dir="ltr">
                https://{cleanDomain}
              </p>
            </div>
          </div>

          <h3
            data-testid="seo-google-preview-title"
            className="mt-2.5 line-clamp-1 text-lg font-medium text-[#1a0dab] dark:text-[#8ab4f8]"
          >
            {previewTitle}
          </h3>
          <p
            data-testid="seo-google-preview-description"
            className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300"
          >
            {previewDescription}
          </p>
        </div>
      </SectionCard>

      {/* 2. Search Titles, Descriptions & Keywords */}
      <SectionCard
        title={isAr ? 'عناوين وأوصاف محركات البحث والكلمات المفتاحية' : 'Search Titles, Descriptions & Keywords'}
        description={
          isAr
            ? 'الطول المثالي لعنوان الصفحة 50–60 حرفاً وللوصف 140–160 حرفاً لتحقيق أعلى نسبة نقر.'
            : 'Aim for 50–60 characters for page titles and 140–160 characters for descriptions.'
        }
        headerAction={
          <Badge variant="info">
            <span className="inline-flex items-center gap-1">
              <Search className="h-3.5 w-3.5" />
              {isAr ? 'تحسين محركات البحث' : 'Search Optimization'}
            </span>
          </Badge>
        }
      >
        <Grid cols={12} gap="md">
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField
              htmlFor="seo-title-ar"
              label={isAr ? 'عنوان محركات البحث (عربي)' : 'Search Meta Title (Arabic)'}
              hint={
                <span className="inline-flex items-center gap-2">
                  <Badge variant={counterTone(titleArLen, 35, 65)} className="tabular-nums">
                    {titleArLen} / 60
                  </Badge>
                  <span>{isAr ? 'المثالي: 50–60 حرفاً' : 'Ideal: 50–60 chars'}</span>
                </span>
              }
            >
              <Input
                id="seo-title-ar"
                data-testid="seo-meta-title-ar"
                value={seo.meta_title_ar}
                onChange={(e) => onChangeSeo((p) => ({ ...p, meta_title_ar: e.target.value }))}
              />
            </FormField>
          </GridItem>

          <GridItem colSpan={12} mdColSpan={6}>
            <FormField
              htmlFor="seo-title-en"
              label={isAr ? 'عنوان محركات البحث (إنجليزي)' : 'Search Meta Title (English)'}
              hint={
                <span className="inline-flex items-center gap-2">
                  <Badge variant={counterTone(titleEnLen, 35, 65)} className="tabular-nums">
                    {titleEnLen} / 60
                  </Badge>
                  <span>{isAr ? 'المثالي: 50–60 حرفاً' : 'Ideal: 50–60 chars'}</span>
                </span>
              }
            >
              <Input
                id="seo-title-en"
                data-testid="seo-meta-title-en"
                dir="ltr"
                value={seo.meta_title_en}
                onChange={(e) => onChangeSeo((p) => ({ ...p, meta_title_en: e.target.value }))}
              />
            </FormField>
          </GridItem>

          <GridItem colSpan={12} mdColSpan={6}>
            <FormField
              htmlFor="seo-desc-ar"
              label={isAr ? 'وصف محركات البحث (عربي)' : 'Search Meta Description (Arabic)'}
              hint={
                <span className="inline-flex items-center gap-2">
                  <Badge variant={counterTone(descArLen, 110, 165)} className="tabular-nums">
                    {descArLen} / 160
                  </Badge>
                  <span>{isAr ? 'المثالي: 140–160 حرفاً' : 'Ideal: 140–160 chars'}</span>
                </span>
              }
            >
              <Textarea
                id="seo-desc-ar"
                data-testid="seo-meta-description-ar"
                rows={3}
                value={seo.meta_description_ar}
                onChange={(e) => onChangeSeo((p) => ({ ...p, meta_description_ar: e.target.value }))}
              />
            </FormField>
          </GridItem>

          <GridItem colSpan={12} mdColSpan={6}>
            <FormField
              htmlFor="seo-desc-en"
              label={isAr ? 'وصف محركات البحث (إنجليزي)' : 'Search Meta Description (English)'}
              hint={
                <span className="inline-flex items-center gap-2">
                  <Badge variant={counterTone(descEnLen, 110, 165)} className="tabular-nums">
                    {descEnLen} / 160
                  </Badge>
                  <span>{isAr ? 'المثالي: 140–160 حرفاً' : 'Ideal: 140–160 chars'}</span>
                </span>
              }
            >
              <Textarea
                id="seo-desc-en"
                data-testid="seo-meta-description-en"
                dir="ltr"
                rows={3}
                value={seo.meta_description_en}
                onChange={(e) => onChangeSeo((p) => ({ ...p, meta_description_en: e.target.value }))}
              />
            </FormField>
          </GridItem>

          <GridItem colSpan={12} mdColSpan={6}>
            <FormField
              htmlFor="seo-keywords-ar"
              label={isAr ? 'الكلمات المفتاحية (عربي)' : 'Keywords (Arabic)'}
              hint={isAr ? 'افصل بين الكلمات بفاصلة' : 'Comma-separated phrases'}
            >
              <Input
                id="seo-keywords-ar"
                value={seo.keywords_ar}
                onChange={(e) => onChangeSeo((p) => ({ ...p, keywords_ar: e.target.value }))}
              />
            </FormField>
          </GridItem>

          <GridItem colSpan={12} mdColSpan={6}>
            <FormField
              htmlFor="seo-keywords-en"
              label={isAr ? 'الكلمات المفتاحية (إنجليزي)' : 'Keywords (English)'}
              hint={isAr ? 'افصل بين الكلمات بفاصلة' : 'Comma-separated phrases'}
            >
              <Input
                id="seo-keywords-en"
                dir="ltr"
                value={seo.keywords_en}
                onChange={(e) => onChangeSeo((p) => ({ ...p, keywords_en: e.target.value }))}
              />
            </FormField>
          </GridItem>
        </Grid>
      </SectionCard>

      {/* 3. Canonical Domain, Verification & Crawling Policy */}
      <SectionCard
        title={isAr ? 'الرابط الأساسي والفهرسة والتحقق من الملكية' : 'Canonical Domain, Indexing & Site Verification'}
      >
        <Grid cols={12} gap="md">
          <GridItem colSpan={12} mdColSpan={4}>
            <FormField
              htmlFor="seo-canonical-url"
              label={isAr ? 'الرابط الأساسي للموقع' : 'Canonical Base URL'}
            >
              <Input
                id="seo-canonical-url"
                data-testid="seo-canonical-url"
                dir="ltr"
                placeholder="https://store-accura.com"
                value={seo.canonical_base_url}
                onChange={(e) => onChangeSeo((p) => ({ ...p, canonical_base_url: e.target.value }))}
              />
            </FormField>
          </GridItem>

          <GridItem colSpan={12} mdColSpan={4}>
            <FormField
              htmlFor="seo-twitter-handle"
              label={isAr ? 'حساب المنصة على إكس (اختياري)' : 'X / Twitter Handle (Optional)'}
            >
              <Input
                id="seo-twitter-handle"
                dir="ltr"
                placeholder="@accurastore"
                value={seo.twitter_handle}
                onChange={(e) => onChangeSeo((p) => ({ ...p, twitter_handle: e.target.value }))}
              />
            </FormField>
          </GridItem>

          <GridItem colSpan={12} mdColSpan={4}>
            <FormField
              htmlFor="seo-google-verification"
              label={isAr ? 'رمز التحقق من محرك بحث جوجل' : 'Google Site Verification Code'}
            >
              <Input
                id="seo-google-verification"
                dir="ltr"
                placeholder="google-site-verification-token"
                value={seo.google_site_verification}
                onChange={(e) =>
                  onChangeSeo((p) => ({ ...p, google_site_verification: e.target.value }))
                }
              />
            </FormField>
          </GridItem>

          <GridItem colSpan={12}>
            <SwitchCard
              data-testid="seo-robots-index-switch"
              title={isAr ? 'السماح لمحركات البحث بفهرسة الموقع' : 'Allow Search Engines to Index Website'}
              description={
                isAr
                  ? 'فعّل هذا الخيار لظهور موقعك في نتائج بحث جوجل وخريطة الموقع، أو أوقفه مؤقتاً أثناء الصيانة.'
                  : 'Enable so search engines crawl and index the public site; turn off temporarily during maintenance.'
              }
              checked={seo.robots_index}
              onCheckedChange={(checked) => onChangeSeo((p) => ({ ...p, robots_index: checked }))}
            />
          </GridItem>
        </Grid>
      </SectionCard>
    </div>
  );
}
