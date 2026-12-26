import * as React from 'react';
import { Plus, Send } from 'lucide-react';
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Grid,
  GridItem,
  Input,
  Label,
  notify,
  PageHeader,
  SectionCard,
  Textarea,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { ApiError, superAdminApi, type EmailCampaignRecord, type PlanRecord } from '../lib/api';

function audienceLabel(aud: EmailCampaignRecord['audience'], isAr: boolean): string {
  const map: Record<EmailCampaignRecord['audience'], [string, string]> = {
    all_tenants: ['جميع الشركات', 'All Companies'],
    active_tenants: ['الشركات النشطة', 'Active Companies'],
    trial_tenants: ['الشركات التجريبية', 'Trial Companies'],
    plan: ['مشتركو باقة محددة', 'Specific Plan'],
  };
  return (map[aud] ?? [aud, aud])[isAr ? 0 : 1];
}

function campaignStatusLabel(status: EmailCampaignRecord['status'], isAr: boolean): string {
  const map: Record<EmailCampaignRecord['status'], [string, string]> = {
    draft: ['مسودة', 'Draft'],
    queued: ['قيد الإرسال', 'Queued'],
    sending: ['جاري الإرسال', 'Sending'],
    sent: ['تم الإرسال', 'Sent'],
    failed: ['فشل الإرسال', 'Failed'],
  };
  return (map[status] ?? [status, status])[isAr ? 0 : 1];
}

