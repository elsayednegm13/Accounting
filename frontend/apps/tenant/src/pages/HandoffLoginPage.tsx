import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { BrandMark, Button, Card, CardContent, CardHeader, CardTitle, notify, useAccountingUi, usePlatformBranding } from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import { API_BASE_URL } from '../lib/api';
import { getActiveTenantSlug } from '../lib/tenant';

export function HandoffLoginPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const { branding: platformBranding } = usePlatformBranding({
    apiBaseUrl: API_BASE_URL,
  });
  const platformName = isAr ? platformBranding.name_ar : platformBranding.name_en;
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { loginWithHandoff } = useTenantAuth();

  const [status, setStatus] = React.useState<'loading' | 'success' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = React.useState<string>('');
  const attemptedRef = React.useRef(false);
  const fallbackSlug = (searchParams.get('tenant') ?? getActiveTenantSlug()).trim().toLowerCase();
  const fallbackLoginPath = fallbackSlug
    ? `/login?tenant=${encodeURIComponent(fallbackSlug)}`
    : '/login';

  React.useEffect(() => {
    if (attemptedRef.current) {
      return;
    }
    attemptedRef.current = true;

    const token = (searchParams.get('token') ?? '').trim();
    const tenantSlug = (searchParams.get('tenant') ?? getActiveTenantSlug()).trim().toLowerCase();

    if (!token || !tenantSlug) {
      setStatus('error');
      setErrorMessage(
        isAr
          ? 'رابط الدخول الفوري غير مكتمل أو منتهي الصلاحية. يمكنك تسجيل الدخول يدوياً بحسابك.'
          : 'The instant login link is incomplete or expired. Please sign in manually.'
      );
      return;
    }

    void loginWithHandoff(token, tenantSlug)
      .then(({ tenantName, userName }) => {
        setStatus('success');
        notify.success(
          isAr
            ? `مرحباً ${userName}! تم تجهيز مساحة عمل ${tenantName} بنجاح`
            : `Welcome ${userName}! Your ${tenantName} workspace is ready`
        );
        navigate('/', { replace: true });
      })
      .catch((err) => {
        setStatus('error');
        setErrorMessage(
          err instanceof Error && err.message
            ? err.message
            : isAr
              ? 'انتهت صلاحية رابط الدخول الفوري أو تم استخدامه مسبقاً.'
              : 'This instant login link has expired or was already used.'
        );
      });
  }, [searchParams, loginWithHandoff, navigate, isAr]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-canvas px-4 py-12">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-primary-soft text-brand-primary">
            {status === 'loading' && <Loader2 className="h-6 w-6 animate-spin" />}
            {status === 'success' && <CheckCircle2 className="h-6 w-6 text-emerald-600" />}
            {status === 'error' && <AlertTriangle className="h-6 w-6 text-rose-600" />}
          </div>
          <CardTitle className="text-lg">
            {status === 'loading'
              ? isAr ? 'جاري فتح مساحة عمل شركتك...' : 'Opening your company workspace...'
              : status === 'success'
                ? isAr ? 'تم الدخول بنجاح!' : 'Signed in successfully!'
                : isAr ? 'تعذر إتمام الدخول الفوري' : 'Instant sign-in unavailable'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          {status === 'loading' && (
            <p className="text-sm text-ink-secondary">
              {isAr
                ? `نُفعّل جلستك الآمنة في ${platformBranding.name_ar} ونجهّز لوحة التحكم وشجرة الحسابات الذكية الآن.`
                : `Activating your secure ${platformBranding.name_en} session and loading your dashboard.`}
            </p>
          )}
          <div className="flex items-center justify-center gap-2 pt-2 text-[11px] text-ink-muted">
            <BrandMark size="sm" name={platformName} logoUrl={platformBranding.logo_light_url} />
            <span>{isAr ? `مدعوم من ${platformBranding.name_ar}` : `Powered by ${platformBranding.name_en}`}</span>
          </div>
          {status === 'error' && (
            <>
              <p className="text-sm text-rose-600">{errorMessage}</p>
              <Button asChild variant="primary" className="w-full">
                <Link to={fallbackLoginPath}>{isAr ? 'الانتقال إلى تسجيل الدخول' : 'Go to Sign In'}</Link>
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
