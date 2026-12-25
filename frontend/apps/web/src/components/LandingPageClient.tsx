'use client';

import * as React from 'react';
import {
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  Languages,
  Mail,
  MapPin,
  Moon,
  Phone,
  Send,
  ShieldCheck,
  Store,
  Sun,
  UtensilsCrossed,
  WifiOff,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import {
  buildThemeCssVariables,
  formatFinancialAmount,
  isValidHexColor,
  type GccCurrency,
} from '@accounting/shared';
import {
  submitPublicContact,
  type ContactSubmissionPayload,
  type CreatedWebsiteTicket,
  type PublicSitePayload,
} from '../lib/public-site';

const MODULE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  accounting_core: Calculator,
  pos_retail: Store,
  pos_fnb: UtensilsCrossed,
  offline_first: WifiOff,
};

const FEATURE_LABELS: Record<string, { ar: string; en: string }> = {
  accounting_core: { ar: 'المحاسبة والفوترة ZATCA', en: 'Accounting & ZATCA' },
  pos_retail: { ar: 'كاشير التجزئة (Offline)', en: 'Retail POS (Offline)' },
  pos_fnb: { ar: 'كاشير المطاعم و KDS', en: 'F&B POS & KDS' },
  inventory: { ar: 'إدارة المخزون و COGS', en: 'Inventory & COGS' },
  internal_chat: { ar: 'شات داخلي للشركة', en: 'Internal Team Chat' },
  custom_print_templates: { ar: 'محرر قوالب الطباعة', en: 'Print Template Designer' },
  excel_io: { ar: 'استيراد وتصدير Excel', en: 'Excel Import & Export' },
};

export interface LandingPageClientProps {
  initialSite: PublicSitePayload;
  disableToaster?: boolean;
}