export function CampaignsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';

  const [campaigns, setCampaigns] = React.useState<EmailCampaignRecord[]>([]);
  const [plans, setPlans] = React.useState<PlanRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [dispatchTarget, setDispatchTarget] = React.useState<EmailCampaignRecord | null>(null);
  const [dispatching, setDispatching] = React.useState(false);

  const [form, setForm] = React.useState({
    title: '',
    subject_ar: '',
    subject_en: '',
    body_ar: '',
    body_en: '',
    audience: 'all_tenants' as EmailCampaignRecord['audience'],
    plan_id: '',
  });

  const loadAll = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const [cRes, pRes] = await Promise.all([
        superAdminApi.listCampaigns(),
        superAdminApi.listPlans(),
      ]);
      setCampaigns(cRes.campaigns);
      setPlans(pRes.plans);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load campaigns');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreate = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setCreating(true);
    try {
      await superAdminApi.createCampaign({
        ...form,
        plan_id: form.audience === 'plan' ? form.plan_id : null,
      });
      notify.success(isAr ? 'تم حفظ مسودة الحملة البريدية' : 'Campaign draft created');
      setCreateOpen(false);
      setForm({
        title: '',
        subject_ar: '',
        subject_en: '',
        body_ar: '',
        body_en: '',
        audience: 'all_tenants',
        plan_id: '',
      });
      await loadAll();
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Failed to create campaign');
    } finally {
      setCreating(false);
    }
  };

  const handleDispatch = async (): Promise<void> => {
    if (!dispatchTarget) return;
    setDispatching(true);
    try {
      await superAdminApi.sendCampaign(dispatchTarget.id);
      notify.success(isAr ? 'تمت جدولة الحملة للإرسال البريدي بنجاح' : 'Campaign queued for email delivery');
      setDispatchTarget(null);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Dispatch failed');
    } finally {
      setDispatching(false);
    }
  };

  const columns: DataTableColumn<EmailCampaignRecord>[] = [
    { key: 'title', header: isAr ? 'الحملة' : 'Campaign', sortable: true },
    {
      key: 'audience',
      header: isAr ? 'الشريحة' : 'Audience',
      cell: (row) => <Badge variant="outline">{audienceLabel(row.audience, isAr)}</Badge>,
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => (
        <Badge
          dot
          variant={
            row.status === 'sent'
              ? 'success'
              : row.status === 'failed'
                ? 'danger'
                : row.status === 'draft'
                  ? 'default'
                  : 'info'
          }
        >
          {campaignStatusLabel(row.status, isAr)}
        </Badge>
      ),
    },
    {
      key: 'recipients_count',
      header: isAr ? 'المستلمون' : 'Recipients',
      numeric: true,
    },
    {
      key: 'sent_count',
      header: isAr ? 'تم الإرسال' : 'Sent',
      numeric: true,
    },
    {
      key: 'failed_count',
      header: isAr ? 'فشل' : 'Failed',
      numeric: true,
    },
    {
      key: 'actions',
      header: '',
      cell: (row) =>
        row.status === 'draft' || row.status === 'failed' ? (
          <Button size="sm" onClick={() => setDispatchTarget(row)}>
            <Send className="h-3.5 w-3.5" />
            {isAr ? 'إرسال الآن' : 'Dispatch'}
          </Button>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title={isAr ? 'الحملات والإشعارات البريدية' : 'Email Campaigns & Announcements'}
        subtitle={
          isAr
            ? 'إرسال تحديثات المنصة والعروض الترويجية للشركات المشتركة باللغتين العربية والإنجليزية.'
            : 'Send bilingual product announcements and promotions to subscribed companies.'
        }
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            {isAr ? 'حملة جديدة' : 'New Campaign'}
          </Button>
        }
      />

      <SectionCard>
        <DataTable
          columns={columns}
          data={campaigns}
          getRowKey={(r) => r.id}
          loading={loading}
          emptyTitle={isAr ? 'لا توجد حملات بريدية بعد' : 'No campaigns created yet'}
        />
      </SectionCard>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إنشاء حملة بريدية جديدة' : 'Create Email Campaign'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreate(e)} className="flex min-h-0 flex-1 flex-col">
            <DialogBody>
              <Grid cols={12} gap="md">
                <GridItem colSpan={12} mdColSpan={6}>
                  <Label required className="mb-1">{isAr ? 'عنوان الحملة (داخلي)' : 'Campaign Title'}</Label>
                  <Input required value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <Label required className="mb-1">{isAr ? 'الشريحة المستهدفة' : 'Target Audience'}</Label>
                  <select
                    value={form.audience}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, audience: e.target.value as EmailCampaignRecord['audience'] }))
                    }
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-3 text-sm"
                  >
                    <option value="all_tenants">{isAr ? 'جميع الشركات' : 'All Tenants'}</option>
                    <option value="active_tenants">{isAr ? 'الشركات النشطة فقط' : 'Active Tenants Only'}</option>
                    <option value="trial_tenants">{isAr ? 'الشركات التجريبية' : 'Trial Tenants'}</option>
                    <option value="plan">{isAr ? 'مشتركو باقة محددة' : 'Specific Plan'}</option>
                  </select>
                </GridItem>

                {form.audience === 'plan' && (
                  <GridItem colSpan={12}>
                    <Label required className="mb-1">{isAr ? 'اختر الباقة' : 'Select Plan'}</Label>
                    <select
                      required
                      value={form.plan_id}
                      onChange={(e) => setForm((p) => ({ ...p, plan_id: e.target.value }))}
                      className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-3 text-sm"
                    >
                      <option value="">—</option>
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {isAr ? p.name_ar : p.name_en}
                        </option>
                      ))}
                    </select>
                  </GridItem>
                )}

                <GridItem colSpan={12} mdColSpan={6}>
                  <Label required className="mb-1">{isAr ? 'الموضوع (عربي)' : 'Subject (Arabic)'}</Label>
                  <Input required value={form.subject_ar} onChange={(e) => setForm((p) => ({ ...p, subject_ar: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <Label required className="mb-1">{isAr ? 'الموضوع (إنجليزي)' : 'Subject (English)'}</Label>
                  <Input dir="ltr" required value={form.subject_en} onChange={(e) => setForm((p) => ({ ...p, subject_en: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <Label required className="mb-1">{isAr ? 'نص الرسالة (عربي)' : 'Body (Arabic)'}</Label>
                  <Textarea required value={form.body_ar} onChange={(e) => setForm((p) => ({ ...p, body_ar: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <Label required className="mb-1">{isAr ? 'نص الرسالة (إنجليزي)' : 'Body (English)'}</Label>
                  <Textarea dir="ltr" required value={form.body_en} onChange={(e) => setForm((p) => ({ ...p, body_en: e.target.value }))} />
                </GridItem>
              </Grid>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={creating}>
                {isAr ? 'حفظ الحملة' : 'Save Draft'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(dispatchTarget)}
        onOpenChange={(open) => !open && setDispatchTarget(null)}
        title={isAr ? 'تأكيد إطلاق الحملة البريدية' : 'Confirm Campaign Dispatch'}
        description={
          isAr
            ? `سيتم جدولة إرسال الحملة "${dispatchTarget?.title}" إلى جميع المستلمين عبر خدمة البريد الإلكتروني.`
            : `Queue "${dispatchTarget?.title}" for asynchronous email delivery.`
        }
        confirmLabel={isAr ? 'إرسال الحملة' : 'Dispatch Now'}
        cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
        loading={dispatching}
        onConfirm={handleDispatch}
      />
    </div>
  );
}
