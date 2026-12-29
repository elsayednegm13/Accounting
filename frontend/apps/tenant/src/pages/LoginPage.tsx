import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Boxes,
  Building2,
  ChevronLeft,
  ChevronRight,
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
import { Badge, BrandMark, Button, Input, Label, notify, useAccountingUi, usePlatformBranding } from '@accounting/ui';
import { useTenantAuth, type TenantLoginOutcome } from '../context/TenantAuthContext';
import { API_BASE_URL, type UnifiedWorkspaceSummaryDto } from '../lib/api';
import { sanitizeInternalRedirect } from '../lib/safeRedirect';
import { extractSubdomainSlug, isSubdomainTenant } from '../lib/tenant';

function workspaceStatusBadge(
  ws: UnifiedWorkspaceSummaryDto,
  isAr: boolean
): { label: string; variant: 'success' | 'warning' | 'danger' | 'info' | 'default' } {
  if (ws.billing_only || ws.status === 'suspended') {
    return { label: isAr ? 'بانتظار السداد' : 'Pending Payment', variant: 'danger' };
  }
  if (ws.is_readonly || ws.status === 'readonly') {
    return { label: isAr ? 'قراءة فقط' : 'Read Only', variant: 'warning' };
  }
  if (ws.status === 'trial') {
    return { label: isAr ? 'تجريبي' : 'Trial', variant: 'info' };
  }
  return { label: isAr ? 'نشط' : 'Active', variant: 'success' };
}

