import * as React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Mail,
  Moon,
  Receipt,
  Sun,
  WifiOff,
} from 'lucide-react';
import { Badge, BrandMark, Button, Input, Label, notify, useAccountingUi, usePlatformBranding } from '@accounting/ui';
import { usePosAuth } from '../context/PosAuthContext';
import { API_BASE_URL, type PosUnifiedWorkspaceDto } from '../lib/api';
import { getPosSubdomainSlug, isSubdomainPosTenant } from '../lib/tenant';

export function LoginPage(): React.JSX.Element {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { direction, toggleDirection, resolvedTheme, setThemeMode } = useAccountingUi();
  const isAr = direction === 'rtl';
  const { login, unifiedLogin, selectWorkspace } = usePosAuth();

  const { branding: platformBranding } = usePlatformBranding({
    apiBaseUrl: API_BASE_URL,
  });
  const platformName = isAr ? platformBranding.name_ar : platformBranding.name_en;
  const darkLogoUrl = platformBranding.logo_dark_url || platformBranding.logo_light_url;
  const lightLogoUrl =
    resolvedTheme === 'dark'
      ? platformBranding.logo_dark_url || platformBranding.logo_light_url
      : platformBranding.logo_light_url;

  React.useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = isAr
        ? `${platformBranding.name_ar} — نقطة البيع`
        : `${platformBranding.name_en} — Point of Sale`;
    }
  }, [isAr, platformBranding.name_ar, platformBranding.name_en]);

  // Subdomain is strictly authoritative (P1-09) — never render workspace slug input on subdomain or unified flow
  const subdomainSlug = getPosSubdomainSlug();
  const subdomainLocked = isSubdomainPosTenant() && subdomainSlug !== null;
  const queryTenant = subdomainLocked ? '' : (searchParams.get('tenant')?.trim().toLowerCase() ?? '');
  const explicitSlug = subdomainLocked ? subdomainSlug : queryTenant;

  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<{
    email?: string;
    password?: string;
  }>({});
  const [submitting, setSubmitting] = React.useState(false);

  // Multi-workspace picker state
  const [selectionToken, setSelectionToken] = React.useState<string | null>(null);
  const [workspaces, setWorkspaces] = React.useState<PosUnifiedWorkspaceDto[]>([]);
  const [selectingSlug, setSelectingSlug] = React.useState<string | null>(null);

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
        await login(email.trim(), password, explicitSlug);
      } else {
        const result = await unifiedLogin(email.trim(), password);
        if (result.mode === 'select_workspace') {
          setSelectionToken(result.selectionToken);
          setWorkspaces(result.workspaces);
          return;
        }
      }
      notify.success(
        isAr
          ? 'تم تسجيل الدخول وتنزيل نسخة العمل دون اتصال بنجاح'
          : 'Signed in & synced offline catalog'
      );
      navigate('/shift', { replace: true });
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل تسجيل الدخول' : 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectWorkspace = async (ws: PosUnifiedWorkspaceDto): Promise<void> => {
    if (!selectionToken || selectingSlug) return;
    setSelectingSlug(ws.slug);
    try {
      await selectWorkspace(selectionToken, ws.slug);
      notify.success(
        isAr
          ? 'تم تسجيل الدخول وتنزيل نسخة العمل دون اتصال بنجاح'
          : 'Signed in & synced offline catalog'
      );
      navigate('/shift', { replace: true });
    } catch (err) {
      notify.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'انتهت جلسة اختيار المنشأة، يرجى المحاولة مجدداً'
            : 'Workspace selection expired, please try again'
      );
      setSelectionToken(null);
      setWorkspaces([]);
    } finally {
      setSelectingSlug(null);
    }
  };

  const posHighlights = [
    {
      icon: WifiOff,
      title: isAr ? 'عمل متواصل دون إنترنت' : 'Uninterrupted Offline Selling',
      desc: isAr
        ? 'أتمم مبيعاتك واطبع الإيصالات الحرارية حتى عند انقطاع الشبكة مع مزامنة تلقائية'
        : 'Continue selling and printing receipts when disconnected with auto-sync',
    },
    {
      icon: Receipt,
      title: isAr ? 'إيصالات ضريبية معتمدة فوراً' : 'Instant Certified Tax Receipts',
      desc: isAr
        ? 'توليد محلي فوري لرمز الاستجابة الضريبي ودعم الدفع المقسّم نقداً وبالبطاقة'
        : 'Local tax QR generation with split cash, card, and digital wallet payments',
    },
    {
      icon: ChefHat,
      title: isAr ? 'متاجر التجزئة والمطاعم وشاشة المطبخ' : 'Retail & Hospitality Ready',
      desc: isAr
        ? 'قراءة سريعة بالباركود، إدارة الطاولات، وإرسال فوري لطلبات المطبخ'
        : 'Barcode scanning, dining tables, meal add-ons, and live kitchen tickets',
    },
  ];

  const isSelectingWorkspace = Boolean(selectionToken && workspaces.length > 0);

  return (
    <div className="grid min-h-dvh grid-cols-1 bg-[var(--ui-canvas)] lg:grid-cols-12">
      {/* Dark Executive POS Panel */}
      <section
        style={{
          background: 'linear-gradient(145deg, #061519 0%, #09242D 52%, #0B4036 100%)',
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
          style={{ background: 'rgba(16, 185, 129, 0.25)' }}
        />

        <div className="relative z-10 flex items-center gap-3.5">
          <BrandMark variant="pos" size="xl" name={platformName} logoUrl={darkLogoUrl} />
          <div className="text-start">
            <p className="text-lg font-extrabold tracking-tight text-white" data-testid="pos-login-brand-name">
              {platformName}
            </p>
            <p className="text-xs text-emerald-200/80">
              {isAr ? 'نقطة البيع للتجزئة والمطاعم — العمل دون اتصال' : 'Retail & Hospitality POS Terminal'}
            </p>
          </div>
        </div>

        <div className="relative z-10 my-auto max-w-lg space-y-6 py-10 text-start">
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-white xl:text-4xl">
            {isAr
              ? 'سرعة فائقة عند الصندوق وترابط لحظي مع المخزون والمحاسبة'
              : 'Lightning-Fast Checkout Connected Directly to Stock & Accounting'}
          </h1>

          <div className="grid grid-cols-1 gap-3 pt-2">
            {posHighlights.map((item) => {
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
            ? `© 2026 ${platformBranding.name_ar} — جاهزة للعمل المتواصل في جميع الفروع`
            : `© 2026 ${platformBranding.name_en} POS — Built for uninterrupted branch operations`}
        </p>
      </section>

      {/* Clean Interactive Auth Panel */}
      <section className="flex flex-col justify-between px-5 py-6 sm:px-10 lg:col-span-6 lg:px-14">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 lg:hidden">
            <BrandMark variant="pos" size="sm" name={platformName} logoUrl={lightLogoUrl} />
            <span className="text-sm font-extrabold text-ink-primary">
              {platformName}
            </span>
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
              <div className="flex items-center gap-3">
                <BrandMark variant="pos" size="lg" name={platformName} logoUrl={lightLogoUrl} />
                <div>
                  <h2 className="text-xl font-extrabold tracking-tight text-ink-primary">
                    {isSelectingWorkspace
                      ? isAr
                        ? 'اختر المنشأة'
                        : 'Select Workspace'
                      : isAr
                        ? 'دخول نقطة البيع'
                        : 'Point of Sale Sign In'}
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    {isSelectingWorkspace
                      ? isAr
                        ? 'اختر الفرع أو المنشأة لتشغيل نقطة البيع'
                        : 'Choose the company workspace for this terminal'
                      : isAr
                        ? 'سجّل الدخول ببريدك الإلكتروني وكلمة المرور فقط'
                        : 'Sign in with your email and password only'}
                  </p>
                </div>
              </div>

              {explicitSlug && !isSelectingWorkspace && (
                <div
                  data-testid="pos-locked-workspace-badge"
                  className="inline-flex items-center gap-2 rounded-xl border border-edge-subtle bg-surface-muted/60 px-3 py-1.5 text-xs text-ink-secondary"
                >
                  <Building2 className="h-3.5 w-3.5 text-brand-primary" />
                  <span>{isAr ? 'المنشأة:' : 'Company:'}</span>
                  <span className="font-mono font-bold text-ink-primary" dir="ltr">
                    {explicitSlug}
                  </span>
                </div>
              )}
            </div>

            {isSelectingWorkspace ? (
              <div data-testid="pos-workspace-picker-step" className="flex flex-col gap-3 text-start">
                {workspaces.map((ws) => {
                  const displayName = isAr ? ws.name_ar || ws.name : ws.name_en || ws.name;
                  const initial = displayName.trim().charAt(0).toUpperCase() || 'P';
                  const isBusy = selectingSlug === ws.slug;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      disabled={Boolean(selectingSlug)}
                      data-testid={`pos-workspace-card-${ws.slug}`}
                      onClick={() => void handleSelectWorkspace(ws)}
                      className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-edge-subtle bg-surface-card p-3.5 text-start transition-all hover:border-brand-primary/60 hover:bg-brand-primary-soft/25 disabled:opacity-60 cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          style={{ background: 'linear-gradient(135deg, #059669, #0D9488)' }}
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
                        <Badge variant="success" dot>
                          {isBusy ? (isAr ? 'جاري التحميل...' : 'Loading...') : isAr ? 'نشط' : 'Active'}
                        </Badge>
                        {isAr ? (
                          <ChevronLeft className="h-4 w-4 text-ink-muted group-hover:text-brand-primary" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-ink-muted group-hover:text-brand-primary" />
                        )}
                      </div>
                    </button>
                  );
                })}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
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
              <form onSubmit={handleSubmit} noValidate data-testid="pos-unified-login-form" className="space-y-4 text-start">
                <div className="space-y-1.5">
                  <Label htmlFor="pos-email" required>
                    {isAr ? 'البريد الإلكتروني' : 'Email'}
                  </Label>
                  <Input
                    id="pos-email"
                    type="email"
                    value={email}
                    error={Boolean(fieldErrors.email)}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                    }}
                    dir="ltr"
                    placeholder="cashier@company.com"
                    startAddon={<Mail className="h-4 w-4" />}
                  />
                  {fieldErrors.email && (
                    <p role="alert" className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{fieldErrors.email}</span>
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pos-password" required>
                    {isAr ? 'كلمة المرور' : 'Password'}
                  </Label>
                  <Input
                    id="pos-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    error={Boolean(fieldErrors.password)}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                    }}
                    dir="ltr"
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

                <Button type="submit" size="lg" loading={submitting} className="w-full">
                  {isAr ? 'دخول ومزامنة نقطة البيع' : 'Sign In & Sync Terminal'}
                </Button>
              </form>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-ink-muted lg:text-start" data-testid="pos-powered-by">
          {isAr
            ? `مدعوم من ${platformBranding.name_ar} — يعمل دون اتصال بعد المزامنة الأولى`
            : `Powered by ${platformBranding.name_en} — works offline after initial sync`}
        </p>
      </section>
    </div>
  );
}
