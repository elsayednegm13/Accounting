import * as React from 'react';
import { Edit2, Plus } from 'lucide-react';
import type { GccCurrency } from '@accounting/shared';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FinancialAmount,
  FormField,
  Grid,
  GridItem,
  Input,
  Label,
  notify,
  PageHeader,
  SectionCard,
  StyledSelect,
  SwitchCard,
  Textarea,
  useAccountingUi,
} from '@accounting/ui';
import {
  ApiError,
  DEPLOYMENT_PRESETS,
  getDeploymentPresetLabel,
  superAdminApi,
  TENANT_FEATURE_KEYS,
  type DeploymentPresetKey,
  type PlanRecord,
} from '../lib/api';

const EMPTY_FORM = {
  code: '',
  preset_type: 'full_suite' as DeploymentPresetKey,
  name_ar: '',
  name_en: '',
  description_ar: '',
  description_en: '',
  price_monthly: '199.0000',
  price_yearly: '1990.0000',
  currency: 'SAR',
  trial_days: '14',
  is_public: true,
  is_active: true,
  sort_order: '0',
  max_users: '5',
  max_branches: '1',
  max_registers: '1',
  max_storage_mb: '2048',
  features: {
    accounting_suite: true,
    invoicing_suite: true,
    purchasing_suite: true,
    pos_retail: false,
    pos_fnb: false,
    inventory: false,
    internal_chat: true,
    custom_print_templates: true,
    excel_io: true,
  } as Record<string, boolean>,
};