export function LandingPageClient({
  initialSite,
  disableToaster = false,
}: LandingPageClientProps): React.JSX.Element {
  const [lang, setLang] = React.useState<'ar' | 'en'>('ar');
  const [theme, setTheme] = React.useState<'light' | 'dark'>('light');
  const [billingCycle, setBillingCycle] = React.useState<'monthly' | 'yearly'>('monthly');
  const [openFaqIndex, setOpenFaqIndex] = React.useState<number | null>(0);

  const [contactForm, setContactForm] = React.useState<ContactSubmissionPayload>({
    requester_name: '',
    requester_email: '',
    requester_phone: '',
    requester_company: '',
    department: 'sales',
    subject: '',
    message: '',
  });
  const [submitting, setSubmitting] = React.useState(false);
  const [createdTicket, setCreatedTicket] = React.useState<CreatedWebsiteTicket | null>(null);

  const isAr = lang === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const locale = isAr ? 'ar-SA' : 'en-US';

  const brandMeta = initialSite.branding.meta ?? {};
  const rawPrimary = String(brandMeta.primary_color ?? '#0F766E');
  const primaryColor = isValidHexColor(rawPrimary) ? rawPrimary : '#0F766E';
  const accentColor = String(brandMeta.accent_color ?? '#0284C7');
  const radius = String(brandMeta.radius ?? '0.5rem');

  React.useEffect(() => {
    const root = document.documentElement;
    root.dir = dir;
    root.lang = lang;

    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const vars = buildThemeCssVariables({
      primary: primaryColor,
      accent: accentColor,
      radius,
    });
    const active = theme === 'dark' ? vars.dark : vars.light;

    for (const [key, val] of Object.entries(active)) {
      root.style.setProperty(key, val);
    }
  }, [accentColor, dir, lang, primaryColor, radius, theme]);

  const branding = isAr ? initialSite.branding.ar : initialSite.branding.en;
  const hero = isAr ? initialSite.cms.hero.ar : initialSite.cms.hero.en;
  const features = isAr ? initialSite.cms.features.ar : initialSite.cms.features.en;
  const modules = isAr ? initialSite.cms.modules.ar : initialSite.cms.modules.en;
  const faq = isAr ? initialSite.cms.faq.ar : initialSite.cms.faq.en;
  const footer = isAr ? initialSite.cms.footer.ar : initialSite.cms.footer.en;

  const handleContactSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const ticket = await submitPublicContact(contactForm);
      setCreatedTicket(ticket);
      toast.success(
        isAr
          ? `تم استلام طلبك بنجاح! رقم التذكرة: ${ticket.ticket_number}`
          : `Request received! Ticket number: ${ticket.ticket_number}`
      );
      setContactForm({
        requester_name: '',
        requester_email: '',
        requester_phone: '',
        requester_company: '',
        department: 'sales',
        subject: '',
        message: '',
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : isAr ? 'تعذر إرسال الطلب' : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div dir={dir} className="min-h-screen bg-surface-canvas text-ink-primary">
      {!disableToaster && (
        <Toaster
          dir={dir}
          theme={theme}
          position={isAr ? 'top-left' : 'top-right'}
          richColors
          closeButton
        />
      )}

      {/* 1. Navbar */}
      <header className="sticky top-0 z-40 border-b border-edge-subtle bg-surface-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5 text-start">
            {brandMeta.logo_url ? (
              <img
                src={String(brandMeta.logo_url)}
                alt={branding.platform_name}
                className="h-8 w-8 rounded-brand object-contain"
              />
            ) : (
              <span className="flex h-9 w-9 items-center justify-center rounded-brand bg-brand-primary text-sm font-bold text-brand-primary-foreground">
                {branding.platform_name.slice(0, 2).toUpperCase()}
              </span>
            )}
            <span className="text-lg font-bold tracking-tight text-ink-primary">
              {branding.platform_name}
            </span>
          </a>

          <nav aria-label="Primary navigation" className="hidden items-center gap-6 text-sm font-medium text-ink-secondary md:flex">
            <a href="#modules" className="hover:text-brand-primary transition-colors">
              {isAr ? 'الوحدات' : 'Modules'}
            </a>
            <a href="#pricing" className="hover:text-brand-primary transition-colors">
              {isAr ? 'الباقات' : 'Pricing'}
            </a>
            <a href="#faq" className="hover:text-brand-primary transition-colors">
              {isAr ? 'الأسئلة الشائعة' : 'FAQ'}
            </a>
            <a href="#contact" className="hover:text-brand-primary transition-colors">
              {isAr ? 'تواصل معنا' : 'Contact'}
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
              className="inline-flex h-9 items-center gap-1.5 rounded-brand border border-edge-strong bg-surface-card px-3 text-xs font-medium text-ink-primary hover:bg-surface-muted cursor-pointer"
            >
              <Languages className="h-3.5 w-3.5" />
              {isAr ? 'EN' : 'عربي'}
            </button>
            <button
              type="button"
              aria-label="Toggle theme"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-brand border border-edge-strong bg-surface-card text-ink-primary hover:bg-surface-muted cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <a
              href="#contact"
              className="inline-flex h-9 items-center justify-center rounded-brand bg-brand-primary px-4 text-xs font-semibold text-brand-primary-foreground hover:bg-brand-primary-hover transition-colors"
            >
              {isAr ? 'ابدأ التجربة' : 'Start Trial'}
            </a>
          </div>
        </div>
      </header>

      <main id="top">
        {/* 2. Hero Section */}
        <section className="border-b border-edge-subtle bg-surface-card py-16 sm:py-24">
          <div className="mx-auto grid max-w-7xl grid-cols-12 items-center gap-8 px-4 sm:px-6">
            <div className="col-span-12 flex flex-col gap-6 text-start lg:col-span-7">
              <div className="inline-flex w-fit items-center gap-2 rounded-full bg-brand-primary-soft px-3.5 py-1.5 text-xs font-semibold text-brand-primary-soft-foreground">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>{hero.badge}</span>
              </div>

              <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-ink-primary sm:text-5xl">
                {hero.title}
              </h1>

              <p className="max-w-2xl text-base leading-relaxed text-ink-secondary sm:text-lg">
                {hero.subtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="#contact"
                  className="inline-flex h-11 items-center justify-center rounded-brand bg-brand-primary px-6 text-sm font-semibold text-brand-primary-foreground shadow-sm hover:bg-brand-primary-hover transition-colors"
                >
                  {hero.primary_cta}
                </a>
                <a
                  href="#pricing"
                  className="inline-flex h-11 items-center justify-center rounded-brand border border-edge-strong bg-surface-card px-6 text-sm font-semibold text-ink-primary hover:bg-surface-muted transition-colors"
                >
                  {hero.secondary_cta}
                </a>
              </div>

              <div className="flex flex-wrap gap-4 pt-2">
                {(hero.highlights ?? []).map((item) => (
                  <div key={item} className="inline-flex items-center gap-2 text-xs font-medium text-ink-secondary">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-primary" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="col-span-12 lg:col-span-5">
              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-edge-subtle bg-surface-canvas p-5 shadow-sm">
                {[
                  { labelAr: 'امتثال ZATCA', labelEn: 'ZATCA Ready', val: 'Phase 1 & 2' },
                  { labelAr: 'الدقة المالية', labelEn: 'DB Precision', val: 'NUMERIC(18,4)' },
                  { labelAr: 'تطبيق الكاشير', labelEn: 'Dual POS PWA', val: 'Offline-First' },
                  { labelAr: 'عزل البيانات', labelEn: 'Tenant Isolation', val: 'Postgres RLS' },
                ].map((stat) => (
                  <div
                    key={stat.val}
                    className="rounded-brand border border-edge-subtle bg-surface-card p-4 text-start"
                  >
                    <div className="text-xs text-ink-muted">{isAr ? stat.labelAr : stat.labelEn}</div>
                    <div className="mt-1.5 text-base font-bold text-brand-primary tabular-nums">
                      {stat.val}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Integrated Modules Grid + Core Features */}
        <section id="modules" className="py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mb-10 max-w-2xl text-start">
              <h2 className="text-2xl font-bold text-ink-primary sm:text-3xl">{modules.title}</h2>
              <p className="mt-2 text-sm text-ink-secondary">{branding.tagline}</p>
            </div>

            <div className="grid grid-cols-12 gap-5">
              {(modules.items ?? []).map((mod) => {
                const Icon = MODULE_ICONS[mod.key] ?? Calculator;
                return (
                  <article
                    key={mod.key}
                    className="col-span-12 flex flex-col gap-3 rounded-brand border border-edge-subtle bg-surface-card p-6 text-start shadow-xs sm:col-span-6 lg:col-span-3"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-brand bg-brand-primary-soft text-brand-primary-soft-foreground">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-base font-bold text-ink-primary">{mod.title}</h3>
                    <p className="text-sm leading-relaxed text-ink-secondary">{mod.description}</p>
                  </article>
                );
              })}
            </div>

            {(features.items ?? []).length > 0 && (
              <div className="mt-12 grid grid-cols-12 gap-5">
                {(features.items ?? []).map((feat) => (
                  <div
                    key={feat.title}
                    className="col-span-12 rounded-brand border border-edge-subtle bg-surface-muted/40 p-5 text-start md:col-span-4"
                  >
                    <h4 className="text-sm font-bold text-ink-primary">{feat.title}</h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">{feat.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 4. Dynamic Pricing Section */}
        <section id="pricing" className="border-y border-edge-subtle bg-surface-card py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mb-10 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <div className="text-start">
                <h2 className="text-2xl font-bold text-ink-primary sm:text-3xl">
                  {isAr ? 'باقات مرنة تناسب حجم أعمالك' : 'Transparent Plans Built to Grow with You'}
                </h2>
                <p className="mt-2 text-sm text-ink-secondary">
                  {isAr
                    ? 'جميع الباقات تشمل 14 يوماً تجربة مجانية ودعماً فنياً متكاملاً.'
                    : 'Every plan includes a 14-day free trial and Saudi ZATCA compliance.'}
                </p>
              </div>

              <div
                role="group"
                aria-label="Billing cycle"
                className="inline-flex rounded-brand border border-edge-strong bg-surface-muted p-1"
              >
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`rounded-brand px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    billingCycle === 'monthly'
                      ? 'bg-brand-primary text-brand-primary-foreground'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {isAr ? 'شهري' : 'Monthly'}
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('yearly')}
                  className={`rounded-brand px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    billingCycle === 'yearly'
                      ? 'bg-brand-primary text-brand-primary-foreground'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {isAr ? 'سنوي (وفر شهرين)' : 'Yearly (Save 2 mos)'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-12 gap-6">
              {initialSite.plans.map((plan, idx) => {
                const rawPrice = billingCycle === 'monthly' ? plan.price_monthly : plan.price_yearly;
                const formattedPrice = formatFinancialAmount(rawPrice, {
                  currency: (plan.currency as GccCurrency) || 'SAR',
                  locale,
                });
                const isFeatured = idx === 1;
                const enabledFeatures = Object.entries(plan.features ?? {}).filter(([, v]) => Boolean(v));

                return (
                  <div
                    key={plan.id}
                    data-testid={`plan-card-${plan.code}`}
                    className={`col-span-12 flex flex-col justify-between rounded-brand border p-6 text-start lg:col-span-4 ${
                      isFeatured
                        ? 'border-brand-primary bg-surface-canvas shadow-md ring-1 ring-brand-primary/30'
                        : 'border-edge-subtle bg-surface-canvas shadow-xs'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-lg font-bold text-ink-primary">
                          {isAr ? plan.name_ar : plan.name_en}
                        </h3>
                        {isFeatured && (
                          <span className="rounded-full bg-brand-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand-primary-soft-foreground">
                            {isAr ? 'الأكثر طلباً' : 'Most Popular'}
                          </span>
                        )}
                      </div>

                      <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                        {isAr ? plan.description_ar : plan.description_en}
                      </p>

                      <div className="mt-5 flex items-baseline gap-2 border-b border-edge-subtle pb-5">
                        <span
                          dir="ltr"
                          data-testid={`plan-price-${plan.code}`}
                          className="text-3xl font-extrabold text-brand-primary tabular-nums"
                        >
                          {formattedPrice}
                        </span>
                        <span className="text-xs text-ink-muted">
                          / {billingCycle === 'monthly' ? (isAr ? 'شهرياً' : 'mo') : (isAr ? 'سنوياً' : 'yr')}
                        </span>
                      </div>

                      <ul className="mt-5 flex flex-col gap-2.5 text-sm">
                        {enabledFeatures.map(([key]) => (
                          <li key={key} className="flex items-center gap-2 text-ink-primary">
                            <Check className="h-4 w-4 shrink-0 text-brand-primary" />
                            <span>
                              {isAr
                                ? FEATURE_LABELS[key]?.ar ?? key
                                : FEATURE_LABELS[key]?.en ?? key}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <a
                      href="#contact"
                      className={`mt-6 inline-flex h-10 w-full items-center justify-center rounded-brand text-sm font-semibold transition-colors ${
                        isFeatured
                          ? 'bg-brand-primary text-brand-primary-foreground hover:bg-brand-primary-hover'
                          : 'border border-edge-strong bg-surface-card text-ink-primary hover:bg-surface-muted'
                      }`}
                    >
                      {isAr ? 'اطلب هذه الباقة' : 'Get Started'}
                    </a>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5. FAQ Accordion */}
        <section id="faq" className="py-16 sm:py-20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <h2 className="mb-8 text-2xl font-bold text-ink-primary sm:text-3xl text-start">
              {faq.title}
            </h2>

            <div className="flex flex-col gap-3">
              {(faq.items ?? []).map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={`${item.question}-${idx}`}
                    className="overflow-hidden rounded-brand border border-edge-subtle bg-surface-card"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-start text-sm font-semibold text-ink-primary hover:bg-surface-muted/50 cursor-pointer"
                    >
                      <span>{item.question}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-edge-subtle px-5 py-4 text-start text-sm leading-relaxed text-ink-secondary">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. Contact & Support Request Form */}
        <section id="contact" className="border-t border-edge-subtle bg-surface-card py-16 sm:py-20">
          <div className="mx-auto grid max-w-7xl grid-cols-12 gap-8 px-4 sm:px-6">
            <div className="col-span-12 flex flex-col gap-4 text-start lg:col-span-5">
              <h2 className="text-2xl font-bold text-ink-primary sm:text-3xl">
                {isAr ? 'تواصل معنا أو اطلب عرضاً تجريبياً' : 'Contact Us or Request a Live Demo'}
              </h2>
              <p className="text-sm leading-relaxed text-ink-secondary">
                {isAr
                  ? 'أرسل استفسارك مباشرة إلى القسم المختص وستحصل فوراً على رقم تذكرة متابعة ليرد عليك فريقنا.'
                  : 'Submit your request directly to the right department and receive an instant support ticket number.'}
              </p>

              <div className="mt-2 flex flex-col gap-3 text-sm text-ink-secondary">
                {footer.address && (
                  <div className="flex items-center gap-2.5">
                    <MapPin className="h-4 w-4 shrink-0 text-brand-primary" />
                    <span>{footer.address}</span>
                  </div>
                )}
                {footer.email && (
                  <div className="flex items-center gap-2.5">
                    <Mail className="h-4 w-4 shrink-0 text-brand-primary" />
                    <span dir="ltr">{footer.email}</span>
                  </div>
                )}
                {footer.phone && (
                  <div className="flex items-center gap-2.5">
                    <Phone className="h-4 w-4 shrink-0 text-brand-primary" />
                    <span dir="ltr">{footer.phone}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="col-span-12 lg:col-span-7">
              <div className="rounded-brand border border-edge-subtle bg-surface-canvas p-6 shadow-xs">
                {createdTicket && (
                  <div
                    data-testid="contact-ticket-confirmation"
                    className="mb-5 flex items-start gap-3 rounded-brand border border-emerald-300 bg-emerald-50 p-4 text-start text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                  >
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
                    <div>
                      <div className="font-bold">
                        {isAr ? 'تم إنشاء تذكرتك بنجاح!' : 'Your support ticket has been created!'}
                      </div>
                      <div className="mt-1 text-xs">
                        {isAr ? 'رقم التذكرة للمتابعة:' : 'Reference Ticket Number:'}{' '}
                        <strong dir="ltr" className="tabular-nums">
                          {createdTicket.ticket_number}
                        </strong>
                      </div>
                    </div>
                  </div>
                )}

                <form onSubmit={(e) => void handleContactSubmit(e)} className="grid grid-cols-12 gap-4">
                  <div className="col-span-12 sm:col-span-6 text-start">
                    <label htmlFor="c-name" className="mb-1 block text-xs font-medium text-ink-primary">
                      {isAr ? 'الاسم الكامل *' : 'Full Name *'}
                    </label>
                    <input
                      id="c-name"
                      required
                      value={contactForm.requester_name}
                      onChange={(e) => setContactForm((p) => ({ ...p, requester_name: e.target.value }))}
                      className="h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                    />
                  </div>

                  <div className="col-span-12 sm:col-span-6 text-start">
                    <label htmlFor="c-email" className="mb-1 block text-xs font-medium text-ink-primary">
                      {isAr ? 'البريد الإلكتروني *' : 'Email Address *'}
                    </label>
                    <input
                      id="c-email"
                      type="email"
                      dir="ltr"
                      required
                      value={contactForm.requester_email}
                      onChange={(e) => setContactForm((p) => ({ ...p, requester_email: e.target.value }))}
                      className="h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                    />
                  </div>

                  <div className="col-span-12 sm:col-span-4 text-start">
                    <label htmlFor="c-phone" className="mb-1 block text-xs font-medium text-ink-primary">
                      {isAr ? 'رقم الجوال' : 'Phone'}
                    </label>
                    <input
                      id="c-phone"
                      dir="ltr"
                      value={contactForm.requester_phone ?? ''}
                      onChange={(e) => setContactForm((p) => ({ ...p, requester_phone: e.target.value }))}
                      className="h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                    />
                  </div>

                  <div className="col-span-12 sm:col-span-4 text-start">
                    <label htmlFor="c-company" className="mb-1 block text-xs font-medium text-ink-primary">
                      {isAr ? 'اسم الشركة' : 'Company Name'}
                    </label>
                    <input
                      id="c-company"
                      value={contactForm.requester_company ?? ''}
                      onChange={(e) => setContactForm((p) => ({ ...p, requester_company: e.target.value }))}
                      className="h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                    />
                  </div>

                  <div className="col-span-12 sm:col-span-4 text-start">
                    <label htmlFor="c-dept" className="mb-1 block text-xs font-medium text-ink-primary">
                      {isAr ? 'القسم *' : 'Department *'}
                    </label>
                    <select
                      id="c-dept"
                      value={contactForm.department}
                      onChange={(e) =>
                        setContactForm((p) => ({
                          ...p,
                          department: e.target.value as ContactSubmissionPayload['department'],
                        }))
                      }
                      className="h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                    >
                      <option value="sales">{isAr ? 'المبيعات وتجربة المنصة' : 'Sales & Demo'}</option>
                      <option value="technical">{isAr ? 'الدعم الفني' : 'Technical Support'}</option>
                      <option value="accounting_support">{isAr ? 'استفسار محاسبي و ZATCA' : 'Accounting & ZATCA'}</option>
                      <option value="billing">{isAr ? 'الاشتراكات والفوترة' : 'Billing'}</option>
                      <option value="general">{isAr ? 'استفسار عام' : 'General'}</option>
                    </select>
                  </div>

                  <div className="col-span-12 text-start">
                    <label htmlFor="c-subject" className="mb-1 block text-xs font-medium text-ink-primary">
                      {isAr ? 'الموضوع *' : 'Subject *'}
                    </label>
                    <input
                      id="c-subject"
                      required
                      value={contactForm.subject}
                      onChange={(e) => setContactForm((p) => ({ ...p, subject: e.target.value }))}
                      className="h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                    />
                  </div>

                  <div className="col-span-12 text-start">
                    <label htmlFor="c-message" className="mb-1 block text-xs font-medium text-ink-primary">
                      {isAr ? 'تفاصيل الطلب *' : 'Message *'}
                    </label>
                    <textarea
                      id="c-message"
                      required
                      minLength={5}
                      rows={4}
                      value={contactForm.message}
                      onChange={(e) => setContactForm((p) => ({ ...p, message: e.target.value }))}
                      className="w-full rounded-brand border border-edge-strong bg-surface-card p-3 text-sm text-ink-primary"
                    />
                  </div>

                  <div className="col-span-12 flex justify-end">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex h-11 items-center gap-2 rounded-brand bg-brand-primary px-6 text-sm font-semibold text-brand-primary-foreground hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                    >
                      <Send className="h-4 w-4" />
                      {submitting
                        ? isAr ? 'جاري الإرسال...' : 'Submitting...'
                        : isAr ? 'إرسال الطلب' : 'Submit Request'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 7. Footer */}
      <footer className="border-t border-edge-subtle bg-surface-canvas py-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-ink-muted sm:px-6">
          <span>{footer.copyright}</span>
          <div className="flex items-center gap-4">
            <a href="#modules" className="hover:text-ink-primary">{isAr ? 'الوحدات' : 'Modules'}</a>
            <a href="#pricing" className="hover:text-ink-primary">{isAr ? 'الباقات' : 'Pricing'}</a>
            <a href="#contact" className="hover:text-ink-primary">{isAr ? 'الدعم' : 'Support'}</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
