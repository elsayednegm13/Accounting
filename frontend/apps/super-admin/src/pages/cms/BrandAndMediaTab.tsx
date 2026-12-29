import * as React from 'react';
import { AlertTriangle, CheckCircle2, Image as ImageIcon, Palette, Receipt } from 'lucide-react';
import { evaluateBrandColor, isValidHexColor } from '@accounting/shared';
import {
  Badge,
  FormField,
  Grid,
  GridItem,
  Input,
  MediaDropzone,
  SectionCard,
  StyledSelect,
  Textarea,
} from '@accounting/ui';
import type { CmsMediaSlot } from '../../lib/api';
import type {
  CmsBrandingDraft,
  CmsMediaDraft,
  MediaSlotActionHandler,
  MediaSlotDeleteHandler,
} from './types';

export interface BrandAndMediaTabProps {
  isAr: boolean;
  branding: CmsBrandingDraft;
  media: CmsMediaDraft;
  uploadingSlot: CmsMediaSlot | null;
  slotErrors: Partial<Record<CmsMediaSlot, string | null>>;
  onChangeBranding: React.Dispatch<React.SetStateAction<CmsBrandingDraft>>;
  onUploadMedia: MediaSlotActionHandler;
  onDeleteMedia: MediaSlotDeleteHandler;
}

