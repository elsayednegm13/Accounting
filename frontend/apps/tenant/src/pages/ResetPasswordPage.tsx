import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { tenantApi } from '../lib/api';
import { getActiveTenantSlug, isSubdomainTenant } from '../lib/tenant';

export function ResetPasswordPage(): React.JSX.Element {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';

  const subdomainLocked = isSubdomainTenant();
  const [slug, setSlug] = React.useState<string>(() => params.get('tenant') ?? getActiveTenantSlug());
  const [email, setEmail] = React.useState<string>(() => params.get('email') ?? '');
  const [token, setToken] = React.useState<string>(() => params.get('token') ?? '');
  const [password, setPassword] = React.useState<string>('');
  const [passwordConfirmation, setPasswordConfirmation] = React.useState<string>('');
  const [submitting, setSubmitting] = React.useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await tenantApi.resetPassword({
        tenantSlug: slug.trim(),
        email: email.trim(),
        token: token.trim(),
        password,
        password_confirmation: passwordConfirmation,
      });
      notify.success(isAr ? 'تم تحديث كلمة المرور بنجاح' : 'Password has been reset successfully');
      navigate('/login', { replace: true });
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إعادة تعيين كلمة المرور' : 'Reset failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-canvas px-4 py-10">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-brand bg-brand-primary text-brand-primary-foreground">
            <KeyRound className="h-5 w-5" />
          </div>
          <CardTitle>{isAr ? 'تعيين كلمة مرور جديدة' : 'Reset Password'}</CardTitle>
          <CardDescription>
            {isAr
              ? 'أدخل رمز الاستعادة الذي وصلك بالبريد وكلمة المرور الجديدة.'
              : 'Enter the reset token from your email and choose a new password.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            {!subdomainLocked && (
              <div className="flex flex-col gap-1">
                <Label htmlFor="rp-slug" required>
                  {isAr ? 'معرّف الشركة' : 'Workspace Slug'}
                </Label>
                <Input id="rp-slug" dir="ltr" value={slug} onChange={(e) => setSlug(e.target.value)} required />
              </div>
            )}
            <div className="flex flex-col gap-1">
              <Label htmlFor="rp-email" required>
                {isAr ? 'البريد الإلكتروني' : 'Email'}
              </Label>
              <Input id="rp-email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="rp-token" required>
                {isAr ? 'رمز الاستعادة' : 'Reset Token'}
              </Label>
              <Input id="rp-token" dir="ltr" value={token} onChange={(e) => setToken(e.target.value)} required />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="rp-password" required>
                {isAr ? 'كلمة المرور الجديدة' : 'New Password'}
              </Label>
              <Input id="rp-password" type="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="rp-confirm" required>
                {isAr ? 'تأكيد كلمة المرور' : 'Confirm Password'}
              </Label>
              <Input
                id="rp-confirm"
                type="password"
                dir="ltr"
                value={passwordConfirmation}
                onChange={(e) => setPasswordConfirmation(e.target.value)}
                required
              />
            </div>

            <Button type="submit" loading={submitting} className="w-full">
              {isAr ? 'حفظ كلمة المرور الجديدة' : 'Save New Password'}
            </Button>
          </form>

          <div className="mt-4 border-t border-edge-subtle pt-3 text-center">
            <Link to="/login" className="text-xs font-medium text-brand-primary hover:underline">
              {isAr ? 'العودة لتسجيل الدخول' : 'Return to Sign In'}
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
