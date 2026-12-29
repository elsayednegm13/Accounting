import type { CmsMediaSlot } from '../../lib/api';

export type CmsVisibilityKey =
  | 'hero'
  | 'trust_bar'
  | 'sectors'
  | 'features'
  | 'modules'
  | 'pricing'
  | 'how_it_works'
  | 'faq'
  | 'contact'
  | 'final_cta';

export type CmsVisibilityMap = Record<CmsVisibilityKey, boolean>;

export const DEFAULT_CMS_VISIBILITY: CmsVisibilityMap = {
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
};

export interface CmsSectionDefinition {
  key: CmsVisibilityKey;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
}

export const CMS_SECTION_DEFINITIONS: ReadonlyArray<CmsSectionDefinition> = [
  {
    key: 'hero',
    titleAr: 'الغلاف الرئيسي والعرض الافتتاحي',
    titleEn: 'Hero Banner & Primary Offer',
    descriptionAr: 'العنوان الرئيسي، أزرار الاشتراك، النقاط المميزة، وصورة الغلاف.',
    descriptionEn: 'Primary headline, action buttons, highlights, and hero showcase visual.',
  },
  {
    key: 'trust_bar',
    titleAr: 'شريط المزايا والثقة السريع',
    titleEn: 'Trust & Milestones Strip',
    descriptionAr: 'البطاقات الأربع السريعة أسفل الغلاف لإبراز سرعة التشغيل والاعتمادية.',
    descriptionEn: 'Four summary cards below the hero highlighting launch speed and reliability.',
  },
  {
    key: 'sectors',
    titleAr: 'عرض القطاعات التجارية التفاعلي',
    titleEn: 'Interactive Sectors Showcase',
    descriptionAr: 'تبويبات التجزئة والصيدليات والمطاعم والخدمات مع صورها المخصّصة.',
    descriptionEn: 'Retail, pharmacy, restaurants, and services tabs with custom visuals.',
  },
  {
    key: 'features',
    titleAr: 'شبكة القدرات والمزايا التجارية',
    titleEn: 'Capabilities Bento Grid',
    descriptionAr: 'البطاقات البصرية للقدرات المحاسبية والمخزنية والضريبية.',
    descriptionEn: 'Visual capability cards covering automated accounting, stock, and compliance.',
  },
  {
    key: 'modules',
    titleAr: 'وحدات المنظومة المتكاملة',
    titleEn: 'Connected Business Modules',
    descriptionAr: 'عرض الوحدات المترابطة التي تنمو مع توسع نشاط المنشأة.',
    descriptionEn: 'Connected modules showcase dynamically driven by your content editor.',
  },
  {
    key: 'pricing',
    titleAr: 'الباقات والأسعار والاشتراك المباشر',
    titleEn: 'Plans, Pricing & Direct Checkout',
    descriptionAr: 'بطاقات الباقات الشهرية والسنوية المرتبطة بمحرك الاشتراك المباشر.',
    descriptionEn: 'Monthly and yearly subscription plans linked to self-serve checkout.',
  },
  {
    key: 'how_it_works',
    titleAr: 'خطوات البدء السريع (3 خطوات)',
    titleEn: 'How It Works (3-Step Launch)',
    descriptionAr: 'شرح رحلة الانضمام الفوري من اختيار الباقة حتى فتح مساحة العمل.',
    descriptionEn: 'Step-by-step onboarding journey from checkout to ready workspace.',
  },
  {
    key: 'contact',
    titleAr: 'نموذج التواصل وطلب عرض السعر',
    titleEn: 'Contact & Custom Quote Hub',
    descriptionAr: 'نموذج تواصل المبيعات والدعم وتبويب طلبات عروض الأسعار للمؤسسات.',
    descriptionEn: 'Dual-tab direct sales inquiry and custom enterprise quote request forms.',
  },
  {
    key: 'faq',
    titleAr: 'الأسئلة الشائعة',
    titleEn: 'Frequently Asked Questions',
    descriptionAr: 'الإجابات التفصيلية على أبرز استفسارات العملاء قبل الاشتراك.',
    descriptionEn: 'Expandable answers addressing common buyer questions before checkout.',
  },
  {
    key: 'final_cta',
    titleAr: 'بطاقة الدعوة الختامية للاشتراك',
    titleEn: 'Final Call-to-Action Banner',
    descriptionAr: 'الشريط التحفيزي الختامي قبل تذييل الصفحة للاشتراك أو طلب عرض سعر.',
    descriptionEn: 'Closing conversion banner above the footer for instant signup or quotes.',
  },
];

export interface CmsBrandingDraft {
  name_ar: string;
  tagline_ar: string;
  name_en: string;
  tagline_en: string;
  primary_color: string;
  accent_color: string;
  radius: string;
  vat_number: string;
  cr_number: string;
  website_url: string;
  support_email: string;
  logo_light_url: string | null;
  logo_dark_url: string | null;
  favicon_url: string | null;
}

export interface CmsMediaDraft {
  og_image: string | null;
  hero_image: string | null;
  sector_retail: string | null;
  sector_pharmacy: string | null;
  sector_fnb: string | null;
  sector_services: string | null;
}

export interface CmsSeoDraft {
  meta_title_ar: string;
  meta_title_en: string;
  meta_description_ar: string;
  meta_description_en: string;
  keywords_ar: string;
  keywords_en: string;
  canonical_base_url: string;
  twitter_handle: string;
  google_site_verification: string;
  robots_index: boolean;
}

export interface CmsHeroDraft {
  badge_ar: string;
  title_ar: string;
  subtitle_ar: string;
  primary_cta_ar: string;
  secondary_cta_ar: string;
  highlights_ar: string[];
  badge_en: string;
  title_en: string;
  subtitle_en: string;
  primary_cta_en: string;
  secondary_cta_en: string;
  highlights_en: string[];
}

export interface CmsFeatureItem {
  title_ar: string;
  description_ar: string;
  title_en: string;
  description_en: string;
}

export interface CmsModuleItem {
  key: string;
  title_ar: string;
  description_ar: string;
  title_en: string;
  description_en: string;
}

export interface CmsFaqItem {
  question_ar: string;
  answer_ar: string;
  question_en: string;
  answer_en: string;
}

export interface CmsFooterDraft {
  copyright_ar: string;
  address_ar: string;
  copyright_en: string;
  address_en: string;
  email: string;
  phone: string;
}

export interface CmsContactConfigDraft {
  auto_reply_ar: string;
  auto_reply_en: string;
  notification_email: string;
  show_company_field: boolean;
  show_phone_field: boolean;
  show_branches_field: boolean;
  show_employees_field: boolean;
  show_plan_selector: boolean;
}

export type MediaSlotActionHandler = (slot: CmsMediaSlot, file: File) => Promise<void>;
export type MediaSlotDeleteHandler = (slot: CmsMediaSlot) => Promise<void>;
