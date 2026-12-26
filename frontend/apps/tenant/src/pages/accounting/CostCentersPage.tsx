import * as React from 'react';
import { Building2, Plus, RefreshCw, Tags, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  KpiCard,
  Label,
  PageHeader,
  SectionCard,
  Textarea,
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { useTenantAuth } from '../../context/TenantAuthContext';
import { tenantApi, type CostCenterDto, type TenantBranch } from '../../lib/api';

export function CostCentersPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const { hasPermission, isReadOnly } = useTenantAuth();
  const canManage = hasPermission('accounting.cost_centers.manage') && !isReadOnly;

  const [costCenters, setCostCenters] = React.useState<CostCenterDto[]>([]);
  const [branches, setBranches] = React.useState<TenantBranch[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CostCenterDto | null>(null);
  const [code, setCode] = React.useState('');
  const [nameAr, setNameAr] = React.useState('');
  const [nameEn, setNameEn] = React.useState('');
  const [branchId, setBranchId] = React.useState('');
  const [parentId, setParentId] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [ccRes, brRes] = await Promise.all([
        tenantApi.listCostCenters(),
        tenantApi.listBranches().catch(() => ({ branches: [] })),
      ]);
      setCostCenters(ccRes.cost_centers);
      setBranches(brRes.branches);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل مراكز التكلفة' : 'Failed to load cost centers');
    } finally {
      setLoading(false);
    }
  }, [isAr]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreate = (): void => {
    setEditing(null);
    setCode('');
    setNameAr('');
    setNameEn('');
    setBranchId('');
    setParentId('');
    setDescription('');
    setDialogOpen(true);
  };

  const openEdit = (cc: CostCenterDto): void => {
    setEditing(cc);
    setCode(cc.code);
    setNameAr(cc.name_ar);
    setNameEn(cc.name_en);
    setBranchId(cc.branch_id ?? '');
    setParentId(cc.parent_id ?? '');
    setDescription(cc.description ?? '');
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        code: code.trim(),
        name_ar: nameAr.trim(),
        name_en: nameEn.trim() || nameAr.trim(),
        branch_id: branchId || null,
        parent_id: parentId || null,
        description: description.trim() || null,
      };
      if (editing) {
        await tenantApi.updateCostCenter(editing.id, payload);
        notify.success(isAr ? 'تم تحديث مركز التكلفة بنجاح' : 'Cost center updated');
      } else {
        await tenantApi.createCostCenter(payload);
        notify.success(isAr ? 'تم إنشاء مركز التكلفة بنجاح' : 'Cost center created');
      }
      setDialogOpen(false);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ مركز التكلفة' : 'Failed to save cost center');
    } finally {
      setSaving(false);
    }
  };

  const columns: DataTableColumn<CostCenterDto>[] = [
    {
      key: 'code',
      header: isAr ? 'الرمز' : 'Code',
      accessor: (r) => r.code,
      cell: (r) => <span className="font-mono text-xs font-bold text-ink-primary">{r.code}</span>,
    },
    {
      key: 'name',
      header: isAr ? 'اسم مركز التكلفة' : 'Cost Center Name',
      accessor: (r) => `${r.name_ar} ${r.name_en}`,
      cell: (r) => (
        <div className="text-start">
          <p className="font-semibold text-ink-primary">{isAr ? r.name_ar : r.name_en}</p>
          {r.description && <p className="text-xs text-ink-muted">{r.description}</p>}
        </div>
      ),
    },
    {
      key: 'branch',
      header: isAr ? 'الفرع المرتبط' : 'Linked Branch',
      cell: (r) =>
        r.branch ? (
          <Badge variant="info">{isAr ? r.branch.name_ar : r.branch.name_en}</Badge>
        ) : (
          <span className="text-xs text-ink-muted">{isAr ? 'عام لكل الفروع' : 'All Branches'}</span>
        ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (r) => (
        <Badge dot variant={r.is_active ? 'success' : 'default'}>
          {r.is_active ? (isAr ? 'نشط' : 'Active') : isAr ? 'معطّل' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: isAr ? 'إجراءات' : 'Actions',
      numeric: true,
      cell: (r) =>
        canManage ? (
          <div className="flex items-center justify-end gap-1">
            <Button size="sm" variant="ghost" onClick={() => openEdit(r)}>
              {isAr ? 'تعديل' : 'Edit'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-rose-600"
              onClick={async () => {
                try {
                  await tenantApi.deleteCostCenter(r.id);
                  notify.success(isAr ? 'تم حذف مركز التكلفة' : 'Cost center deleted');
                  await loadAll();
                } catch (err) {
                  notify.error(err instanceof Error ? err.message : isAr ? 'تعذر الحذف' : 'Delete failed');
                }
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'مراكز التكلفة وقياس الربحية' : 'Cost Centers & Profitability'}
        subtitle={
          isAr
            ? 'قسّم الإيرادات والمصروفات حسب المشاريع أو الأقسام أو قنوات البيع لتحليل صافي الربح في قائمة الدخل.'
            : 'Tag revenues and expenses by department, project, or channel to filter Income Statement profitability.'
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void loadAll()} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </Button>
            {canManage && (
              <Button size="sm" data-testid="new-cc-btn" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'مركز تكلفة جديد' : 'New Cost Center'}</span>
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard title={isAr ? 'إجمالي مراكز التكلفة' : 'Total Centers'} value={String(costCenters.length)} icon={<Tags className="h-5 w-5" />} accentTone="brand" />
        <KpiCard
          title={isAr ? 'مرتبطة بفروع محددة' : 'Branch-Linked'}
          value={String(costCenters.filter((c) => Boolean(c.branch_id)).length)}
          icon={<Building2 className="h-5 w-5" />}
          accentTone="sky"
        />
      </div>

      <SectionCard title={isAr ? 'دليل مراكز التكلفة' : 'Cost Centers Directory'}>
        {costCenters.length === 0 && !loading ? (
          <EmptyState
            icon={<Tags className="h-8 w-8" />}
            title={isAr ? 'لا توجد مراكز تكلفة بعد' : 'No cost centers yet'}
            description={isAr ? 'أضف أول مركز تكلفة (مثل المعارض أو المتجر الإلكتروني) لقياس ربحيته بدقة.' : 'Create your first cost center.'}
          />
        ) : (
          <DataTable data={costCenters} columns={columns} getRowKey={(r) => r.id} loading={loading} />
        )}
      </SectionCard>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? (isAr ? 'تعديل مركز التكلفة' : 'Edit Cost Center') : isAr ? 'إضافة مركز تكلفة جديد' : 'Create Cost Center'}
            </DialogTitle>
            <DialogDescription>
              {isAr ? 'يمكن ربط مركز التكلفة بفرع معين أو إتاحته لجميع الفروع في الفواتير والمصروفات والقيود.' : 'Optionally link to a branch or use company-wide.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSave(e)} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="cc-code" required>{isAr ? 'الرمز' : 'Code'}</Label>
                  <Input id="cc-code" value={code} onChange={(e) => setCode(e.target.value)} required dir="ltr" placeholder="CC-RETAIL" className="mt-1" />
                </div>
                <div>
                  <Label htmlFor="cc-branch">{isAr ? 'الفرع المرتبط (اختياري)' : 'Linked Branch'}</Label>
                  <select
                    id="cc-branch"
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="mt-1 flex h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    <option value="">{isAr ? 'عام لكل الفروع' : 'All Branches'}</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{isAr ? b.name_ar : b.name_en}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="cc-name-ar" required>{isAr ? 'الاسم بالعربية' : 'Arabic Name'}</Label>
                  <Input id="cc-name-ar" value={nameAr} onChange={(e) => setNameAr(e.target.value)} required className="mt-1" />
                </div>
                <div>
                  <Label htmlFor="cc-name-en">{isAr ? 'الاسم بالإنجليزية' : 'English Name'}</Label>
                  <Input id="cc-name-en" value={nameEn} onChange={(e) => setNameEn(e.target.value)} dir="ltr" className="mt-1" />
                </div>
              </div>
              <div>
                <Label htmlFor="cc-parent">{isAr ? 'المركز الأب (اختياري)' : 'Parent Center'}</Label>
                <select
                  id="cc-parent"
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                  className="mt-1 flex h-10 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                >
                  <option value="">{isAr ? 'مركز رئيسي (بدون أب)' : 'Top-level center'}</option>
                  {costCenters
                    .filter((c) => c.id !== editing?.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>{c.code} — {isAr ? c.name_ar : c.name_en}</option>
                    ))}
                </select>
              </div>
              <div>
                <Label htmlFor="cc-desc">{isAr ? 'الوصف' : 'Description'}</Label>
                <Textarea id="cc-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" data-testid="save-cc-btn" loading={saving}>
                {isAr ? 'حفظ مركز التكلفة' : 'Save Cost Center'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