export function LoginPage(): React.JSX.Element {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { direction, toggleDirection, resolvedTheme, setThemeMode } = useAccountingUi();
  const { login, unifiedLogin, selectWorkspace } = useTenantAuth();
  const isAr = direction === 'rtl';

  const { branding: platformBranding } = usePlatformBranding({
    apiBaseUrl: API_BASE_URL,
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
        ? `${platformBranding.name_ar} — بوابة الشركات`
        : `${platformBranding.name_en} — Company Portal`;
    }
  }, [isAr, platformBranding.name_ar, platformBranding.name_en]);

  const safeRedirect = sanitizeInternalRedirect(searchParams.get('redirect'), '/');
  const isBillingPayRedirect = safeRedirect.startsWith('/billing/pay/');

  // Subdomain is strictly authoritative (P1-09): ?tenant= cannot override a locked subdomain
  const subdomainSlug = extractSubdomainSlug();
  const subdomainLocked = isSubdomainTenant() && subdomainSlug !== null;
  const queryTenant = subdomainLocked ? '' : (searchParams.get('tenant')?.toLowerCase().trim() ?? '');
  const explicitSlug = subdomainLocked ? subdomainSlug : queryTenant;

  const [email, setEmail] = React.useState<string>(import.meta.env.DEV ? 'owner@ofoq.local' : '');
  const [password, setPassword] = React.useState<string>(import.meta.env.DEV ? 'Password123!' : '');
  const [showPassword, setShowPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<{
    email?: string;
    password?: string;
  }>({});
  const [submitting, setSubmitting] = React.useState<boolean>(false);

  // Multi-workspace selection step state
  const [selectionToken, setSelectionToken] = React.useState<string | null>(null);
  const [workspaces, setWorkspaces] = React.useState<UnifiedWorkspaceSummaryDto[]>([]);
  const [selectingSlug, setSelectingSlug] = React.useState<string | null>(null);

  const navigateAfterAuth = React.useCallback(
    (outcome: TenantLoginOutcome): void => {
      if (outcome.billingOnly) {
        const isBillingTarget =
          safeRedirect === '/billing' || safeRedirect.startsWith('/billing/pay/');
        const recoveryTarget = isBillingTarget
          ? safeRedirect
          : outcome.unpaidInvoiceId
            ? `/billing/pay/${outcome.unpaidInvoiceId}`
            : '/billing';
        navigate(recoveryTarget, { replace: true });
        return;
      }
      navigate(safeRedirect, { replace: true });
    },
    [navigate, safeRedirect]
  );

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const errors: { email?: string; password?: string } = {};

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
      if (explicitSlug) {
        const outcome = await login(email.trim(), password, explicitSlug);
        notify.success(isAr ? 'تم تسجيل الدخول بنجاح' : 'Signed in successfully');
        navigateAfterAuth(outcome);
      } else {
        const result = await unifiedLogin(email.trim(), password);
        if (result.mode === 'select_workspace') {
          setSelectionToken(result.selectionToken);
          setWorkspaces(result.workspaces);
          return;
        }
        notify.success(isAr ? 'تم تسجيل الدخول بنجاح' : 'Signed in successfully');
        navigateAfterAuth(result);
      }
    } catch (err) {
      notify.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة'
            : 'Invalid email or password'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectWorkspace = async (ws: UnifiedWorkspaceSummaryDto): Promise<void> => {
    if (!selectionToken || selectingSlug) return;
    setSelectingSlug(ws.slug);
    try {
      const outcome = await selectWorkspace(selectionToken, ws.slug);
      notify.success(isAr ? 'تم الدخول إلى المنشأة بنجاح' : 'Signed into workspace successfully');
      navigateAfterAuth(outcome);
    } catch (err) {
      notify.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'انتهت جلسة اختيار المنشأة، يرجى تسجيل الدخول مجدداً'
            : 'Workspace selection expired, please sign in again'
      );
      setSelectionToken(null);
      setWorkspaces([]);
    } finally {
      setSelectingSlug(null);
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

  const isSelectingWorkspace = Boolean(selectionToken && workspaces.length > 0);

  return (
    <div className="grid min-h-dvh grid-cols-1 bg-[var(--ui-canvas)] lg:grid-cols-12">
      {/* Executive Dark Visual Panel */}
      <section
        style={{
          background: 'linear-gradient(145deg, #07111F 0%, #0B1F2E 52%, #0D3B38 100%)',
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
          className="pointer-events-none absolute -top-24 -end-24 h-80 w-80 rounded-full blur-3xl"
          style={{ background: 'rgba(20, 184, 166, 0.24)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -start-20 h-72 w-72 rounded-full blur-3xl"
          style={{ background: 'rgba(14, 165, 233, 0.18)' }}
        />

        <div className="relative z-10 flex items-center gap-3.5">
          <BrandMark size="xl" name={platformName} logoUrl={darkLogoUrl} />
          <div className="text-start">
            <p className="text-lg font-extrabold tracking-tight text-white" data-testid="tenant-login-brand-name">
              {platformName}
            </p>
            <p className="text-xs text-teal-200/80">
              {platformTagline}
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
            ? `© 2026 ${platformBranding.name_ar} — مصمّمة وفق معايير الأعمال في المملكة والخليج`
            : `© 2026 ${platformBranding.name_en} — Engineered for Saudi & GCC Enterprises`}
        </p>
      </section>

      {/* Clean Interactive Auth Panel */}
      <section className="flex flex-col justify-between px-5 py-6 sm:px-10 lg:col-span-6 lg:px-14">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 lg:hidden">
            <BrandMark size="sm" name={platformName} logoUrl={lightLogoUrl} />
            <span className="text-sm font-extrabold text-ink-primary">{platformName}</span>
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
                <BrandMark size="lg" name={platformName} logoUrl={lightLogoUrl} />
                <div>
                  <h2 className="text-xl font-extrabold tracking-tight text-ink-primary">
                    {isSelectingWorkspace
                      ? isAr
                        ? 'اختر المنشأة'
                        : 'Select Workspace'
                      : isAr
                        ? 'بوابة الشركة السحابية'
                        : 'Company Workspace Sign In'}
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    {isSelectingWorkspace
                      ? isAr
                        ? 'حسابك مرتبط بعدة منشآت — اختر المساحة التي ترغب بالعمل عليها الآن'
                        : 'Your account belongs to multiple companies — choose where to sign in'
                      : isAr
                        ? 'سجّل الدخول ببريدك الإلكتروني وكلمة المرور فقط'
                        : 'Sign in using your email address and password'}
                  </p>
                </div>
              </div>

              {explicitSlug && !isSelectingWorkspace && (
                <div
                  data-testid="locked-workspace-badge"
                  className="inline-flex items-center gap-2 rounded-xl border border-edge-subtle bg-surface-muted/60 px-3 py-1.5 text-xs text-ink-secondary"
                >
                  <Building2 className="h-3.5 w-3.5 text-brand-primary" />
                  <span>{isAr ? 'مساحة العمل:' : 'Workspace:'}</span>
                  <span className="font-mono font-bold text-ink-primary" dir="ltr">
                    {explicitSlug}
                  </span>
                </div>
              )}
            </div>

            {isBillingPayRedirect && !isSelectingWorkspace && (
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

            {isSelectingWorkspace ? (
              <div data-testid="workspace-picker-step" className="flex flex-col gap-3 text-start">
                {workspaces.map((ws) => {
                  const status = workspaceStatusBadge(ws, isAr);
                  const displayName = isAr ? ws.name_ar || ws.name : ws.name_en || ws.name;
                  const initial = displayName.trim().charAt(0).toUpperCase() || 'A';
                  const isBusy = selectingSlug === ws.slug;

                  return (
                    <button
                      key={ws.id}
                      type="button"
                      disabled={Boolean(selectingSlug)}
                      data-testid={`workspace-card-${ws.slug}`}
                      onClick={() => void handleSelectWorkspace(ws)}
                      className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-edge-subtle bg-surface-card p-3.5 text-start transition-all hover:border-brand-primary/60 hover:bg-brand-primary-soft/25 disabled:opacity-60 cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          style={{
                            background: 'linear-gradient(135deg, #0F766E, #0284C7)',
                          }}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-white shadow-xs"
                        >
                          {initial}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-ink-primary group-hover:text-brand-primary">
                            {displayName}
                          </p>
                          <p className="truncate font-mono text-[11px] text-ink-muted" dir="ltr">
                            {ws.slug}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge variant={status.variant} dot>
                          {isBusy ? (isAr ? 'جاري الدخول...' : 'Entering...') : status.label}
                        </Badge>
                        {isAr ? (
                          <ChevronLeft className="h-4 w-4 text-ink-muted transition-transform group-hover:-translate-x-0.5 group-hover:text-brand-primary" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand-primary" />
                        )}
                      </div>
                    </button>
                  );
                })}

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  data-testid="workspace-picker-back-btn"
                  className="mt-2 self-start"
                  onClick={() => {
                    setSelectionToken(null);
                    setWorkspaces([]);
                  }}
                >
                  {isAr ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
                  <span>{isAr ? 'العودة وتغيير الحساب' : 'Back to change account'}</span>
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 text-start">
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
                    placeholder="name@company.com"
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

                <Button type="submit" size="lg" loading={submitting} className="mt-2 w-full">
                  {isAr ? 'دخول مساحة الشركة' : 'Sign In to Workspace'}
                </Button>
              </form>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-ink-muted lg:text-start" data-testid="tenant-powered-by">
          {isAr
            ? `مدعوم من ${platformBranding.name_ar} — تسجيل دخول موحّد وآمن بضمان العزل الكامل`
            : `Powered by ${platformBranding.name_en} — Secure unified sign-in with strict isolation`}
        </p>
      </section>
    </div>
  );
}
