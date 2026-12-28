import * as React from 'react';
import {
  CheckCircle2,
  CreditCard,
  KeyRound,
  Mail,
  RefreshCw,
  Save,
  Send,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { formatHumanDateTime } from '@accounting/shared';
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Grid,
  GridItem,
  Input,
  notify,
  PageHeader,
  SectionCard,
  StyledSelect,
  SwitchCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import {
  superAdminApi,
  type EmailDeliveryLogRecord,
  type PaymentGatewayRecord,
  type PlatformMailConfigRecord,
} from '../lib/api';

function deliveryStatusLabel(status: EmailDeliveryLogRecord['status'], isAr: boolean): string {
  const map: Record<EmailDeliveryLogRecord['status'], [string, string]> = {
    queued: ['في الطابور', 'Queued'],
    sent: ['تم الإرسال', 'Sent'],
    failed: ['فشل الإرسال', 'Failed'],
  };
  return (map[status] ?? [status, status])[isAr ? 0 : 1];
}

export function IntegrationsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const locale = isAr ? 'ar' : 'en';

  const [loading, setLoading] = React.useState(true);
  const [gateways, setGateways] = React.useState<PaymentGatewayRecord[]>([]);
  const [mailConfig, setMailConfig] = React.useState<PlatformMailConfigRecord | null>(null);
  const [mailLogs, setMailLogs] = React.useState<EmailDeliveryLogRecord[]>([]);

  // Gateway Configure Dialog
  const [editingGateway, setEditingGateway] = React.useState<PaymentGatewayRecord | null>(null);
  const [savingGateway, setSavingGateway] = React.useState(false);
  const [gwForm, setGwForm] = React.useState({
    is_enabled: false,
    is_default: false,
    mode: 'sandbox' as 'sandbox' | 'live',
    publishable_key: '',
    secret_key: '',
    webhook_secret: '',
    bank_name_ar: '',
    bank_name_en: '',
    account_name_ar: '',
    iban: '',
    swift: '',
  });

  // Mail Config Form
  const [mailForm, setMailForm] = React.useState({
    driver: 'resend' as 'resend' | 'smtp' | 'log',
    is_active: true,
    from_name: 'منصة المحاسبة السحابية',
    from_email: 'no-reply@accounting.local',
    reply_to_email: 'support@accounting.local',
    domain_name: 'accounting.local',
    domain_verified: false,
    resend_api_key: '',
  });
  const [savingMail, setSavingMail] = React.useState(false);
  const [testEmailAddress, setTestEmailAddress] = React.useState('');
  const [sendingTest, setSendingTest] = React.useState(false);

  const loadAll = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const [gwRes, mailRes, logsRes] = await Promise.all([
        superAdminApi.listPaymentGateways(),
        superAdminApi.getMailConfig(),
        superAdminApi.listMailLogs(),
      ]);
      setGateways(gwRes.gateways);
      setMailConfig(mailRes.config);
      setMailLogs(logsRes.logs);
      setMailForm({
        driver: mailRes.config.driver,
        is_active: mailRes.config.is_active,
        from_name: mailRes.config.from_name,
        from_email: mailRes.config.from_email,
        reply_to_email: mailRes.config.reply_to_email ?? '',
        domain_name: mailRes.config.domain_name ?? '',
        domain_verified: mailRes.config.domain_verified,
        resend_api_key: '',
      });
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل إعدادات التكاملات' : 'Failed to load integrations');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openGatewayConfig = (gw: PaymentGatewayRecord): void => {
    setEditingGateway(gw);
    setGwForm({
      is_enabled: gw.is_enabled,
      is_default: gw.is_default,
      mode: gw.mode,
      publishable_key: gw.public_config?.publishable_key ?? gw.public_config?.profile_id ?? '',
      secret_key: '',
      webhook_secret: '',
      bank_name_ar: gw.public_config?.bank_name_ar ?? '',
      bank_name_en: gw.public_config?.bank_name_en ?? '',
      account_name_ar: gw.public_config?.account_name_ar ?? '',
      iban: gw.public_config?.iban ?? '',
      swift: gw.public_config?.swift ?? '',
    });
  };

  const handleSaveGateway = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!editingGateway) return;
    setSavingGateway(true);
    try {
      const publicConfig: Record<string, string> = { ...editingGateway.public_config };
      if (editingGateway.code === 'bank_transfer') {
        publicConfig.bank_name_ar = gwForm.bank_name_ar;
        publicConfig.bank_name_en = gwForm.bank_name_en;
        publicConfig.account_name_ar = gwForm.account_name_ar;
        publicConfig.iban = gwForm.iban;
        publicConfig.swift = gwForm.swift;
      } else if (editingGateway.code === 'paytabs') {
        publicConfig.profile_id = gwForm.publishable_key;
      } else if (editingGateway.code !== 'sandbox') {
        publicConfig.publishable_key = gwForm.publishable_key;
      }

      await superAdminApi.updatePaymentGateway(editingGateway.code, {
        is_enabled: gwForm.is_enabled,
        is_default: gwForm.is_default,
        mode: gwForm.mode,
        public_config: publicConfig,
        secret_key: gwForm.secret_key || undefined,
        webhook_secret: gwForm.webhook_secret || undefined,
      });

      notify.success(isAr ? 'تم حفظ إعدادات بوابة الدفع وتشفير المفاتيح بنجاح' : 'Payment gateway saved securely');
      setEditingGateway(null);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ إعدادات البوابة' : 'Failed to update gateway');
    } finally {
      setSavingGateway(false);
    }
  };

  const handleSaveMailConfig = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSavingMail(true);
    try {
      const res = await superAdminApi.updateMailConfig({
        driver: mailForm.driver,
        is_active: mailForm.is_active,
        from_name: mailForm.from_name,
        from_email: mailForm.from_email,
        reply_to_email: mailForm.reply_to_email || null,
        domain_name: mailForm.domain_name || null,
        domain_verified: mailForm.domain_verified,
        resend_api_key: mailForm.resend_api_key || undefined,
      });
      setMailConfig(res.config);
      setMailForm((prev) => ({ ...prev, resend_api_key: '' }));
      notify.success(isAr ? 'تم حفظ إعدادات خدمة البريد الإلكتروني بنجاح' : 'Mail integration saved');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ إعدادات البريد' : 'Failed to save mail config');
    } finally {
      setSavingMail(false);
    }
  };

  const handleSendTestEmail = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!testEmailAddress.trim()) return;
    setSendingTest(true);
    try {
      const res = await superAdminApi.sendTestEmail(testEmailAddress.trim());
      setMailConfig(res.config);
      setMailLogs((prev) => [res.log, ...prev]);
      notify.success(isAr ? `تم إرسال رسالة الاختبار إلى ${testEmailAddress}` : `Test email sent to ${testEmailAddress}`);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل إرسال البريد التجريبي' : 'Test email failed');
    } finally {
      setSendingTest(false);
    }
  };

  const logColumns: DataTableColumn<EmailDeliveryLogRecord>[] = [
    { key: 'recipient_email', header: isAr ? 'البريد المستلم' : 'Recipient' },
    { key: 'subject', header: isAr ? 'الموضوع' : 'Subject' },
    {
      key: 'provider',
      header: isAr ? 'مزود الإرسال' : 'Provider',
      cell: (row) => (
        <Badge variant="outline">
          {row.provider === 'resend'
            ? isAr ? 'خدمة البريد السحابية' : 'Resend'
            : row.provider === 'smtp'
              ? isAr ? 'خادم بريد مخصص' : 'Custom SMTP'
              : row.provider === 'log'
                ? isAr ? 'سجل محلي' : 'Local Log'
                : row.provider}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => (
        <Badge
          dot
          variant={row.status === 'sent' ? 'success' : row.status === 'queued' ? 'info' : 'danger'}
        >
          {deliveryStatusLabel(row.status, isAr)}
        </Badge>
      ),
    },
    {
      key: 'created_at',
      header: isAr ? 'التوقيت' : 'Timestamp',
      cell: (row) => (
        <span className="text-xs text-ink-secondary">{formatHumanDateTime(row.created_at, locale)}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'بوابات الدفع وخدمة البريد الإلكتروني' : 'Payment Gateways & Email Service'}
        subtitle={
          isAr
            ? 'إدارة وتشفير بوابات الدفع للاشتراك المباشر، وضبط إعدادات الإرسال البريدي ومراقبة سجل الرسائل الصادرة.'
            : 'Configure encrypted payment gateways for self-serve checkout and manage Resend email delivery.'
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadAll()} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            {isAr ? 'تحديث' : 'Refresh'}
          </Button>
        }
      />

      <Tabs defaultValue="gateways">
        <TabsList>
          <TabsTrigger value="gateways">
            <CreditCard className="me-1.5 h-4 w-4" />
            {isAr ? 'بوابات الدفع الإلكتروني' : 'Payment Gateways'}
          </TabsTrigger>
          <TabsTrigger value="mail">
            <Mail className="me-1.5 h-4 w-4" />
            {isAr ? 'خدمة البريد الإلكتروني' : 'Email Service'}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="gateways" className="mt-4">
          <Grid cols={12} gap="lg">
            {gateways.map((gw) => (
              <GridItem key={gw.code} colSpan={12} mdColSpan={6} lgColSpan={4}>
                <div className="flex h-full flex-col justify-between rounded-2xl border border-border-default bg-surface-card p-5 shadow-xs ring-1 ring-slate-900/5 transition-all hover:shadow-md">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-ink-primary">
                          {isAr ? gw.name_ar : gw.name_en}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                          {isAr ? gw.description_ar : gw.description_en}
                        </p>
                      </div>
                      <Badge dot variant={gw.is_enabled ? 'success' : 'outline'}>
                        {gw.is_enabled ? (isAr ? 'مفعّلة' : 'Enabled') : isAr ? 'معطّلة' : 'Disabled'}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {gw.is_default && (
                        <Badge variant="brand">{isAr ? 'البوابة الافتراضية' : 'Default'}</Badge>
                      )}
                      <Badge variant="info">
                        {gw.mode === 'live' ? (isAr ? 'وضع فعلي' : 'Live') : isAr ? 'وضع تجريبي' : 'Sandbox'}
                      </Badge>
                      {gw.has_secret_key && (
                        <Badge variant="success">
                          <ShieldCheck className="me-1 h-3 w-3" />
                          {isAr ? 'مفاتيح مشفّرة' : 'Keys Encrypted'}
                        </Badge>
                      )}
                    </div>

                    {gw.code === 'bank_transfer' && gw.public_config?.iban && (
                      <div className="rounded-xl bg-surface-muted/60 px-3 py-2 text-xs">
                        <div className="text-[11px] text-ink-muted">{isAr ? 'رقم الحساب الدولي' : 'IBAN'}</div>
                        <div className="font-mono font-semibold text-ink-primary">{gw.public_config.iban}</div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex justify-end border-t border-border-subtle pt-3">
                    <Button variant="outline" size="sm" onClick={() => openGatewayConfig(gw)}>
                      <Settings className="h-3.5 w-3.5" />
                      {isAr ? 'إعداد البوابة' : 'Configure'}
                    </Button>
                  </div>
                </div>
              </GridItem>
            ))}
          </Grid>
        </TabsContent>

        <TabsContent value="mail" className="mt-4 space-y-6">
          <Grid cols={12} gap="lg">
            <GridItem colSpan={12} lgColSpan={7}>
              <SectionCard
                title={isAr ? 'إعدادات خدمة البريد الإلكتروني' : 'Email Delivery Configuration'}
                description={
                  isAr
                    ? 'تُحفظ مفاتيح الربط مشفّرة بالكامل ولا تُعرض كنص صريح أبداً.'
                    : 'All API keys are encrypted at rest and never exposed in plaintext.'
                }
              >
                <form onSubmit={(e) => void handleSaveMailConfig(e)} className="space-y-5">
                  <Grid cols={12} gap="md">
                    <GridItem colSpan={12} smColSpan={6}>
                      <FormField htmlFor="mail-driver" label={isAr ? 'مزود الإرسال' : 'Delivery Provider'}>
                        <StyledSelect
                          id="mail-driver"
                          value={mailForm.driver}
                          onChange={(e) =>
                            setMailForm((f) => ({ ...f, driver: e.target.value as 'resend' | 'smtp' | 'log' }))
                          }
                        >
                          <option value="resend">{isAr ? 'خدمة البريد السحابية المعتمدة' : 'Resend'}</option>
                          <option value="smtp">{isAr ? 'خادم بريد مخصص' : 'Custom SMTP'}</option>
                          <option value="log">{isAr ? 'سجل محلي للتجربة' : 'Local Log'}</option>
                        </StyledSelect>
                      </FormField>
                    </GridItem>

                    <GridItem colSpan={12} smColSpan={6}>
                      <FormField htmlFor="mail-domain" label={isAr ? 'نطاق الإرسال المعتمد' : 'Sending Domain'}>
                        <Input
                          id="mail-domain"
                          dir="ltr"
                          value={mailForm.domain_name}
                          onChange={(e) => setMailForm((f) => ({ ...f, domain_name: e.target.value }))}
                          placeholder="mail.yourdomain.com"
                        />
                      </FormField>
                    </GridItem>

                    <GridItem colSpan={12} smColSpan={6}>
                      <FormField htmlFor="mail-from-name" required label={isAr ? 'اسم المرسل' : 'Sender Name'}>
                        <Input
                          id="mail-from-name"
                          required
                          value={mailForm.from_name}
                          onChange={(e) => setMailForm((f) => ({ ...f, from_name: e.target.value }))}
                        />
                      </FormField>
                    </GridItem>

                    <GridItem colSpan={12} smColSpan={6}>
                      <FormField htmlFor="mail-from-email" required label={isAr ? 'بريد المرسل' : 'Sender Email'}>
                        <Input
                          id="mail-from-email"
                          type="email"
                          required
                          dir="ltr"
                          value={mailForm.from_email}
                          onChange={(e) => setMailForm((f) => ({ ...f, from_email: e.target.value }))}
                        />
                      </FormField>
                    </GridItem>

                    <GridItem colSpan={12}>
                      <FormField
                        htmlFor="mail-api-key"
                        label={isAr ? 'المفتاح السري لخدمة البريد الإلكتروني' : 'Email Service Secret API Key'}
                        badge={
                          mailConfig?.has_api_key ? (
                            <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                              {mailConfig.api_key_preview}
                            </span>
                          ) : undefined
                        }
                      >
                        <Input
                          id="mail-api-key"
                          type="password"
                          dir="ltr"
                          value={mailForm.resend_api_key}
                          onChange={(e) => setMailForm((f) => ({ ...f, resend_api_key: e.target.value }))}
                          placeholder={
                            mailConfig?.has_api_key
                              ? isAr ? 'اتركه فارغاً للإبقاء على المفتاح المحفوظ' : 'Leave blank to keep stored key'
                              : 're_xxxxxxxxxxxxxxxxxxxx'
                          }
                          className="font-mono"
                        />
                      </FormField>
                    </GridItem>

                    <GridItem colSpan={12} smColSpan={6}>
                      <SwitchCard
                        title={isAr ? 'تفعيل الإرسال التلقائي' : 'Automated Delivery'}
                        description={isAr ? 'اعتماد هذه الإعدادات لإرسال الفواتير والتنبيهات' : 'Use these settings for automated outgoing mail'}
                        checked={mailForm.is_active}
                        onCheckedChange={(checked) => setMailForm((f) => ({ ...f, is_active: checked }))}
                      />
                    </GridItem>

                    <GridItem colSpan={12} smColSpan={6}>
                      <SwitchCard
                        title={isAr ? 'التحقق من نطاق الإرسال' : 'Verified Sending Domain'}
                        description={isAr ? 'تم تأكيد ملكية وسجلات النطاق البريدي' : 'Domain ownership records have been verified'}
                        checked={mailForm.domain_verified}
                        onCheckedChange={(checked) => setMailForm((f) => ({ ...f, domain_verified: checked }))}
                      />
                    </GridItem>
                  </Grid>

                  <div className="flex justify-end">
                    <Button type="submit" variant="primary" loading={savingMail}>
                      <Save className="h-4 w-4" />
                      {isAr ? 'حفظ إعدادات البريد' : 'Save Mail Settings'}
                    </Button>
                  </div>
                </form>
              </SectionCard>
            </GridItem>

            <GridItem colSpan={12} lgColSpan={5}>
              <SectionCard
                title={isAr ? 'إرسال بريد تجريبي فوري' : 'Send Instant Test Email'}
                description={
                  isAr
                    ? 'تحقق من جاهزية الاتصال واستلام الرسائل قبل تفعيل الفواتير الآلية.'
                    : 'Verify email connectivity and delivery immediately.'
                }
              >
                <form onSubmit={(e) => void handleSendTestEmail(e)} className="space-y-4">
                  <FormField htmlFor="test-email-to" required label={isAr ? 'البريد المستلم للاختبار' : 'Recipient Test Email'}>
                    <Input
                      id="test-email-to"
                      type="email"
                      required
                      dir="ltr"
                      value={testEmailAddress}
                      onChange={(e) => setTestEmailAddress(e.target.value)}
                      placeholder="owner@yourdomain.com"
                    />
                  </FormField>
                  <Button type="submit" variant="primary" className="w-full" loading={sendingTest}>
                    <Send className="h-4 w-4" />
                    {isAr ? 'إرسال رسالة اختبار الآن' : 'Send Test Email Now'}
                  </Button>
                </form>

                {mailConfig?.last_tested_at && (
                  <div className="mt-4 rounded-xl border border-border-default bg-surface-muted/50 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-ink-primary">
                        {isAr ? 'نتيجة آخر اختبار' : 'Last Test Result'}
                      </span>
                      <Badge variant={mailConfig.last_test_status === 'success' ? 'success' : 'danger'}>
                        {mailConfig.last_test_status === 'success'
                          ? isAr ? 'ناجح' : 'Success'
                          : isAr ? 'فشل' : 'Failed'}
                      </Badge>
                    </div>
                    <p className="mt-1 text-ink-secondary">{mailConfig.last_test_message}</p>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      {formatHumanDateTime(mailConfig.last_tested_at, locale)}
                    </p>
                  </div>
                )}
              </SectionCard>
            </GridItem>
          </Grid>

          <SectionCard
            title={isAr ? 'سجل الرسائل الصادرة' : 'Outgoing Email Delivery Log'}
            description={
              isAr
                ? 'سجل كامل لجميع فواتير الشركات ورسائل التفعيل والردود والاختبارات.'
                : 'Audit trail of all emailed invoices, activation links, lead replies, and test messages.'
            }
          >
            <DataTable
              columns={logColumns}
              data={mailLogs}
              getRowKey={(r) => r.id}
              loading={loading}
              emptyTitle={isAr ? 'لا توجد رسائل مسجلة بعد' : 'No delivery logs yet'}
            />
          </SectionCard>
        </TabsContent>
      </Tabs>

      {/* Configure Payment Gateway Dialog */}
      <Dialog open={editingGateway !== null} onOpenChange={(open) => !open && setEditingGateway(null)}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>
              {editingGateway ? (isAr ? editingGateway.name_ar : editingGateway.name_en) : ''}
            </DialogTitle>
            <DialogDescription>
              {isAr
                ? 'تُشفّر المفاتيح السرية تلقائياً ولا تظهر في الواجهة العامة.'
                : 'Secret credentials are encrypted at rest and never exposed publicly.'}
            </DialogDescription>
          </DialogHeader>

          {editingGateway && (
            <form
              id="sa-gw-form"
              onSubmit={(e) => void handleSaveGateway(e)}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <DialogBody>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <SwitchCard
                    title={isAr ? 'تفعيل البوابة' : 'Enable Gateway'}
                    description={isAr ? 'إظهار البوابة في صفحة الاشتراك' : 'Show on public checkout'}
                    checked={gwForm.is_enabled}
                    onCheckedChange={(checked) => setGwForm((f) => ({ ...f, is_enabled: checked }))}
                  />
                  <SwitchCard
                    title={isAr ? 'البوابة الافتراضية' : 'Default Option'}
                    description={isAr ? 'تحديدها تلقائياً للمشتركين الجدد' : 'Pre-select for new subscribers'}
                    checked={gwForm.is_default}
                    onCheckedChange={(checked) => setGwForm((f) => ({ ...f, is_default: checked }))}
                  />
                </div>

                <FormField htmlFor="gw-mode" label={isAr ? 'وضع التشغيل' : 'Operating Mode'}>
                  <StyledSelect
                    id="gw-mode"
                    value={gwForm.mode}
                    onChange={(e) => setGwForm((f) => ({ ...f, mode: e.target.value as 'sandbox' | 'live' }))}
                  >
                    <option value="sandbox">{isAr ? 'تجريبي للاختبار' : 'Sandbox (Test)'}</option>
                    <option value="live">{isAr ? 'فعلي للإنتاج' : 'Live (Production)'}</option>
                  </StyledSelect>
                </FormField>

                {editingGateway.code === 'bank_transfer' ? (
                  <Grid cols={12} gap="md">
                    <GridItem colSpan={12} smColSpan={6}>
                      <FormField htmlFor="gw-bank-ar" label={isAr ? 'اسم البنك (عربي)' : 'Bank Name (AR)'}>
                        <Input
                          id="gw-bank-ar"
                          value={gwForm.bank_name_ar}
                          onChange={(e) => setGwForm((f) => ({ ...f, bank_name_ar: e.target.value }))}
                        />
                      </FormField>
                    </GridItem>
                    <GridItem colSpan={12} smColSpan={6}>
                      <FormField htmlFor="gw-bank-en" label={isAr ? 'اسم البنك (إنجليزي)' : 'Bank Name (EN)'}>
                        <Input
                          id="gw-bank-en"
                          dir="ltr"
                          value={gwForm.bank_name_en}
                          onChange={(e) => setGwForm((f) => ({ ...f, bank_name_en: e.target.value }))}
                        />
                      </FormField>
                    </GridItem>
                    <GridItem colSpan={12}>
                      <FormField htmlFor="gw-acc-name" label={isAr ? 'اسم الحساب البنكي المستفيد' : 'Beneficiary Account Name'}>
                        <Input
                          id="gw-acc-name"
                          value={gwForm.account_name_ar}
                          onChange={(e) => setGwForm((f) => ({ ...f, account_name_ar: e.target.value }))}
                        />
                      </FormField>
                    </GridItem>
                    <GridItem colSpan={12} smColSpan={8}>
                      <FormField htmlFor="gw-iban" label={isAr ? 'رقم الحساب الدولي (الآيبان)' : 'IBAN'}>
                        <Input
                          id="gw-iban"
                          dir="ltr"
                          value={gwForm.iban}
                          onChange={(e) => setGwForm((f) => ({ ...f, iban: e.target.value }))}
                          className="font-mono"
                        />
                      </FormField>
                    </GridItem>
                    <GridItem colSpan={12} smColSpan={4}>
                      <FormField htmlFor="gw-swift" label={isAr ? 'رمز السويفت' : 'SWIFT'}>
                        <Input
                          id="gw-swift"
                          dir="ltr"
                          value={gwForm.swift}
                          onChange={(e) => setGwForm((f) => ({ ...f, swift: e.target.value }))}
                          className="font-mono"
                        />
                      </FormField>
                    </GridItem>
                  </Grid>
                ) : editingGateway.code !== 'sandbox' ? (
                  <div className="space-y-4">
                    <FormField
                      htmlFor="gw-pub-key"
                      label={
                        editingGateway.code === 'paytabs'
                          ? isAr ? 'رقم الملف التعريفي للمتجر' : 'Profile ID'
                          : isAr ? 'المفتاح العام للبوابة' : 'Publishable Key'
                      }
                    >
                      <Input
                        id="gw-pub-key"
                        dir="ltr"
                        value={gwForm.publishable_key}
                        onChange={(e) => setGwForm((f) => ({ ...f, publishable_key: e.target.value }))}
                        className="font-mono"
                      />
                    </FormField>

                    <FormField
                      htmlFor="gw-secret-key"
                      icon={<KeyRound className="h-3.5 w-3.5" />}
                      label={isAr ? 'المفتاح السري (مشفّر)' : 'Secret Key (Encrypted)'}
                      badge={
                        editingGateway.has_secret_key ? (
                          <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                            {editingGateway.secret_key_preview}
                          </span>
                        ) : undefined
                      }
                    >
                      <Input
                        id="gw-secret-key"
                        type="password"
                        dir="ltr"
                        value={gwForm.secret_key}
                        onChange={(e) => setGwForm((f) => ({ ...f, secret_key: e.target.value }))}
                        placeholder={
                          editingGateway.has_secret_key
                            ? isAr ? 'اتركه فارغاً للإبقاء على المفتاح المحفوظ' : 'Leave blank to keep stored key'
                            : 'sk_...'
                        }
                        className="font-mono"
                      />
                    </FormField>

                    <FormField
                      htmlFor="gw-webhook-secret"
                      label={isAr ? 'مفتاح التحقق من الإشعارات الفورية' : 'Webhook Signing Secret'}
                      badge={
                        editingGateway.has_webhook_secret ? (
                          <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                            {editingGateway.webhook_secret_preview}
                          </span>
                        ) : undefined
                      }
                    >
                      <Input
                        id="gw-webhook-secret"
                        type="password"
                        dir="ltr"
                        value={gwForm.webhook_secret}
                        onChange={(e) => setGwForm((f) => ({ ...f, webhook_secret: e.target.value }))}
                        placeholder={isAr ? 'اختياري لتأمين استقبال إشعارات الدفع' : 'Optional webhook verification secret'}
                        className="font-mono"
                      />
                    </FormField>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {isAr
                      ? 'بوابة الدفع التجريبي جاهزة فوراً بدون مفاتيح خارجية لاختبار دورة الاشتراك الكاملة.'
                      : 'Test Checkout works immediately without external keys to verify the full onboarding cycle.'}
                  </div>
                )}
              </DialogBody>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditingGateway(null)}>
                  {isAr ? 'إلغاء' : 'Cancel'}
                </Button>
                <Button type="submit" variant="primary" loading={savingGateway}>
                  <Save className="h-4 w-4" />
                  {isAr ? 'حفظ إعدادات البوابة' : 'Save Gateway'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
