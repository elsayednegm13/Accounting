'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Globe,
  HeartPulse,
  Loader2,
  Lock,
  Receipt,
  Sparkles,
  Store,
  UserCheck,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import {
  applySiteBrandingToDocument,
  checkOnboardingSlug,
  completeOnboarding,
  getTenantBaseDomain,
  getTenantPortalBaseUrl,
  type CompleteOnboardingResult,
  type PublicSitePayload,
  type SlugAvailabilityResult,
  type WebLocale,
} from '../lib/public-site';
import { SiteHeader } from './SiteHeader';

export interface OnboardingPageClientProps {
  initialSite: PublicSitePayload;
  onboardingToken: string;
  sessionToken?: string;
  disableToaster?: boolean;
  onRedirect?: (url: string) => void;
}

type IndustryChoiceKey = 'retail' | 'pharmacy' | 'fnb' | 'services';

interface IndustryChoice {
  key: IndustryChoiceKey;
  template: 'retail_pos' | 'fnb_restaurant' | 'services_startup';
  icon: React.ComponentType<{ className?: string }>;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
}

const INDUSTRY_CHOICES: IndustryChoice[] = [
  {
    key: 'retail',
    template: 'retail_pos',
    icon: Store,
    titleAr: 'متجر تجزئة / سوبرماركت',
    titleEn: 'Retail Store / Supermarket',
    descAr: 'دليل حسابات التجزئة والمخزون ونقاط البيع السريعة بالباركود',
    descEn: 'Retail accounts, multi-branch stock & barcode checkout',
  },
  {
    key: 'pharmacy',
    template: 'retail_pos',
    icon: HeartPulse,
    titleAr: 'صيدلية / أغذية ومستلزمات',
    titleEn: 'Pharmacy / Food & Supplies',
    descAr: 'تتبع التشغيلات وتواريخ الصلاحية والصرف بالأقرب انتهاءً',
    descEn: 'Batch tracking, expiry radar & earliest-expiry dispatch',
  },
  {
    key: 'fnb',
    template: 'fnb_restaurant',
    icon: UtensilsCrossed,
    titleAr: 'مطعم / كافيه',
    titleEn: 'Restaurant / Cafe',
    descAr: 'صالات وطاولات وإضافات الوجبات وشاشة المطبخ اللحظية',
    descEn: 'Dining halls, meal add-ons & live kitchen display',
  },
  {
    key: 'services',
    template: 'services_startup',
    icon: Briefcase,
    titleAr: 'شركة خدمات / ناشئة',
    titleEn: 'Services / Startup',
    descAr: 'عروض الأسعار والفواتير الضريبية ومؤشرات السيولة ومراكز التكلفة',
    descEn: 'Proposals, tax invoices, cash flow & cost-center reporting',
  },
];

function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  labelAr: string;
  labelEn: string;
  colorClass: string;
} {
  if (!password) {
    return { score: 0, labelAr: '', labelEn: '', colorClass: 'bg-edge-subtle' };
  }
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  const clamped = Math.min(4, Math.max(1, score)) as 1 | 2 | 3 | 4;
  if (clamped === 1) {
    return { score: 1, labelAr: 'ضعيفة', labelEn: 'Weak', colorClass: 'bg-rose-500' };
  }
  if (clamped === 2) {
    return { score: 2, labelAr: 'متوسطة', labelEn: 'Fair', colorClass: 'bg-amber-500' };
  }
  if (clamped === 3) {
    return { score: 3, labelAr: 'قوية', labelEn: 'Strong', colorClass: 'bg-emerald-500' };
  }
  return { score: 4, labelAr: 'قوية جداً', labelEn: 'Very Strong', colorClass: 'bg-emerald-600' };
}