export function PlansPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';

  const [plans, setPlans] = React.useState<PlanRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [form, setForm] = React.useState(EMPTY_FORM);

  const loadPlans = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const res = await superAdminApi.listPlans();
      setPlans(res.plans);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load plans');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const openCreate = (): void => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (plan: PlanRecord): void => {
    setEditingId(plan.id);
    setForm({
      code: plan.code,
      preset_type: plan.preset_type ?? 'full_suite',
      name_ar: plan.name_ar,
      name_en: plan.name_en,
      description_ar: plan.description_ar ?? '',
      description_en: plan.description_en ?? '',
      price_monthly: plan.price_monthly,
      price_yearly: plan.price_yearly,
      currency: plan.currency,
      trial_days: String(plan.trial_days),
      is_public: plan.is_public,
      is_active: plan.is_active,
      sort_order: String(plan.sort_order),
      max_users: String(plan.quotas?.max_users ?? 5),
      max_branches: String(plan.quotas?.max_branches ?? 1),
      max_registers: String(plan.quotas?.max_registers ?? 0),
      max_storage_mb: String(plan.quotas?.max_storage_mb ?? 2048),
      features: {
        ...EMPTY_FORM.features,
        ...(plan.features ?? {}),
        accounting_suite: plan.features?.accounting_suite ?? plan.features?.accounting_core ?? true,
        invoicing_suite: plan.features?.invoicing_suite ?? true,
        purchasing_suite: plan.features?.purchasing_suite ?? true,
      },
    });
    setDialogOpen(true);
  };

  const handlePlanPresetChange = (presetKey: DeploymentPresetKey): void => {
    const preset = DEPLOYMENT_PRESETS.find((p) => p.key === presetKey);
    setForm((prev) => ({
      ...prev,
      preset_type: presetKey,
      features: preset?.features ? { ...preset.features } : prev.features,
    }));
  };

  const handleSave = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      code: form.code,
      preset_type: form.preset_type,
      name_ar: form.name_ar,
      name_en: form.name_en,
      description_ar: form.description_ar || null,
      description_en: form.description_en || null,
      price_monthly: form.price_monthly,
      price_yearly: form.price_yearly,
      currency: form.currency,
      trial_days: Number(form.trial_days),
      is_public: form.is_public,
      is_active: form.is_active,
      sort_order: Number(form.sort_order),
      quotas: {
        max_users: Number(form.max_users),
        max_branches: Number(form.max_branches),
        max_registers: Number(form.max_registers),
        max_storage_mb: Number(form.max_storage_mb),
      },
      features: form.features,
    };

    try {
      if (editingId) {
        await superAdminApi.updatePlan(editingId, payload);
        notify.success(isAr ? 'تم تحديث الباقة وتحديث كاش الموقع العام' : 'Plan updated and public cache refreshed');
      } else {
        await superAdminApi.createPlan(payload);
        notify.success(isAr ? 'تم إنشاء الباقة بنجاح' : 'Plan created successfully');
      }
      setDialogOpen(false);
      await loadPlans();
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Failed to save plan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={isAr ? 'الباقات والوحدات' : 'Subscription Plans & Modules'}
        subtitle={
          isAr
            ? 'إدارة خطط التسعير الدقيقة وحصص الاستخدام والوحدات المضمّنة لكل باقة.'
            : 'Manage subscription pricing plans, resource quotas, and bundled modules.'
        }
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {isAr ? 'باقة جديدة' : 'New Plan'}
          </Button>
        }
      />

      <Grid cols={12} gap="lg">
        {plans.map((plan) => (
          <GridItem key={plan.id} colSpan={12} mdColSpan={6} lgColSpan={4}>
            <SectionCard
              title={isAr ? plan.name_ar : plan.name_en}
              description={plan.code}
              headerAction={
                <div className="flex items-center gap-1.5">
                  <Badge variant={plan.is_active ? 'success' : 'danger'}>
                    {plan.is_active ? (isAr ? 'نشطة' : 'Active') : (isAr ? 'معطلة' : 'Inactive')}
                  </Badge>
                  <Button variant="ghost" size="icon" onClick={() => openEdit(plan)} aria-label="Edit plan">
                    <Edit2 className="h-4 w-4" />
                  </Button>
                </div>
              }
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between border-b border-edge-subtle pb-3">
                  <div>
                    <div className="text-xs text-ink-muted">{isAr ? 'شهرياً' : 'Monthly'}</div>
                    <FinancialAmount
                      amount={plan.price_monthly}
                      currency={(plan.currency as GccCurrency) || 'SAR'}
                      locale={locale}
                      className="text-xl font-bold text-brand-primary"
                    />
                  </div>
                  <div className="text-end">
                    <div className="text-xs text-ink-muted">{isAr ? 'سنوياً' : 'Yearly'}</div>
                    <FinancialAmount
                      amount={plan.price_yearly}
                      currency={(plan.currency as GccCurrency) || 'SAR'}
                      locale={locale}
                      className="text-sm font-semibold"
                    />
                  </div>
                </div>

                <p className="text-xs text-ink-secondary">
                  {isAr ? plan.description_ar : plan.description_en}
                </p>

                <div className="flex items-center gap-1.5">
                  <Badge variant="info" className="text-[11px]">
                    {getDeploymentPresetLabel(plan.preset_type, isAr)}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-brand bg-surface-muted/50 p-2.5 text-xs tabular-nums">
                  <span>{isAr ? 'مستخدمون:' : 'Users:'} <strong>{plan.quotas?.max_users ?? 0}</strong></span>
                  <span>{isAr ? 'فروع:' : 'Branches:'} <strong>{plan.quotas?.max_branches ?? 0}</strong></span>
                  <span>{isAr ? 'أجهزة كاشير:' : 'Registers:'} <strong>{plan.quotas?.max_registers ?? 0}</strong></span>
                  <span>{isAr ? 'التخزين:' : 'Storage:'} <strong>{plan.quotas?.max_storage_mb ?? 0} {isAr ? 'ميجابايت' : 'MB'}</strong></span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {TENANT_FEATURE_KEYS.filter((f) => Boolean(plan.features?.[f.key])).map((f) => (
                    <Badge key={f.key} variant="brand" className="text-[11px]">
                      {isAr ? f.labelAr : f.labelEn}
                    </Badge>
                  ))}
                </div>
              </div>
            </SectionCard>
          </GridItem>
        ))}

        {!loading && plans.length === 0 && (
          <GridItem colSpan={12}>
            <SectionCard>
              <p className="text-center text-sm text-ink-muted">
                {isAr ? 'لا توجد باقات بعد.' : 'No plans configured yet.'}
              </p>
            </SectionCard>
          </GridItem>
        )}
      </Grid>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>
              {editingId ? (isAr ? 'تعديل الباقة' : 'Edit Plan') : (isAr ? 'إنشاء باقة جديدة' : 'Create Plan')}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleSave(e)} className="flex min-h-0 flex-1 flex-col">
            <DialogBody>
              <Grid cols={12} gap="md">
                <GridItem colSpan={12} mdColSpan={4}>
                  <Label htmlFor="p-code" required className="mb-1">{isAr ? 'رمز الباقة' : 'Plan Code'}</Label>
                  <Input id="p-code" dir="ltr" required value={form.code} onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={12} mdColSpan={4}>
                  <Label htmlFor="p-ar" required className="mb-1">{isAr ? 'الاسم (عربي)' : 'Name (AR)'}</Label>
                  <Input id="p-ar" required value={form.name_ar} onChange={(e) => setForm((p) => ({ ...p, name_ar: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={12} mdColSpan={4}>
                  <Label htmlFor="p-en" required className="mb-1">{isAr ? 'الاسم (إنجليزي)' : 'Name (EN)'}</Label>
                  <Input id="p-en" dir="ltr" required value={form.name_en} onChange={(e) => setForm((p) => ({ ...p, name_en: e.target.value }))} />
                </GridItem>

                <GridItem colSpan={12}>
                  <FormField htmlFor="p-preset" label={isAr ? 'نوع القالب الافتراضي للباقة' : 'Default Deployment Preset'}>
                    <StyledSelect
                      id="p-preset"
                      value={form.preset_type}
                      onChange={(e) => handlePlanPresetChange(e.target.value as DeploymentPresetKey)}
                    >
                      {DEPLOYMENT_PRESETS.map((pr) => (
                        <option key={pr.key} value={pr.key}>
                          {isAr ? pr.labelAr : pr.labelEn}
                        </option>
                      ))}
                    </StyledSelect>
                  </FormField>
                </GridItem>

                <GridItem colSpan={12} mdColSpan={6}>
                  <Label htmlFor="p-desc-ar" className="mb-1">{isAr ? 'الوصف (عربي)' : 'Description (AR)'}</Label>
                  <Textarea id="p-desc-ar" value={form.description_ar} onChange={(e) => setForm((p) => ({ ...p, description_ar: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <Label htmlFor="p-desc-en" className="mb-1">{isAr ? 'الوصف (إنجليزي)' : 'Description (EN)'}</Label>
                  <Textarea id="p-desc-en" dir="ltr" value={form.description_en} onChange={(e) => setForm((p) => ({ ...p, description_en: e.target.value }))} />
                </GridItem>

                <GridItem colSpan={12} smColSpan={4}>
                  <Label htmlFor="p-mo" required className="mb-1">{isAr ? 'السعر الشهري' : 'Monthly Price'}</Label>
                  <Input id="p-mo" dir="ltr" inputMode="decimal" required value={form.price_monthly} onChange={(e) => setForm((p) => ({ ...p, price_monthly: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={12} smColSpan={4}>
                  <Label htmlFor="p-yr" required className="mb-1">{isAr ? 'السعر السنوي' : 'Yearly Price'}</Label>
                  <Input id="p-yr" dir="ltr" inputMode="decimal" required value={form.price_yearly} onChange={(e) => setForm((p) => ({ ...p, price_yearly: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={12} smColSpan={4}>
                  <Label htmlFor="p-trial" className="mb-1">{isAr ? 'أيام التجربة' : 'Trial Days'}</Label>
                  <Input id="p-trial" dir="ltr" type="number" value={form.trial_days} onChange={(e) => setForm((p) => ({ ...p, trial_days: e.target.value }))} />
                </GridItem>

                <GridItem colSpan={6} smColSpan={3}>
                  <Label className="mb-1">{isAr ? 'حد المستخدمين' : 'Max Users'}</Label>
                  <Input dir="ltr" type="number" value={form.max_users} onChange={(e) => setForm((p) => ({ ...p, max_users: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={6} smColSpan={3}>
                  <Label className="mb-1">{isAr ? 'حد الفروع' : 'Max Branches'}</Label>
                  <Input dir="ltr" type="number" value={form.max_branches} onChange={(e) => setForm((p) => ({ ...p, max_branches: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={6} smColSpan={3}>
                  <Label className="mb-1">{isAr ? 'حد الكاشيرات' : 'Max Registers'}</Label>
                  <Input dir="ltr" type="number" value={form.max_registers} onChange={(e) => setForm((p) => ({ ...p, max_registers: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={6} smColSpan={3}>
                  <Label className="mb-1">{isAr ? 'التخزين (ميجابايت)' : 'Storage (MB)'}</Label>
                  <Input dir="ltr" type="number" value={form.max_storage_mb} onChange={(e) => setForm((p) => ({ ...p, max_storage_mb: e.target.value }))} />
                </GridItem>

                <GridItem colSpan={12}>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <SwitchCard
                      title={isAr ? 'باقة نشطة' : 'Active Plan'}
                      description={isAr ? 'متاحة للاشتراك والتجديد' : 'Available for subscriptions'}
                      checked={form.is_active}
                      onCheckedChange={(checked) => setForm((p) => ({ ...p, is_active: checked }))}
                    />
                    <SwitchCard
                      title={isAr ? 'تظهر في الموقع التعريفي' : 'Visible on Public Website'}
                      description={isAr ? 'عرض الباقة في صفحة الأسعار العامة' : 'Show on public pricing table'}
                      checked={form.is_public}
                      onCheckedChange={(checked) => setForm((p) => ({ ...p, is_public: checked }))}
                    />
                  </div>
                </GridItem>

                <GridItem colSpan={12}>
                  <Label className="mb-2">{isAr ? 'الوحدات المضمنة' : 'Included Modules'}</Label>
                  <Grid cols={12} gap="sm">
                    {TENANT_FEATURE_KEYS.map((feat) => (
                      <GridItem key={feat.key} colSpan={12} smColSpan={6}>
                        <SwitchCard
                          title={isAr ? feat.labelAr : feat.labelEn}
                          checked={Boolean(form.features[feat.key])}
                          onCheckedChange={(checked) =>
                            setForm((p) => ({
                              ...p,
                              features: { ...p.features, [feat.key]: checked },
                            }))
                          }
                        />
                      </GridItem>
                    ))}
                  </Grid>
                </GridItem>
              </Grid>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>
                {isAr ? 'حفظ الباقة' : 'Save Plan'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
