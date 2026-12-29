import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CreditCard,
  Eye,
  EyeOff,
  Languages,
  Lock,
  Mail,
  Moon,
  Receipt,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { BrandMark, Button, Input, Label, notify, useAccountingUi, usePlatformBranding } from '@accounting/ui';
import { useAuth } from '../context/AuthContext';
import { ApiError, getApiBaseUrl } from '../lib/api';

export function LoginPage(): React.JSX.Element {
  const { login } = useAuth();
  const navigate = useNavigate();
  const { direction, toggleDirection, resolvedTheme, setThemeMode } = useAccountingUi();
  const isAr = direction === 'rtl';
  const { branding: platformBranding } = usePlatformBranding({
    apiBaseUrl: getApiBaseUrl(),
    title: isAr ? 'أكيورا ستور — تسجيل دخول المشرف العام' : 'Accura Store — Platform Admin Sign In',
  });
  const platformName = isAr ? platformBranding.name_ar : platformBranding.name_en;
  const platformTagline = isAr ? platformBranding.tagline_ar : platformBranding.tagline_en;
  const darkLogoUrl = platformBranding.logo_dark_url || platformBranding.logo_light_url;
  const lightLogoUrl =
    resolvedTheme === 'dark'
      ? platformBranding.logo_dark_url || platformBranding.logo_light_url
      : platformBranding.logo_light_url;

  React.useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = isAr
        ? `${platformBranding.name_ar} — تسجيل دخول المشرف العام`
        : `${platformBranding.name_en} — Platform Admin Sign In`;
    }
  }, [isAr, platformBranding.name_ar, platformBranding.name_en]);

  const [email, setEmail] = React.useState(import.meta.env.DEV ? 'superadmin@accounting.local' : '');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<{ email?: string; password?: string }>({});
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const errors: { email?: string; password?: string } = {};

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = isAr ? 'يرجى إدخال بريد إلكتروني صحيح' : 'Please enter a valid email address';
    }
    if (!password) {
      errors.password = isAr ? 'يرجى إدخال كلمة المرور للمتابعة' : 'Please enter your password to continue';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      notify.success(isAr ? 'تم تسجيل الدخول إلى بوابة إدارة المنصة بنجاح' : 'Signed in to Platform Admin portal');
      navigate('/', { replace: true });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : isAr ? 'تعذر تسجيل الدخول' : 'Sign-in failed';
      notify.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const pillars = [
    {
      icon: ShieldCheck,
      title: isAr ? 'حوكمة وعزل كامل للمنشآت' : 'Enterprise Governance & Isolation',
      desc: isAr
        ? 'جلسات مستقلة بالكامل لإدارة الباقات والصلاحيات وتأسيس المنشآت الجديدة'
        : 'Dedicated administrative guard for provisioning companies, plans, and quotas',
    },
    {
      icon: Receipt,
      title: isAr ? 'الفوترة والتحصيل التلقائي' : 'Automated Subscriptions & Billing',
      desc: isAr
        ? 'إصدار فواتير الاشتراكات الضريبية ومراجعة التحويلات البنكية بضغطة زر'
        : 'Issue compliant subscription invoices and approve bank transfers seamlessly',
    },
    {
      icon: CreditCard,
      title: isAr ? 'مركز بوابات الدفع والتواصل' : 'Payments, Mail & Leads Hub',
      desc: isAr
        ? 'تحكم موحّد بوسائل الدفع، البريد الرسمي، وطلبات عروض الأسعار والدعم'
        : 'Unified control over payment gateways, transactional mail, and sales inquiries',
    },
  ];

  return (
    <div className="grid min-h-screen grid-cols-1 bg-[var(--ui-canvas)] lg:grid-cols-12">
      {/* Dark Executive Platform Panel */}
      <section
        style={{
          background: 'linear-gradient(145deg, #060D1A 0%, #0C1A33 52%, #0D3538 100%)',
        }}
        className="relative hidden flex-col justify-between overflow-hidden p-10 text-white lg:col-span-6 lg:flex xl:p-14"
      >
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
          className="pointer-events-none absolute -top-24 -end-20 h-80 w-80 rounded-full blur-3xl"
          style={{ background: 'rgba(29, 78, 216, 0.28)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -start-20 h-72 w-72 rounded-full blur-3xl"
          style={{ background: 'rgba(15, 118, 110, 0.28)' }}
        />

        <div className="relative z-10 flex items-center gap-3.5">
          <BrandMark variant="admin" size="xl" name={platformName} logoUrl={darkLogoUrl} />
          <div className="text-start">
            <p className="text-lg font-extrabold tracking-tight text-white">
              {platformName}
            </p>
            <p className="text-xs text-sky-200/80">
              {platformTagline}
            </p>
          </div>
        </div>

        <div className="relative z-10 my-auto max-w-lg space-y-6 py-10 text-start">
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-500/10 px-3.5 py-1 text-xs font-semibold text-sky-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{isAr ? 'وصول محمي للمشرف العام' : 'Protected Super Admin Access'}</span>
          </div>

          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-white xl:text-4xl">
            {isAr
              ? 'تحكم مركزي كامل بنمو المنصة والشركات والاشتراكات'
              : 'Complete Command Over Platform Growth, Tenants, and Revenue'}
          </h1>

          <div className="grid grid-cols-1 gap-3 pt-2">
            {pillars.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-400/15 text-sky-300">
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
            ? `© 2026 ${platformBranding.name_ar} — جميع العمليات مسجّلة بسجل تدقيق محمي`
            : `© 2026 ${platformBranding.name_en} — All actions are recorded in an immutable audit log`}
        </p>
      </section>

      {/* Clean Interactive Auth Panel */}
      <section className="flex flex-col justify-between px-5 py-6 sm:px-10 lg:col-span-6 lg:px-14">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 lg:hidden">
            <BrandMark variant="admin" size="sm" name={platformName} logoUrl={lightLogoUrl} />
            <span className="text-sm font-extrabold text-ink-primary">
              {platformName}
            </span>
          </div>
          <div className="ms-auto flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={toggleDirection}>
              <Languages className="h-3.5 w-3.5" />
              {isAr ? 'English' : 'العربية'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label={isAr ? 'تبديل المظهر' : 'Toggle theme'}
            >
              {resolvedTheme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </Button>
          </div>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-10">
          <div className="rounded-3xl border border-slate-200/80 bg-[var(--ui-surface)] p-7 shadow-[var(--ui-shadow-card)] dark:border-slate-800 sm:p-8">
            <div className="mb-6 flex items-center gap-3 text-start">
              <BrandMark variant="admin" size="lg" name={platformName} logoUrl={lightLogoUrl} />
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-ink-primary">
                  {isAr ? `إدارة ${platformBranding.name_ar}` : `${platformBranding.name_en} Admin Sign In`}
                </h2>
                <p className="text-xs text-ink-secondary">
                  {isAr
                    ? 'بوابة إدارة المنصة المركزية بجلسة آمنة ومعزولة'
                    : 'Central platform portal with isolated secure sessions'}
                </p>
              </div>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-4 text-start">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="sa-email" required>
                  {isAr ? 'البريد الإلكتروني' : 'Email Address'}
                </Label>
                <Input
                  id="sa-email"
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
                <Label htmlFor="sa-password" required>
                  {isAr ? 'كلمة المرور' : 'Password'}
                </Label>
                <Input
                  id="sa-password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  value={password}
                  error={Boolean(fieldErrors.password)}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                  }}
                  placeholder="••••••••"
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
                {isAr ? 'دخول آمن' : 'Sign In'}
              </Button>
            </form>
          </div>
        </div>

        <div className="h-4" />
      </section>
    </div>
  );
}
