import * as React from 'react';
import {
  Camera,
  KeyRound,
  Laptop,
  LockKeyhole,
  LogOut,
  Monitor,
  Shield,
  Smartphone,
  Tablet,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import { formatHumanDateTime } from '@accounting/shared';
import {
  Badge,
  Button,
  ConfirmDialog,
  Input,
  Label,
  PageHeader,
  SectionCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  cn,
  notify,
  useAccountingUi,
  type ThemeMode,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import {
  tenantApi,
  type TenantActiveSessionDto,
  type TenantUserProfileDto,
} from '../lib/api';

function scorePasswordStrength(pw: string): { score: number; labelAr: string; labelEn: string; barClass: string } {
  if (!pw) return { score: 0, labelAr: 'أدخل كلمة مرور جديدة', labelEn: 'Enter a new password', barClass: 'bg-edge-subtle' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) return { score: 1, labelAr: 'ضعيفة', labelEn: 'Weak', barClass: 'bg-rose-500' };
  if (score === 2) return { score: 2, labelAr: 'متوسطة', labelEn: 'Fair', barClass: 'bg-amber-500' };
  if (score === 3) return { score: 3, labelAr: 'جيدة', labelEn: 'Good', barClass: 'bg-sky-500' };
  return { score: 4, labelAr: 'قوية جداً', labelEn: 'Very Strong', barClass: 'bg-emerald-500' };
}

function DeviceIcon({ type }: { type: string }): React.JSX.Element {
  if (type === 'mobile') return <Smartphone className="h-5 w-5" />;
  if (type === 'tablet') return <Tablet className="h-5 w-5" />;
  return <Laptop className="h-5 w-5" />;
}

export function ProfilePage(): React.JSX.Element {
  const { direction, setDirection, setThemeMode } = useAccountingUi();
  const { avatarObjectUrl, refreshBootstrap } = useTenantAuth();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar' : 'en';

  const [profile, setProfile] = React.useState<TenantUserProfileDto | null>(null);
  const [sessions, setSessions] = React.useState<TenantActiveSessionDto[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Info & preferences
  const [name, setName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [jobTitle, setJobTitle] = React.useState('');
  const [prefLocale, setPrefLocale] = React.useState<'ar' | 'en'>('ar');
  const [themePref, setThemePref] = React.useState<ThemeMode>('system');
  const [savingInfo, setSavingInfo] = React.useState(false);

  // Avatar upload
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [localAvatarPreview, setLocalAvatarPreview] = React.useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);

  // Password form
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [revokeOthersOnChange, setRevokeOthersOnChange] = React.useState(true);
  const [savingPassword, setSavingPassword] = React.useState(false);

  // Supervisor POS PIN (only if user has pos.override permission)
  const [posPin, setPosPin] = React.useState('');
  const [savingPin, setSavingPin] = React.useState(false);

  // Sessions actions
  const [revokingId, setRevokingId] = React.useState<string | null>(null);
  const [confirmRevokeAllOpen, setConfirmRevokeAllOpen] = React.useState(false);
  const [revokingAll, setRevokingAll] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [profRes, sessRes] = await Promise.all([
        tenantApi.getProfile(),
        tenantApi.listProfileSessions(),
      ]);
      const p = profRes.profile;
      setProfile(p);
      setName(p.name);
      setPhone(p.phone ?? '');
      setJobTitle(p.job_title ?? '');
      setPrefLocale(p.locale === 'en' ? 'en' : 'ar');
      setThemePref((p.theme_preference as ThemeMode) || 'system');
      setSessions(sessRes.sessions);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل الملف الشخصي' : 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, [isAr]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveInfo = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSavingInfo(true);
    try {
      const res = await tenantApi.updateProfile({
        name: name.trim(),
        phone: phone.trim() || null,
        job_title: jobTitle.trim() || null,
        locale: prefLocale,
        theme_preference: themePref,
      });
      setProfile(res.profile);
      setDirection(prefLocale === 'en' ? 'ltr' : 'rtl');
      setThemeMode(themePref);
      await refreshBootstrap();
      notify.success(isAr ? 'تم حفظ بيانات الملف الشخصي وتطبيق التفضيلات بنجاح' : 'Profile saved successfully');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ التغييرات' : 'Failed to save changes');
    } finally {
      setSavingInfo(false);
    }
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    setLocalAvatarPreview(previewUrl);
    setUploadingAvatar(true);
    try {
      const res = await tenantApi.uploadProfileAvatar(file);
      setProfile(res.profile);
      await refreshBootstrap();
      notify.success(isAr ? 'تم تحديث الصورة الشخصية بنجاح' : 'Profile photo updated');
    } catch (err) {
      setLocalAvatarPreview(null);
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر رفع الصورة الشخصية' : 'Avatar upload failed');
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleChangePassword = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      notify.warning(isAr ? 'تأكيد كلمة المرور غير مطابق' : 'Password confirmation does not match');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await tenantApi.updateProfilePassword({
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
        revoke_other_sessions: revokeOthersOnChange,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      notify.success(
        isAr
          ? res.revoked_sessions_count > 0
            ? `تم تحديث كلمة المرور وإنهاء ${res.revoked_sessions_count} جلسة أخرى`
            : 'تم تحديث كلمة المرور بنجاح'
          : 'Password updated successfully'
      );
      const sessRes = await tenantApi.listProfileSessions();
      setSessions(sessRes.sessions);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تغيير كلمة المرور' : 'Password update failed');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSavePosPin = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (posPin.trim().length < 4) {
      notify.warning(isAr ? 'أدخل رمزاً مكوناً من 4 إلى 8 أرقام' : 'Enter a 4 to 8 digit code');
      return;
    }
    setSavingPin(true);
    try {
      await tenantApi.setPosPin(posPin.trim());
      setPosPin('');
      setProfile((prev) => (prev ? { ...prev, has_pos_pin: true } : prev));
      notify.success(isAr ? 'تم حفظ رمز المشرف لنقاط البيع بنجاح' : 'Supervisor code updated');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ رمز المشرف' : 'Failed to update code');
    } finally {
      setSavingPin(false);
    }
  };

  const handleRevokeSession = async (tokenId: string): Promise<void> => {
    setRevokingId(tokenId);
    try {
      await tenantApi.revokeProfileSession(tokenId);
      setSessions((prev) => prev.filter((s) => s.id !== tokenId));
      notify.success(isAr ? 'تم إنهاء جلسة الجهاز بنجاح' : 'Session ended');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إنهاء الجلسة' : 'Failed to end session');
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeAllOthers = async (): Promise<void> => {
    setRevokingAll(true);
    try {
      const res = await tenantApi.revokeOtherProfileSessions();
      setSessions((prev) => prev.filter((s) => s.is_current));
      setConfirmRevokeAllOpen(false);
      notify.success(
        isAr
          ? `تم إنهاء ${res.revoked_count} جلسة على الأجهزة الأخرى`
          : `Ended ${res.revoked_count} other session(s)`
      );
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر إنهاء الجلسات الأخرى' : 'Failed to revoke sessions');
    } finally {
      setRevokingAll(false);
    }
  };

  const displayAvatar = localAvatarPreview ?? avatarObjectUrl;
  const initials = (profile?.name ?? name ?? 'م').trim().charAt(0).toUpperCase() || 'U';
  const strength = scorePasswordStrength(newPassword);
  const otherSessionsCount = sessions.filter((s) => !s.is_current).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'الملف الشخصي والأمان' : 'Profile & Security'}
        subtitle={
          isAr
            ? 'حدّث بياناتك الشخصية وتفضيلات المظهر واللغة، وراقب أمان حسابك وجلسات الأجهزة المتصلة.'
            : 'Update your personal profile, appearance preferences, password, and active device sessions.'
        }
      />

      {/* Profile Cover Card */}
      <div className="overflow-hidden rounded-2xl border border-edge-subtle bg-surface-card shadow-[var(--shadow-card)]">
        <div className="h-24 bg-gradient-to-r from-brand-primary/90 via-brand-primary to-brand-accent/85" />
        <div className="flex flex-col gap-4 px-6 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-end gap-4 -mt-10">
            <div className="relative">
              {displayAvatar ? (
                <img
                  src={displayAvatar}
                  alt={profile?.name ?? ''}
                  data-testid="tenant-profile-avatar-img"
                  className="h-20 w-20 rounded-2xl border-4 border-surface-card object-cover shadow-md bg-surface-muted"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-surface-card bg-brand-primary-soft text-2xl font-bold text-brand-primary shadow-md">
                  {initials}
                </div>
              )}
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
                aria-label={isAr ? 'تغيير الصورة الشخصية' : 'Change profile photo'}
                className="absolute -bottom-1 -end-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-surface-card bg-brand-primary text-brand-primary-foreground shadow-sm hover:bg-brand-primary-hover cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleAvatarSelected(e)}
                className="hidden"
              />
            </div>

            <div className="pb-1 text-start">
              <h2 className="text-lg font-bold text-ink-primary">{profile?.name || '—'}</h2>
              <p className="text-xs text-ink-secondary">
                {profile?.job_title || (profile?.roles?.[0] ? (isAr ? profile.roles[0].name_ar : profile.roles[0].name_en) : '—')}
                {profile?.default_branch && ` · ${isAr ? profile.default_branch.name_ar : profile.default_branch.name_en}`}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted" dir="ltr">
                {profile?.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(profile?.roles ?? []).map((role) => (
              <Badge key={role.id} variant="brand" dot>
                {isAr ? role.name_ar : role.name_en}
              </Badge>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera className="h-3.5 w-3.5" />
              <span>{isAr ? 'تغيير الصورة' : 'Change Photo'}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* 3 Tabs */}
      <Tabs defaultValue="info" className="space-y-4">
        <TabsList>
          <TabsTrigger value="info" data-testid="tenant-profile-tab-info">
            <UserCircle2 className="h-4 w-4 me-1.5" />
            <span>{isAr ? 'المعلومات والتفضيلات' : 'Info & Preferences'}</span>
          </TabsTrigger>
          <TabsTrigger value="security" data-testid="tenant-profile-tab-security">
            <KeyRound className="h-4 w-4 me-1.5" />
            <span>{isAr ? 'الأمان وكلمة المرور' : 'Security & Password'}</span>
          </TabsTrigger>
          <TabsTrigger value="sessions" data-testid="tenant-profile-tab-sessions">
            <Monitor className="h-4 w-4 me-1.5" />
            <span>
              {isAr ? 'الأجهزة والجلسات النشطة' : 'Active Sessions'} ({sessions.length})
            </span>
          </TabsTrigger>
        </TabsList>

        {/* Tab 1 */}
        <TabsContent value="info">
          <SectionCard
            title={isAr ? 'البيانات الشخصية وتفضيلات العرض' : 'Personal Info & Display Preferences'}
            description={
              isAr
                ? 'يمكنك تخصيص اسمك الظاهر ومسمّاك الوظيفي ولغتك ومظهر الواجهة.'
                : 'Customize your display name, job title, preferred language, and theme.'
            }
          >
            <form onSubmit={(e) => void handleSaveInfo(e)} className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="tp-name" required>{isAr ? 'الاسم الكامل' : 'Full Name'}</Label>
                  <Input id="tp-name" value={name} onChange={(e) => setName(e.target.value)} required disabled={loading} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tp-title">{isAr ? 'المسمى الوظيفي' : 'Job Title'}</Label>
                  <Input id="tp-title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} disabled={loading} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tp-phone">{isAr ? 'رقم الجوال' : 'Mobile Number'}</Label>
                  <Input id="tp-phone" value={phone} onChange={(e) => setPhone(e.target.value)} dir="ltr" placeholder="+966 5X XXX XXXX" disabled={loading} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tp-locale">{isAr ? 'اللغة المفضلة' : 'Preferred Language'}</Label>
                  <select
                    id="tp-locale"
                    value={prefLocale}
                    onChange={(e) => setPrefLocale(e.target.value as 'ar' | 'en')}
                    className="flex h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                  >
                    <option value="ar">العربية</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>{isAr ? 'تفضيل المظهر' : 'Theme Preference'}</Label>
                <div className="grid grid-cols-3 gap-2 max-w-md">
                  {(
                    [
                      { id: 'light', ar: 'نهاري', en: 'Light' },
                      { id: 'dark', ar: 'ليلي', en: 'Dark' },
                      { id: 'system', ar: 'تلقائي', en: 'System' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setThemePref(opt.id);
                        setThemeMode(opt.id);
                      }}
                      className={cn(
                        'rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer',
                        themePref === opt.id
                          ? 'border-brand-primary bg-brand-primary-soft text-brand-primary-soft-foreground'
                          : 'border-edge-subtle bg-surface-card text-ink-secondary hover:bg-surface-muted'
                      )}
                    >
                      {isAr ? opt.ar : opt.en}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end border-t border-edge-subtle pt-4">
                <Button type="submit" loading={savingInfo} data-testid="tenant-profile-save-btn">
                  {isAr ? 'حفظ التغييرات' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </SectionCard>
        </TabsContent>

        {/* Tab 2: Security + Supervisor POS Code */}
        <TabsContent value="security" className="space-y-6">
          <SectionCard
            title={isAr ? 'تحديث كلمة المرور' : 'Update Password'}
            description={
              isAr
                ? 'استخدم كلمة مرور قوية لا تقل عن 8 أحرف وتجمع بين الحروف والأرقام.'
                : 'Use a strong password with at least 8 characters combining letters and numbers.'
            }
          >
            <form onSubmit={(e) => void handleChangePassword(e)} className="max-w-lg space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="tp-pw-current" required>{isAr ? 'كلمة المرور الحالية' : 'Current Password'}</Label>
                <Input id="tp-pw-current" type="password" dir="ltr" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tp-pw-new" required>{isAr ? 'كلمة المرور الجديدة' : 'New Password'}</Label>
                <Input id="tp-pw-new" type="password" dir="ltr" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
                <div className="space-y-1 pt-1">
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((lvl) => (
                      <div key={lvl} className={cn('h-1.5 rounded-full transition-colors', strength.score >= lvl ? strength.barClass : 'bg-surface-muted')} />
                    ))}
                  </div>
                  <p className="text-[11px] text-ink-muted">
                    {isAr ? `قوة كلمة المرور: ${strength.labelAr}` : `Password strength: ${strength.labelEn}`}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tp-pw-confirm" required>{isAr ? 'تأكيد كلمة المرور الجديدة' : 'Confirm New Password'}</Label>
                <Input id="tp-pw-confirm" type="password" dir="ltr" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-edge-subtle bg-surface-muted/40 px-3.5 py-2.5 text-xs text-ink-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={revokeOthersOnChange}
                  onChange={(e) => setRevokeOthersOnChange(e.target.checked)}
                  className="h-4 w-4 rounded accent-brand-primary"
                />
                <span>{isAr ? 'تسجيل الخروج من جميع الأجهزة الأخرى بعد التغيير' : 'Sign out of all other devices after changing password'}</span>
              </label>

              <div className="flex justify-end pt-2">
                <Button type="submit" loading={savingPassword} data-testid="tenant-password-submit-btn">
                  <Shield className="h-4 w-4" />
                  <span>{isAr ? 'تحديث كلمة المرور' : 'Update Password'}</span>
                </Button>
              </div>
            </form>
          </SectionCard>

          {profile?.can_override_pos && (
            <SectionCard
              title={isAr ? 'رمز المشرف لنقاط البيع' : 'Point of Sale Supervisor Code'}
              description={
                isAr
                  ? 'يُستخدم هذا الرمز الرقمي السري لاعتماد الخصومات الاستثنائية والمرتجعات والسحب النقدي من درج نقطة البيع.'
                  : 'Used to authorize exceptional discounts, refunds, and cash withdrawals at Point of Sale terminals.'
              }
            >
              <form onSubmit={(e) => void handleSavePosPin(e)} className="flex flex-wrap items-end gap-3 max-w-md">
                <div className="flex-1 min-w-[180px] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="tp-pos-pin" required>{isAr ? 'الرمز السري الجديد (4–8 أرقام)' : 'New Supervisor Code (4–8 digits)'}</Label>
                    <Badge variant={profile.has_pos_pin ? 'success' : 'warning'}>
                      {profile.has_pos_pin ? (isAr ? 'مُعيّن' : 'Configured') : isAr ? 'غير معيّن' : 'Not Set'}
                    </Badge>
                  </div>
                  <Input
                    id="tp-pos-pin"
                    type="password"
                    inputMode="numeric"
                    dir="ltr"
                    maxLength={8}
                    value={posPin}
                    onChange={(e) => setPosPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    className="tabular-nums"
                    required
                  />
                </div>
                <Button type="submit" loading={savingPin} data-testid="tenant-pos-pin-submit-btn">
                  <LockKeyhole className="h-4 w-4" />
                  <span>{isAr ? 'حفظ رمز المشرف' : 'Save Supervisor Code'}</span>
                </Button>
              </form>
            </SectionCard>
          )}
        </TabsContent>

        {/* Tab 3: Active Sessions */}
        <TabsContent value="sessions">
          <SectionCard
            title={isAr ? 'الأجهزة والجلسات النشطة' : 'Active Devices & Sessions'}
            description={
              isAr
                ? 'استعرض جميع الأجهزة المسجّل بها دخولك ويمكنك إنهاء أي جلسة أخرى بضغطة زر.'
                : 'Inspect every device signed in to your account and revoke other sessions anytime.'
            }
            headerAction={
              otherSessionsCount > 0 ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  data-testid="tenant-revoke-all-sessions-btn"
                  onClick={() => setConfirmRevokeAllOpen(true)}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{isAr ? 'إنهاء جميع الجلسات الأخرى' : 'Sign Out Other Devices'}</span>
                </Button>
              ) : null
            }
          >
            <div className="space-y-3">
              {sessions.map((sess) => (
                <div
                  key={sess.id}
                  data-testid={`tenant-session-card-${sess.id}`}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-edge-subtle bg-surface-card p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary-soft text-brand-primary">
                      <DeviceIcon type={sess.device_type} />
                    </div>
                    <div className="text-start">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-ink-primary">{sess.device_label}</p>
                        {sess.is_current && (
                          <Badge variant="success" dot>
                            {isAr ? 'الجلسة الحالية' : 'Current Session'}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                        {sess.ip_address && (
                          <span className="tabular-nums" dir="ltr">
                            {isAr ? 'عنوان الشبكة: ' : 'Network: '}
                            {sess.ip_address}
                          </span>
                        )}
                        <span>
                          {isAr ? 'آخر نشاط: ' : 'Last active: '}
                          {formatHumanDateTime(sess.last_used_at ?? sess.created_at, locale)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {!sess.is_current && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={revokingId === sess.id}
                      data-testid={`tenant-revoke-session-${sess.id}`}
                      onClick={() => void handleRevokeSession(sess.id)}
                      className="text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{isAr ? 'إنهاء الجلسة' : 'End Session'}</span>
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </SectionCard>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirmRevokeAllOpen}
        onOpenChange={setConfirmRevokeAllOpen}
        title={isAr ? 'إنهاء جميع الجلسات الأخرى؟' : 'Sign out all other devices?'}
        description={
          isAr
            ? `سيتم تسجيل الخروج فوراً من ${otherSessionsCount} جهاز آخر مع بقاء هذه الجلسة نشطة.`
            : `This will sign out ${otherSessionsCount} other device(s) immediately while keeping this session active.`
        }
        confirmLabel={isAr ? 'تأكيد إنهاء الجلسات' : 'Confirm Sign Out'}
        cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
        destructive
        loading={revokingAll}
        onConfirm={handleRevokeAllOthers}
      />
    </div>
  );
}