export function BrandAndMediaTab({
  isAr,
  branding,
  media,
  uploadingSlot,
  slotErrors,
  onChangeBranding,
  onUploadMedia,
  onDeleteMedia,
}: BrandAndMediaTabProps): React.JSX.Element {
  const safePrimary = isValidHexColor(branding.primary_color) ? branding.primary_color : '#0F766E';
  const contrastEval = React.useMemo(() => evaluateBrandColor(safePrimary), [safePrimary]);

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Platform Identity & Legal Tax Info */}
      <SectionCard
        title={isAr ? 'الهوية الرسمية والبيانات الضريبية للمنصة' : 'Platform Identity & Legal Tax Details'}
        description={
          isAr
            ? 'تظهر هذه الهوية في الموقع التعريفي وفواتير الاشتراك الضريبية الصادرة للشركات.'
            : 'Displayed across the marketing site and official platform subscription tax invoices.'
        }
      >
        <Grid cols={12} gap="md">
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-name-ar" label={isAr ? 'اسم المنصة (عربي)' : 'Platform Name (Arabic)'} required>
              <Input
                id="cms-name-ar"
                value={branding.name_ar}
                onChange={(e) => onChangeBranding((p) => ({ ...p, name_ar: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-name-en" label={isAr ? 'اسم المنصة (إنجليزي)' : 'Platform Name (English)'} required>
              <Input
                id="cms-name-en"
                dir="ltr"
                value={branding.name_en}
                onChange={(e) => onChangeBranding((p) => ({ ...p, name_en: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-tagline-ar" label={isAr ? 'الشعار اللفظي (عربي)' : 'Tagline (Arabic)'}>
              <Textarea
                id="cms-tagline-ar"
                rows={3}
                value={branding.tagline_ar}
                onChange={(e) => onChangeBranding((p) => ({ ...p, tagline_ar: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-tagline-en" label={isAr ? 'الشعار اللفظي (إنجليزي)' : 'Tagline (English)'}>
              <Textarea
                id="cms-tagline-en"
                dir="ltr"
                rows={3}
                value={branding.tagline_en}
                onChange={(e) => onChangeBranding((p) => ({ ...p, tagline_en: e.target.value }))}
              />
            </FormField>
          </GridItem>

          <GridItem colSpan={12} mdColSpan={6}>
            <FormField
              htmlFor="cms-vat-number"
              label={isAr ? 'الرقم الضريبي للمنصة' : 'Platform VAT Registration Number'}
              hint={
                isAr
                  ? 'يُحفظ بأمان ولا يُمسح أبداً عند تحديث نصوص الموقع، ويُستخدم تلقائياً في فواتير المنصة.'
                  : 'Preserved safely on all CMS updates and automatically embedded on subscription tax invoices.'
              }
            >
              <div className="relative">
                <Input
                  id="cms-vat-number"
                  data-testid="cms-vat-number-input"
                  dir="ltr"
                  className="font-mono tabular-nums"
                  placeholder="310000000000003"
                  value={branding.vat_number}
                  onChange={(e) => onChangeBranding((p) => ({ ...p, vat_number: e.target.value }))}
                />
              </div>
            </FormField>
          </GridItem>

          <GridItem colSpan={12} mdColSpan={6}>
            <FormField
              htmlFor="cms-cr-number"
              label={isAr ? 'رقم السجل التجاري للمنصة' : 'Commercial Registration Number'}
              hint={
                isAr
                  ? 'اختياري — يظهر في ترويسة الفواتير وبيانات المنشأة المشغّلة.'
                  : 'Optional — displayed on platform invoice headers and legal notices.'
              }
            >
              <Input
                id="cms-cr-number"
                dir="ltr"
                className="font-mono tabular-nums"
                placeholder="1010000000"
                value={branding.cr_number}
                onChange={(e) => onChangeBranding((p) => ({ ...p, cr_number: e.target.value }))}
              />
            </FormField>
          </GridItem>

          <GridItem colSpan={12} mdColSpan={6}>
            <FormField
              htmlFor="cms-website-url"
              label={isAr ? 'رابط الموقع الرسمي' : 'Official Website URL'}
            >
              <Input
                id="cms-website-url"
                dir="ltr"
                placeholder="https://store-accura.com"
                value={branding.website_url}
                onChange={(e) => onChangeBranding((p) => ({ ...p, website_url: e.target.value }))}
              />
            </FormField>
          </GridItem>

          <GridItem colSpan={12} mdColSpan={6}>
            <FormField
              htmlFor="cms-support-email"
              label={isAr ? 'بريد الدعم الرسمي للمنصة' : 'Official Support Email'}
            >
              <Input
                id="cms-support-email"
                dir="ltr"
                type="email"
                placeholder="support@store-accura.com"
                value={branding.support_email}
                onChange={(e) => onChangeBranding((p) => ({ ...p, support_email: e.target.value }))}
              />
            </FormField>
          </GridItem>
        </Grid>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-edge-subtle bg-surface-muted/60 px-3.5 py-2.5 text-xs text-ink-secondary">
          <Receipt className="h-4 w-4 shrink-0 text-brand-primary" />
          <span>
            {isAr
              ? 'الرقم الضريبي ورقم السجل التجاري محفوظان بشكل مستقل وآمن عند أي تحديث للمحتوى أو الوسائط.'
              : 'Tax and commercial registration metadata are preserved independently during every CMS save.'}
          </span>
        </div>
      </SectionCard>

      {/* 2. Brand Colors & Radius */}
      <SectionCard
        title={isAr ? 'الألوان والهوية البصرية' : 'Brand Colors & Corner Radius'}
        description={
          isAr
            ? 'يُحقن اللون الأساسي والثانوي تلقائياً في الموقع التعريفي مع فحص وضوح التباين.'
            : 'Primary and accent colors are injected live into the marketing site with contrast checks.'
        }
        headerAction={
          <Badge variant={contrastEval.passesButtonAA ? 'success' : 'warning'}>
            {contrastEval.passesButtonAA ? (
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isAr
                  ? `تباين ممتاز (${contrastEval.foregroundContrast}:1)`
                  : `Great Contrast (${contrastEval.foregroundContrast}:1)`}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <AlertTriangle className="h-3.5 w-3.5" />
                {isAr
                  ? `تباين منخفض (${contrastEval.foregroundContrast}:1)`
                  : `Low Contrast (${contrastEval.foregroundContrast}:1)`}
              </span>
            )}
          </Badge>
        }
      >
        <Grid cols={12} gap="md">
          <GridItem colSpan={12} mdColSpan={4}>
            <FormField htmlFor="cms-primary-color" label={isAr ? 'اللون الأساسي' : 'Primary Color'}>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label={isAr ? 'منتقي اللون الأساسي' : 'Primary color picker'}
                  className="h-10 w-12 shrink-0 cursor-pointer rounded-xl border border-edge-strong bg-surface-card p-1"
                  value={safePrimary}
                  onChange={(e) => onChangeBranding((p) => ({ ...p, primary_color: e.target.value }))}
                />
                <Input
                  id="cms-primary-color"
                  dir="ltr"
                  className="font-mono"
                  value={branding.primary_color}
                  onChange={(e) => onChangeBranding((p) => ({ ...p, primary_color: e.target.value }))}
                />
              </div>
            </FormField>
          </GridItem>

          <GridItem colSpan={12} mdColSpan={4}>
            <FormField htmlFor="cms-accent-color" label={isAr ? 'اللون الثانوي' : 'Accent Color'}>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label={isAr ? 'منتقي اللون الثانوي' : 'Accent color picker'}
                  className="h-10 w-12 shrink-0 cursor-pointer rounded-xl border border-edge-strong bg-surface-card p-1"
                  value={isValidHexColor(branding.accent_color) ? branding.accent_color : '#0284C7'}
                  onChange={(e) => onChangeBranding((p) => ({ ...p, accent_color: e.target.value }))}
                />
                <Input
                  id="cms-accent-color"
                  dir="ltr"
                  className="font-mono"
                  value={branding.accent_color}
                  onChange={(e) => onChangeBranding((p) => ({ ...p, accent_color: e.target.value }))}
                />
              </div>
            </FormField>
          </GridItem>

          <GridItem colSpan={12} mdColSpan={4}>
            <FormField htmlFor="cms-radius" label={isAr ? 'استدارة الزوايا' : 'Corner Radius'}>
              <StyledSelect
                id="cms-radius"
                value={branding.radius}
                onChange={(e) => onChangeBranding((p) => ({ ...p, radius: e.target.value }))}
              >
                <option value="0.375rem">{isAr ? 'رسمية حادة (6px)' : 'Crisp (6px)'}</option>
                <option value="0.5rem">{isAr ? 'متوازنة (8px)' : 'Balanced (8px)'}</option>
                <option value="0.75rem">{isAr ? 'عصرية ناعمة (12px)' : 'Modern Soft (12px)'}</option>
                <option value="1rem">{isAr ? 'دائرية رحبة (16px)' : 'Rounded (16px)'}</option>
              </StyledSelect>
            </FormField>
          </GridItem>
        </Grid>

        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-edge-subtle bg-surface-muted/50 p-3">
          <Palette className="h-4 w-4 text-ink-muted" />
          <span className="text-xs font-medium text-ink-secondary">
            {isAr ? 'معاينة سريعة للزر الأساسي:' : 'Quick primary button preview:'}
          </span>
          <span
            style={{
              backgroundColor: safePrimary,
              color: contrastEval.recommendedForeground,
              borderRadius: branding.radius,
            }}
            className="inline-flex items-center px-4 py-1.5 text-xs font-bold shadow-xs"
          >
            {isAr ? 'ابدأ اشتراكك الآن' : 'Start Your Subscription'}
          </span>
        </div>
      </SectionCard>

      {/* 3. Drag-and-Drop Brand Assets Studio (Logos + Favicon) */}
      <SectionCard
        title={isAr ? 'استوديو الشعارات وأيقونة المتصفح' : 'Brand Logos & Browser Icon Studio'}
        description={
          isAr
            ? 'اسحب وأفلت الشعار النهاري والليلي وأيقونة المتصفح ليتم تحديثها فورياً في الموقع التعريفي دون الحاجة لكتابة روابط.'
            : 'Drag and drop light/dark logos and your browser icon to update the marketing site immediately.'
        }
      >
        <Grid cols={12} gap="md">
          <GridItem colSpan={12} mdColSpan={4}>
            <MediaDropzone
              testId="dropzone-logo_light"
              locale={isAr ? 'ar' : 'en'}
              label={isAr ? 'الشعار النهاري' : 'Light Mode Logo'}
              description={isAr ? 'يظهر على الخلفية الفاتحة في رأس وتذييل الموقع.' : 'Shown on light surfaces in header and footer.'}
              accept="image/png,image/jpeg,image/webp"
              maxSizeMb={5}
              previewAspect="logo"
              valueUrl={branding.logo_light_url}
              uploading={uploadingSlot === 'logo_light'}
              error={slotErrors.logo_light ?? null}
              onSelectFile={(file) => onUploadMedia('logo_light', file)}
              onRestoreDefault={() => onDeleteMedia('logo_light')}
            />
          </GridItem>

          <GridItem colSpan={12} mdColSpan={4}>
            <MediaDropzone
              testId="dropzone-logo_dark"
              locale={isAr ? 'ar' : 'en'}
              label={isAr ? 'الشعار الليلي' : 'Dark Mode Logo'}
              description={isAr ? 'يظهر تلقائياً عند تفعيل الوضع الليلي في الموقع.' : 'Displayed automatically when visitors switch to dark mode.'}
              accept="image/png,image/jpeg,image/webp"
              maxSizeMb={5}
              previewAspect="logo"
              darkPreviewBg
              valueUrl={branding.logo_dark_url}
              fallbackPreviewUrl={branding.logo_light_url}
              uploading={uploadingSlot === 'logo_dark'}
              error={slotErrors.logo_dark ?? null}
              onSelectFile={(file) => onUploadMedia('logo_dark', file)}
              onRestoreDefault={() => onDeleteMedia('logo_dark')}
            />
          </GridItem>

          <GridItem colSpan={12} mdColSpan={4}>
            <MediaDropzone
              testId="dropzone-favicon"
              locale={isAr ? 'ar' : 'en'}
              label={isAr ? 'أيقونة تبويب المتصفح' : 'Browser Tab Icon (Favicon)'}
              description={isAr ? 'الأيقونة المصغرة بجانب اسم الموقع في المتصفح.' : 'Small square icon shown in browser tabs and bookmarks.'}
              hint={isAr ? 'الصيغ المدعومة: PNG، WebP، ICO · الحد الأقصى 1 ميجابايت' : 'Supported: PNG, WebP, ICO · Max 1 MB'}
              accept="image/png,image/webp,image/x-icon,image/vnd.microsoft.icon,.ico"
              maxSizeMb={1}
              previewAspect="icon"
              valueUrl={branding.favicon_url}
              uploading={uploadingSlot === 'favicon'}
              error={slotErrors.favicon ?? null}
              onSelectFile={(file) => onUploadMedia('favicon', file)}
              onRestoreDefault={() => onDeleteMedia('favicon')}
            />
          </GridItem>
        </Grid>
      </SectionCard>

      {/* 4. Drag-and-Drop Hero, Social Share (OG), & Sector Images Studio */}
      <SectionCard
        title={isAr ? 'صورة المشاركة الاجتماعية وصور الغلاف والقطاعات' : 'Social Share Banner, Hero & Sector Visuals'}
        description={
          isAr
            ? 'ارفع بانر المشاركة الاجتماعية (16:9 لواتساب وإكس ولينكدإن وجوجل) وصورة الغلاف الرئيسي وصور القطاعات الأربعة.'
            : 'Upload a 16:9 social sharing banner plus bespoke imagery for the hero and business verticals.'
        }
        headerAction={
          <Badge variant="default">
            <span className="inline-flex items-center gap-1">
              <ImageIcon className="h-3.5 w-3.5" />
              {isAr ? '6 مواضع بصرية' : '6 Visual Slots'}
            </span>
          </Badge>
        }
      >
        <Grid cols={12} gap="md">
          <GridItem colSpan={12} mdColSpan={6}>
            <MediaDropzone
              testId="dropzone-og_image"
              locale={isAr ? 'ar' : 'en'}
              label={isAr ? 'صورة المشاركة الاجتماعية (بانر 16:9)' : 'Social Share Banner (16:9 OG Image)'}
              description={
                isAr
                  ? 'تظهر تلقائياً عند مشاركة رابط الموقع في واتساب وX ولينكدإن ونتائج محركات البحث (المقاس المثالي 1200×630).'
                  : 'Displayed when sharing links on WhatsApp, X, LinkedIn, and search engines (recommended 1200×630).'
              }
              accept="image/png,image/jpeg,image/webp"
              maxSizeMb={5}
              previewAspect="wide"
              valueUrl={media.og_image}
              uploading={uploadingSlot === 'og_image'}
              error={slotErrors.og_image ?? null}
              onSelectFile={(file) => onUploadMedia('og_image', file)}
              onRestoreDefault={() => onDeleteMedia('og_image')}
            />
          </GridItem>

          <GridItem colSpan={12} mdColSpan={6}>
            <MediaDropzone
              testId="dropzone-hero_image"
              locale={isAr ? 'ar' : 'en'}
              label={isAr ? 'صورة الغلاف الرئيسي' : 'Hero Main Showcase Image'}
              description={isAr ? 'الصورة الترحيبية الأبرز في أعلى الصفحة الرئيسية.' : 'Primary featured visual displayed in the hero banner.'}
              accept="image/png,image/jpeg,image/webp"
              maxSizeMb={5}
              previewAspect="wide"
              valueUrl={media.hero_image}
              uploading={uploadingSlot === 'hero_image'}
              error={slotErrors.hero_image ?? null}
              onSelectFile={(file) => onUploadMedia('hero_image', file)}
              onRestoreDefault={() => onDeleteMedia('hero_image')}
            />
          </GridItem>

          <GridItem colSpan={12} mdColSpan={6}>
            <MediaDropzone
              testId="dropzone-sector_retail"
              locale={isAr ? 'ar' : 'en'}
              label={isAr ? 'صورة قطاع التجزئة والسوبرماركت' : 'Retail & Supermarkets Sector Image'}
              accept="image/png,image/jpeg,image/webp"
              maxSizeMb={5}
              previewAspect="wide"
              valueUrl={media.sector_retail}
              uploading={uploadingSlot === 'sector_retail'}
              error={slotErrors.sector_retail ?? null}
              onSelectFile={(file) => onUploadMedia('sector_retail', file)}
              onRestoreDefault={() => onDeleteMedia('sector_retail')}
            />
          </GridItem>

          <GridItem colSpan={12} mdColSpan={6}>
            <MediaDropzone
              testId="dropzone-sector_pharmacy"
              locale={isAr ? 'ar' : 'en'}
              label={isAr ? 'صورة قطاع الصيدليات والأغذية' : 'Pharmacies & Food Stores Sector Image'}
              accept="image/png,image/jpeg,image/webp"
              maxSizeMb={5}
              previewAspect="wide"
              valueUrl={media.sector_pharmacy}
              uploading={uploadingSlot === 'sector_pharmacy'}
              error={slotErrors.sector_pharmacy ?? null}
              onSelectFile={(file) => onUploadMedia('sector_pharmacy', file)}
              onRestoreDefault={() => onDeleteMedia('sector_pharmacy')}
            />
          </GridItem>

          <GridItem colSpan={12} mdColSpan={6}>
            <MediaDropzone
              testId="dropzone-sector_fnb"
              locale={isAr ? 'ar' : 'en'}
              label={isAr ? 'صورة قطاع المطاعم والكافيهات' : 'Restaurants & Cafes Sector Image'}
              accept="image/png,image/jpeg,image/webp"
              maxSizeMb={5}
              previewAspect="wide"
              valueUrl={media.sector_fnb}
              uploading={uploadingSlot === 'sector_fnb'}
              error={slotErrors.sector_fnb ?? null}
              onSelectFile={(file) => onUploadMedia('sector_fnb', file)}
              onRestoreDefault={() => onDeleteMedia('sector_fnb')}
            />
          </GridItem>

          <GridItem colSpan={12} mdColSpan={6}>
            <MediaDropzone
              testId="dropzone-sector_services"
              locale={isAr ? 'ar' : 'en'}
              label={isAr ? 'صورة قطاع الشركات الناشئة والخدمات' : 'Startups & Service Firms Sector Image'}
              accept="image/png,image/jpeg,image/webp"
              maxSizeMb={5}
              previewAspect="wide"
              valueUrl={media.sector_services}
              uploading={uploadingSlot === 'sector_services'}
              error={slotErrors.sector_services ?? null}
              onSelectFile={(file) => onUploadMedia('sector_services', file)}
              onRestoreDefault={() => onDeleteMedia('sector_services')}
            />
          </GridItem>
        </Grid>
      </SectionCard>
    </div>
  );
}
