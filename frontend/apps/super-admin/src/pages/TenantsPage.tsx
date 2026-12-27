import * as React from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Plus,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { getTenantStatusLabel } from '@accounting/shared';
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
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  StyledSelect,
  SwitchCard,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import {
  ApiError,
  DEPLOYMENT_PRESETS,
  getBaseDomain,
  getDeploymentPresetLabel,
  superAdminApi,
  TENANT_FEATURE_KEYS,
  validateTenantSlug,
  type DeploymentPresetKey,
  type PaginationMeta,
  type PlanRecord,
  type TenantRecord,
  type TenantStatus,
} from '../lib/api';

const STATUS_OPTIONS: TenantStatus[] = ['trial', 'active', 'grace', 'readonly', 'suspended'];

function buildInitialFeatureMap(source?: Record<string, boolean>): Record<string, boolean> {
  return {
    accounting_suite: source?.accounting_suite ?? source?.accounting_core ?? true,
    invoicing_suite: source?.invoicing_suite ?? true,
    purchasing_suite: source?.purchasing_suite ?? true,
    inventory: Boolean(source?.inventory),
    pos_retail: Boolean(source?.pos_retail),
    pos_fnb: Boolean(source?.pos_fnb),
    custom_print_templates: Boolean(source?.custom_print_templates),
    excel_io: Boolean(source?.excel_io),
    internal_chat: source?.internal_chat ?? source?.chat ?? true,
  };
}

