import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Boxes,
  Building2,
  CreditCard,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Mail,
  Moon,
  ReceiptText,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { BrandMark, Button, Input, Label, notify, useAccountingUi } from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import { sanitizeInternalRedirect } from '../lib/safeRedirect';
import { isSubdomainTenant } from '../lib/tenant';

export function LoginPage(): React.JSX.Element {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { direction, toggleDirection, resolvedTheme, setThemeMode } = useAccountingUi();
  const { login, tenantSlug } = useTenantAuth();
  const isAr = direction === 'rtl';

  const safeRedirect = sanitizeInternalRedirect(searchParams.get('redirect'), '/');
  const isBillingPayRedirect = safeRedirect.startsWith('/billing/pay/');
  const queryTenant = searchParams.get('tenant')?.toLowerCase().trim() ?? '';

  const subdomainLocked = isSubdomainTenant();
  const [slug, setSlug] = React.useState<string>(subdomainLocked ? tenantSlug : queryTenant || tenantSlug);
  const [email, setEmail] = React.useState<string>(import.meta.env.DEV ? 'owner@ofoq.local' : '');
  const [password, setPassword] = React.useState<string>(import.meta.env.DEV ? 'Password123!' : '');
  const [showPassword, setShowPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<{
    slug?: string;
    email?: string;
    password?: string;
  }>({});
  const [submitting, setSubmitting] = React.useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const errors: { slug?: string; email?: string; password?: string } = {};

    if (!subdomainLocked && !slug.trim()) {
      errors.slug = isAr ? 'يرجى إدخال معرّف مساحة المنشأة' : 'Please enter your workspace identifier';
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = isAr ? 'يرجى إدخال بريد إلكتروني صحيح' : 'Please enter a valid email address';
    }
    if (!password) {
      errors.password = isAr ? 'يرجى إدخال كلمة المرور' : 'Please enter your password';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await login(email.trim(), password, slug.trim());
      notify.success(isAr ? 'تم تسجيل الدخول بنجاح' : 'Signed in successfully');
      navigate(safeRedirect, { replace: true });
    } catch (err) {
      notify.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'بيانات الدخول غير صحيحة'
            : 'Invalid login credentials'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const highlights = [
    {
      icon: ReceiptText,
      title: isAr ? 'الفوترة الإلكترونية المعتمدة' : 'Certified E-Invoicing',
      desc: isAr
        ? 'إصدار فواتير المنشآت والفواتير المبسطة مع رمز الاستجابة الضريبي'
        : 'Standard and simplified tax invoices with compliant QR verification',
    },
    {
      icon: Boxes,
      title: isAr ? 'المحاسبة والمخزون الفوري' : 'Real-Time Accounting & Stock',
      desc: isAr
        ? 'قيود مزدوجة تلقائية، متوسط تكلفة مرجح، ومتابعة الفروع لحظياً'
        : 'Automated double-entry journals, weighted costing, and multi-branch sync',
    },
    {
      icon: ShieldCheck,
      title: isAr ? 'العزل والأمان المتقدم' : 'Enterprise Isolation & Security',
      desc: isAr
        ? 'بيئة عمل مستقلة لكل منشأة مع صلاحيات دقيقة وسجل تدقيق محمي'
        : 'Isolated workspace per company with granular roles and protected audit logs',
    },
  ];

  return (
    <div className="grid min-h-screen grid-cols-1 bg-[var(--ui-canvas)] lg:grid-cols-12">
      {/* Executive Dark Visual Panel */}
      <section
        style={{
          background: 'linear-gradient(145deg, #07111F 0%, #0B1F2E 52%, #0D3B38 100%)',
        }}
        className="relative hidden flex-col justify-between overflow-hidden p-10 text-white lg:col-span-6 lg:flex xl:p-14"
      >
        {/* Subtle geometric grid & ambient glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -end-24 h-80 w-80 rounded-full blur-3xl"
          style={{ background: 'rgba(20, 184, 166, 0.24)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -start-20 h-72 w-72 rounded-full blur-3xl"
          style={{ background: 'rgba(14, 165, 233, 0.18)' }}
        />

        <div className="relative z-10 flex items-center gap-3.5">
          <BrandMark size="xl" name={isAr ? 'بوابة الشركات السحابية' : 'Company Cloud Portal'} />
          <div className="text-start">
            <p className="text-lg font-extrabold tracking-tight text-white">Accounting</p>
            <p className="text-xs text-teal-200/80">
              {isAr ? 'منظومة الأعمال والمحاسبة والمخزون' : 'Unified Business, Inventory & Finance'}
            </p>
          </div>
        </div>

        <div className="relative z-10 my-auto max-w-lg space-y-6 py-10 text-start">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-300">
            <Building2 className="h-3.5 w-3.5" />
            <span>{isAr ? 'بوابة الشركات السحابية المعزولة' : 'Isolated Company Workspace Portal'}</span>
          </div>

          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-white xl:text-4xl">
            {isAr
              ? 'أدر مبيعاتك ومخزونك ومحاسبة فروعك من لوحة قيادة واحدة'
              : 'Run Sales, Inventory, and Multi-Branch Finance from One Command Center'}
          </h1>

          <p className="text-sm leading-relaxed text-slate-300">
            {isAr
              ? 'رؤية مالية فورية للمؤسس ودقة محاسبية كاملة للفريق المالي، مع ترابط لحظي بين الفروع ونقاط البيع والمشتريات.'
              : 'Executive clarity for founders paired with rigorous precision for finance teams across every branch and point of sale.'}
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2">
            {highlights.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="text-start">
                    <p className="text-sm font-bold text-white">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-300">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-400 text-start">
          {isAr
            ? '© 2026 منظومة Accounting — مصمّمة وفق معايير الأعمال في المملكة والخليج'
            : '© 2026 Accounting Platform — Engineered for Saudi & GCC Enterprises'}
        </p>
      </section>

      {/* Clean Interactive Auth Panel */}
      <section className="flex flex-col justify-between px-5 py-6 sm:px-10 lg:col-span-6 lg:px-14">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 lg:hidden">
            <BrandMark size="sm" name="Accounting" />
            <span className="text-sm font-extrabold text-ink-primary">Accounting</span>
          </div>
          <div className="ms-auto flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={toggleDirection}>
              <Globe className="h-4 w-4" />
              <span>{isAr ? 'EN' : 'عربي'}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label={isAr ? 'تبديل المظهر' : 'Toggle theme'}
            >
              {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-10">
          <div className="rounded-3xl border border-slate-200/80 bg-[var(--ui-surface)] p-7 shadow-[var(--ui-shadow-card)] dark:border-slate-800 sm:p-8">
            <div className="mb-6 space-y-2 text-start">
              <div className="mb-3 flex items-center gap-3">
                <BrandMark size="lg" name={isAr ? 'بوابة الشركة السحابية' : 'Company Portal'} />
                <div>
                  <h2 className="text-xl font-extrabold tracking-tight text-ink-primary">
                    {isAr ? 'بوابة الشركة السحابية' : 'Company Workspace Sign In'}
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    {isAr ? 'سجّل الدخول لمتابعة أعمال منشأتك' : 'Sign in to manage your workspace'}
                  </p>
                </div>
              </div>
            </div>

            {isBillingPayRedirect && (
              <div
                data-testid="login-billing-redirect-notice"
                className="mb-5 flex items-start gap-3 rounded-2xl border border-brand-primary/30 bg-brand-primary-soft/50 p-3.5 text-start"
              >
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-primary text-brand-primary-foreground">
                  <CreditCard className="h-4 w-4" />
                </div>
                <div className="min-w-0 text-xs leading-relaxed">
                  <p className="font-bold text-ink-primary">
                    {isAr
                      ? 'سجّل دخولك أولاً للمتابعة وإتمام سداد فاتورة اشتراكك'
                      : 'Sign in first to continue and complete your subscription invoice payment'}
                  </p>
                  <p className="mt-0.5 text-ink-secondary">
                    {isAr
                      ? 'سيتم توجيهك تلقائياً إلى صفحة سداد الفاتورة فور تسجيل الدخول.'
                      : 'You will be redirected straight to the invoice payment page immediately after signing in.'}
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 text-start">
              {!subdomainLocked && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="workspace-slug" required>
                    {isAr ? 'معرّف مساحة المنشأة' : 'Workspace Identifier'}
                  </Label>
                  <Input
                    id="workspace-slug"
                    dir="ltr"
                    value={slug}
                    error={Boolean(fieldErrors.slug)}
                    onChange={(e) => {
                      setSlug(e.target.value);
                      if (fieldErrors.slug) setFieldErrors((p) => ({ ...p, slug: undefined }));
                    }}
                    placeholder="ofoq-trading"
                    startAddon={<Building2 className="h-4 w-4" />}
                  />
                  {fieldErrors.slug ? (
                    <p role="alert" className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{fieldErrors.slug}</span>
                    </p>
                  ) : (
                    <p className="text-[11px] text-ink-muted">
                      {isAr
                        ? 'أدخل المعرّف المختصر لمنشأتك (مثل ofoq-trading أو najd-cafe)'
                        : 'Enter your company workspace slug (e.g. ofoq-trading or najd-cafe)'}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="login-email" required>
                  {isAr ? 'البريد الإلكتروني' : 'Email Address'}
                </Label>
                <Input
                  id="login-email"
                  type="email"
                  dir="ltr"
                  value={email}
                  error={Boolean(fieldErrors.email)}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                  }}
                  startAddon={<Mail className="h-4 w-4" />}
                />
                {fieldErrors.email && (
                  <p role="alert" className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{fieldErrors.email}</span>
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="login-password" required>
                    {isAr ? 'كلمة المرور' : 'Password'}
                  </Label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-semibold text-brand-primary hover:underline"
                  >
                    {isAr ? 'نسيت كلمة المرور؟' : 'Forgot password?'}
                  </Link>
                </div>
                <Input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  value={password}
                  error={Boolean(fieldErrors.password)}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                  }}
                  startAddon={<Lock className="h-4 w-4" />}
                  endAddon={
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={isAr ? 'إظهار أو إخفاء كلمة المرور' : 'Toggle password visibility'}
                      className="text-ink-muted hover:text-ink-primary cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                />
                {fieldErrors.password && (
                  <p role="alert" className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{fieldErrors.password}</span>
                  </p>
                )}
              </div>

              <Button type="submit" loading={submitting} className="mt-2 h-11 w-full text-sm font-bold">
                {isAr ? 'دخول مساحة الشركة' : 'Sign In'}
              </Button>
            </form>
          </div>
        </div>

        <div className="h-4" />
      </section>
    </div>
  );
}
