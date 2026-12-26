import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Globe, MonitorSmartphone, Moon, Sun } from 'lucide-react';
import { Button, Input, Label, notify, useAccountingUi } from '@accounting/ui';
import { usePosAuth } from '../context/PosAuthContext';

export function LoginPage(): React.JSX.Element {
  const navigate = useNavigate();
  const { direction, toggleDirection, resolvedTheme, setThemeMode } = useAccountingUi();
  const isAr = direction === 'rtl';
  const { tenantSlug, login } = usePosAuth();

  const [slug, setSlug] = React.useState(tenantSlug);
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await login(email.trim(), password, slug.trim());
      notify.success(isAr ? 'تم تسجيل الدخول وتنزيل نسخة العمل دون اتصال بنجاح' : 'Signed in & synced offline catalog');
      navigate('/shift', { replace: true });
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل تسجيل الدخول' : 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-canvas p-4">
      <div className="mb-4 flex items-center gap-2">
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

      <div className="w-full max-w-md rounded-2xl border border-edge-subtle bg-surface-card p-6 shadow-lg">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-brand-primary to-brand-accent text-brand-primary-foreground shadow-sm">
            <MonitorSmartphone className="h-6 w-6" />
          </div>
          <div className="text-start">
            <h1 className="text-lg font-bold text-ink-primary">
              {isAr ? 'نقطة البيع الذكية — العمل دون اتصال' : 'Smart Point of Sale'}
            </h1>
            <p className="text-xs text-ink-secondary">
              {isAr ? 'دخول أمين الصندوق وشاشة المطبخ المباشرة' : 'Cashier Terminal & Live Kitchen Display'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label required>{isAr ? 'معرّف المنشأة' : 'Company Identifier'}</Label>
            <Input value={slug} onChange={(e) => setSlug(e.target.value)} required dir="ltr" placeholder="ofoq-trading" />
          </div>
          <div className="space-y-1.5">
            <Label required>{isAr ? 'البريد الإلكتروني' : 'Email'}</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required dir="ltr" />
          </div>
          <div className="space-y-1.5">
            <Label required>{isAr ? 'كلمة المرور' : 'Password'}</Label>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required dir="ltr" />
          </div>

          <Button type="submit" className="w-full h-11 text-sm font-bold" loading={submitting}>
            {isAr ? 'دخول وتنزيل بيانات العمل بدون إنترنت' : 'Sign In & Sync Offline Snapshot'}
          </Button>
        </form>
      </div>
    </div>
  );
}
