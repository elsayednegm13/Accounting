import * as React from 'react';
import { AlertTriangle, Boxes, CheckCircle2, Palette, Save, ShieldCheck, Upload } from 'lucide-react';
import { evaluateBrandColor, isValidHexColor } from '@accounting/shared';
import {
  Badge,
  Button,
  Grid,
  GridItem,
  Input,
  Label,
  PageHeader,
  SectionCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import { tenantApi } from '../lib/api';

const GCC_CURRENCIES = ['SAR', 'AED', 'KWD', 'BHD', 'QAR', 'OMR', 'USD'] as const;

export function SettingsPage(): React.JSX.Element {
  const { direction, setBrandTheme } = useAccountingUi();
  const { bootstrap, logoObjectUrl, hasPermission, isReadOnly, refreshBootstrap } = useTenantAuth();
  const isAr = direction === 'rtl';

  const canManage = hasPermission('company.settings.manage') && !isReadOnly;

  const [name, setName] = React.useState(bootstrap?.tenant.name ?? '');
  const [nameAr, setNameAr] = React.useState(bootstrap?.tenant.settings?.name_ar ?? '');
  const [nameEn, setNameEn] = React.useState(bootstrap?.tenant.settings?.name_en ?? '');
  const [vatNumber, setVatNumber] = React.useState(bootstrap?.tenant.settings?.vat_number ?? '');
  const [crNumber, setCrNumber] = React.useState(bootstrap?.tenant.settings?.cr_number ?? '');
  const [city, setCity] = React.useState(bootstrap?.tenant.settings?.national_address?.city ?? 'الرياض');
  const [street, setStreet] = React.useState(bootstrap?.tenant.settings?.national_address?.street ?? '');
  const [shortAddress, setShortAddress] = React.useState(
    bootstrap?.tenant.settings?.national_address?.short_address ?? ''
  );
  const [postalCode, setPostalCode] = React.useState(
    bootstrap?.tenant.settings?.national_address?.postal_code ?? ''
  );
  const [currency, setCurrency] = React.useState(bootstrap?.tenant.currency ?? 'SAR');
  const [timezone, setTimezone] = React.useState(bootstrap?.tenant.timezone ?? 'Asia/Riyadh');
  const [hijriEnabled, setHijriEnabled] = React.useState(
    Boolean(bootstrap?.tenant.settings?.hijri_enabled ?? true)
  );
  const [allowNegativeStock, setAllowNegativeStock] = React.useState(
    Boolean(bootstrap?.tenant.settings?.allow_negative_stock ?? false)
  );
  const [defaultExpiryAlertDays, setDefaultExpiryAlertDays] = React.useState(
    String(bootstrap?.tenant.settings?.default_expiry_alert_days ?? 60)
  );
  const [primaryColor, setPrimaryColor] = React.useState(
    bootstrap?.tenant.branding?.primary_color ?? '#0F766E'
  );
  const [accentColor, setAccentColor] = React.useState(
    bootstrap?.tenant.branding?.accent_color ?? '#0284C7'
  );
  const [logoFileId, setLogoFileId] = React.useState<string | null>(
    bootstrap?.tenant.branding?.logo_file_id ?? null
  );
  const [saving, setSaving] = React.useState(false);
  const [uploadingLogo, setUploadingLogo] = React.useState(false);
  const logoInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!bootstrap) {
      return;
    }
    setName(bootstrap.tenant.name);
    setNameAr(bootstrap.tenant.settings?.name_ar ?? '');
    setNameEn(bootstrap.tenant.settings?.name_en ?? '');
    setVatNumber(bootstrap.tenant.settings?.vat_number ?? '');
    setCrNumber(bootstrap.tenant.settings?.cr_number ?? '');
    setCity(bootstrap.tenant.settings?.national_address?.city ?? '');
    setStreet(bootstrap.tenant.settings?.national_address?.street ?? '');
    setShortAddress(bootstrap.tenant.settings?.national_address?.short_address ?? '');
    setPostalCode(bootstrap.tenant.settings?.national_address?.postal_code ?? '');
    setCurrency(bootstrap.tenant.currency);
    setTimezone(bootstrap.tenant.timezone);
    setHijriEnabled(Boolean(bootstrap.tenant.settings?.hijri_enabled ?? true));
    setAllowNegativeStock(Boolean(bootstrap.tenant.settings?.allow_negative_stock ?? false));
    setDefaultExpiryAlertDays(String(bootstrap.tenant.settings?.default_expiry_alert_days ?? 60));
    setPrimaryColor(bootstrap.tenant.branding?.primary_color ?? '#0F766E');
    setAccentColor(bootstrap.tenant.branding?.accent_color ?? '#0284C7');
    setLogoFileId(bootstrap.tenant.branding?.logo_file_id ?? null);
  }, [bootstrap]);

  const safePrimary = isValidHexColor(primaryColor) ? primaryColor : '#0F766E';
  const contrastEval = React.useMemo(() => evaluateBrandColor(safePrimary), [safePrimary]);

  const handlePrimaryChange = (hex: string): void => {
    setPrimaryColor(hex);
    if (isValidHexColor(hex)) {
      setBrandTheme({
        primary: hex,
        accent: isValidHexColor(accentColor) ? accentColor : '#0284C7',
      });
    }
  };

  const handleLogoUpload = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    setUploadingLogo(true);
    try {
      const res = await tenantApi.uploadFile(file, 'logo');
      setLogoFileId(res.file.id);
      await tenantApi.updateSettings({
        branding: {
          primary_color: safePrimary,
          accent_color: isValidHexColor(accentColor) ? accentColor : '#0284C7',
          logo_file_id: res.file.id,
        },
      });
      await refreshBootstrap();
      notify.success(isAr ? 'تم رفع وتحديث شعار الشركة بنجاح' : 'Company logo uploaded and updated');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل رفع الشعار' : 'Logo upload failed');
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) {
        logoInputRef.current.value = '';
      }
    }
  };

  const handleSave = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!canManage) {
      return;
    }
    if (vatNumber.trim() && !/^\d{15}$/.test(vatNumber.trim())) {
      notify.error(
        isAr
          ? 'الرقم الضريبي السعودي يجب أن يتكون من 15 رقماً بالضبط'
          : 'Saudi VAT number must be exactly 15 digits'
      );
      return;
    }

    setSaving(true);
    try {
      await tenantApi.updateSettings({
        name: name.trim(),
        currency,
        timezone,
        settings: {
          name_ar: nameAr.trim() || null,
          name_en: nameEn.trim() || null,
          vat_number: vatNumber.trim() || null,
          cr_number: crNumber.trim() || null,
          hijri_enabled: hijriEnabled,
          allow_negative_stock: allowNegativeStock,
          default_expiry_alert_days: Math.max(1, Math.min(365, Number(defaultExpiryAlertDays) || 60)),
          national_address: {
            city: city.trim(),
            street: street.trim(),
            short_address: shortAddress.trim(),
            postal_code: postalCode.trim(),
          },
        },
        branding: {
          primary_color: safePrimary,
          accent_color: isValidHexColor(accentColor) ? accentColor : '#0284C7',
          logo_file_id: logoFileId,
        },
      });
      await refreshBootstrap();
      notify.success(isAr ? 'تم حفظ إعدادات وهوية الشركة بنجاح' : 'Company settings & branding saved');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر الحفظ' : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-6">
      <PageHeader
        title={isAr ? 'هوية الشركة والإعدادات الضريبية' : 'Company Branding & Legal Profile'}
        subtitle={
          isAr
            ? 'تخصيص شعار وألوان منشأتك مع فحص تلقائي لوضوح التباين وإعداد البيانات الضريبية والقانونية'
            : 'Customize your company logo & contrast-checked theme alongside legal & tax details'
        }
        actions={
          canManage && (
            <Button type="submit" loading={saving}>
              <Save className="h-4 w-4" />
              <span>{isAr ? 'حفظ التغييرات' : 'Save Changes'}</span>
            </Button>
          )
        }
      />

      <Tabs defaultValue="branding">
        <TabsList>
          <TabsTrigger value="branding">
            <Palette className="me-1.5 h-4 w-4" />
            <span>{isAr ? 'الهوية والثيم' : 'Branding & Theme'}</span>
          </TabsTrigger>
          <TabsTrigger value="legal">
            <ShieldCheck className="me-1.5 h-4 w-4" />
            <span>{isAr ? 'البيانات القانونية والضريبية' : 'Legal & Tax Profile'}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="branding">
          <Grid cols={12} gap="md">
            <GridItem colSpan={12} lgColSpan={6}>
              <SectionCard
                title={isAr ? 'شعار الشركة' : 'Company Logo'}
                description={
                  isAr
                    ? 'يُخزن الشعار في مخزن شركتك المعزول ويُخدم عبر روابط مؤقتة موقّعة فقط'
                    : 'Stored in your isolated tenant private vault and served strictly via signed URLs'
                }
              >
                <div className="flex items-center gap-4">
                  {logoObjectUrl ? (
                    <img
                      src={logoObjectUrl}
                      alt="Company logo"
                      className="h-20 w-20 rounded-brand border border-edge-subtle object-cover"
                    />
                  ) : (
                    <div className="flex h-20 w-20 items-center justify-center rounded-brand bg-brand-primary text-2xl font-bold text-brand-primary-foreground">
                      {name.trim().charAt(0) || 'A'}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 text-start">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handleLogoUpload}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={uploadingLogo}
                      disabled={!canManage}
                      onClick={() => logoInputRef.current?.click()}
                    >
                      <Upload className="h-4 w-4" />
                      <span>{isAr ? 'رفع شعار جديد' : 'Upload New Logo'}</span>
                    </Button>
                    <p className="text-xs text-ink-muted">
                      {isAr ? 'الحد الأقصى 10 ميجابايت — يُظهر فوراً في القائمة والتقارير.' : 'Max 10MB — applied across portal & print templates.'}
                    </p>
                  </div>
                </div>
              </SectionCard>
            </GridItem>

            <GridItem colSpan={12} lgColSpan={6}>
              <SectionCard
                title={isAr ? 'ألوان الهوية وفحص وضوح التباين' : 'Brand Colors & Contrast Check'}
                description={
                  isAr
                    ? 'تتحدث كامل واجهة البوابة في الوضع النهاري والليلي تلقائياً بمجرد اختيار اللون'
                    : 'Updates portal colors across light and dark modes with automatic contrast verification'
                }
              >
                <div className="flex flex-col gap-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="brand-primary-color">{isAr ? 'اللون الأساسي' : 'Primary Color'}</Label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={safePrimary}
                          disabled={!canManage}
                          onChange={(e) => handlePrimaryChange(e.target.value)}
                          className="h-10 w-12 cursor-pointer rounded-brand border border-edge-subtle bg-transparent"
                          aria-label="Primary color picker"
                        />
                        <Input
                          id="brand-primary-color"
                          dir="ltr"
                          value={primaryColor}
                          disabled={!canManage}
                          onChange={(e) => handlePrimaryChange(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="brand-accent-color">{isAr ? 'اللون الثانوي' : 'Accent Color'}</Label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={isValidHexColor(accentColor) ? accentColor : '#0284C7'}
                          disabled={!canManage}
                          onChange={(e) => setAccentColor(e.target.value)}
                          className="h-10 w-12 cursor-pointer rounded-brand border border-edge-subtle bg-transparent"
                          aria-label="Accent color picker"
                        />
                        <Input
                          id="brand-accent-color"
                          dir="ltr"
                          value={accentColor}
                          disabled={!canManage}
                          onChange={(e) => setAccentColor(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Live WCAG Contrast Evaluation Card */}
                  <div className="rounded-brand border border-edge-subtle bg-surface-muted/50 p-3 text-start">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink-primary">
                        {isAr ? 'تقييم وضوح القراءة والتباين' : 'Readability & Contrast Score'}
                      </span>
                      <Badge variant={contrastEval.status === 'pass' ? 'success' : 'warning'} className="tabular-nums">
                        {contrastEval.status === 'pass' ? (
                          <CheckCircle2 className="me-1 h-3.5 w-3.5" />
                        ) : (
                          <AlertTriangle className="me-1 h-3.5 w-3.5" />
                        )}
                        {contrastEval.foregroundContrast.toFixed(2)}:1
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-ink-secondary">
                      {isAr
                        ? `تباين الوضع النهاري: ${contrastEval.lightSurfaceContrast.toFixed(2)}:1 | الوضع الليلي: ${contrastEval.darkSurfaceContrast.toFixed(2)}:1`
                        : `Light surface ratio: ${contrastEval.lightSurfaceContrast.toFixed(2)}:1 | Dark surface ratio: ${contrastEval.darkSurfaceContrast.toFixed(2)}:1`}
                    </p>
                    {contrastEval.warnings[0] && (
                      <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                        {isAr ? contrastEval.warnings[0].ar : contrastEval.warnings[0].en}
                      </p>
                    )}
                  </div>
                </div>
              </SectionCard>
            </GridItem>
          </Grid>
        </TabsContent>

        <TabsContent value="legal">
          <SectionCard
            title={isAr ? 'البيانات النظامية والضريبية' : 'Saudi / GCC Legal & Tax Identification'}
            description={
              isAr
                ? 'تُستخدم هذه البيانات في ترويسة الفواتير الضريبية وتوليد رمز الاستجابة الضريبي'
                : 'Used in bilingual tax invoices and certified e-invoicing verification codes'
            }
          >
            <Grid cols={12} gap="md">
              <GridItem colSpan={12} mdColSpan={4}>
                <Label htmlFor="company-display-name" required>
                  {isAr ? 'الاسم المعروض للشركة' : 'Display Name'}
                </Label>
                <Input
                  id="company-display-name"
                  className="mt-1.5"
                  value={name}
                  disabled={!canManage}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={4}>
                <Label htmlFor="company-name-ar">{isAr ? 'الاسم القانوني (عربي)' : 'Legal Name (Arabic)'}</Label>
                <Input
                  id="company-name-ar"
                  className="mt-1.5"
                  value={nameAr}
                  disabled={!canManage}
                  onChange={(e) => setNameAr(e.target.value)}
                />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={4}>
                <Label htmlFor="company-name-en">{isAr ? 'الاسم القانوني (إنجليزي)' : 'Legal Name (English)'}</Label>
                <Input
                  id="company-name-en"
                  dir="ltr"
                  className="mt-1.5"
                  value={nameEn}
                  disabled={!canManage}
                  onChange={(e) => setNameEn(e.target.value)}
                />
              </GridItem>

              <GridItem colSpan={12} mdColSpan={4}>
                <Label htmlFor="vat-number">{isAr ? 'الرقم الضريبي (15 خانة)' : 'VAT Number (15 Digits)'}</Label>
                <Input
                  id="vat-number"
                  dir="ltr"
                  className="mt-1.5 tabular-nums"
                  maxLength={15}
                  placeholder="310123456700003"
                  value={vatNumber}
                  disabled={!canManage}
                  onChange={(e) => setVatNumber(e.target.value)}
                />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={4}>
                <Label htmlFor="cr-number">{isAr ? 'رقم السجل التجاري' : 'Commercial Registration'}</Label>
                <Input
                  id="cr-number"
                  dir="ltr"
                  className="mt-1.5 tabular-nums"
                  value={crNumber}
                  disabled={!canManage}
                  onChange={(e) => setCrNumber(e.target.value)}
                />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={4}>
                <Label htmlFor="company-currency">{isAr ? 'العملة الافتراضية' : 'Default Currency'}</Label>
                <select
                  id="company-currency"
                  disabled={!canManage}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                >
                  {GCC_CURRENCIES.map((cur) => (
                    <option key={cur} value={cur}>
                      {cur}
                    </option>
                  ))}
                </select>
              </GridItem>

              <GridItem colSpan={12} mdColSpan={3}>
                <Label htmlFor="addr-city">{isAr ? 'المدينة' : 'City'}</Label>
                <Input id="addr-city" className="mt-1.5" value={city} disabled={!canManage} onChange={(e) => setCity(e.target.value)} />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={3}>
                <Label htmlFor="addr-street">{isAr ? 'الشارع' : 'Street'}</Label>
                <Input id="addr-street" className="mt-1.5" value={street} disabled={!canManage} onChange={(e) => setStreet(e.target.value)} />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={3}>
                <Label htmlFor="addr-short">{isAr ? 'العنوان الوطني المختصر' : 'Short National Address'}</Label>
                <Input
                  id="addr-short"
                  dir="ltr"
                  className="mt-1.5"
                  placeholder="RRRD2929"
                  value={shortAddress}
                  disabled={!canManage}
                  onChange={(e) => setShortAddress(e.target.value)}
                />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={3}>
                <Label htmlFor="addr-postal">{isAr ? 'الرمز البريدي' : 'Postal Code'}</Label>
                <Input
                  id="addr-postal"
                  dir="ltr"
                  className="mt-1.5 tabular-nums"
                  value={postalCode}
                  disabled={!canManage}
                  onChange={(e) => setPostalCode(e.target.value)}
                />
              </GridItem>

              <GridItem colSpan={12} mdColSpan={6}>
                <Label htmlFor="company-timezone">{isAr ? 'المنطقة الزمنية' : 'Timezone'}</Label>
                <Input
                  id="company-timezone"
                  dir="ltr"
                  className="mt-1.5"
                  value={timezone}
                  disabled={!canManage}
                  onChange={(e) => setTimezone(e.target.value)}
                />
              </GridItem>

              <GridItem colSpan={12} mdColSpan={6} className="flex items-end">
                <label className="flex items-center gap-2.5 rounded-brand border border-edge-subtle bg-surface-muted/40 px-3.5 py-2.5 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hijriEnabled}
                    disabled={!canManage}
                    onChange={(e) => setHijriEnabled(e.target.checked)}
                    className="h-4 w-4 accent-brand-primary"
                  />
                  <span>
                    {isAr
                      ? 'تفعيل عرض التاريخ الهجري بجانب الميلادي في الفواتير والتقارير'
                      : 'Enable Hijri calendar alongside Gregorian dates on invoices'}
                  </span>
                </label>
              </GridItem>
            </Grid>
          </SectionCard>

          <SectionCard
            className="mt-5"
            title={isAr ? 'سياسة المخزون وتنبيهات الصلاحية' : 'Inventory & Expiry Policies'}
            description={
              isAr
                ? 'تحكم في السماح بالبيع عند نفاد المخزون وعدد الأيام الاستباقية لتنبيهات انتهاء الصلاحية.'
                : 'Configure negative-stock selling policy and proactive expiry alert threshold.'
            }
          >
            <Grid cols={12} gap="md">
              <GridItem colSpan={12} mdColSpan={7}>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-edge-subtle bg-surface-muted/40 p-4 text-sm">
                  <input
                    type="checkbox"
                    checked={allowNegativeStock}
                    disabled={!canManage}
                    onChange={(e) => setAllowNegativeStock(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-brand-primary"
                  />
                  <div className="space-y-1 text-start">
                    <div className="flex items-center gap-2 font-semibold text-ink-primary">
                      <Boxes className="h-4 w-4 text-brand-primary" />
                      <span>
                        {isAr
                          ? 'السماح بالبيع عند نفاد المخزون (الرصيد السالب)'
                          : 'Allow selling when out of stock (Negative Stock)'}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      {isAr
                        ? 'مغلق افتراضياً لحماية دقة التكلفة والمخزون. عند التفعيل يُسمح بإصدار الفواتير حتى مع نفاد الكمية وتُصحّح التكلفة تلقائياً عند التوريد اللاحق.'
                        : 'Disabled by default for strict stock control. When enabled, sales may proceed below zero and average cost recovers cleanly on the next stock receipt.'}
                    </p>
                  </div>
                </label>
              </GridItem>

              <GridItem colSpan={12} mdColSpan={5}>
                <Label htmlFor="default-expiry-alert-days">
                  {isAr ? 'التنبيه قبل انتهاء الصلاحية بـ (يوم)' : 'Alert Before Expiry (Days)'}
                </Label>
                <Input
                  id="default-expiry-alert-days"
                  type="number"
                  min={1}
                  max={365}
                  disabled={!canManage}
                  value={defaultExpiryAlertDays}
                  onChange={(e) => setDefaultExpiryAlertDays(e.target.value)}
                  className="mt-1.5 tabular-nums"
                />
                <p className="mt-1.5 text-xs text-ink-muted">
                  {isAr
                    ? 'تُبرز التشغيلات القريبة من الانتهاء داخل رادار الصلاحية تلقائياً.'
                    : 'Batches expiring within this window are highlighted in the Expiry Radar.'}
                </p>
              </GridItem>
            </Grid>
          </SectionCard>
        </TabsContent>
      </Tabs>
    </form>
  );
}
