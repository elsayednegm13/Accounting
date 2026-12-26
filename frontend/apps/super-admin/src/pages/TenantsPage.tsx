import * as React from 'react';
import { AlertTriangle, Building2, CheckCircle2, Plus, Settings2 } from 'lucide-react';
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
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import {
  ApiError,
  getBaseDomain,
  superAdminApi,
  TENANT_FEATURE_KEYS,
  validateTenantSlug,
  type PlanRecord,
  type TenantRecord,
  type TenantStatus,
} from '../lib/api';

const STATUS_OPTIONS: TenantStatus[] = ['trial', 'active', 'grace', 'readonly', 'suspended'];

export function TenantsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const baseDomain = getBaseDomain();

  const [tenants, setTenants] = React.useState<TenantRecord[]>([]);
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
    locale: 'ar',
    currency: 'SAR',
    admin_name: '',
    admin_email: '',
    admin_password: '',
    features: {
      accounting_core: true,
      pos_retail: false,
      pos_fnb: false,
      inventory: false,
      internal_chat: true,
      custom_print_templates: true,
      excel_io: true,
    } as Record<string, boolean>,
  });

  // Manage Tenant Sheet state
  const [editingTenant, setEditingTenant] = React.useState<TenantRecord | null>(null);
  const [savingEdit, setSavingEdit] = React.useState(false);
  const [editState, setEditState] = React.useState<{
    status: TenantStatus;
    plan_id: string;
    features: Record<string, boolean>;
  }>({ status: 'active', plan_id: '', features: {} });

  const loadAll = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const [tRes, pRes] = await Promise.all([
        superAdminApi.listTenants(statusFilter ? { status: statusFilter } : undefined),
        superAdminApi.listPlans(),
      ]);
      setTenants(tRes.tenants);
      setPlans(pRes.plans);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load tenants');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const slugCheck = React.useMemo(() => validateTenantSlug(form.slug), [form.slug]);

  const handlePlanChangeOnCreate = (planId: string): void => {
    const selected = plans.find((p) => p.id === planId);
    setForm((prev) => ({
      ...prev,
      plan_id: planId,
      features: selected?.features ? { ...prev.features, ...selected.features } : prev.features,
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
    setEditingTenant(tenant);
    setEditState({
      status: tenant.status,
      plan_id: tenant.plan_id ?? '',
      features: { ...tenant.features },
    });
  };

  const handleSaveEdit = async (): Promise<void> => {
    if (!editingTenant) return;
    setSavingEdit(true);
    try {
      await superAdminApi.updateTenant(editingTenant.id, {
        status: editState.status,
        plan_id: editState.plan_id || null,
        features: editState.features,
      });
      notify.success(isAr ? 'تم تحديث بيانات الشركة وتفعيل التغييرات فوراً' : 'Tenant updated successfully');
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
        const enabled = TENANT_FEATURE_KEYS.filter((f) => Boolean(row.features?.[f.key]));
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
        <Button variant="outline" size="sm" onClick={() => openManageDrawer(row)}>
          <Settings2 className="h-3.5 w-3.5" />
          {isAr ? 'تخصيص' : 'Configure'}
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={isAr ? 'إدارة الشركات المشتركة' : 'Tenants Management'}
        subtitle={
          isAr
            ? 'تأسيس الشركات الجديدة، التحكم بحالة الاشتراك ودورة الحياة، وتخصيص وحدات نقاط البيع والمخزون.'
            : 'Provision companies, manage tenant lifecycle states, and override modular features.'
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
              onClick={() => setStatusFilter(st)}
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
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label={isAr ? 'تصفية حسب الحالة' : 'Filter by status'}
            className="h-9 rounded-brand border border-edge-strong bg-surface-card px-3 text-xs text-ink-primary"
          >
            <option value="">{isAr ? 'جميع الحالات' : 'All Statuses'}</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {getTenantStatusLabel(st, isAr ? 'ar' : 'en')}
              </option>
            ))}
          </select>
        }
      >
        <DataTable
          columns={columns}
          data={tenants}
          getRowKey={(r) => r.id}
          loading={loading}
          searchPlaceholder={isAr ? 'ابحث باسم الشركة أو النطاق...' : 'Search company or slug...'}
          emptyTitle={isAr ? 'لا توجد شركات مطابقة' : 'No tenants found'}
        />
      </SectionCard>

      {/* Provision New Tenant Dialog (Flex-Scroll Compliant) */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-brand-primary" />
              {isAr ? 'تأسيس شركة جديدة' : 'Provision New Tenant'}
            </DialogTitle>
            <DialogDescription>
              {isAr
                ? 'ينشئ الشركة ومديرها الأول ببيئة معزولة بالكامل مع فحص النطاقات المحجوزة وإرسال بريد الترحيب.'
                : 'Creates the tenant and initial admin user in an isolated workspace with reserved-address checks.'}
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

                <GridItem colSpan={12} mdColSpan={6}>
                  <Label htmlFor="t-plan" className="mb-1">
                    {isAr ? 'الباقة' : 'Subscription Plan'}
                  </Label>
                  <select
                    id="t-plan"
                    value={form.plan_id}
                    onChange={(e) => handlePlanChangeOnCreate(e.target.value)}
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                  >
                    <option value="">{isAr ? '— بدون باقة محددة —' : '— Select Plan —'}</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {isAr ? p.name_ar : p.name_en} ({p.price_monthly} {p.currency})
                      </option>
                    ))}
                  </select>
                </GridItem>

                <GridItem colSpan={12} mdColSpan={6}>
                  <Label htmlFor="t-status" className="mb-1">
                    {isAr ? 'الحالة الابتدائية' : 'Initial Status'}
                  </Label>
                  <select
                    id="t-status"
                    value={form.status}
                    onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as TenantStatus }))}
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {getTenantStatusLabel(st, isAr ? 'ar' : 'en')}
                      </option>
                    ))}
                  </select>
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
                  <Grid cols={12} gap="xs">
                    {TENANT_FEATURE_KEYS.map((feat) => (
                      <GridItem key={feat.key} colSpan={12} smColSpan={6}>
                        <label className="flex items-center gap-2 rounded-brand border border-edge-subtle bg-surface-muted/40 px-3 py-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(form.features[feat.key])}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                features: { ...p.features, [feat.key]: e.target.checked },
                              }))
                            }
                            className="h-4 w-4 accent-brand-primary"
                          />
                          <span>{isAr ? feat.labelAr : feat.labelEn}</span>
                        </label>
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

      {/* Manage Tenant Drawer (Sheet) */}
      <Sheet open={Boolean(editingTenant)} onOpenChange={(open) => !open && setEditingTenant(null)}>
        <SheetContent side="end" size="xl">
          <SheetHeader>
            <SheetTitle>{editingTenant?.name}</SheetTitle>
            <SheetDescription dir="ltr">
              https://{editingTenant?.slug}.{baseDomain}
            </SheetDescription>
          </SheetHeader>
          <SheetBody className="flex flex-col gap-4">
            <div>
              <Label htmlFor="edit-status" className="mb-1.5">
                {isAr ? 'حالة الاشتراك' : 'Lifecycle Status'}
              </Label>
              <select
                id="edit-status"
                value={editState.status}
                onChange={(e) =>
                  setEditState((prev) => ({ ...prev, status: e.target.value as TenantStatus }))
                }
                className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="edit-plan" className="mb-1.5">
                {isAr ? 'الباقة المرتبطة' : 'Assigned Plan'}
              </Label>
              <select
                id="edit-plan"
                value={editState.plan_id}
                onChange={(e) => setEditState((prev) => ({ ...prev, plan_id: e.target.value }))}
                className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-3 text-sm text-ink-primary"
              >
                <option value="">{isAr ? 'بدون باقة' : 'No plan'}</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {isAr ? p.name_ar : p.name_en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label className="mb-2">{isAr ? 'تخصيص الوحدات المفعّلة' : 'Module Overrides'}</Label>
              <div className="flex flex-col gap-2">
                {TENANT_FEATURE_KEYS.map((feat) => (
                  <label
                    key={feat.key}
                    className="flex items-center justify-between rounded-brand border border-edge-subtle px-3 py-2 text-xs cursor-pointer"
                  >
                    <span>{isAr ? feat.labelAr : feat.labelEn}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(editState.features[feat.key])}
                      onChange={(e) =>
                        setEditState((prev) => ({
                          ...prev,
                          features: { ...prev.features, [feat.key]: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 accent-brand-primary"
                    />
                  </label>
                ))}
              </div>
            </div>
          </SheetBody>
          <SheetFooter>
            <Button variant="outline" onClick={() => setEditingTenant(null)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button onClick={() => void handleSaveEdit()} loading={savingEdit}>
              {isAr ? 'حفظ التغييرات' : 'Save Changes'}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
