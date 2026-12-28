import * as React from 'react';
import { Building2, Edit3, Shield, UserPlus, Users } from 'lucide-react';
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
  FormField,
  Input,
  Label,
  PageHeader,
  SectionCard,
  StyledSelect,
  Switch,
  SwitchCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { useTenantAuth } from '../context/TenantAuthContext';
import {
  tenantApi,
  type PermissionGroupDto,
  type TenantBranch,
  type TenantQuotaSummary,
  type TenantRoleDto,
  type TenantUserDto,
} from '../lib/api';

export function TeamPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const { bootstrap, hasPermission, isReadOnly, refreshBootstrap } = useTenantAuth();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;

  const canManageUsers = hasPermission('users.manage') && !isReadOnly;
  const canViewRoles = hasPermission('roles.view');
  const canManageRoles = hasPermission('roles.manage') && !isReadOnly;

  const [users, setUsers] = React.useState<TenantUserDto[]>([]);
  const [quotas, setQuotas] = React.useState<TenantQuotaSummary | null>(bootstrap?.quotas ?? null);
  const [roles, setRoles] = React.useState<TenantRoleDto[]>([]);
  const [permGroups, setPermGroups] = React.useState<PermissionGroupDto[]>([]);
  const [branches, setBranches] = React.useState<TenantBranch[]>([]);
  const [loading, setLoading] = React.useState(true);

  // User dialog
  const [userDialogOpen, setUserDialogOpen] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<TenantUserDto | null>(null);
  const [userName, setUserName] = React.useState('');
  const [userEmail, setUserEmail] = React.useState('');
  const [userPassword, setUserPassword] = React.useState('');
  const [userJobTitle, setUserJobTitle] = React.useState('');
  const [userBranchId, setUserBranchId] = React.useState('');
  const [userBranchAccessMode, setUserBranchAccessMode] = React.useState<'all' | 'assigned'>('all');
  const [userAssignedBranchIds, setUserAssignedBranchIds] = React.useState<string[]>([]);
  const [userRoleIds, setUserRoleIds] = React.useState<string[]>([]);
  const [savingUser, setSavingUser] = React.useState(false);

  // Role dialog
  const [roleDialogOpen, setRoleDialogOpen] = React.useState(false);
  const [editingRole, setEditingRole] = React.useState<TenantRoleDto | null>(null);
  const [roleCode, setRoleCode] = React.useState('');
  const [roleNameAr, setRoleNameAr] = React.useState('');
  const [roleNameEn, setRoleNameEn] = React.useState('');
  const [rolePerms, setRolePerms] = React.useState<string[]>([]);
  const [savingRole, setSavingRole] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [usersRes, branchesRes] = await Promise.all([
        tenantApi.listUsers(),
        hasPermission('branches.view') ? tenantApi.listBranches() : Promise.resolve({ branches: [] }),
      ]);
      setUsers(usersRes.users);
      setQuotas(usersRes.quotas);
      setBranches(branchesRes.branches);

      if (canViewRoles) {
        const [rolesRes, permsRes] = await Promise.all([
          tenantApi.listRoles(),
          tenantApi.listPermissions(),
        ]);
        setRoles(rolesRes.roles);
        setPermGroups(permsRes.groups);
      }
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل بيانات الفريق' : 'Failed to load team');
    } finally {
      setLoading(false);
    }
  }, [canViewRoles, hasPermission]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openInviteDialog = (): void => {
    setEditingUser(null);
    setUserName('');
    setUserEmail('');
    setUserPassword('');
    setUserJobTitle('');
    setUserBranchId(branches[0]?.id ?? '');
    setUserBranchAccessMode('all');
    setUserAssignedBranchIds(branches[0] ? [branches[0].id] : []);
    const defaultRole = roles.find((r) => r.code === 'accountant') ?? roles[0];
    setUserRoleIds(defaultRole ? [defaultRole.id] : []);
    setUserDialogOpen(true);
  };

  const openEditUser = (u: TenantUserDto): void => {
    setEditingUser(u);
    setUserName(u.name);
    setUserEmail(u.email);
    setUserPassword('');
    setUserJobTitle(u.job_title ?? '');
    setUserBranchId(u.default_branch_id ?? '');
    const mode = u.branch_access_mode === 'assigned' ? 'assigned' : 'all';
    setUserBranchAccessMode(mode);
    const assignedIds = (u.assigned_branches ?? []).map((b) => b.id);
    setUserAssignedBranchIds(
      assignedIds.length > 0
        ? assignedIds
        : u.default_branch_id
          ? [u.default_branch_id]
          : branches[0]
            ? [branches[0].id]
            : []
    );
    setUserRoleIds(u.roles.map((r) => r.id));
    setUserDialogOpen(true);
  };

  const toggleAssignedBranch = (branchId: string, checked: boolean): void => {
    setUserAssignedBranchIds((prev) => {
      const next = checked
        ? Array.from(new Set([...prev, branchId]))
        : prev.filter((id) => id !== branchId);
      if (checked && !userBranchId) {
        setUserBranchId(branchId);
      } else if (!checked && userBranchId === branchId) {
        setUserBranchId(next[0] ?? '');
      }
      return next;
    });
  };

  const handleSaveUser = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (userRoleIds.length === 0) {
      notify.error(isAr ? 'اختر دوراً واحداً على الأقل' : 'Select at least one role');
      return;
    }
    if (userBranchAccessMode === 'assigned' && userAssignedBranchIds.length === 0) {
      notify.error(
        isAr
          ? 'اختر فرعاً واحداً على الأقل للموظف المقيد بفروع محددة'
          : 'Select at least one branch for assigned branch scope'
      );
      return;
    }

    const effectiveDefaultBranch =
      userBranchAccessMode === 'assigned'
        ? userAssignedBranchIds.includes(userBranchId)
          ? userBranchId
          : userAssignedBranchIds[0] ?? null
        : userBranchId || null;

    setSavingUser(true);
    try {
      if (editingUser) {
        await tenantApi.updateUser(editingUser.id, {
          name: userName.trim(),
          job_title: userJobTitle.trim() || undefined,
          default_branch_id: effectiveDefaultBranch,
          branch_access_mode: userBranchAccessMode,
          assigned_branch_ids: userBranchAccessMode === 'assigned' ? userAssignedBranchIds : [],
          role_ids: userRoleIds,
        });
        notify.success(isAr ? 'تم تحديث بيانات الموظف وصلاحياته ونطاق فروعه' : 'Team member updated');
      } else {
        await tenantApi.createUser({
          name: userName.trim(),
          email: userEmail.trim(),
          password: userPassword,
          job_title: userJobTitle.trim() || undefined,
          default_branch_id: effectiveDefaultBranch,
          branch_access_mode: userBranchAccessMode,
          assigned_branch_ids: userBranchAccessMode === 'assigned' ? userAssignedBranchIds : [],
          role_ids: userRoleIds,
        });
        notify.success(isAr ? 'تم إنشاء الموظف وإرسال الدعوة بالبريد' : 'Member created & invite email queued');
      }
      setUserDialogOpen(false);
      await loadAll();
      await refreshBootstrap();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ الموظف' : 'Failed to save member');
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleUserActive = async (u: TenantUserDto): Promise<void> => {
    try {
      await tenantApi.updateUser(u.id, { is_active: !u.is_active });
      notify.success(isAr ? 'تم تحديث حالة الموظف' : 'Member status updated');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر التحديث' : 'Update failed');
    }
  };

  const openCreateRole = (): void => {
    setEditingRole(null);
    setRoleCode('');
    setRoleNameAr('');
    setRoleNameEn('');
    setRolePerms(['branches.view', 'chat.access', 'files.upload']);
    setRoleDialogOpen(true);
  };

  const openEditRole = (role: TenantRoleDto): void => {
    setEditingRole(role);
    setRoleCode(role.code);
    setRoleNameAr(role.name_ar);
    setRoleNameEn(role.name_en);
    setRolePerms([...role.permissions]);
    setRoleDialogOpen(true);
  };

  const togglePerm = (code: string): void => {
    setRolePerms((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]
    );
  };

  const handleSaveRole = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSavingRole(true);
    try {
      if (editingRole) {
        await tenantApi.updateRole(editingRole.id, {
          name_ar: roleNameAr.trim(),
          name_en: roleNameEn.trim(),
          permissions: rolePerms,
        });
        notify.success(
          isAr ? 'تم تحديث الدور وتفعيل الصلاحيات الجديدة فوراً' : 'Role updated & permissions refreshed'
        );
      } else {
        await tenantApi.createRole({
          code: roleCode.trim().toLowerCase(),
          name_ar: roleNameAr.trim(),
          name_en: roleNameEn.trim(),
          permissions: rolePerms,
        });
        notify.success(isAr ? 'تم إنشاء الدور بنجاح' : 'Custom role created');
      }
      setRoleDialogOpen(false);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ الدور' : 'Could not save role');
    } finally {
      setSavingRole(false);
    }
  };

  const avatarPalette = [
    'linear-gradient(135deg, #0F766E, #0284C7)',
    'linear-gradient(135deg, #059669, #0D9488)',
    'linear-gradient(135deg, #2563EB, #4F46E5)',
    'linear-gradient(135deg, #D97706, #EA580C)',
    'linear-gradient(135deg, #7C3AED, #2563EB)',
  ];

  const getAvatarBg = (name: string): string => {
    const hash = Array.from(name).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    return avatarPalette[hash % avatarPalette.length] ?? avatarPalette[0]!;
  };

  const userColumns: Array<DataTableColumn<TenantUserDto>> = [
    {
      key: 'name',
      header: isAr ? 'الموظف' : 'Member',
      sortable: true,
      cell: (u) => {
        const initials = u.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w.charAt(0).toUpperCase())
          .join('');
        return (
          <div className="flex items-center gap-3">
            <div
              style={{ background: getAvatarBg(u.name) }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-xs ring-1 ring-black/5"
            >
              {initials || 'U'}
            </div>
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink-primary">{u.name}</p>
              <p className="truncate text-xs text-ink-muted" dir="ltr">
                {u.email}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'roles',
      header: isAr ? 'الأدوار' : 'Roles',
      cell: (u) => (
        <div className="flex flex-wrap gap-1">
          {u.roles.map((r) => (
            <Badge key={r.id} variant="info">
              {isAr ? r.name_ar : r.name_en}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: 'branch_scope',
      header: isAr ? 'نطاق الفروع' : 'Branch Scope',
      cell: (u) => {
        if (u.branch_access_mode === 'assigned') {
          const list = u.assigned_branches && u.assigned_branches.length > 0
            ? u.assigned_branches
            : u.default_branch
              ? [u.default_branch]
              : [];
          return (
            <div className="flex flex-wrap gap-1">
              {list.map((b) => (
                <Badge key={b.id} variant="warning" className="text-[11px]">
                  {isAr ? b.name_ar : b.name_en}
                </Badge>
              ))}
            </div>
          );
        }
        return (
          <Badge variant="brand" className="text-[11px]">
            {isAr ? 'جميع الفروع' : 'All Branches'}
          </Badge>
        );
      },
    },
    {
      key: 'is_active',
      header: isAr ? 'الحالة' : 'Status',
      cell: (u) => (
        <Badge variant={u.is_active ? 'success' : 'danger'}>
          {u.is_active ? (isAr ? 'نشط' : 'Active') : isAr ? 'موقوف' : 'Disabled'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: isAr ? 'إجراءات' : 'Actions',
      cell: (u) =>
        canManageUsers ? (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => openEditUser(u)}>
              <Edit3 className="h-3.5 w-3.5" />
            </Button>
            {u.id !== bootstrap?.user.id && (
              <Button variant="outline" size="sm" onClick={() => void handleToggleUserActive(u)}>
                {u.is_active ? (isAr ? 'تعطيل' : 'Disable') : isAr ? 'تفعيل' : 'Activate'}
              </Button>
            )}
          </div>
        ) : null,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={isAr ? 'الموظفون والأدوار والصلاحيات' : 'Team & Permissions'}
        subtitle={
          isAr
            ? 'إدارة موظفي المنشأة وتوزيع الأدوار الوظيفية ومصفوفة الصلاحيات بدقة'
            : 'Manage company employees, quotas, and granular role permission matrices'
        }
        actions={
          quotas && (
            <Badge variant="info" className="px-3 py-1.5 text-xs tabular-nums">
              {isAr
                ? `استهلاك المقاعد: ${quotas.usage.users} / ${quotas.limits.max_users}`
                : `Seats used: ${quotas.usage.users} / ${quotas.limits.max_users}`}
            </Badge>
          )
        }
      />

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">
            <Users className="me-1.5 h-4 w-4" />
            <span>{isAr ? 'الموظفون' : 'Employees'}</span>
          </TabsTrigger>
          {canViewRoles && (
            <TabsTrigger value="roles">
              <Shield className="me-1.5 h-4 w-4" />
              <span>{isAr ? 'الأدوار والصلاحيات' : 'Roles & Permissions'}</span>
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="users" className="flex flex-col gap-4">
          <DataTable
            columns={userColumns}
            data={users}
            getRowKey={(u) => u.id}
            loading={loading}
            searchPlaceholder={isAr ? 'ابحث باسم أو بريد الموظف...' : 'Search team members...'}
            emptyTitle={isAr ? 'لا يوجد موظفون' : 'No team members'}
            toolbar={
              canManageUsers ? (
                <Button size="sm" onClick={openInviteDialog}>
                  <UserPlus className="h-4 w-4" />
                  <span>{isAr ? 'دعوة موظف جديد' : 'Invite Team Member'}</span>
                </Button>
              ) : undefined
            }
          />
        </TabsContent>

        {canViewRoles && (
          <TabsContent value="roles" className="flex flex-col gap-4">
            {canManageRoles && (
              <div className="flex justify-end">
                <Button onClick={openCreateRole}>
                  <Shield className="h-4 w-4" />
                  <span>{isAr ? 'إنشاء دور مخصص' : 'Create Custom Role'}</span>
                </Button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {roles.map((role) => (
                <SectionCard
                  key={role.id}
                  title={isAr ? role.name_ar : role.name_en}
                  description={`${role.code} • ${role.permissions.length} ${isAr ? 'صلاحية' : 'permissions'}`}
                  headerAction={
                    <div className="flex items-center gap-1.5">
                      {role.is_system && <Badge variant="default">{isAr ? 'نظامي' : 'System'}</Badge>}
                      {canManageRoles && (
                        <Button variant="outline" size="sm" onClick={() => openEditRole(role)}>
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  }
                >
                  <div className="flex flex-wrap gap-1.5">
                    {role.permissions.slice(0, 8).map((perm) => (
                      <Badge key={perm} variant="default" className="font-mono text-[10px]">
                        {perm}
                      </Badge>
                    ))}
                    {role.permissions.length > 8 && (
                      <Badge variant="info" className="tabular-nums">
                        +{role.permissions.length - 8}
                      </Badge>
                    )}
                  </div>
                </SectionCard>
              ))}
            </div>
          </TabsContent>
        )}
      </Tabs>

      {/* Invite / Edit User Dialog */}
      <Dialog open={userDialogOpen} onOpenChange={setUserDialogOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>
              {editingUser
                ? isAr
                  ? 'تعديل بيانات الموظف'
                  : 'Edit Team Member'
                : isAr
                  ? 'دعوة موظف جديد'
                  : 'Invite Team Member'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveUser} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="u-name" required>
                    {isAr ? 'الاسم الكامل' : 'Full Name'}
                  </Label>
                  <Input id="u-name" value={userName} onChange={(e) => setUserName(e.target.value)} required />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="u-job">{isAr ? 'المسمى الوظيفي' : 'Job Title'}</Label>
                  <Input id="u-job" value={userJobTitle} onChange={(e) => setUserJobTitle(e.target.value)} />
                </div>
                {!editingUser && (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="u-email" required>
                        {isAr ? 'البريد الإلكتروني' : 'Email'}
                      </Label>
                      <Input
                        id="u-email"
                        type="email"
                        dir="ltr"
                        value={userEmail}
                        onChange={(e) => setUserEmail(e.target.value)}
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="u-pass" required>
                        {isAr ? 'كلمة المرور المؤقتة' : 'Initial Password'}
                      </Label>
                      <Input
                        id="u-pass"
                        type="password"
                        dir="ltr"
                        value={userPassword}
                        onChange={(e) => setUserPassword(e.target.value)}
                        required
                      />
                    </div>
                  </>
                )}
              </div>

              {/* 3-Tier Branch Access Scope Section */}
              <div className="space-y-3 rounded-2xl border border-edge-subtle bg-surface-muted/35 p-4 text-start">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-brand-primary" />
                  <span className="text-sm font-bold text-ink-primary">
                    {isAr ? 'نطاق صلاحيات الفروع' : 'Branch Access Scope'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    data-testid="branch-scope-all"
                    onClick={() => setUserBranchAccessMode('all')}
                    className={`rounded-xl border p-3 text-start transition-all cursor-pointer ${
                      userBranchAccessMode === 'all'
                        ? 'border-brand-primary bg-brand-primary-soft/50 ring-2 ring-brand-primary/20'
                        : 'border-edge-subtle bg-surface-card hover:border-edge-strong'
                    }`}
                  >
                    <p className="text-xs font-bold text-ink-primary">
                      {isAr ? 'جميع فروع المنشأة' : 'All Company Branches'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-secondary">
                      {isAr
                        ? 'يستطيع التبديل والعمل على كافة الفروع الحالية والمستقبلية'
                        : 'Can view, filter, and operate across every branch'}
                    </p>
                  </button>

                  <button
                    type="button"
                    data-testid="branch-scope-assigned"
                    onClick={() => setUserBranchAccessMode('assigned')}
                    className={`rounded-xl border p-3 text-start transition-all cursor-pointer ${
                      userBranchAccessMode === 'assigned'
                        ? 'border-brand-primary bg-brand-primary-soft/50 ring-2 ring-brand-primary/20'
                        : 'border-edge-subtle bg-surface-card hover:border-edge-strong'
                    }`}
                  >
                    <p className="text-xs font-bold text-ink-primary">
                      {isAr ? 'فروع محددة فقط' : 'Specific Assigned Branches'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-secondary">
                      {isAr
                        ? 'حصر الموظف على فرع واحد أو عدة فروع معيّنة بدقة'
                        : 'Restrict access strictly to selected branch(es)'}
                    </p>
                  </button>
                </div>

                {userBranchAccessMode === 'assigned' && (
                  <div className="space-y-2 pt-1" data-testid="assigned-branches-selector">
                    <Label required>{isAr ? 'اختر الفروع المسموحة للموظف' : 'Allowed Branches'}</Label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {branches.map((b) => (
                        <SwitchCard
                          key={b.id}
                          title={isAr ? b.name_ar : b.name_en}
                          description={b.code}
                          checked={userAssignedBranchIds.includes(b.id)}
                          onCheckedChange={(checked) => toggleAssignedBranch(b.id, checked)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                <FormField htmlFor="u-branch" label={isAr ? 'الفرع الافتراضي للموظف' : 'Default Branch'}>
                  <StyledSelect
                    id="u-branch"
                    value={userBranchId}
                    onChange={(e) => setUserBranchId(e.target.value)}
                  >
                    <option value="">{isAr ? 'بدون تحديد' : 'None'}</option>
                    {(userBranchAccessMode === 'assigned'
                      ? branches.filter((b) => userAssignedBranchIds.includes(b.id))
                      : branches
                    ).map((b) => (
                      <option key={b.id} value={b.id}>
                        {isAr ? b.name_ar : b.name_en} ({b.code})
                      </option>
                    ))}
                  </StyledSelect>
                </FormField>
              </div>

              <div className="flex flex-col gap-2">
                <Label required>{isAr ? 'الأدوار الوظيفية' : 'Assigned Roles'}</Label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {roles.map((role) => (
                    <div
                      key={role.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-edge-subtle px-3 py-2 text-sm"
                    >
                      <span>{isAr ? role.name_ar : role.name_en}</span>
                      <Switch
                        size="sm"
                        checked={userRoleIds.includes(role.id)}
                        aria-label={isAr ? role.name_ar : role.name_en}
                        onCheckedChange={() =>
                          setUserRoleIds((prev) =>
                            prev.includes(role.id)
                              ? prev.filter((id) => id !== role.id)
                              : [...prev, role.id]
                          )
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setUserDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={savingUser}>
                {isAr ? 'حفظ' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Role & Permissions Matrix Dialog */}
      <Dialog open={roleDialogOpen} onOpenChange={setRoleDialogOpen}>
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle>
              {editingRole
                ? isAr
                  ? `تعديل صلاحيات: ${editingRole.name_ar}`
                  : `Edit Role: ${editingRole.name_en}`
                : isAr
                  ? 'إنشاء دور جديد'
                  : 'Create Custom Role'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveRole} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="r-code" required>
                    {isAr ? 'الكود' : 'Code'}
                  </Label>
                  <Input
                    id="r-code"
                    dir="ltr"
                    value={roleCode}
                    disabled={Boolean(editingRole?.is_system)}
                    onChange={(e) => setRoleCode(e.target.value)}
                    placeholder="auditor"
                    required
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="r-ar" required>
                    {isAr ? 'الاسم (عربي)' : 'Name (Arabic)'}
                  </Label>
                  <Input id="r-ar" value={roleNameAr} onChange={(e) => setRoleNameAr(e.target.value)} required />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="r-en" required>
                    {isAr ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  </Label>
                  <Input id="r-en" dir="ltr" value={roleNameEn} onChange={(e) => setRoleNameEn(e.target.value)} required />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {permGroups.map((group) => (
                  <div
                    key={group.group}
                    className="rounded-brand border border-edge-subtle bg-surface-muted/30 p-3 text-start"
                  >
                    <h4 className="mb-2 text-xs font-bold text-ink-primary">
                      {isAr ? group.label_ar : group.label_en}
                    </h4>
                    <div className="flex flex-col gap-1.5">
                      {group.permissions.map((perm) => (
                        <div
                          key={perm.code}
                          className="flex items-center justify-between gap-2 text-xs text-ink-primary py-0.5"
                        >
                          <span>{isAr ? perm.label_ar : perm.label_en}</span>
                          <Switch
                            size="sm"
                            checked={rolePerms.includes(perm.code)}
                            disabled={editingRole?.code === 'owner'}
                            aria-label={isAr ? perm.label_ar : perm.label_en}
                            onCheckedChange={() => togglePerm(perm.code)}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRoleDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={savingRole}>
                {isAr ? 'حفظ الصلاحيات' : 'Save Permissions'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
