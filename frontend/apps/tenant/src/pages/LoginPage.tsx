import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Globe, Lock, Mail, Moon, Sun } from 'lucide-react';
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
import { useTenantAuth } from '../context/TenantAuthContext';
import { isSubdomainTenant } from '../lib/tenant';

export function LoginPage(): React.JSX.Element {
  const navigate = useNavigate();
  const { direction, toggleDirection, resolvedTheme, setThemeMode } = useAccountingUi();
  const { login, tenantSlug } = useTenantAuth();
  const isAr = direction === 'rtl';

  const subdomainLocked = isSubdomainTenant();
  const [slug, setSlug] = React.useState<string>(tenantSlug);
  const [email, setEmail] = React.useState<string>('owner@ofoq.local');
  const [password, setPassword] = React.useState<string>('Password123!');
  const [submitting, setSubmitting] = React.useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!slug.trim() || !email.trim() || !password) {
      return;
    }

    setSubmitting(true);
    try {
      await login(email.trim(), password, slug.trim());
      notify.success(isAr ? 'تم تسجيل الدخول بنجاح' : 'Signed in successfully');
      navigate('/', { replace: true });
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

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-canvas px-4 py-10">
      <div className="mb-4 flex w-full max-w-md items-center justify-end gap-2">
        <Button variant="outline" size="sm" onClick={toggleDirection}>
          <Globe className="h-4 w-4" />
          <span>{isAr ? 'EN' : 'عربي'}</span>
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
        >
          {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-brand bg-brand-primary text-brand-primary-foreground">
            <Building2 className="h-5 w-5" />
          </div>
          <CardTitle>{isAr ? 'بوابة الشركة السحابية' : 'Company Workspace Sign In'}</CardTitle>
          <CardDescription>
            {isAr
              ? 'سجّل الدخول إلى مساحة عمل شركتك المعزولة لإدارة الفروع، الفريق، والتواصل الداخلي.'
              : 'Sign in to your isolated company workspace to manage branches, team, and internal chat.'}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {!subdomainLocked && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="workspace-slug" required>
                  {isAr ? 'معرّف مساحة الشركة (Subdomain Slug)' : 'Workspace Slug'}
                </Label>
                <Input
                  id="workspace-slug"
                  dir="ltr"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="ofoq-trading"
                  required
                />
                <p className="text-[11px] text-ink-muted">
                  {isAr
                    ? 'بيئة محلية: يُرسل تلقائياً عبر X-Tenant-Slug (مثل ofoq-trading أو najd-cafe)'
                    : 'Local dev: sent via X-Tenant-Slug (e.g. ofoq-trading or najd-cafe)'}
                </p>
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
                onChange={(e) => setEmail(e.target.value)}
                startAddon={<Mail className="h-4 w-4" />}
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="login-password" required>
                  {isAr ? 'كلمة المرور' : 'Password'}
                </Label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-brand-primary hover:underline"
                >
                  {isAr ? 'نسيت كلمة المرور؟' : 'Forgot password?'}
                </Link>
              </div>
              <Input
                id="login-password"
                type="password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                startAddon={<Lock className="h-4 w-4" />}
                required
              />
            </div>

            <Button type="submit" loading={submitting} className="w-full">
              {isAr ? 'دخول مساحة الشركة' : 'Sign In'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