export function OnboardingPageClient({
  initialSite,
  onboardingToken,
  disableToaster = false,
  onRedirect,
}: OnboardingPageClientProps): React.JSX.Element {
  const [locale, setLocale] = React.useState<WebLocale>('ar');
  const [dark, setDark] = React.useState(false);

  const [companyNameAr, setCompanyNameAr] = React.useState('');
  const [companyNameEn, setCompanyNameEn] = React.useState('');
  const [industryChoice, setIndustryChoice] = React.useState<IndustryChoiceKey>('retail');
  const [currency, setCurrency] = React.useState('SAR');
  const [vatNumber, setVatNumber] = React.useState('');

  const [subdomainHandle, setSubdomainHandle] = React.useState('');
  const [slugChecking, setSlugChecking] = React.useState(false);
  const [slugStatus, setSlugStatus] = React.useState<SlugAvailabilityResult | null>(null);

  const [adminName, setAdminName] = React.useState('');
  const [adminEmail, setAdminEmail] = React.useState('');
  const [adminPassword, setAdminPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [completed, setCompleted] = React.useState<CompleteOnboardingResult | null>(null);

  const isAr = locale === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const baseDomain = getTenantBaseDomain();

  React.useEffect(() => {
    applySiteBrandingToDocument(initialSite, locale, dark);
  }, [initialSite, locale, dark]);

  // Debounced live subdomain availability check
  React.useEffect(() => {
    const cleaned = subdomainHandle.trim().toLowerCase();
    if (cleaned.length < 3) {
      setSlugStatus(null);
      setSlugChecking(false);
      return;
    }

    let cancelled = false;
    setSlugChecking(true);
    const timer = setTimeout(() => {
      void checkOnboardingSlug(cleaned)
        .then((result) => {
          if (!cancelled) {
            setSlugStatus(result);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setSlugStatus({ slug: cleaned, available: false, reason: 'invalid_format' });
          }
        })
        .finally(() => {
          if (!cancelled) {
            setSlugChecking(false);
          }
        });
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [subdomainHandle]);

  const strength = evaluatePasswordStrength(adminPassword);
  const selectedIndustryObj =
    INDUSTRY_CHOICES.find((c) => c.key === industryChoice) ?? INDUSTRY_CHOICES[0]!;

  const buildInstantHandoffUrl = (res: CompleteOnboardingResult): string => {
    // Always trust the authoritative handoff_url issued by the backend (uses real production subdomain).
    if (res.handoff_url && res.handoff_url.trim() !== '') {
      return res.handoff_url.trim();
    }
    const portalBase = res.portal_url?.trim()
      ? res.portal_url.replace(/\/+$/, '')
      : getTenantPortalBaseUrl();
    if (res.handoff_token && res.tenant_slug) {
      return `${portalBase}/auth/handoff?token=${encodeURIComponent(
        res.handoff_token
      )}&tenant=${encodeURIComponent(res.tenant_slug)}`;
    }
    return portalBase;
  };

  const handleComplete = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    const normalizedHandle = subdomainHandle.trim().toLowerCase();
    if (normalizedHandle.length < 3) {
      setErrorMessage(
        isAr
          ? 'يجب أن يتكون رابط منشأتك الخاص من 3 أحرف إنجليزية أو أرقام على الأقل.'
          : 'Your workspace address must be at least 3 characters long.'
      );
      return;
    }

    if (slugStatus && !slugStatus.available) {
      setErrorMessage(
        isAr
          ? 'هذا الرابط غير متاح أو محجوز؛ يرجى اختيار رابط آخر لمنشأتك.'
          : 'This workspace address is unavailable or reserved. Please choose another.'
      );
      return;
    }

    if (adminPassword.length < 8) {
      setErrorMessage(
        isAr
          ? 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.'
          : 'Password must be at least 8 characters long.'
      );
      return;
    }

    if (adminPassword !== confirmPassword) {
      setErrorMessage(
        isAr
          ? 'كلمة المرور وتأكيد كلمة المرور غير متطابقتين.'
          : 'Password and confirmation do not match.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await completeOnboarding({
        onboarding_token: onboardingToken,
        company_name: companyNameAr.trim(),
        company_name_ar: companyNameAr.trim(),
        company_name_en: companyNameEn.trim() || companyNameAr.trim(),
        slug: normalizedHandle,
        industry_template: selectedIndustryObj.template,
        locale,
        currency,
        vat_number: vatNumber.trim() || undefined,
        admin_name: adminName.trim(),
        admin_email: adminEmail.trim(),
        admin_password: adminPassword,
      });

      setCompleted(res);
      const targetHandoffUrl = buildInstantHandoffUrl(res);

      if (!disableToaster) {
        toast.success(
          isAr
            ? `تم تأسيس منشأتك بنجاح وإصدار الفاتورة ${res.invoice_number}`
            : `Workspace created! Invoice ${res.invoice_number} issued.`
        );
      }

      if (onRedirect) {
        onRedirect(targetHandoffUrl);
      } else {
        setTimeout(() => {
          window.location.assign(targetHandoffUrl);
        }, 1600);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر إكمال تأسيس المنشأة، يرجى مراجعة البيانات.'
            : 'Failed to provision your workspace. Please review your details.';
      setErrorMessage(msg);
      if (!disableToaster) {
        toast.error(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const slugReasonText = (reason: SlugAvailabilityResult['reason']): string => {
    if (reason === 'reserved') {
      return isAr ? 'هذا الرابط محجوز للنظام، اختر اسماً آخر.' : 'This address is reserved.';
    }
    if (reason === 'taken') {
      return isAr ? 'هذا الرابط مستخدم بالفعل، جرّب اسماً آخر.' : 'This address is already taken.';
    }
    return isAr
      ? 'استخدم أحرفاً إنجليزية صغيرة وأرقاماً وشرطة (-) فقط (3 أحرف على الأقل).'
      : 'Use lowercase letters, numbers, and hyphens only (min 3 chars).';
  };

  const finalHandoffUrl = completed ? buildInstantHandoffUrl(completed) : '';

  return (
    <div className="min-h-screen bg-surface-canvas text-ink-primary">
      {!disableToaster && (
        <Toaster
          position={isAr ? 'top-left' : 'top-right'}
          dir={isAr ? 'rtl' : 'ltr'}
          richColors
        />
      )}

      <SiteHeader
        site={initialSite}
        locale={locale}
        dark={dark}
        onToggleLocale={() => setLocale((prev) => (prev === 'ar' ? 'en' : 'ar'))}
        onToggleDark={() => setDark((prev) => !prev)}
        showSectionLinks={false}
      />

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        {!onboardingToken ? (
          <div
            data-testid="onboarding-missing-token"
            className="mx-auto max-w-xl rounded-3xl border border-amber-500/30 bg-surface-card p-8 text-center shadow-sm"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold text-ink-primary">
              {isAr
                ? 'رابط إعداد المنشأة ناقص أو منتهي الصلاحية'
                : 'Workspace Setup Link Is Missing or Expired'}
            </h1>
            <p className="mt-2 text-sm text-ink-secondary">
              {isAr
                ? 'للبدء في تأسيس مساحة عمل منشأتك، يرجى اختيار الباقة وإتمام خطوة الاشتراك أولاً.'
                : 'To launch your workspace, please choose a plan and complete checkout first.'}
            </p>
            <div className="mt-6">
              <Link
                href="/checkout"
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-primary px-6 text-sm font-bold text-brand-primary-foreground hover:bg-brand-primary-hover"
              >
                <span>{isAr ? 'الانتقال إلى صفحة الاشتراك' : 'Go to Checkout'}</span>
                <ArrowIcon className="h-4 w-4" />
              </Link>
            </div>
          </div>
        ) : completed ? (
          <div
            data-testid="onboarding-success-card"
            className="mx-auto max-w-2xl rounded-3xl border border-emerald-500/30 bg-surface-card p-8 text-center shadow-xl sm:p-10"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-9 w-9" />
            </div>

            <h1 className="mt-5 text-2xl font-extrabold text-ink-primary sm:text-3xl">
              {isAr
                ? 'تم تأسيس منشأتك وإصدار فاتورة الاشتراك بنجاح!'
                : 'Your Workspace Is Ready & Subscription Invoice Issued!'}
            </h1>
            <p className="mt-2 text-sm text-ink-secondary">
              {isAr
                ? 'جارٍ نقلك تلقائياً إلى لوحة التحكم المجهّزة بالكامل...'
                : 'Redirecting you automatically into your live company dashboard...'}
            </p>

            <div className="mt-6 grid grid-cols-1 gap-3 rounded-2xl border border-edge-subtle bg-surface-canvas p-5 text-start sm:grid-cols-2">
              <div>
                <p className="text-xs text-ink-muted">{isAr ? 'اسم المنشأة' : 'Company Name'}</p>
                <p className="mt-1 text-sm font-extrabold text-ink-primary">{completed.tenant.name}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">{isAr ? 'رقم فاتورة الاشتراك' : 'Invoice Number'}</p>
                <p
                  data-testid="onboarding-invoice-number"
                  className="mt-1 inline-flex items-center gap-1.5 font-mono text-sm font-extrabold text-brand-primary tabular-nums"
                >
                  <Receipt className="h-4 w-4" />
                  <span>{completed.invoice_number}</span>
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-ink-muted">{isAr ? 'رابط منشأتك الخاص' : 'Workspace Address'}</p>
                <p dir="ltr" className="mt-1 font-mono text-sm font-bold text-ink-primary">
                  {completed.tenant_slug}.{baseDomain}
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <a
                href={finalHandoffUrl}
                data-testid="onboarding-handoff-link"
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-primary px-7 text-sm font-extrabold text-brand-primary-foreground shadow-md hover:bg-brand-primary-hover"
              >
                <Sparkles className="h-4 w-4" />
                <span>{isAr ? 'الدخول الفوري إلى لوحة التحكم' : 'Enter Your Dashboard Now'}</span>
                <ArrowIcon className="h-4 w-4" />
              </a>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Header & Visual 3-Step Strip */}
            <div className="text-start">
              <p className="text-xs font-bold text-brand-primary">
                {isAr
                  ? 'الخطوة 2 من 2 — تأسيس مساحة عمل منشأتك'
                  : 'Step 2 of 2 — Configure Your Company Workspace'}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink-primary sm:text-3xl">
                {isAr ? 'جهّز منشأتك وادخل إلى نظامك فوراً' : 'Set Up Your Business & Launch Immediately'}
              </h1>

              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { num: '1', labelAr: 'بيانات المنشأة والنشاط', labelEn: 'Business & Industry', icon: Building2 },
                  { num: '2', labelAr: 'رابط منشأتك الخاص', labelEn: 'Workspace Address', icon: Globe },
                  { num: '3', labelAr: 'حساب المالك الرئيسي', labelEn: 'Owner Account', icon: UserCheck },
                ].map((step) => {
                  const Icon = step.icon;
                  return (
                    <div
                      key={step.num}
                      className="flex items-center gap-3 rounded-2xl border border-edge-subtle bg-surface-card px-4 py-3 shadow-xs"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-xs font-extrabold text-brand-primary-soft-foreground tabular-nums">
                        {step.num}
                      </span>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                        <Icon className="h-3.5 w-3.5 text-brand-primary" />
                        <span>{isAr ? step.labelAr : step.labelEn}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <form
              onSubmit={handleComplete}
              className="space-y-8 rounded-3xl border border-edge-subtle bg-surface-card p-6 text-start shadow-sm sm:p-8"
            >
              {/* Section 1: Company Name & Industry */}
              <section className="space-y-4">
                <h2 className="text-lg font-extrabold text-ink-primary">
                  {isAr ? '1. بيانات المنشأة ونوع النشاط' : '1. Business Details & Industry'}
                </h2>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                    <span>{isAr ? 'اسم المنشأة (بالعربية) *' : 'Company Name (Arabic / Primary) *'}</span>
                    <input
                      required
                      type="text"
                      value={companyNameAr}
                      onChange={(e) => setCompanyNameAr(e.target.value)}
                      placeholder={isAr ? 'مثال: شركة النور للتجارة' : 'e.g. Al-Noor Trading Co.'}
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none focus:border-brand-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                    <span>{isAr ? 'اسم المنشأة (بالإنجليزية — اختياري)' : 'Company Name (English — Optional)'}</span>
                    <input
                      type="text"
                      value={companyNameEn}
                      onChange={(e) => setCompanyNameEn(e.target.value)}
                      placeholder="Al-Noor Trading Co."
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none focus:border-brand-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                    <span>{isAr ? 'العملة الأساسية' : 'Base Currency'}</span>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none focus:border-brand-primary"
                    >
                      <option value="SAR">{isAr ? 'ريال سعودي (ر.س)' : 'Saudi Riyal (SAR)'}</option>
                      <option value="AED">{isAr ? 'درهم إماراتي (د.إ)' : 'UAE Dirham (AED)'}</option>
                      <option value="KWD">{isAr ? 'دينار كويتي (د.ك)' : 'Kuwaiti Dinar (KWD)'}</option>
                      <option value="BHD">{isAr ? 'دينار بحريني (د.ب)' : 'Bahraini Dinar (BHD)'}</option>
                      <option value="QAR">{isAr ? 'ريال قطري (ر.ق)' : 'Qatari Riyal (QAR)'}</option>
                      <option value="OMR">{isAr ? 'ريال عماني (ر.ع)' : 'Omani Rial (OMR)'}</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                    <span>{isAr ? 'الرقم الضريبي (اختياري)' : 'Tax Registration Number (Optional)'}</span>
                    <input
                      type="text"
                      value={vatNumber}
                      onChange={(e) => setVatNumber(e.target.value)}
                      placeholder="310000000000003"
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary tabular-nums outline-none focus:border-brand-primary"
                    />
                  </label>
                </div>

                {/* 4 Visual Industry Cards */}
                <div className="space-y-2 pt-2">
                  <p className="text-sm font-bold text-ink-primary">
                    {isAr
                      ? 'اختر نوع نشاطك لتجهيز شجرة الحسابات والوحدات تلقائياً:'
                      : 'Choose your industry to preconfigure accounts and workflows:'}
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {INDUSTRY_CHOICES.map((choice) => {
                      const Icon = choice.icon;
                      const active = choice.key === industryChoice;
                      return (
                        <button
                          key={choice.key}
                          type="button"
                          data-testid={`onboarding-industry-${choice.key}`}
                          onClick={() => setIndustryChoice(choice.key)}
                          className={`flex items-start gap-3 rounded-2xl border p-4 text-start transition-all cursor-pointer ${
                            active
                              ? 'border-brand-primary bg-brand-primary-soft/50 ring-2 ring-brand-primary/20'
                              : 'border-edge-subtle bg-surface-canvas hover:border-brand-primary/40'
                          }`}
                        >
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                              active
                                ? 'bg-brand-primary text-brand-primary-foreground'
                                : 'bg-surface-muted text-ink-secondary'
                            }`}
                          >
                            <Icon className="h-5 w-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-extrabold text-ink-primary">
                              {isAr ? choice.titleAr : choice.titleEn}
                            </p>
                            <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
                              {isAr ? choice.descAr : choice.descEn}
                            </p>
                          </div>
                          {active && <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* Section 2: Company Private Link */}
              <section className="space-y-3 border-t border-edge-subtle pt-6">
                <h2 className="text-lg font-extrabold text-ink-primary">
                  {isAr ? '2. اختر رابط منشأتك الخاص' : '2. Choose Your Private Workspace Address'}
                </h2>
                <p className="text-xs text-ink-secondary">
                  {isAr
                    ? 'سيكون هذا الرابط المستقل هو بوابة دخول موظفيك وكاشير الفروع.'
                    : 'This dedicated address will serve as your team and branch checkout portal.'}
                </p>

                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                  <span>{isAr ? 'معرّف رابط المنشأة *' : 'Workspace Address Name *'}</span>
                  <div
                    dir="ltr"
                    className="flex items-center overflow-hidden rounded-xl border border-edge-strong bg-surface-canvas focus-within:border-brand-primary"
                  >
                    <input
                      required
                      type="text"
                      data-testid="onboarding-slug-input"
                      value={subdomainHandle}
                      onChange={(e) =>
                        setSubdomainHandle(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
                      }
                      placeholder="al-noor"
                      className="h-11 flex-1 bg-transparent px-3.5 font-mono text-sm text-ink-primary outline-none"
                    />
                    <span className="border-s border-edge-subtle bg-surface-muted px-3.5 py-2.5 font-mono text-xs font-semibold text-ink-secondary">
                      .{baseDomain}
                    </span>
                  </div>
                </label>

                <div className="min-h-[1.5rem] text-xs font-semibold">
                  {slugChecking && (
                    <span className="inline-flex items-center gap-1.5 text-ink-muted">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>{isAr ? 'جارٍ التحقق من توفر الرابط...' : 'Checking address availability...'}</span>
                    </span>
                  )}
                  {!slugChecking && slugStatus?.available && (
                    <span
                      data-testid="slug-status-available"
                      className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>
                        {isAr
                          ? `الرابط متاح للاستخدام (${slugStatus.slug}.${baseDomain})`
                          : `Available (${slugStatus.slug}.${baseDomain})`}
                      </span>
                    </span>
                  )}
                  {!slugChecking && slugStatus && !slugStatus.available && (
                    <span
                      data-testid="slug-status-unavailable"
                      className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400"
                    >
                      <XCircle className="h-4 w-4" />
                      <span>{slugReasonText(slugStatus.reason)}</span>
                    </span>
                  )}
                </div>
              </section>

              {/* Section 3: Owner Account */}
              <section className="space-y-4 border-t border-edge-subtle pt-6">
                <h2 className="text-lg font-extrabold text-ink-primary">
                  {isAr ? '3. بيانات حساب المالك' : '3. Owner Account Details'}
                </h2>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                    <span>{isAr ? 'الاسم الكامل للمالك *' : 'Owner Full Name *'}</span>
                    <input
                      required
                      type="text"
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder={isAr ? 'مثال: طارق العتيبي' : 'e.g. Tariq Al-Otaibi'}
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none focus:border-brand-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                    <span>{isAr ? 'البريد الإلكتروني للدخول *' : 'Login Email *'}</span>
                    <input
                      required
                      type="email"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="owner@al-noor.sa"
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none focus:border-brand-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                    <span>{isAr ? 'كلمة المرور *' : 'Password *'}</span>
                    <input
                      required
                      minLength={8}
                      type="password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none focus:border-brand-primary"
                    />
                    {adminPassword.length > 0 && (
                      <div className="mt-1 space-y-1">
                        <div className="grid grid-cols-4 gap-1">
                          {[1, 2, 3, 4].map((seg) => (
                            <span
                              key={seg}
                              className={`h-1.5 rounded-full transition-colors ${
                                seg <= strength.score ? strength.colorClass : 'bg-edge-subtle'
                              }`}
                            />
                          ))}
                        </div>
                        <p className="text-[11px] font-semibold text-ink-secondary">
                          {isAr ? 'قوة كلمة المرور:' : 'Password strength:'}{' '}
                          <span className="text-ink-primary">
                            {isAr ? strength.labelAr : strength.labelEn}
                          </span>
                        </p>
                      </div>
                    )}
                  </label>

                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                    <span>{isAr ? 'تأكيد كلمة المرور *' : 'Confirm Password *'}</span>
                    <input
                      required
                      minLength={8}
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none focus:border-brand-primary"
                    />
                  </label>
                </div>
              </section>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300"
                >
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || slugChecking || (slugStatus !== null && !slugStatus.available)}
                data-testid="onboarding-submit-btn"
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-primary px-6 text-sm font-extrabold text-brand-primary-foreground shadow-lg shadow-brand-primary/20 transition-all hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                <span>
                  {submitting
                    ? isAr
                      ? 'جارٍ تأسيس منشأتك وتجهيز الدفاتر...'
                      : 'Provisioning your workspace...'
                    : isAr
                      ? 'تأسيس منشأتي والدخول للنظام'
                      : 'Launch My Workspace & Sign In'}
                </span>
                {!submitting && <ArrowIcon className="h-4 w-4" />}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
