import * as React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail } from 'lucide-react';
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

export function ForgotPasswordPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';

  const subdomainLocked = isSubdomainTenant();
  const [slug, setSlug] = React.useState<string>(() => getActiveTenantSlug());
  const [email, setEmail] = React.useState<string>('');
  const [submitting, setSubmitting] = React.useState<boolean>(false);
  const [sent, setSent] = React.useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await tenantApi.forgotPassword({ email: email.trim(), tenantSlug: slug.trim() });
      setSent(true);
      notify.success(
        isAr
          ? 'تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني.'
          : 'Password reset link has been sent to your email.'
      );
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إرسال الرابط' : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-canvas px-4 py-10">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{isAr ? 'استعادة كلمة المرور' : 'Forgot Password'}</CardTitle>
          <CardDescription>
            {isAr
              ? 'أدخل بريدك الإلكتروني المسجل في الشركة وسنرسل لك رمز الاستعادة عبر البريد.'
              : 'Enter your company email and we will send a bilingual reset link via queue.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sent ? (
            <div className="flex flex-col gap-4 text-start">
              <p className="rounded-brand bg-brand-primary-soft p-3 text-sm text-brand-primary-soft-foreground">
                {isAr
                  ? 'إذا كان البريد الإلكتروني مسجلاً في هذه الشركة فقد تم إرسال تعليمات إعادة التعيين بنجاح.'
                  : 'If your email matches an account in this workspace, reset instructions have been queued.'}
              </p>
              <Link to="/reset-password" className="text-sm font-medium text-brand-primary hover:underline">
                {isAr ? 'لدي رمز الاستعادة بالفعل →' : 'Already have a reset token →'}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {!subdomainLocked && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="fp-slug" required>
                    {isAr ? 'معرّف الشركة' : 'Workspace Slug'}
                  </Label>
                  <Input id="fp-slug" dir="ltr" value={slug} onChange={(e) => setSlug(e.target.value)} required />
                </div>
              )}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="fp-email" required>
                  {isAr ? 'البريد الإلكتروني' : 'Email'}
                </Label>
                <Input
                  id="fp-email"
                  type="email"
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  startAddon={<Mail className="h-4 w-4" />}
                  required
                />
              </div>
              <Button type="submit" loading={submitting} className="w-full">
                {isAr ? 'إرسال رابط الاستعادة' : 'Send Reset Link'}
              </Button>
            </form>
          )}

          <div className="mt-4 pt-3 border-t border-edge-subtle">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
              <span>{isAr ? 'العودة لتسجيل الدخول' : 'Back to Sign In'}</span>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
