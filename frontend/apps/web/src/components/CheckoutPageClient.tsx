'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Landmark,
  Loader2,
  Lock,
  Receipt,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { PriceDisplay } from './PriceDisplay';
import {
  applySiteBrandingToDocument,
  asGccCurrency,
  calculateSubscriptionPricing,
  calculateYearlySavingsPercent,
  confirmCheckoutSession,
  createCheckoutSession,
  uploadCheckoutBankReceipt,
  type BillingCycle,
  type CheckoutSessionRecord,
  type PublicCheckoutOptions,
  type PublicSitePayload,
  type WebLocale,
} from '../lib/public-site';
import { SiteHeader } from './SiteHeader';

export interface CheckoutPageClientProps {
  initialSite: PublicSitePayload;
  initialOptions: PublicCheckoutOptions;
  initialPlanId?: string;
  initialCycle?: BillingCycle;
  disableToaster?: boolean;
  onNavigate?: (url: string) => void;
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `chk_${crypto.randomUUID()}`;
  }
  return `chk_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export function CheckoutPageClient({
  initialSite,
  initialOptions,
  initialPlanId,
  initialCycle = 'monthly',
  disableToaster = false,
  onNavigate,
}: CheckoutPageClientProps): React.JSX.Element {
  const router = useRouter();
  const [locale, setLocale] = React.useState<WebLocale>('ar');
  const [dark, setDark] = React.useState(false);

  const plans = initialOptions.plans.length > 0 ? initialOptions.plans : initialSite.plans;
  const gateways = initialOptions.gateways;

  const resolvedInitialPlan =
    plans.find((p) => p.id === initialPlanId || p.code === initialPlanId)?.id ??
    plans[1]?.id ??
    plans[0]?.id ??
    '';

  const defaultGateway =
    gateways.find((g) => g.is_default)?.code ?? gateways[0]?.code ?? 'sandbox';

  const [selectedPlanId, setSelectedPlanId] = React.useState<string>(resolvedInitialPlan);
  const [billingCycle, setBillingCycle] = React.useState<BillingCycle>(
    initialCycle === 'yearly' ? 'yearly' : 'monthly'
  );
  const [selectedGatewayCode, setSelectedGatewayCode] = React.useState<string>(defaultGateway);

  const [payerName, setPayerName] = React.useState('');
  const [payerEmail, setPayerEmail] = React.useState('');
  const [payerPhone, setPayerPhone] = React.useState('');
  const [receiptFile, setReceiptFile] = React.useState<File | null>(null);

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [bankSubmittedSession, setBankSubmittedSession] =
    React.useState<CheckoutSessionRecord | null>(null);
  const [copiedIban, setCopiedIban] = React.useState(false);

  // Keep a stable idempotency key per (plan, cycle, gateway) selection
  const idempotencyKeyRef = React.useRef<string>(generateIdempotencyKey());
  React.useEffect(() => {
    idempotencyKeyRef.current = generateIdempotencyKey();
  }, [selectedPlanId, billingCycle, selectedGatewayCode]);

  const isAr = locale === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  React.useEffect(() => {
    applySiteBrandingToDocument(initialSite, locale, dark);
  }, [initialSite, locale, dark]);

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) ?? plans[0];
  const selectedGateway =
    gateways.find((g) => g.code === selectedGatewayCode) ?? gateways[0];

  const isBankTransfer = selectedGateway?.code === 'bank_transfer';
  const isInstantDemoGateway = selectedGateway?.code === 'sandbox';

  const unitPrice = selectedPlan
    ? billingCycle === 'yearly'
      ? selectedPlan.price_yearly
      : selectedPlan.price_monthly
    : '0.0000';

  const pricing = React.useMemo(
    () => calculateSubscriptionPricing(unitPrice, initialOptions.vat_rate || '15'),
    [unitPrice, initialOptions.vat_rate]
  );

  const currency = asGccCurrency(selectedPlan?.currency);
  const yearlySavings = selectedPlan
    ? calculateYearlySavingsPercent(selectedPlan.price_monthly, selectedPlan.price_yearly)
    : 0;

  const bankPublicConfig = (selectedGateway?.public_config ?? {}) as Record<
    string,
    string | undefined
  >;

  const handleCopyIban = async () => {
    const iban = bankPublicConfig.iban;
    if (!iban) return;
    try {
      await navigator.clipboard.writeText(iban);
      setCopiedIban(true);
      setTimeout(() => setCopiedIban(false), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const navigateTo = (url: string) => {
    if (onNavigate) {
      onNavigate(url);
      return;
    }
    router.push(url);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedPlan || !selectedGateway) {
      return;
    }

    setErrorMessage(null);

    if (isBankTransfer && !receiptFile) {
      setErrorMessage(
        isAr
          ? 'يرجى إرفاق صورة أو ملف إيصال التحويل البنكي لإتمام الطلب.'
          : 'Please attach your bank transfer receipt file to proceed.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await createCheckoutSession(
        {
          plan_id: selectedPlan.id,
          billing_cycle: billingCycle,
          gateway_code: selectedGateway.code,
          payer_name: payerName.trim(),
          payer_email: payerEmail.trim(),
          payer_phone: payerPhone.trim() || undefined,
          locale,
        },
        idempotencyKeyRef.current
      );

      if (isBankTransfer && receiptFile) {
        const updatedSession = await uploadCheckoutBankReceipt(created.session.session_token, {
          payer_name: payerName.trim(),
          payer_email: payerEmail.trim(),
          payer_phone: payerPhone.trim() || undefined,
          receipt: receiptFile,
        });
        setBankSubmittedSession(updatedSession);
        if (!disableToaster) {
          toast.success(
            isAr
              ? 'تم استلام إيصال التحويل البنكي بنجاح وجارٍ المراجعة.'
              : 'Bank transfer receipt uploaded successfully.'
          );
        }
        return;
      }

      const confirmed = await confirmCheckoutSession(created.session.session_token, {
        payer_name: payerName.trim(),
        payer_email: payerEmail.trim(),
        payer_phone: payerPhone.trim() || undefined,
      });

      if (!confirmed.paid || !confirmed.onboarding_token) {
        throw new Error(
          confirmed.message ||
            (isAr ? 'تعذر تأكيد عملية الدفع، يرجى المحاولة مرة أخرى.' : 'Unable to confirm payment.')
        );
      }

      if (!disableToaster) {
        toast.success(
          isAr
            ? 'تم تأكيد اشتراكك بنجاح! جارٍ نقلك لإعداد منشأتك...'
            : 'Payment confirmed! Redirecting to your company setup...'
        );
      }

      const nextUrl = `/onboarding?token=${encodeURIComponent(
        confirmed.onboarding_token
      )}&session=${encodeURIComponent(created.session.session_token)}`;
      navigateTo(nextUrl);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isAr
            ? 'حدث خطأ أثناء معالجة الاشتراك'
            : 'An error occurred while processing checkout';
      setErrorMessage(msg);
      if (!disableToaster) {
        toast.error(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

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

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        {/* Progress Indicator */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="text-start">
            <p className="text-xs font-bold text-brand-primary">
              {isAr ? 'الخطوة 1 من 2 — الاشتراك والدفع الآمن' : 'Step 1 of 2 — Plan & Secure Payment'}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink-primary sm:text-3xl">
              {isAr ? 'أكمل اشتراكك وابدأ خلال دقائق' : 'Complete Your Subscription'}
            </h1>
          </div>

          <Link
            href="/#pricing"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-edge-subtle bg-surface-card px-4 text-xs font-bold text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
          >
            <span>{isAr ? 'العودة لمقارنة الباقات' : 'Back to Plans'}</span>
          </Link>
        </div>

        {bankSubmittedSession ? (
          <div
            data-testid="bank-receipt-confirmation"
            className="mx-auto max-w-2xl rounded-3xl border border-emerald-500/30 bg-surface-card p-8 text-center shadow-lg"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="mt-5 text-2xl font-extrabold text-ink-primary">
              {isAr
                ? 'تم استلام إيصال التحويل بنجاح'
                : 'Bank Transfer Receipt Received'}
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-ink-secondary">
              {isAr
                ? 'سيصلك رابط إكمال تفعيل منشأتك على بريدك الإلكتروني فور مراجعة الفريق واعتماد الحوالة البنكية.'
                : 'You will receive your workspace setup link by email as soon as our team reviews and approves your bank transfer.'}
            </p>

            <div className="mt-6 grid grid-cols-1 gap-3 rounded-2xl border border-edge-subtle bg-surface-canvas p-4 text-start sm:grid-cols-2">
              <div>
                <p className="text-xs text-ink-muted">{isAr ? 'البريد المسجّل' : 'Registered Email'}</p>
                <p className="mt-0.5 text-sm font-bold text-ink-primary">
                  {bankSubmittedSession.payer_email || payerEmail}
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">{isAr ? 'المبلغ الإجمالي' : 'Total Amount'}</p>
                <p className="mt-0.5 text-sm font-extrabold text-brand-primary tabular-nums">
                  <PriceDisplay
                    amount={bankSubmittedSession.total || pricing.total}
                    currency={currency}
                    locale={locale}
                  />
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-primary px-6 text-sm font-bold text-brand-primary-foreground hover:bg-brand-primary-hover"
              >
                <span>{isAr ? 'العودة إلى الصفحة الرئيسية' : 'Return to Homepage'}</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            {/* Left / End Column: Order Summary */}
            <aside className="space-y-5 rounded-3xl border border-edge-subtle bg-surface-card p-6 text-start shadow-sm lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold text-ink-primary">
                  {isAr ? 'ملخص الاشتراك' : 'Order Summary'}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-primary-soft px-2.5 py-1 text-[11px] font-bold text-brand-primary-soft-foreground">
                  <Receipt className="h-3.5 w-3.5" />
                  <span>{isAr ? 'شامل الفاتورة الضريبية' : 'Tax Invoice Included'}</span>
                </span>
              </div>

              {/* Plan Picker */}
              <div className="space-y-2">
                <label
                  htmlFor="checkout-plan-select"
                  className="block text-xs font-bold text-ink-secondary"
                >
                  {isAr ? 'الباقة المختارة' : 'Selected Plan'}
                </label>
                <select
                  id="checkout-plan-select"
                  data-testid="checkout-plan-select"
                  value={selectedPlan?.id ?? ''}
                  onChange={(e) => setSelectedPlanId(e.target.value)}
                  className="h-11 w-full rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm font-semibold text-ink-primary outline-none focus:border-brand-primary"
                >
                  {plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {isAr ? plan.name_ar : plan.name_en}
                    </option>
                  ))}
                </select>
                {selectedPlan && (
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    {isAr ? selectedPlan.description_ar : selectedPlan.description_en}
                  </p>
                )}
              </div>

              {/* Cycle Toggle */}
              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-edge-subtle bg-surface-canvas p-1.5">
                <button
                  type="button"
                  data-testid="checkout-cycle-monthly"
                  onClick={() => setBillingCycle('monthly')}
                  className={`rounded-xl py-2 text-xs font-bold transition-all cursor-pointer ${
                    billingCycle === 'monthly'
                      ? 'bg-brand-primary text-brand-primary-foreground shadow-xs'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {isAr ? 'فوترة شهرية' : 'Monthly Billing'}
                </button>
                <button
                  type="button"
                  data-testid="checkout-cycle-yearly"
                  onClick={() => setBillingCycle('yearly')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all cursor-pointer ${
                    billingCycle === 'yearly'
                      ? 'bg-brand-primary text-brand-primary-foreground shadow-xs'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <span>{isAr ? 'فوترة سنوية' : 'Yearly Billing'}</span>
                  {yearlySavings > 0 && (
                    <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] tabular-nums">
                      -{yearlySavings}%
                    </span>
                  )}
                </button>
              </div>

              {/* Exact decimal.js VAT Breakdown */}
              <div className="space-y-3 border-y border-edge-subtle py-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-secondary">
                    {isAr ? 'السعر قبل الضريبة' : 'Subtotal'}
                  </span>
                  <span
                    data-testid="checkout-subtotal"
                    className="font-semibold text-ink-primary tabular-nums"
                  >
                    <PriceDisplay amount={pricing.subtotal} currency={currency} locale={locale} />
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-secondary">
                    {isAr
                      ? `ضريبة القيمة المضافة (${pricing.taxRate}%)`
                      : `Value Added Tax (${pricing.taxRate}%)`}
                  </span>
                  <span
                    data-testid="checkout-vat"
                    className="font-semibold text-ink-primary tabular-nums"
                  >
                    <PriceDisplay amount={pricing.taxAmount} currency={currency} locale={locale} />
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-dashed border-edge-subtle pt-3">
                  <span className="text-base font-extrabold text-ink-primary">
                    {isAr ? 'الإجمالي النهائي' : 'Grand Total'}
                  </span>
                  <span
                    data-testid="checkout-total"
                    className="text-xl font-extrabold text-brand-primary tabular-nums"
                  >
                    <PriceDisplay amount={pricing.total} currency={currency} locale={locale} />
                  </span>
                </div>
              </div>

              {/* Trust Strip */}
              <div className="space-y-2.5 text-xs text-ink-secondary">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {isAr
                      ? 'دفع محمي ومشفّر بالكامل مع منع التكرار التلقائي'
                      : 'Encrypted payment flow with duplicate-charge protection'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {isAr
                      ? 'تُصدر فاتورتك الضريبية المعتمدة تلقائياً فور التفعيل'
                      : 'Compliant tax invoice issued automatically on activation'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {isAr
                      ? 'تجهيز فوري لرابط منشأتك المستقل خلال دقائق'
                      : 'Instant setup of your private business workspace'}
                  </span>
                </div>
              </div>
            </aside>

            {/* Right / Start Column: Payer Info & Payment Gateways */}
            <form
              onSubmit={handleSubmit}
              className="space-y-6 rounded-3xl border border-edge-subtle bg-surface-card p-6 text-start shadow-sm sm:p-8 lg:col-span-7"
            >
              {/* Payer Details */}
              <div className="space-y-4">
                <h2 className="text-lg font-extrabold text-ink-primary">
                  {isAr ? 'بيانات مقدم الطلب' : 'Subscriber Details'}
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                    <span>{isAr ? 'الاسم الكامل *' : 'Full Name *'}</span>
                    <input
                      required
                      type="text"
                      value={payerName}
                      onChange={(e) => setPayerName(e.target.value)}
                      placeholder={isAr ? 'مثال: طارق العتيبي' : 'e.g. Tariq Al-Otaibi'}
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none focus:border-brand-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                    <span>{isAr ? 'البريد الإلكتروني *' : 'Email Address *'}</span>
                    <input
                      required
                      type="email"
                      value={payerEmail}
                      onChange={(e) => setPayerEmail(e.target.value)}
                      placeholder="owner@company.sa"
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none focus:border-brand-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary sm:col-span-2">
                    <span>{isAr ? 'رقم الجوال' : 'Mobile Number'}</span>
                    <input
                      type="tel"
                      value={payerPhone}
                      onChange={(e) => setPayerPhone(e.target.value)}
                      placeholder="+966 5X XXX XXXX"
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none focus:border-brand-primary"
                    />
                  </label>
                </div>
              </div>

              {/* Payment Gateway Cards */}
              <div className="space-y-3 border-t border-edge-subtle pt-6">
                <h2 className="text-lg font-extrabold text-ink-primary">
                  {isAr ? 'اختر وسيلة الدفع' : 'Select Payment Method'}
                </h2>

                <div className="space-y-2.5">
                  {gateways.map((gw) => {
                    const active = gw.code === selectedGateway?.code;
                    const Icon = gw.code === 'bank_transfer' ? Landmark : CreditCard;
                    return (
                      <button
                        key={gw.code}
                        type="button"
                        data-testid={`gateway-option-${gw.code}`}
                        onClick={() => {
                          setSelectedGatewayCode(gw.code);
                          setErrorMessage(null);
                        }}
                        className={`flex w-full items-start gap-3.5 rounded-2xl border p-4 text-start transition-all cursor-pointer ${
                          active
                            ? 'border-brand-primary bg-brand-primary-soft/45 ring-2 ring-brand-primary/20'
                            : 'border-edge-subtle bg-surface-canvas hover:border-brand-primary/40'
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                            active
                              ? 'bg-brand-primary text-brand-primary-foreground'
                              : 'bg-surface-muted text-ink-secondary'
                          }`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-ink-primary">
                              {isAr ? gw.name_ar : gw.name_en}
                            </span>
                            {gw.code === 'sandbox' && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                                <Sparkles className="h-3 w-3" />
                                <span>
                                  {isAr
                                    ? 'معاينة فورية بدون خصم حقيقي'
                                    : 'Instant Preview Mode'}
                                </span>
                              </span>
                            )}
                          </div>
                          {(isAr ? gw.description_ar : gw.description_en) && (
                            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                              {isAr ? gw.description_ar : gw.description_en}
                            </p>
                          )}
                        </div>

                        <span
                          className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                            active
                              ? 'border-brand-primary bg-brand-primary text-brand-primary-foreground'
                              : 'border-edge-strong bg-surface-card'
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bank Transfer Details & Receipt Upload */}
              {isBankTransfer && (
                <div
                  data-testid="bank-transfer-panel"
                  className="space-y-4 rounded-2xl border border-edge-subtle bg-surface-canvas p-5"
                >
                  <div className="flex items-center gap-2 text-sm font-extrabold text-ink-primary">
                    <Landmark className="h-4 w-4 text-brand-primary" />
                    <span>{isAr ? 'بيانات الحساب البنكي للتحويل' : 'Corporate Bank Account Details'}</span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                    <div className="rounded-xl border border-edge-subtle bg-surface-card p-3">
                      <p className="text-ink-muted">{isAr ? 'اسم البنك' : 'Bank Name'}</p>
                      <p className="mt-1 font-bold text-ink-primary">
                        {(isAr ? bankPublicConfig.bank_name_ar : bankPublicConfig.bank_name_en) ||
                          (isAr ? 'مصرف الراجحي' : 'Al Rajhi Bank')}
                      </p>
                    </div>
                    <div className="rounded-xl border border-edge-subtle bg-surface-card p-3">
                      <p className="text-ink-muted">{isAr ? 'اسم المستفيد' : 'Account Holder'}</p>
                      <p className="mt-1 font-bold text-ink-primary">
                        {(isAr
                          ? bankPublicConfig.account_name_ar
                          : bankPublicConfig.account_name_en) || initialSite.branding[locale].platform_name}
                      </p>
                    </div>
                    <div className="rounded-xl border border-edge-subtle bg-surface-card p-3 sm:col-span-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-ink-muted">{isAr ? 'رقم الآيبان' : 'IBAN'}</p>
                          <p
                            dir="ltr"
                            className="mt-1 font-mono text-sm font-bold text-ink-primary tabular-nums"
                          >
                            {bankPublicConfig.iban || 'SA0380000000608010167519'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyIban()}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-edge-subtle px-2.5 text-xs font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink-primary cursor-pointer"
                        >
                          {copiedIban ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedIban ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <label className="flex flex-col gap-2 text-sm font-semibold text-ink-primary">
                    <span>{isAr ? 'إرفاق صورة أو ملف إيصال التحويل *' : 'Attach Transfer Receipt *'}</span>
                    <div className="flex items-center gap-3 rounded-xl border border-dashed border-edge-strong bg-surface-card p-4">
                      <Upload className="h-5 w-5 shrink-0 text-brand-primary" />
                      <div className="min-w-0 flex-1">
                        <input
                          type="file"
                          data-testid="bank-receipt-file-input"
                          accept=".pdf,.jpg,.jpeg,.png,.webp"
                          onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                          className="block w-full text-xs text-ink-secondary file:me-3 file:rounded-lg file:border-0 file:bg-brand-primary-soft file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-brand-primary-soft-foreground cursor-pointer"
                        />
                        {receiptFile && (
                          <p className="mt-1 truncate text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            {receiptFile.name}
                          </p>
                        )}
                      </div>
                    </div>
                  </label>
                </div>
              )}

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
                disabled={submitting}
                data-testid="checkout-submit-btn"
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
                      ? 'جارٍ معالجة طلب الاشتراك...'
                      : 'Processing Subscription...'
                    : isBankTransfer
                      ? isAr
                        ? 'إرسال إيصال التحويل للمراجعة'
                        : 'Submit Transfer Receipt'
                      : isInstantDemoGateway
                        ? isAr
                          ? 'تأكيد الدفع الفوري والانتقال لإعداد المنشأة'
                          : 'Confirm Instant Payment & Setup Company'
                        : isAr
                          ? 'إتمام الدفع والمتابعة لتأسيس المنشأة'
                          : 'Complete Payment & Continue'}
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
