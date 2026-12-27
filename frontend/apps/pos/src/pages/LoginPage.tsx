import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  ChefHat,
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
import { BrandMark, Button, Input, Label, notify, useAccountingUi } from '@accounting/ui';
import { usePosAuth } from '../context/PosAuthContext';

export function LoginPage(): React.JSX.Element {
  const navigate = useNavigate();
  const { direction, toggleDirection, resolvedTheme, setThemeMode } = useAccountingUi();
  const isAr = direction === 'rtl';
  const { tenantSlug, login } = usePosAuth();

  const [slug, setSlug] = React.useState(tenantSlug);
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<{
    slug?: string;
    email?: string;
    password?: string;
  }>({});
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const errors: { slug?: string; email?: string; password?: string } = {};

    if (!slug.trim()) {
      errors.slug = isAr ? 'يرجى إدخال معرّف المنشأة' : 'Please enter your company identifier';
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

  return (
    <div className="grid min-h-screen grid-cols-1 bg-[var(--ui-canvas)] lg:grid-cols-12">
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
          <BrandMark variant="pos" size="xl" name={isAr ? 'نقطة البيع الذكية' : 'Smart Point of Sale'} />
          <div className="text-start">
            <p className="text-lg font-extrabold tracking-tight text-white">
              {isAr ? 'نقطة البيع الذكية' : 'Smart Point of Sale'}
            </p>
            <p className="text-xs text-emerald-200/80">
              {isAr ? 'كاشير التجزئة والمطاعم — العمل دون اتصال' : 'Retail & Hospitality Terminal'}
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
            ? '© 2026 منظومة نقاط البيع — جاهزة للعمل المتواصل في جميع الفروع'
            : '© 2026 Smart Point of Sale — Built for uninterrupted branch operations'}
        </p>
      </section>

      {/* Clean Interactive Auth Panel */}
      <section className="flex flex-col justify-between px-5 py-6 sm:px-10 lg:col-span-6 lg:px-14">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 lg:hidden">
            <BrandMark variant="pos" size="sm" name={isAr ? 'نقطة البيع' : 'POS'} />
            <span className="text-sm font-extrabold text-ink-primary">
              {isAr ? 'نقطة البيع الذكية' : 'Smart POS'}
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
            <div className="mb-6 flex items-center gap-3 text-start">
              <BrandMark variant="pos" size="lg" name={isAr ? 'نقطة البيع الذكية' : 'Smart POS'} />
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-ink-primary">
                  {isAr ? 'دخول نقطة البيع' : 'Point of Sale Sign In'}
                </h2>
                <p className="text-xs text-ink-secondary">
                  {isAr ? 'دخول أمين الصندوق وشاشة المطبخ المباشرة' : 'Cashier terminal & live kitchen screen'}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4 text-start">
              <div className="space-y-1.5">
                <Label htmlFor="pos-slug" required>
                  {isAr ? 'معرّف المنشأة' : 'Company Identifier'}
                </Label>
                <Input
                  id="pos-slug"
                  value={slug}
                  error={Boolean(fieldErrors.slug)}
                  onChange={(e) => {
                    setSlug(e.target.value);
                    if (fieldErrors.slug) setFieldErrors((p) => ({ ...p, slug: undefined }));
                  }}
                  dir="ltr"
                  placeholder="ofoq-trading"
                  startAddon={<Building2 className="h-4 w-4" />}
                />
                {fieldErrors.slug && (
                  <p role="alert" className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{fieldErrors.slug}</span>
                  </p>
                )}
              </div>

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
                  placeholder="owner@ofoq.local"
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

              <Button type="submit" className="mt-2 h-11 w-full text-sm font-bold" loading={submitting}>
                {isAr ? 'دخول وتنزيل بيانات العمل دون اتصال' : 'Sign In & Sync Offline Snapshot'}
              </Button>
            </form>
          </div>
        </div>

        <div className="h-4" />
      </section>
    </div>
  );
}
