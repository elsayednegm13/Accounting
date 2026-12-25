import * as React from 'react';
import { Building2, Edit3, Plus, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  PageHeader,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { DocumentChatter } from '../components/DocumentChatter';
import { useTenantAuth } from '../context/TenantAuthContext';
import { tenantApi, type TenantBranch } from '../lib/api';

interface BranchFormState {
  code: string;
  name_ar: string;
  name_en: string;
  city: string;
  phone: string;
  email: string;
  address_ar: string;
  address_en: string;
  is_main: boolean;
  is_active: boolean;
}

const EMPTY_FORM: BranchFormState = {
  code: '',
  name_ar: '',
  name_en: '',
  city: '',
  phone: '',
  email: '',
  address_ar: '',
  address_en: '',
  is_main: false,
  is_active: true,
};

export function BranchesPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const { hasPermission, isReadOnly, refreshBootstrap } = useTenantAuth();
  const isAr = direction === 'rtl';

  const canManage = hasPermission('branches.manage') && !isReadOnly;

  const [branches, setBranches] = React.useState<TenantBranch[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<TenantBranch | null>(null);
  const [form, setForm] = React.useState<BranchFormState>(EMPTY_FORM);
  const [saving, setSaving] = React.useState(false);
  const [selectedBranch, setSelectedBranch] = React.useState<TenantBranch | null>(null);

  const fetchBranches = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await tenantApi.listBranches();
      setBranches(res.branches);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل الفروع' : 'Failed to load branches');
    } finally {
      setLoading(false);
    }
  }, [isAr]);

  React.useEffect(() => {
    void fetchBranches();
  }, [fetchBranches]);

  const openCreate = (): void => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (branch: TenantBranch): void => {
    setEditing(branch);
    setForm({
      code: branch.code,
      name_ar: branch.name_ar,
      name_en: branch.name_en,
      city: branch.city ?? '',
      phone: branch.phone ?? '',
      email: branch.email ?? '',
      address_ar: branch.address_ar ?? '',
      address_en: branch.address_en ?? '',
      is_main: branch.is_main,
      is_active: branch.is_active,
    });
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        code: form.code.trim(),
        name_ar: form.name_ar.trim(),
        name_en: form.name_en.trim(),
        city: form.city.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address_ar: form.address_ar.trim() || null,
        address_en: form.address_en.trim() || null,
        is_main: form.is_main,
        is_active: form.is_active,
      };
      if (editing) {
        await tenantApi.updateBranch(editing.id, payload);
        notify.success(isAr ? 'تم تحديث بيانات الفرع' : 'Branch updated');
      } else {
        await tenantApi.createBranch(payload);
        notify.success(isAr ? 'تم إضافة الفرع بنجاح' : 'Branch created');
      }
      setDialogOpen(false);
      await fetchBranches();
      await refreshBootstrap();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ الفرع' : 'Could not save branch');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (branch: TenantBranch): Promise<void> => {
    try {
      await tenantApi.deleteBranch(branch.id);
      notify.success(isAr ? 'تم حذف الفرع' : 'Branch deleted');
      if (selectedBranch?.id === branch.id) {
        setSelectedBranch(null);
      }
      await fetchBranches();
      await refreshBootstrap();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حذف الفرع' : 'Delete failed');
    }
  };

  const columns: Array<DataTableColumn<TenantBranch>> = [
    {
      key: 'code',
      header: isAr ? 'الرمز' : 'Code',
      sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-semibold">{row.code}</span>
          {row.is_main && <Badge variant="info">{isAr ? 'رئيسي' : 'Main'}</Badge>}
        </div>
      ),
    },
    {
      key: 'name_ar',
      header: isAr ? 'اسم الفرع' : 'Branch Name',
      sortable: true,
      cell: (row) => (
        <div>
          <p className="font-medium text-ink-primary">{isAr ? row.name_ar : row.name_en}</p>
          <p className="text-xs text-ink-muted">{isAr ? row.name_en : row.name_ar}</p>
        </div>
      ),
    },
    {
      key: 'city',
      header: isAr ? 'المدينة' : 'City',
      sortable: true,
      accessor: (row) => row.city ?? '—',
    },
    {
      key: 'is_active',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => (
        <Badge variant={row.is_active ? 'success' : 'default'}>
          {row.is_active ? (isAr ? 'نشط' : 'Active') : isAr ? 'موقوف' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: isAr ? 'إجراءات' : 'Actions',
      cell: (row) => (
        <div
          className="flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Button variant="ghost" size="sm" onClick={() => setSelectedBranch(row)}>
            <Building2 className="h-3.5 w-3.5" />
            <span>{isAr ? 'التفاصيل و Chatter' : 'Details'}</span>
          </Button>
          {canManage && (
            <>
              <Button variant="ghost" size="sm" onClick={() => openEdit(row)} aria-label="Edit branch">
                <Edit3 className="h-3.5 w-3.5" />
              </Button>
              {!row.is_main && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleDelete(row)}
                  aria-label="Delete branch"
                  className="text-red-600 dark:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={isAr ? 'إدارة الفروع' : 'Branches'}
        subtitle={
          isAr
            ? 'فروع الشركة معزولة بالكامل مع سجل ملاحظات ومرفقات (Odoo Chatter) لكل فرع'
            : 'Company branches with integrated Odoo-style Document Chatter per branch'
        }
        actions={
          canManage && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'إضافة فرع جديد' : 'Add Branch'}</span>
            </Button>
          )
        }
      />

      <DataTable
        columns={columns}
        data={branches}
        getRowKey={(row) => row.id}
        loading={loading}
        searchPlaceholder={isAr ? 'ابحث باسم أو رمز الفرع...' : 'Search branches...'}
        emptyTitle={isAr ? 'لا توجد فروع بعد' : 'No branches found'}
        onRowClick={(row) => setSelectedBranch(row)}
      />

      {/* Create / Edit Branch Dialog (with strict Flex-Scroll chain via DialogBody) */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? isAr
                  ? 'تعديل بيانات الفرع'
                  : 'Edit Branch'
                : isAr
                  ? 'إضافة فرع جديد'
                  : 'Create New Branch'}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="br-code" required>
                  {isAr ? 'رمز الفرع' : 'Branch Code'}
                </Label>
                <Input
                  id="br-code"
                  dir="ltr"
                  placeholder="RYD-02"
                  value={form.code}
                  onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="br-city">{isAr ? 'المدينة' : 'City'}</Label>
                <Input
                  id="br-city"
                  value={form.city}
                  onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="br-name-ar" required>
                  {isAr ? 'الاسم (عربي)' : 'Name (Arabic)'}
                </Label>
                <Input
                  id="br-name-ar"
                  value={form.name_ar}
                  onChange={(e) => setForm((p) => ({ ...p, name_ar: e.target.value }))}
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="br-name-en" required>
                  {isAr ? 'الاسم (إنجليزي)' : 'Name (English)'}
                </Label>
                <Input
                  id="br-name-en"
                  dir="ltr"
                  value={form.name_en}
                  onChange={(e) => setForm((p) => ({ ...p, name_en: e.target.value }))}
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="br-phone">{isAr ? 'رقم الهاتف' : 'Phone'}</Label>
                <Input
                  id="br-phone"
                  dir="ltr"
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="br-email">{isAr ? 'البريد الإلكتروني' : 'Email'}</Label>
                <Input
                  id="br-email"
                  type="email"
                  dir="ltr"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                />
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="br-addr-ar">{isAr ? 'العنوان (عربي)' : 'Address (Arabic)'}</Label>
                <Input
                  id="br-addr-ar"
                  value={form.address_ar}
                  onChange={(e) => setForm((p) => ({ ...p, address_ar: e.target.value }))}
                />
              </div>

              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_main}
                  onChange={(e) => setForm((p) => ({ ...p, is_main: e.target.checked }))}
                  className="h-4 w-4 accent-brand-primary"
                />
                <span>{isAr ? 'تعيين كفرع رئيسي' : 'Set as Main Branch'}</span>
              </label>

              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                  className="h-4 w-4 accent-brand-primary"
                />
                <span>{isAr ? 'فرع نشط' : 'Active Branch'}</span>
              </label>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>
                {isAr ? 'حفظ' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Branch Details Sheet + Integrated Odoo DocumentChatter */}
      <Sheet open={selectedBranch !== null} onOpenChange={(open) => !open && setSelectedBranch(null)}>
        <SheetContent side="end" className="w-full sm:max-w-xl">
          {selectedBranch && (
            <>
              <SheetHeader>
                <SheetTitle>{isAr ? selectedBranch.name_ar : selectedBranch.name_en}</SheetTitle>
                <SheetDescription>
                  {selectedBranch.code} {selectedBranch.city ? `• ${selectedBranch.city}` : ''}
                </SheetDescription>
              </SheetHeader>
              <SheetBody className="flex flex-col gap-5">
                <div className="grid grid-cols-2 gap-3 rounded-brand border border-edge-subtle bg-surface-card p-3.5 text-sm text-start">
                  <div>
                    <p className="text-xs text-ink-muted">{isAr ? 'الهاتف' : 'Phone'}</p>
                    <p className="font-medium tabular-nums">{selectedBranch.phone || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-ink-muted">{isAr ? 'البريد' : 'Email'}</p>
                    <p className="font-medium">{selectedBranch.email || '—'}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-xs text-ink-muted">{isAr ? 'العنوان' : 'Address'}</p>
                    <p className="font-medium">
                      {(isAr ? selectedBranch.address_ar : selectedBranch.address_en) || '—'}
                    </p>
                  </div>
                </div>

                <DocumentChatter
                  entityType="branch"
                  entityId={selectedBranch.id}
                  isReadOnly={isReadOnly}
                  canUploadFiles={hasPermission('files.upload')}
                />
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
