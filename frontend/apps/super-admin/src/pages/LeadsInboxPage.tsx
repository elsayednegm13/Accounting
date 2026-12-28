import * as React from 'react';
import {
  ArrowRightLeft,
  Inbox,
  RefreshCw,
  Save,
  Send,
  Settings2,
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
  Label,
  notify,
  PageHeader,
  SectionCard,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  StyledSelect,
  SwitchCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import {
  superAdminApi,
  validateTenantSlug,
  type ContactFormConfigRecord,
  type ContactLeadRecord,
  type ContactLeadStatus,
  type ContactLeadType,
  type PaginationMeta,
  type PlanRecord,
} from '../lib/api';

function leadTypeLabel(type: ContactLeadType, isAr: boolean): string {
  const map: Record<ContactLeadType, [string, string]> = {
    quote_request: ['طلب عرض سعر', 'Quote Request'],
    sales: ['مبيعات', 'Sales'],
    demo_request: ['طلب عرض توضيحي', 'Demo Request'],
    support: ['استفسار فني', 'Support Inquiry'],
    general: ['تواصل عام', 'General'],
  };
  return (map[type] ?? [type, type])[isAr ? 0 : 1];
}

function leadStatusLabel(status: ContactLeadStatus, isAr: boolean): string {
  const map: Record<ContactLeadStatus, [string, string]> = {
    new: ['جديد', 'New'],
    contacted: ['تم التواصل', 'Contacted'],
    quoted: ['تم إرسال العرض', 'Quoted'],
    converted: ['تم التحويل لاشتراك', 'Converted'],
    archived: ['مؤرشف', 'Archived'],
  };
  return (map[status] ?? [status, status])[isAr ? 0 : 1];
}

export function LeadsInboxPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const locale = isAr ? 'ar' : 'en';

  const [loading, setLoading] = React.useState(true);
  const [leads, setLeads] = React.useState<ContactLeadRecord[]>([]);
  const [meta, setMeta] = React.useState<PaginationMeta | null>(null);
  const [page, setPage] = React.useState(1);
  const [perPage, setPerPage] = React.useState(15);
  const [plans, setPlans] = React.useState<PlanRecord[]>([]);
  const [typeFilter, setTypeFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');

  // Form Settings State
  const [formConfig, setFormConfig] = React.useState<ContactFormConfigRecord>({
    show_company_field: true,
    show_phone_field: true,
    show_branches_field: true,
    show_employees_field: true,
    show_plan_selector: true,
    notification_email: 'sales@accounting.local',
    auto_reply_ar: '',
    auto_reply_en: '',
  });
  const [savingConfig, setSavingConfig] = React.useState(false);

  // Selected Lead Sheet + Reply
  const [selectedLead, setSelectedLead] = React.useState<ContactLeadRecord | null>(null);
  const [replySubject, setReplySubject] = React.useState('');
  const [replyBody, setReplyBody] = React.useState('');
  const [sendingReply, setSendingReply] = React.useState(false);

  // Convert to Company & Invoice Dialog
  const [convertOpen, setConvertOpen] = React.useState(false);
  const [converting, setConverting] = React.useState(false);
  const [convertForm, setConvertForm] = React.useState({
    company_name: '',
    slug: '',
    plan_id: '',
    billing_cycle: 'yearly' as 'monthly' | 'yearly',
    custom_price: '',
    admin_password: 'Password123!',
    send_email: true,
  });

  const loadAll = React.useCallback(async (bypassCache = false): Promise<void> => {
    setLoading(true);
    try {
      const [leadsRes, cfgRes, plansRes] = await Promise.all([
        superAdminApi.listLeads({
          inquiry_type: typeFilter || undefined,
          status: statusFilter || undefined,
          page,
          per_page: perPage,
          bypassCache,
        }),
        superAdminApi.getContactFormConfig(),
        superAdminApi.listPlans(),
      ]);
      setLeads(leadsRes.leads);
      setMeta(leadsRes.meta ?? null);
      setFormConfig(cfgRes.config);
      setPlans(plansRes.plans);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل رسائل التواصل' : 'Failed to load leads');
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, page, perPage]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openLeadDetail = (lead: ContactLeadRecord): void => {
    setSelectedLead(lead);
    setReplySubject(isAr ? `رد على: ${lead.subject}` : `Re: ${lead.subject}`);
    setReplyBody('');
  };

  const handleSendReply = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!selectedLead) return;
    setSendingReply(true);
    try {
      const res = await superAdminApi.replyLead(selectedLead.id, {
        subject: replySubject,
        body: replyBody,
        status: selectedLead.inquiry_type === 'quote_request' ? 'quoted' : 'contacted',
      });
      setSelectedLead(res.lead);
      setReplyBody('');
      notify.success(isAr ? 'تم إرسال الرد بالبريد الإلكتروني للعميل' : 'Reply emailed to lead');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل إرسال الرد' : 'Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const openConvertDialog = (lead: ContactLeadRecord): void => {
    const defaultPlan = plans.find((p) => p.id === lead.interested_plan_id) ?? plans[0];
    setConvertForm({
      company_name: lead.company_name || lead.name,
      slug: '',
      plan_id: defaultPlan?.id ?? '',
      billing_cycle: 'yearly',
      custom_price: defaultPlan?.price_yearly ?? '',
      admin_password: 'Password123!',
      send_email: true,
    });
    setConvertOpen(true);
  };

  const slugCheck = React.useMemo(() => validateTenantSlug(convertForm.slug), [convertForm.slug]);

  const handleConvert = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!selectedLead) return;
    if (!slugCheck.valid) {
      notify.error(isAr ? 'يرجى إدخال نطاق فرعي صالح غير محجوز' : 'Please enter a valid available subdomain');
      return;
    }
    setConverting(true);
    try {
      const res = await superAdminApi.convertLeadToInvoice(selectedLead.id, {
        company_name: convertForm.company_name,
        slug: slugCheck.normalized,
        plan_id: convertForm.plan_id,
        billing_cycle: convertForm.billing_cycle,
        custom_price: convertForm.custom_price || undefined,
        admin_password: convertForm.admin_password,
        send_email: convertForm.send_email,
      });
      setSelectedLead(res.lead);
      setConvertOpen(false);
      notify.success(
        isAr
          ? `تم تأسيس شركة ${res.tenant.name} وإصدار الفاتورة ${res.invoice.invoice_number}`
          : `Provisioned ${res.tenant.name} and issued ${res.invoice.invoice_number}`
      );
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل التحويل إلى شركة وفاتورة' : 'Conversion failed');
    } finally {
      setConverting(false);
    }
  };

  const handleSaveFormConfig = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await superAdminApi.updateContactFormConfig(formConfig);
      setFormConfig(res.config);
      notify.success(isAr ? 'تم حفظ إعدادات نموذج التواصل بنجاح' : 'Contact form configuration saved');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ الإعدادات' : 'Failed to save config');
    } finally {
      setSavingConfig(false);
    }
  };

  const columns: DataTableColumn<ContactLeadRecord>[] = [
    {
      key: 'lead_number',
      header: isAr ? 'رقم الطلب' : 'Reference',
      cell: (row) => (
        <button
          type="button"
          onClick={() => openLeadDetail(row)}
          className="font-semibold text-brand-primary hover:underline tabular-nums"
        >
          {row.lead_number}
        </button>
      ),
    },
    {
      key: 'inquiry_type',
      header: isAr ? 'النوع' : 'Type',
      cell: (row) => (
        <Badge variant={row.inquiry_type === 'quote_request' ? 'brand' : 'info'}>
          {leadTypeLabel(row.inquiry_type, isAr)}
        </Badge>
      ),
    },
    {
      key: 'name',
      header: isAr ? 'المرسل والشركة' : 'Sender & Company',
      cell: (row) => (
        <div className="text-start">
          <div className="font-semibold text-ink-primary">{row.name}</div>
          <div className="text-xs text-ink-muted">
            {row.company_name ? `${row.company_name} • ` : ''}
            {row.email}
          </div>
        </div>
      ),
    },
    { key: 'subject', header: isAr ? 'الموضوع' : 'Subject' },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => (
        <Badge
          dot
          variant={
            row.status === 'converted'
              ? 'success'
              : row.status === 'new'
                ? 'warning'
                : row.status === 'quoted'
                  ? 'brand'
                  : 'outline'
          }
        >
          {leadStatusLabel(row.status, isAr)}
        </Badge>
      ),
    },
    {
      key: 'created_at',
      header: isAr ? 'تاريخ الوصول' : 'Received',
      cell: (row) => (
        <span className="text-xs text-ink-secondary">{formatHumanDateTime(row.created_at, locale)}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'رسائل التواصل وطلبات عروض الأسعار' : 'Inquiries & Quote Requests'}
        subtitle={
          isAr
            ? 'إدارة جميع رسائل الزوار وطلبات التسعير، الرد المباشر بالبريد، وتحويلها إلى شركات وفواتير بضغطة واحدة.'
            : 'Manage website inquiries and quote requests, reply via email, and convert directly to companies and invoices.'
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadAll(true)} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            {isAr ? 'تحديث' : 'Refresh'}
          </Button>
        }
      />

      <Tabs defaultValue="inbox">
        <TabsList>
          <TabsTrigger value="inbox">
            <Inbox className="me-1.5 h-4 w-4" />
            {isAr ? 'صندوق الرسائل وعروض الأسعار' : 'Leads & Quotes Inbox'}
          </TabsTrigger>
          <TabsTrigger value="form_config">
            <Settings2 className="me-1.5 h-4 w-4" />
            {isAr ? 'إعدادات نموذج التواصل بالموقع' : 'Website Contact Form Settings'}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="inbox" className="mt-4">
          <SectionCard
            title={isAr ? 'الطلبات الواردة من الموقع التعريفي' : 'Incoming Website Inquiries'}
            headerAction={
              <div className="flex flex-wrap items-center gap-2">
                <StyledSelect
                  size="sm"
                  wrapperClassName="w-40"
                  aria-label={isAr ? 'تصفية حسب النوع' : 'Filter by type'}
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">{isAr ? 'جميع الأنواع' : 'All Types'}</option>
                  <option value="quote_request">{isAr ? 'طلب عرض سعر' : 'Quote Request'}</option>
                  <option value="sales">{isAr ? 'مبيعات' : 'Sales'}</option>
                  <option value="demo_request">{isAr ? 'طلب عرض توضيحي' : 'Demo Request'}</option>
                  <option value="general">{isAr ? 'تواصل عام' : 'General'}</option>
                </StyledSelect>
                <StyledSelect
                  size="sm"
                  wrapperClassName="w-40"
                  aria-label={isAr ? 'تصفية حسب الحالة' : 'Filter by status'}
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">{isAr ? 'جميع الحالات' : 'All Statuses'}</option>
                  <option value="new">{isAr ? 'جديد' : 'New'}</option>
                  <option value="contacted">{isAr ? 'تم التواصل' : 'Contacted'}</option>
                  <option value="quoted">{isAr ? 'تم إرسال العرض' : 'Quoted'}</option>
                  <option value="converted">{isAr ? 'تم التحويل' : 'Converted'}</option>
                  <option value="archived">{isAr ? 'مؤرشف' : 'Archived'}</option>
                </StyledSelect>
              </div>
            }
          >
            <DataTable
              columns={columns}
              data={leads}
              getRowKey={(r) => r.id}
              loading={loading}
              emptyTitle={isAr ? 'لا توجد رسائل أو طلبات عروض أسعار حالياً' : 'No inquiries yet'}
              serverPagination={
                meta
                  ? {
                      page: meta.current_page,
                      perPage: meta.per_page,
                      total: meta.total,
                      lastPage: meta.last_page,
                      from: meta.from,
                      to: meta.to,
                      onPageChange: (next) => setPage(next),
                      onPerPageChange: (nextSize) => {
                        setPerPage(nextSize);
                        setPage(1);
                      },
                    }
                  : undefined
              }
            />
          </SectionCard>
        </TabsContent>

        <TabsContent value="form_config" className="mt-4">
          <SectionCard
            title={isAr ? 'تخصيص نموذج التواصل وطلب عرض السعر بالموقع' : 'Website Contact Form Configuration'}
            description={
              isAr
                ? 'تحكم في الحقول الظاهرة للزوار ونص الرد التلقائي وبريد استلام الإشعارات.'
                : 'Configure visible form fields, automated bilingual reply text, and alert email address.'
            }
          >
            <form onSubmit={(e) => void handleSaveFormConfig(e)} className="space-y-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  { key: 'show_company_field', ar: 'إظهار حقل اسم الشركة', en: 'Show Company Field' },
                  { key: 'show_phone_field', ar: 'إظهار حقل رقم الجوال', en: 'Show Phone Field' },
                  { key: 'show_branches_field', ar: 'إظهار حقل عدد الفروع', en: 'Show Branches Count' },
                  { key: 'show_employees_field', ar: 'إظهار حقل عدد الموظفين', en: 'Show Employees Count' },
                  { key: 'show_plan_selector', ar: 'إظهار اختيار الباقة المرغوبة', en: 'Show Plan Selector' },
                ].map((field) => (
                  <SwitchCard
                    key={field.key}
                    title={isAr ? field.ar : field.en}
                    checked={Boolean(formConfig[field.key as keyof ContactFormConfigRecord])}
                    onCheckedChange={(checked) =>
                      setFormConfig((prev) => ({ ...prev, [field.key]: checked }))
                    }
                  />
                ))}
              </div>

              <Grid cols={12} gap="md">
                <GridItem colSpan={12} mdColSpan={6}>
                  <Label htmlFor="cfg-notif-email">
                    {isAr ? 'بريد استلام تنبيهات المبيعات' : 'Sales Notification Email'}
                  </Label>
                  <Input
                    id="cfg-notif-email"
                    type="email"
                    required
                    value={formConfig.notification_email}
                    onChange={(e) =>
                      setFormConfig((prev) => ({ ...prev, notification_email: e.target.value }))
                    }
                    className="mt-1"
                  />
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6} />
                <GridItem colSpan={12} mdColSpan={6}>
                  <Label htmlFor="cfg-reply-ar">
                    {isAr ? 'نص الرد التلقائي (بالعربية)' : 'Auto-Reply Message (Arabic)'}
                  </Label>
                  <Textarea
                    id="cfg-reply-ar"
                    rows={3}
                    required
                    value={formConfig.auto_reply_ar}
                    onChange={(e) =>
                      setFormConfig((prev) => ({ ...prev, auto_reply_ar: e.target.value }))
                    }
                    className="mt-1"
                  />
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <Label htmlFor="cfg-reply-en">
                    {isAr ? 'نص الرد التلقائي (بالإنجليزية)' : 'Auto-Reply Message (English)'}
                  </Label>
                  <Textarea
                    id="cfg-reply-en"
                    rows={3}
                    required
                    value={formConfig.auto_reply_en}
                    onChange={(e) =>
                      setFormConfig((prev) => ({ ...prev, auto_reply_en: e.target.value }))
                    }
                    className="mt-1"
                  />
                </GridItem>
              </Grid>

              <div className="flex justify-end">
                <Button type="submit" variant="primary" loading={savingConfig}>
                  <Save className="h-4 w-4" />
                  {isAr ? 'حفظ إعدادات النموذج' : 'Save Form Settings'}
                </Button>
              </div>
            </form>
          </SectionCard>
        </TabsContent>
      </Tabs>

      {/* Lead Detail & Direct Email Reply Sheet */}
      <Sheet open={selectedLead !== null} onOpenChange={(open) => !open && setSelectedLead(null)}>
        <SheetContent size="xl">
          {selectedLead && (
            <>
              <SheetHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <SheetTitle>{selectedLead.subject}</SheetTitle>
                    <SheetDescription>
                      {selectedLead.lead_number} • {selectedLead.name} ({selectedLead.email})
                    </SheetDescription>
                  </div>
                  <Badge variant={selectedLead.status === 'converted' ? 'success' : 'brand'}>
                    {leadStatusLabel(selectedLead.status, isAr)}
                  </Badge>
                </div>
              </SheetHeader>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4">
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-default bg-surface-muted/40 p-4 sm:grid-cols-2">
                  <div>
                    <div className="text-[11px] text-ink-muted">{isAr ? 'الشركة / المؤسسة' : 'Company'}</div>
                    <div className="text-sm font-semibold text-ink-primary">{selectedLead.company_name || '—'}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-ink-muted">{isAr ? 'رقم الجوال' : 'Phone'}</div>
                    <div className="text-sm font-semibold text-ink-primary tabular-nums">{selectedLead.phone || '—'}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-ink-muted">{isAr ? 'عدد الفروع / الموظفين' : 'Branches / Team'}</div>
                    <div className="text-sm font-semibold text-ink-primary">
                      {selectedLead.branches_count ?? '—'} / {selectedLead.employees_count ?? '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-ink-muted">{isAr ? 'الباقة المطلوبة' : 'Interested Plan'}</div>
                    <div className="text-sm font-semibold text-ink-primary">
                      {selectedLead.interested_plan
                        ? isAr
                          ? selectedLead.interested_plan.name_ar
                          : selectedLead.interested_plan.name_en
                        : '—'}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-border-default bg-surface-card p-4">
                  <div className="mb-2 text-xs font-bold text-ink-muted">
                    {isAr ? 'تفاصيل الرسالة' : 'Inquiry Message'}
                  </div>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-ink-primary">
                    {selectedLead.message}
                  </p>
                </div>

                {selectedLead.converted_invoice && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                    {isAr
                      ? `تم تحويل الطلب إلى شركة (${selectedLead.converted_tenant?.name ?? ''}) وإصدار فاتورة رقم ${selectedLead.converted_invoice.invoice_number}.`
                      : `Converted to ${selectedLead.converted_tenant?.name ?? ''} with invoice ${selectedLead.converted_invoice.invoice_number}.`}
                  </div>
                )}

                <form onSubmit={(e) => void handleSendReply(e)} className="space-y-3 rounded-xl border border-border-default p-4">
                  <div className="text-sm font-bold text-ink-primary">
                    {isAr ? 'إرسال رد مباشر لبريد العميل' : 'Send Direct Email Reply'}
                  </div>
                  <div>
                    <Label htmlFor="lead-reply-subject">{isAr ? 'عنوان الرسالة' : 'Email Subject'}</Label>
                    <Input
                      id="lead-reply-subject"
                      required
                      value={replySubject}
                      onChange={(e) => setReplySubject(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="lead-reply-body">{isAr ? 'نص الرد أو تفاصيل العرض' : 'Reply / Quote Details'}</Label>
                    <Textarea
                      id="lead-reply-body"
                      required
                      rows={4}
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder={isAr ? 'اكتب ردك التفصيلي للعميل هنا...' : 'Write your response or quote details...'}
                      className="mt-1"
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" variant="primary" size="sm" loading={sendingReply}>
                      <Send className="h-3.5 w-3.5" />
                      {isAr ? 'إرسال الرد بالبريد' : 'Send Email Reply'}
                    </Button>
                  </div>
                </form>
              </div>

              <SheetFooter className="flex flex-wrap items-center justify-between gap-2">
                <Button variant="outline" onClick={() => setSelectedLead(null)}>
                  {isAr ? 'إغلاق' : 'Close'}
                </Button>
                {selectedLead.status !== 'converted' && (
                  <Button variant="primary" onClick={() => openConvertDialog(selectedLead)}>
                    <ArrowRightLeft className="h-4 w-4" />
                    {isAr ? 'تحويل إلى شركة وفاتورة اشتراك' : 'Convert to Company & Invoice'}
                  </Button>
                )}
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Convert Lead to Company & Invoice Dialog */}
      <Dialog open={convertOpen} onOpenChange={setConvertOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{isAr ? 'تحويل الطلب إلى شركة وفاتورة اشتراك' : 'Convert Lead to Company & Invoice'}</DialogTitle>
            <DialogDescription>
              {isAr
                ? 'سيتم تأسيس الشركة وتجهيز الاشتراك وإصدار الفاتورة الضريبية وإرسالها تلقائياً.'
                : 'Provisions the company workspace, activates subscription, and issues the invoice automatically.'}
            </DialogDescription>
          </DialogHeader>
          <form
            id="sa-convert-lead-form"
            onSubmit={(e) => void handleConvert(e)}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <DialogBody>
              <FormField htmlFor="conv-company" required label={isAr ? 'اسم الشركة' : 'Company Name'}>
                <Input
                  id="conv-company"
                  required
                  value={convertForm.company_name}
                  onChange={(e) => setConvertForm((f) => ({ ...f, company_name: e.target.value }))}
                />
              </FormField>

              <FormField
                htmlFor="conv-slug"
                required
                label={isAr ? 'النطاق الفرعي للشركة' : 'Company Subdomain'}
                error={
                  convertForm.slug !== '' && !slugCheck.valid
                    ? slugCheck.reason === 'reserved'
                      ? isAr ? 'هذا النطاق محجوز للنظام ولا يمكن استخدامه.' : 'This subdomain is reserved.'
                      : isAr ? 'استخدم أحرفاً إنجليزية صغيرة وأرقاماً وشرطة فقط (3-63 حرفاً).' : 'Use lowercase letters, numbers, and hyphens (3-63 chars).'
                    : undefined
                }
              >
                <Input
                  id="conv-slug"
                  required
                  dir="ltr"
                  error={convertForm.slug !== '' && !slugCheck.valid}
                  value={convertForm.slug}
                  onChange={(e) => setConvertForm((f) => ({ ...f, slug: e.target.value }))}
                  placeholder="riyadh-hospitality"
                  className="font-mono"
                />
              </FormField>

              <Grid cols={12} gap="md">
                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="conv-plan" required label={isAr ? 'الباقة' : 'Plan'}>
                    <StyledSelect
                      id="conv-plan"
                      required
                      value={convertForm.plan_id}
                      onChange={(e) => setConvertForm((f) => ({ ...f, plan_id: e.target.value }))}
                    >
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {isAr ? p.name_ar : p.name_en}
                        </option>
                      ))}
                    </StyledSelect>
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="conv-cycle" label={isAr ? 'الدورة' : 'Cycle'}>
                    <StyledSelect
                      id="conv-cycle"
                      value={convertForm.billing_cycle}
                      onChange={(e) => setConvertForm((f) => ({ ...f, billing_cycle: e.target.value as 'monthly' | 'yearly' }))}
                    >
                      <option value="monthly">{isAr ? 'شهري' : 'Monthly'}</option>
                      <option value="yearly">{isAr ? 'سنوي' : 'Yearly'}</option>
                    </StyledSelect>
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="conv-price" label={isAr ? 'السعر المتفق عليه (قبل الضريبة)' : 'Agreed Price (Excl. Tax)'}>
                    <Input
                      id="conv-price"
                      type="number"
                      step="0.01"
                      value={convertForm.custom_price}
                      onChange={(e) => setConvertForm((f) => ({ ...f, custom_price: e.target.value }))}
                      className="tabular-nums"
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="conv-pass" required label={isAr ? 'كلمة المرور المبدئية للمالك' : 'Initial Owner Password'}>
                    <Input
                      id="conv-pass"
                      type="password"
                      required
                      minLength={8}
                      value={convertForm.admin_password}
                      onChange={(e) => setConvertForm((f) => ({ ...f, admin_password: e.target.value }))}
                    />
                  </FormField>
                </GridItem>
              </Grid>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setConvertOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" loading={converting}>
                {isAr ? 'تأكيد التأسيس وإصدار الفاتورة' : 'Confirm & Issue Invoice'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
