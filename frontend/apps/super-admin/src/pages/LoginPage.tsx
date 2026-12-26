import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Languages, Lock, Mail, Moon, ShieldCheck, Sun } from 'lucide-react';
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
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';

export function LoginPage(): React.JSX.Element {
  const { login } = useAuth();
  const navigate = useNavigate();
  const { direction, toggleDirection, resolvedTheme, setThemeMode } = useAccountingUi();
  const isAr = direction === 'rtl';

  const [email, setEmail] = React.useState('superadmin@accounting.local');
  const [password, setPassword] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await login(email, password);
      notify.success(isAr ? 'تم تسجيل الدخول إلى بوابة إدارة المنصة بنجاح' : 'Signed in to Platform Admin portal');
      navigate('/', { replace: true });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : isAr ? 'تعذر تسجيل الدخول' : 'Sign-in failed';
      notify.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-canvas p-4">
      <div className="mb-4 flex w-full max-w-md items-center justify-end gap-2">
        <Button variant="outline" size="sm" onClick={toggleDirection}>
          <Languages className="h-3.5 w-3.5" />
          {isAr ? 'English' : 'العربية'}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
        >
          {resolvedTheme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </Button>
      </div>

      <Card className="w-full max-w-md shadow-lg border-edge-subtle">
        <CardHeader>
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-brand-primary to-brand-accent text-brand-primary-foreground shadow-sm">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <CardTitle>{isAr ? 'تسجيل دخول المشرف العام' : 'Platform Admin Sign In'}</CardTitle>
          <CardDescription>
            {isAr
              ? 'بوابة إدارة المنصة المركزية والباقات والشركات والاشتراكات بجلسة آمنة ومعزولة.'
              : 'Central platform management portal for companies, plans, and billing.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sa-email" required>
                {isAr ? 'البريد الإلكتروني' : 'Email Address'}
              </Label>
              <Input
                id="sa-email"
                type="email"
                required
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                startAddon={<Mail className="h-4 w-4" />}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sa-password" required>
                {isAr ? 'كلمة المرور' : 'Password'}
              </Label>
              <Input
                id="sa-password"
                type="password"
                required
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                startAddon={<Lock className="h-4 w-4" />}
              />
            </div>

            <Button type="submit" loading={submitting} className="w-full">
              {isAr ? 'دخول آمن' : 'Sign In'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