export function TenantsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const baseDomain = getBaseDomain();

  const [tenants, setTenants] = React.useState<TenantRecord[]>([]);
  const [meta, setMeta] = React.useState<PaginationMeta | null>(null);
  const [page, setPage] = React.useState(1);
  const [perPage, setPerPage] = React.useState(15);
  const [plans, setPlans] = React.useState<PlanRecord[]>([]);
  const [statusFilter, setStatusFilter] = React.useState('');
  const [loading, setLoading] = React.useState(true);

  // Create Tenant Dialog state
  const [createOpen, setCreateOpen] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [form, setForm] = React.useState({
    name: '',
    slug: '',
    plan_id: '',
    status: 'trial' as TenantStatus,
    deployment_preset: 'full_suite' as DeploymentPresetKey,
    locale: 'ar',
    currency: 'SAR',
    admin_name: '',
    admin_email: '',
    admin_password: '',
    features: buildInitialFeatureMap({
      accounting_suite: true,
      invoicing_suite: true,
      purchasing_suite: true,
      inventory: false,
      pos_retail: false,
      pos_fnb: false,
      internal_chat: true,
      custom_print_templates: true,
      excel_io: true,
    }),
  });

  // Customize & Manage Tenant Sheet state
  const [editingTenant, setEditingTenant] = React.useState<TenantRecord | null>(null);
  const [savingEdit, setSavingEdit] = React.useState(false);
  const [editState, setEditState] = React.useState<{
    status: TenantStatus;
    plan_id: string;
    deployment_preset: DeploymentPresetKey;
    feature_overrides: Record<string, boolean>;
    quota_max_users: string;
    quota_max_branches: string;
    quota_max_registers: string;
    quota_storage_mb: string;
  }>({
    status: 'active',
    plan_id: '',
    deployment_preset: 'full_suite',
    feature_overrides: buildInitialFeatureMap(),
    quota_max_users: '',
    quota_max_branches: '',
    quota_max_registers: '',
    quota_storage_mb: '',
  });

  const loadAll = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const [tRes, pRes] = await Promise.all([
        superAdminApi.listTenants({
          status: statusFilter || undefined,
          page,
          per_page: perPage,
        }),
        superAdminApi.listPlans(),
      ]);
      setTenants(tRes.tenants);
      setMeta(tRes.meta ?? null);
      setPlans(pRes.plans);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load tenants');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page, perPage]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const slugCheck = React.useMemo(() => validateTenantSlug(form.slug), [form.slug]);

  const handlePlanChangeOnCreate = (planId: string): void => {
    const selected = plans.find((p) => p.id === planId);
    setForm((prev) => ({
      ...prev,
      plan_id: planId,
      deployment_preset: selected?.preset_type ?? prev.deployment_preset,
      features: selected?.features ? buildInitialFeatureMap(selected.features) : prev.features,
    }));
  };

  const handleCreatePresetSelect = (presetKey: DeploymentPresetKey): void => {
    const preset = DEPLOYMENT_PRESETS.find((p) => p.key === presetKey);
    setForm((prev) => ({
      ...prev,
      deployment_preset: presetKey,
      features: preset?.features ? { ...preset.features } : prev.features,
    }));
  };

  const handleCreateTenant = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!slugCheck.valid) {
      notify.error(
        slugCheck.reason === 'reserved'
          ? isAr ? 'هذا النطاق الفرعي محجوز للمنصة ولا يمكن استخدامه.' : 'This subdomain is reserved.'
          : isAr ? 'صيغة النطاق الفرعي غير صالحة.' : 'Invalid subdomain format.'
      );
      return;
    }

    setCreating(true);
    try {
      await superAdminApi.createTenant({
        ...form,
        slug: slugCheck.normalized,
        plan_id: form.plan_id || null,
        feature_overrides: form.features,
      });
      notify.success(isAr ? 'تم تأسيس الشركة وإرسال بريد الترحيب بنجاح' : 'Tenant provisioned and welcome email queued');
      setCreateOpen(false);
      setForm((prev) => ({
        ...prev,
        name: '',
        slug: '',
        admin_name: '',
        admin_email: '',
        admin_password: '',
      }));
      await loadAll();
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Failed to create tenant');
    } finally {
      setCreating(false);
    }
  };

  const openManageDrawer = (tenant: TenantRecord): void => {
    const effective = tenant.effective_features ?? tenant.features;
    const qo = tenant.quota_overrides ?? {};
    setEditingTenant(tenant);
    setEditState({
      status: tenant.status,
      plan_id: tenant.plan_id ?? '',
      deployment_preset: tenant.deployment_preset ?? 'full_suite',
      feature_overrides: buildInitialFeatureMap(effective),
      quota_max_users: qo.max_users !== undefined ? String(qo.max_users) : '',
      quota_max_branches: qo.max_branches !== undefined ? String(qo.max_branches) : '',
      quota_max_registers: qo.max_registers !== undefined ? String(qo.max_registers) : '',
      quota_storage_mb:
        qo.storage_limit_mb !== undefined
          ? String(qo.storage_limit_mb)
          : qo.max_storage_mb !== undefined
            ? String(qo.max_storage_mb)
            : '',
    });
  };

  const handleEditPresetSelect = (presetKey: DeploymentPresetKey): void => {
    const preset = DEPLOYMENT_PRESETS.find((p) => p.key === presetKey);
    setEditState((prev) => ({
      ...prev,
      deployment_preset: presetKey,
      feature_overrides: preset?.features ? { ...preset.features } : prev.feature_overrides,
    }));
  };

  const handleToggleEditFeature = (key: string, checked: boolean): void => {
    setEditState((prev) => ({
      ...prev,
      feature_overrides: {
        ...prev.feature_overrides,
        [key]: checked,
      },
    }));
  };

  const handleSaveEdit = async (): Promise<void> => {
    if (!editingTenant) return;
    setSavingEdit(true);
    try {
      const statusOrPlanChanged =
        editState.status !== editingTenant.status ||
        (editState.plan_id || null) !== (editingTenant.plan_id || null);

      if (statusOrPlanChanged) {
        await superAdminApi.updateTenant(editingTenant.id, {
          status: editState.status,
          plan_id: editState.plan_id || null,
        });
      }

      const quotaOverrides: Record<string, number | null> = {};
      if (editState.quota_max_users.trim() !== '') {
        quotaOverrides.max_users = Number(editState.quota_max_users);
      }
      if (editState.quota_max_branches.trim() !== '') {
        quotaOverrides.max_branches = Number(editState.quota_max_branches);
      }
      if (editState.quota_max_registers.trim() !== '') {
        quotaOverrides.max_registers = Number(editState.quota_max_registers);
      }
      if (editState.quota_storage_mb.trim() !== '') {
        quotaOverrides.storage_limit_mb = Number(editState.quota_storage_mb);
      }

      await superAdminApi.updateTenantCustomization(editingTenant.id, {
        deployment_preset: editState.deployment_preset,
        feature_overrides: editState.feature_overrides,
        quota_overrides: quotaOverrides,
      });

      notify.success(
        isAr
          ? 'تم حفظ تخصيص الوحدات والحدود وتفعيله فوراً للشركة'
          : 'Tenant module & quota customization saved and activated immediately'
      );
      setEditingTenant(null);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Update failed');
    } finally {
      setSavingEdit(false);
    }
  };

  const columns: DataTableColumn<TenantRecord>[] = [
    { key: 'name', header: isAr ? 'اسم الشركة' : 'Company Name', sortable: true },
    {
      key: 'slug',
      header: isAr ? 'رابط البوابة' : 'Portal URL',
      sortable: true,
      cell: (row) => (
        <span dir="ltr" className="font-mono text-xs text-brand-primary">
          https://{row.slug}.{baseDomain}
        </span>
      ),
    },
    {
      key: 'plan',
      header: isAr ? 'الباقة' : 'Plan',
      accessor: (row) => (isAr ? row.plan?.name_ar : row.plan?.name_en) ?? '-',
    },
    {
      key: 'deployment_preset',
      header: isAr ? 'وضع التشغيل' : 'Deployment Mode',
      cell: (row) => (
        <Badge variant={row.is_pos_only ? 'info' : 'brand'} className="text-[11px]">
          {getDeploymentPresetLabel(row.deployment_preset, isAr)}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      sortable: true,
      cell: (row) => (
        <Badge
          dot
          variant={
            row.status === 'active'
              ? 'success'
              : row.status === 'trial'
                ? 'info'
                : row.status === 'suspended'
                  ? 'danger'
                  : 'warning'
          }
        >
          {getTenantStatusLabel(row.status, isAr ? 'ar' : 'en')}
        </Badge>
      ),
    },
    {
      key: 'features',
      header: isAr ? 'الوحدات المفعلة' : 'Enabled Modules',
      cell: (row) => {
        const effective = row.effective_features ?? row.features ?? {};
        const enabled = TENANT_FEATURE_KEYS.filter((f) => Boolean(effective[f.key]));
        return (
          <div className="flex flex-wrap gap-1">
            {enabled.slice(0, 3).map((f) => (
              <Badge key={f.key} variant="outline" className="text-[10px]">
                {isAr ? f.labelAr : f.labelEn}
              </Badge>
            ))}
            {enabled.length > 3 && (
              <Badge variant="default" className="text-[10px] tabular-nums">
                +{enabled.length - 3}
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: isAr ? 'إدارة' : 'Manage',
      cell: (row) => (
        <Button
          variant="outline"
          size="sm"
          data-testid={`customize-tenant-${row.slug}`}
          onClick={() => openManageDrawer(row)}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {isAr ? 'تخصيص الوحدات والحدود' : 'Customize Modules'}
        </Button>
      ),
    },
  ];

  const inheritedPlan = editingTenant
    ? plans.find((p) => p.id === (editState.plan_id || editingTenant.plan_id))
    : undefined;

  return (
    <div>
      <PageHeader
        title={isAr ? 'إدارة الشركات المشتركة' : 'Tenants Management'}
        subtitle={
          isAr
            ? 'تأسيس الشركات الجديدة، التحكم بحالة الاشتراك، وتخصيص الوحدات وحدود الاستخدام لكل شركة منفرداً.'
            : 'Provision companies, manage lifecycle states, and customize per-tenant modules and quotas.'
        }
        actions={
          <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            {isAr ? 'تأسيس شركة جديدة' : 'Provision Tenant'}
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(['', ...STATUS_OPTIONS] as const).map((st) => {
          const active = statusFilter === st;
          const label = st === '' ? (isAr ? 'الكل' : 'All') : getTenantStatusLabel(st, isAr ? 'ar' : 'en');
          return (
            <button
              key={st || 'all'}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'border-brand-primary bg-brand-primary text-brand-primary-foreground'
                  : 'border-edge-subtle bg-surface-card text-ink-secondary hover:border-edge-strong'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <SectionCard
        headerAction={
          <StyledSelect
            size="sm"
            wrapperClassName="w-44"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label={isAr ? 'تصفية حسب الحالة' : 'Filter by status'}
          >
            <option value="">{isAr ? 'جميع الحالات' : 'All Statuses'}</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {getTenantStatusLabel(st, isAr ? 'ar' : 'en')}
              </option>
            ))}
          </StyledSelect>
        }
      >
        <DataTable
          columns={columns}
          data={tenants}
          getRowKey={(r) => r.id}
          loading={loading}
          searchPlaceholder={isAr ? 'ابحث باسم الشركة أو النطاق...' : 'Search company or slug...'}
          emptyTitle={isAr ? 'لا توجد شركات مطابقة' : 'No tenants found'}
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

      {/* Provision New Tenant Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-brand-primary" />
              {isAr ? 'تأسيس شركة جديدة' : 'Provision New Tenant'}
            </DialogTitle>
            <DialogDescription>
              {isAr
                ? 'ينشئ الشركة ومديرها الأول ببيئة معزولة بالكامل مع اختيار القالب السريع والوحدات.'
                : 'Creates the tenant and initial admin user in an isolated workspace with preset modules.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateTenant(e)} className="flex min-h-0 flex-1 flex-col">
            <DialogBody>
              <Grid cols={12} gap="md">
                <GridItem colSpan={12} mdColSpan={6}>
                  <Label htmlFor="t-name" required className="mb-1">
                    {isAr ? 'اسم الشركة' : 'Company Name'}
                  </Label>
                  <Input
                    id="t-name"
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder={isAr ? 'شركة النخبة للتجارة' : 'Al-Nukhba Trading Co.'}
                  />
                </GridItem>

                <GridItem colSpan={12} mdColSpan={6}>
                  <Label htmlFor="t-slug" required className="mb-1">
                    {isAr ? 'معرّف الرابط الفرعي' : 'Subdomain Slug'}
                  </Label>
                  <Input
                    id="t-slug"
                    required
                    dir="ltr"
                    error={form.slug.length > 0 && !slugCheck.valid}
                    value={form.slug}
                    onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value.toLowerCase() }))}
                    placeholder="al-nukhba"
                  />
                  <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                    {form.slug.length === 0 ? (
                      <span dir="ltr" className="text-ink-muted">
                        https://company.{baseDomain}
                      </span>
                    ) : slugCheck.valid ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span dir="ltr">
                          https://{slugCheck.normalized}.{baseDomain}
                        </span>
                      </span>
                    ) : (
                      <span
                        data-testid="slug-validation-error"
                        className="inline-flex items-center gap-1 text-red-600 dark:text-red-400"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {slugCheck.reason === 'reserved'
                          ? isAr ? 'نطاق محجوز للمنصة (ممنوع)' : 'Reserved platform subdomain'
                          : isAr ? '3-63 حرفاً (أحرف صغيرة وأرقام وشرطة فقط)' : '3-63 lowercase letters, digits, or hyphens'}
                      </span>
                    )}
                  </div>
                </GridItem>

                <GridItem colSpan={12} mdColSpan={4}>
                  <FormField htmlFor="t-plan" label={isAr ? 'الباقة' : 'Subscription Plan'}>
                    <StyledSelect
                      id="t-plan"
                      value={form.plan_id}
                      onChange={(e) => handlePlanChangeOnCreate(e.target.value)}
                    >
                      <option value="">{isAr ? '— بدون باقة محددة —' : '— Select Plan —'}</option>
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {isAr ? p.name_ar : p.name_en} ({p.price_monthly} {p.currency})
                        </option>
                      ))}
                    </StyledSelect>
                  </FormField>
                </GridItem>

                <GridItem colSpan={12} mdColSpan={4}>
                  <FormField htmlFor="t-preset" label={isAr ? 'قالب التشغيل السريع' : 'Deployment Preset'}>
                    <StyledSelect
                      id="t-preset"
                      value={form.deployment_preset}
                      onChange={(e) => handleCreatePresetSelect(e.target.value as DeploymentPresetKey)}
                    >
                      {DEPLOYMENT_PRESETS.map((pr) => (
                        <option key={pr.key} value={pr.key}>
                          {isAr ? pr.labelAr : pr.labelEn}
                        </option>
                      ))}
                    </StyledSelect>
                  </FormField>
                </GridItem>

                <GridItem colSpan={12} mdColSpan={4}>
                  <FormField htmlFor="t-status" label={isAr ? 'الحالة الابتدائية' : 'Initial Status'}>
                    <StyledSelect
                      id="t-status"
                      value={form.status}
                      onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as TenantStatus }))}
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {getTenantStatusLabel(st, isAr ? 'ar' : 'en')}
                        </option>
                      ))}
                    </StyledSelect>
                  </FormField>
                </GridItem>

                <GridItem colSpan={12} mdColSpan={4}>
                  <Label htmlFor="t-admin-name" required className="mb-1">
                    {isAr ? 'اسم مدير الشركة' : 'Admin Full Name'}
                  </Label>
                  <Input
                    id="t-admin-name"
                    required
                    value={form.admin_name}
                    onChange={(e) => setForm((p) => ({ ...p, admin_name: e.target.value }))}
                  />
                </GridItem>

                <GridItem colSpan={12} mdColSpan={4}>
                  <Label htmlFor="t-admin-email" required className="mb-1">
                    {isAr ? 'بريد المدير' : 'Admin Email'}
                  </Label>
                  <Input
                    id="t-admin-email"
                    type="email"
                    dir="ltr"
                    required
                    value={form.admin_email}
                    onChange={(e) => setForm((p) => ({ ...p, admin_email: e.target.value }))}
                  />
                </GridItem>

                <GridItem colSpan={12} mdColSpan={4}>
                  <Label htmlFor="t-admin-pass" required className="mb-1">
                    {isAr ? 'كلمة المرور' : 'Initial Password'}
                  </Label>
                  <Input
                    id="t-admin-pass"
                    type="password"
                    dir="ltr"
                    required
                    minLength={8}
                    value={form.admin_password}
                    onChange={(e) => setForm((p) => ({ ...p, admin_password: e.target.value }))}
                  />
                </GridItem>

                <GridItem colSpan={12}>
                  <Label className="mb-2">{isAr ? 'الوحدات المفعّلة للشركة' : 'Enabled Modules'}</Label>
                  <Grid cols={12} gap="sm">
                    {TENANT_FEATURE_KEYS.map((feat) => (
                      <GridItem key={feat.key} colSpan={12} smColSpan={6}>
                        <SwitchCard
                          title={isAr ? feat.labelAr : feat.labelEn}
                          checked={Boolean(form.features[feat.key])}
                          onCheckedChange={(checked) =>
                            setForm((p) => ({
                              ...p,
                              deployment_preset: 'custom',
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
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={creating} disabled={!slugCheck.valid}>
                {isAr ? 'تأسيس الشركة' : 'Provision Tenant'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Per-Tenant Modular Customization & Quotas Drawer (Sheet size="xl") */}
      <Sheet open={Boolean(editingTenant)} onOpenChange={(open) => !open && setEditingTenant(null)}>
        <SheetContent side="end" size="xl">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-brand-primary" />
              {editingTenant?.name}
            </SheetTitle>
            <SheetDescription dir="ltr">
              https://{editingTenant?.slug}.{baseDomain}
            </SheetDescription>
          </SheetHeader>
          <SheetBody className="space-y-6">
            {/* Lifecycle Status & Base Plan */}
            <Grid cols={12} gap="md">
              <GridItem colSpan={12} smColSpan={6}>
                <FormField htmlFor="edit-status" label={isAr ? 'حالة الاشتراك' : 'Lifecycle Status'}>
                  <StyledSelect
                    id="edit-status"
                    value={editState.status}
                    onChange={(e) =>
                      setEditState((prev) => ({ ...prev, status: e.target.value as TenantStatus }))
                    }
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {getTenantStatusLabel(st, isAr ? 'ar' : 'en')}
                      </option>
                    ))}
                  </StyledSelect>
                </FormField>
              </GridItem>

              <GridItem colSpan={12} smColSpan={6}>
                <FormField htmlFor="edit-plan" label={isAr ? 'الباقة المرتبطة' : 'Assigned Plan'}>
                  <StyledSelect
                    id="edit-plan"
                    value={editState.plan_id}
                    onChange={(e) => setEditState((prev) => ({ ...prev, plan_id: e.target.value }))}
                  >
                    <option value="">{isAr ? 'بدون باقة' : 'No plan'}</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {isAr ? p.name_ar : p.name_en}
                      </option>
                    ))}
                  </StyledSelect>
                </FormField>
              </GridItem>
            </Grid>

            {/* Quick Turnkey Deployment Preset Selector */}
            <div className="space-y-2.5 text-start">
              <Label>{isAr ? 'اختر قالب التشغيل السريع بضغطة زر' : 'One-Click Deployment Preset'}</Label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {DEPLOYMENT_PRESETS.map((preset) => {
                  const selected = editState.deployment_preset === preset.key;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      data-testid={`preset-card-${preset.key}`}
                      onClick={() => handleEditPresetSelect(preset.key)}
                      className={`rounded-xl border p-3 text-start transition-all cursor-pointer ${
                        selected
                          ? 'border-brand-primary bg-brand-primary-soft/50 ring-2 ring-brand-primary/20'
                          : 'border-edge-subtle bg-surface-card hover:border-edge-strong'
                      }`}
                    >
                      <p className="text-xs font-bold text-ink-primary">
                        {isAr ? preset.labelAr : preset.labelEn}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
                        {isAr ? preset.descriptionAr : preset.descriptionEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Granular Per-Tenant Module Overrides */}
            <div className="space-y-2.5 text-start">
              <Label>{isAr ? 'تشغيل وإيقاف الوحدات منفرداً لهذه الشركة' : 'Per-Tenant Module Overrides'}</Label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {TENANT_FEATURE_KEYS.map((feat) => (
                  <SwitchCard
                    key={feat.key}
                    data-testid={`feature-switch-${feat.key}`}
                    title={isAr ? feat.labelAr : feat.labelEn}
                    checked={Boolean(editState.feature_overrides[feat.key])}
                    onCheckedChange={(checked) => handleToggleEditFeature(feat.key, checked)}
                  />
                ))}
              </div>
            </div>

            {/* Per-Tenant Quota Overrides */}
            <div className="space-y-3 rounded-2xl border border-edge-subtle bg-surface-muted/35 p-4 text-start">
              <div>
                <p className="text-sm font-bold text-ink-primary">
                  {isAr ? 'تخصيص الحدود والاستهلاك لهذه الشركة' : 'Per-Tenant Quota Overrides'}
                </p>
                <p className="text-xs text-ink-secondary">
                  {isAr
                    ? 'اترك الحقل فارغاً لوراثة الحد الافتراضي للباقة المرتبطة.'
                    : 'Leave blank to inherit the assigned plan default limit.'}
                </p>
              </div>
              <Grid cols={12} gap="sm">
                <GridItem colSpan={6} smColSpan={3}>
                  <FormField htmlFor="q-users" label={isAr ? 'أقصى مستخدمين' : 'Max Users'}>
                    <Input
                      id="q-users"
                      type="number"
                      min="0"
                      dir="ltr"
                      value={editState.quota_max_users}
                      placeholder={String(inheritedPlan?.quotas?.max_users ?? 5)}
                      onChange={(e) => setEditState((p) => ({ ...p, quota_max_users: e.target.value }))}
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={6} smColSpan={3}>
                  <FormField htmlFor="q-branches" label={isAr ? 'أقصى فروع' : 'Max Branches'}>
                    <Input
                      id="q-branches"
                      type="number"
                      min="0"
                      dir="ltr"
                      value={editState.quota_max_branches}
                      placeholder={String(inheritedPlan?.quotas?.max_branches ?? 1)}
                      onChange={(e) => setEditState((p) => ({ ...p, quota_max_branches: e.target.value }))}
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={6} smColSpan={3}>
                  <FormField htmlFor="q-registers" label={isAr ? 'أقصى أجهزة كاشير' : 'Max Registers'}>
                    <Input
                      id="q-registers"
                      type="number"
                      min="0"
                      dir="ltr"
                      value={editState.quota_max_registers}
                      placeholder={String(inheritedPlan?.quotas?.max_registers ?? 1)}
                      onChange={(e) => setEditState((p) => ({ ...p, quota_max_registers: e.target.value }))}
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={6} smColSpan={3}>
                  <FormField htmlFor="q-storage" label={isAr ? 'التخزين (ميجابايت)' : 'Storage (MB)'}>
                    <Input
                      id="q-storage"
                      type="number"
                      min="0"
                      dir="ltr"
                      value={editState.quota_storage_mb}
                      placeholder={String(inheritedPlan?.quotas?.max_storage_mb ?? 2048)}
                      onChange={(e) => setEditState((p) => ({ ...p, quota_storage_mb: e.target.value }))}
                    />
                  </FormField>
                </GridItem>
              </Grid>
            </div>
          </SheetBody>
          <SheetFooter>
            <Button variant="outline" onClick={() => setEditingTenant(null)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button
              data-testid="save-tenant-customization"
              onClick={() => void handleSaveEdit()}
              loading={savingEdit}
            >
              {isAr ? 'حفظ التخصيص وتفعيله' : 'Save & Apply Customization'}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
