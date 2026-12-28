import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  Eye,
  Landmark,
  Plus,
  RefreshCw,
  Repeat,
  XCircle,
} from 'lucide-react';
import { formatHumanDate, formatHumanDateTime } from '@accounting/shared';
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import {
  asGccCurrency,
  superAdminApi,
  type CheckoutSessionRecord,
  type PlanChangeRequestRecord,
  type PlanRecord,
  type PlatformSubscriptionRecord,
  type SubscriptionStatus,
  type TenantRecord,
} from '../lib/api';

function subStatusLabel(status: SubscriptionStatus, isAr: boolean): string {
  const map: Record<SubscriptionStatus, [string, string]> = {
    trial: ['فترة تجريبية', 'Trial'],
    active: ['نشط', 'Active'],
    past_due: ['متأخر السداد', 'Past Due'],
    cancelled: ['ملغى', 'Cancelled'],
    expired: ['منتهي', 'Expired'],
  };
  return (map[status] ?? [status, status])[isAr ? 0 : 1];
}

function sessionStatusLabel(status: CheckoutSessionRecord['status'], isAr: boolean): string {
  const map: Record<CheckoutSessionRecord['status'], [string, string]> = {
    pending: ['بانتظار الدفع', 'Pending'],
    awaiting_bank_approval: ['بانتظار اعتماد التحويل', 'Awaiting Approval'],
    paid: ['مدفوع — بانتظار التأسيس', 'Paid — Ready for Setup'],
    completed: ['مكتمل ومؤسّس', 'Completed'],
    failed: ['مرفوض / فشل', 'Failed / Rejected'],
    expired: ['منتهي الصلاحية', 'Expired'],
  };
  return (map[status] ?? [status, status])[isAr ? 0 : 1];
}

export function SubscriptionsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;
  const locale = isAr ? 'ar' : 'en';
  const amountLocale = isAr ? 'ar-SA' : 'en-US';
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get('tab');
  const initialTab =
    rawTab === 'bank_transfers'
      ? 'bank_transfers'
      : rawTab === 'plan_changes'
        ? 'plan_changes'
        : 'subscriptions';
  const [activeTab, setActiveTab] = React.useState(initialTab);
  const [loading, setLoading] = React.useState(true);
  const [subscriptions, setSubscriptions] = React.useState<PlatformSubscriptionRecord[]>([]);
  const [sessions, setSessions] = React.useState<CheckoutSessionRecord[]>([]);
  const [planRequests, setPlanRequests] = React.useState<PlanChangeRequestRecord[]>([]);
  const [tenants, setTenants] = React.useState<TenantRecord[]>([]);
  const [plans, setPlans] = React.useState<PlanRecord[]>([]);

  // Plan Change Approve / Reject Dialog state
  const [approvePcrTarget, setApprovePcrTarget] = React.useState<PlanChangeRequestRecord | null>(null);
  const [pcrCustomSubtotal, setPcrCustomSubtotal] = React.useState('');
  const [pcrActivateImmediately, setPcrActivateImmediately] = React.useState(false);
  const [pcrForceConflicts, setPcrForceConflicts] = React.useState(false);
  const [pcrAdminNotes, setPcrAdminNotes] = React.useState('');
  const [rejectPcrTarget, setRejectPcrTarget] = React.useState<PlanChangeRequestRecord | null>(null);
  const [pcrRejectReason, setPcrRejectReason] = React.useState('');

  // Create / Edit Subscription Dialog
  const [subDialogOpen, setSubDialogOpen] = React.useState(false);
  const [editingSub, setEditingSub] = React.useState<PlatformSubscriptionRecord | null>(null);
  const [savingSub, setSavingSub] = React.useState(false);
  const [subForm, setSubForm] = React.useState({
    tenant_id: '',
    plan_id: '',
    billing_cycle: 'monthly' as 'monthly' | 'yearly',
    status: 'active' as SubscriptionStatus,
    price_amount: '',
    ends_at: '',
    auto_renew: true,
    notes: '',
  });

  // Bank Receipt Preview & Reject Dialog
  const [receiptPreview, setReceiptPreview] = React.useState<{
    session: CheckoutSessionRecord;
    blobUrl: string;
    mimeType: string;
  } | null>(null);
  const [rejectTarget, setRejectTarget] = React.useState<CheckoutSessionRecord | null>(null);
  const [rejectReason, setRejectReason] = React.useState('');
  const [actionBusyId, setActionBusyId] = React.useState<string | null>(null);

  const loadAll = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const [subRes, sessRes, tenRes, planRes, pcrRes] = await Promise.all([
        superAdminApi.listSubscriptions(),
        superAdminApi.listCheckoutSessions(),
        superAdminApi.listTenants(),
        superAdminApi.listPlans(),
        superAdminApi.listPlanChangeRequests().catch(() => ({
          requests: [] as PlanChangeRequestRecord[],
          summary: { pending_count: 0, awaiting_payment_count: 0, completed_count: 0 },
        })),
      ]);
      setSubscriptions(subRes.subscriptions);
      setSessions(sessRes.sessions);
      setTenants(tenRes.tenants);
      setPlans(planRes.plans);
      setPlanRequests(pcrRes.requests);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل الاشتراكات' : 'Failed to load subscriptions');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  React.useEffect(() => {
    return () => {
      if (receiptPreview?.blobUrl) {
        URL.revokeObjectURL(receiptPreview.blobUrl);
      }
    };
  }, [receiptPreview]);

  const openCreateSub = (): void => {
    setEditingSub(null);
    const firstTenant = tenants[0]?.id ?? '';
    const firstPlan = plans[0];
    setSubForm({
      tenant_id: firstTenant,
      plan_id: firstPlan?.id ?? '',
      billing_cycle: 'monthly',
      status: 'active',
      price_amount: firstPlan?.price_monthly ?? '',
      ends_at: '',
      auto_renew: true,
      notes: '',
    });
    setSubDialogOpen(true);
  };

  const openEditSub = (sub: PlatformSubscriptionRecord): void => {
    setEditingSub(sub);
    setSubForm({
      tenant_id: sub.tenant_id,
      plan_id: sub.plan_id,
      billing_cycle: sub.billing_cycle,
      status: sub.status,
      price_amount: sub.price_amount,
      ends_at: sub.ends_at ? sub.ends_at.slice(0, 10) : '',
      auto_renew: sub.auto_renew,
      notes: sub.notes ?? '',
    });
    setSubDialogOpen(true);
  };

  const handleSaveSub = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSavingSub(true);
    try {
      const payload: Record<string, unknown> = {
        plan_id: subForm.plan_id,
        billing_cycle: subForm.billing_cycle,
        status: subForm.status,
        auto_renew: subForm.auto_renew,
        notes: subForm.notes || null,
      };
      if (subForm.price_amount !== '') {
        payload.price_amount = subForm.price_amount;
      }
      if (subForm.ends_at !== '') {
        payload.ends_at = subForm.ends_at;
      }

      if (editingSub) {
        await superAdminApi.updateSubscription(editingSub.id, payload);
        notify.success(isAr ? 'تم تحديث الاشتراك بنجاح' : 'Subscription updated');
      } else {
        await superAdminApi.createSubscription({
          ...payload,
          tenant_id: subForm.tenant_id,
        });
        notify.success(isAr ? 'تم إنشاء الاشتراك وتحديث حالة الشركة' : 'Subscription created');
      }
      setSubDialogOpen(false);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر حفظ الاشتراك' : 'Failed to save subscription');
    } finally {
      setSavingSub(false);
    }
  };

  const handlePreviewReceipt = async (session: CheckoutSessionRecord): Promise<void> => {
    setActionBusyId(session.id);
    try {
      const { url, mimeType } = await superAdminApi.fetchBankReceiptBlobUrl(session.id);
      if (receiptPreview?.blobUrl) {
        URL.revokeObjectURL(receiptPreview.blobUrl);
      }
      setReceiptPreview({ session, blobUrl: url, mimeType });
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل إيصال التحويل' : 'Could not load receipt');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleApproveBank = async (session: CheckoutSessionRecord): Promise<void> => {
    setActionBusyId(session.id);
    try {
      const res = await superAdminApi.approveBankTransfer(session.id);
      notify.success(
        isAr
          ? `تم اعتماد التحويل وإرسال رابط التفعيل إلى ${res.emailed_to}`
          : `Transfer approved and activation link emailed to ${res.emailed_to}`
      );
      setReceiptPreview(null);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل اعتماد التحويل' : 'Approval failed');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectBank = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!rejectTarget) return;
    setActionBusyId(rejectTarget.id);
    try {
      await superAdminApi.rejectBankTransfer(rejectTarget.id, rejectReason);
      notify.success(isAr ? 'تم رفض إيصال التحويل البنكي' : 'Bank transfer rejected');
      setRejectTarget(null);
      setRejectReason('');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'فشل رفض التحويل' : 'Rejection failed');
    } finally {
      setActionBusyId(null);
    }
  };

  const pendingBankSessions = React.useMemo(
    () => sessions.filter((s) => s.gateway_code === 'bank_transfer' || s.status === 'awaiting_bank_approval'),
    [sessions]
  );

  const pendingBankCount = React.useMemo(
    () => sessions.filter((s) => s.status === 'awaiting_bank_approval').length,
    [sessions]
  );

  const pendingPlanChangeCount = React.useMemo(
    () => planRequests.filter((r) => r.status === 'pending').length,
    [planRequests]
  );

  const openApprovePcr = (req: PlanChangeRequestRecord): void => {
    setApprovePcrTarget(req);
    setPcrCustomSubtotal('');
    setPcrActivateImmediately(false);
    setPcrForceConflicts(false);
    setPcrAdminNotes('');
  };

  const handleApprovePcr = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!approvePcrTarget) return;
    setActionBusyId(approvePcrTarget.id);
    try {
      const res = await superAdminApi.approvePlanChangeRequest(approvePcrTarget.id, {
        custom_subtotal: pcrCustomSubtotal.trim() !== '' ? pcrCustomSubtotal.trim() : null,
        activate_immediately: pcrActivateImmediately,
        force_with_quota_conflicts: pcrForceConflicts,
        admin_notes: pcrAdminNotes.trim() || undefined,
      });
      notify.success(
        pcrActivateImmediately
          ? isAr
            ? `تم اعتماد الطلب ${res.request.request_number} وتفعيل الباقة الجديدة فوراً`
            : `Request ${res.request.request_number} approved and activated immediately`
          : isAr
            ? `تم اعتماد الطلب وإصدار الفاتورة ${res.invoice.invoice_number} وإرسال رابط السداد للشركة`
            : `Approved and emailed invoice ${res.invoice.invoice_number}`
      );
      setApprovePcrTarget(null);
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر اعتماد طلب تغيير الباقة' : 'Approval failed');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectPcr = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!rejectPcrTarget) return;
    setActionBusyId(rejectPcrTarget.id);
    try {
      await superAdminApi.rejectPlanChangeRequest(rejectPcrTarget.id, {
        reason: pcrRejectReason.trim(),
      });
      notify.success(isAr ? 'تم رفض طلب تغيير الباقة وإشعار الشركة' : 'Plan change request rejected');
      setRejectPcrTarget(null);
      setPcrRejectReason('');
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر رفض الطلب' : 'Rejection failed');
    } finally {
      setActionBusyId(null);
    }
  };

  const planChangeColumns: DataTableColumn<PlanChangeRequestRecord>[] = [
    {
      key: 'request_number',
      header: isAr ? 'رقم الطلب' : 'Request #',
      cell: (row) => (
        <div className="text-start">
          <div className="font-mono text-xs font-bold text-brand-primary tabular-nums">{row.request_number}</div>
          <div className="text-[11px] text-ink-muted">{formatHumanDateTime(row.created_at, locale)}</div>
        </div>
      ),
    },
    {
      key: 'tenant',
      header: isAr ? 'الشركة' : 'Company',
      cell: (row) => (
        <div className="text-start">
          <div className="font-semibold text-ink-primary">{row.tenant?.name ?? '—'}</div>
          <div className="text-xs text-ink-secondary">
            {isAr
              ? `${row.current_plan?.name_ar ?? 'بدون باقة'} ← ${row.requested_plan?.name_ar ?? '—'}`
              : `${row.current_plan?.name_en ?? 'No plan'} → ${row.requested_plan?.name_en ?? '—'}`}
          </div>
        </div>
      ),
    },
    {
      key: 'approval_mode',
      header: isAr ? 'مسار التوجيه' : 'Routing',
      cell: (row) => (
        <div className="flex flex-wrap gap-1.5">
          <Badge variant={row.approval_mode === 'auto_self_serve' ? 'success' : 'warning'}>
            {row.approval_mode === 'auto_self_serve'
              ? isAr ? 'ترقية ذاتية' : 'Self-Serve'
              : isAr ? 'مراجعة إدارية' : 'Admin Review'}
          </Badge>
          {row.quota_conflicts.length > 0 && (
            <Badge variant="danger" dot>
              {isAr ? `${row.quota_conflicts.length} تعارض حدود` : `${row.quota_conflicts.length} conflict(s)`}
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => {
        const labelMap: Record<PlanChangeRequestRecord['status'], [string, string]> = {
          pending: ['بانتظار المراجعة', 'Pending Review'],
          approved_awaiting_payment: ['معتمد — بانتظار السداد', 'Awaiting Payment'],
          completed: ['مكتمل ومفعّل', 'Completed'],
          rejected: ['مرفوض', 'Rejected'],
          cancelled: ['ملغى', 'Cancelled'],
        };
        const variant =
          row.status === 'completed'
            ? 'success'
            : row.status === 'approved_awaiting_payment'
              ? 'info'
              : row.status === 'pending'
                ? 'warning'
                : 'danger';
        return (
          <Badge dot variant={variant}>
            {(labelMap[row.status] ?? [row.status, row.status])[isAr ? 0 : 1]}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      header: isAr ? 'الإجراء' : 'Actions',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {row.status === 'pending' ? (
            <>
              <Button
                variant="primary"
                size="sm"
                data-testid={`approve-pcr-${row.request_number}`}
                onClick={() => openApprovePcr(row)}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isAr ? 'اعتماد' : 'Approve'}
              </Button>
              <Button
                variant="destructive"
                size="sm"
                data-testid={`reject-pcr-${row.request_number}`}
                onClick={() => {
                  setRejectPcrTarget(row);
                  setPcrRejectReason('');
                }}
              >
                <XCircle className="h-3.5 w-3.5" />
                {isAr ? 'رفض' : 'Reject'}
              </Button>
            </>
          ) : row.platform_invoice ? (
            <span className="font-mono text-xs text-ink-secondary tabular-nums">
              {row.platform_invoice.invoice_number}
            </span>
          ) : (
            <span className="text-xs text-ink-muted">—</span>
          )}
        </div>
      ),
    },
  ];

  const subscriptionColumns: DataTableColumn<PlatformSubscriptionRecord>[] = [
    {
      key: 'tenant',
      header: isAr ? 'الشركة' : 'Company',
      cell: (row) => (
        <div className="text-start">
          <div className="font-semibold text-ink-primary">{row.tenant?.name ?? '—'}</div>
          <div className="font-mono text-[11px] text-ink-muted">{row.tenant?.slug}</div>
        </div>
      ),
    },
    {
      key: 'plan',
      header: isAr ? 'الباقة' : 'Plan',
      cell: (row) => (
        <span>{isAr ? row.plan?.name_ar ?? '—' : row.plan?.name_en ?? '—'}</span>
      ),
    },
    {
      key: 'billing_cycle',
      header: isAr ? 'الدورة' : 'Cycle',
      cell: (row) => (
        <Badge variant="outline">
          {row.billing_cycle === 'yearly'
            ? isAr ? 'سنوي' : 'Yearly'
            : isAr ? 'شهري' : 'Monthly'}
        </Badge>
      ),
    },
    {
      key: 'price_amount',
      header: isAr ? 'قيمة الاشتراك' : 'Amount',
      cell: (row) => (
        <FinancialAmount
          amount={row.price_amount}
          currency={asGccCurrency(row.currency)}
          locale={amountLocale}
        />
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => (
        <Badge
          dot
          variant={
            row.status === 'active'
              ? 'success'
              : row.status === 'trial'
                ? 'info'
                : row.status === 'past_due'
                  ? 'warning'
                  : 'danger'
          }
        >
          {subStatusLabel(row.status, isAr)}
        </Badge>
      ),
    },
    {
      key: 'ends_at',
      header: isAr ? 'تاريخ الانتهاء' : 'Ends On',
      cell: (row) => (
        <span className="text-xs text-ink-secondary">{formatHumanDate(row.ends_at, locale)}</span>
      ),
    },
    {
      key: 'actions',
      header: isAr ? 'إدارة' : 'Actions',
      cell: (row) => (
        <Button variant="outline" size="sm" onClick={() => openEditSub(row)}>
          {isAr ? 'تعديل' : 'Edit'}
        </Button>
      ),
    },
  ];

  const bankColumns: DataTableColumn<CheckoutSessionRecord>[] = [
    {
      key: 'payer_name',
      header: isAr ? 'مقدّم الطلب' : 'Applicant',
      cell: (row) => (
        <div className="text-start">
          <div className="font-semibold text-ink-primary">{row.payer_name || '—'}</div>
          <div className="text-xs text-ink-muted">{row.payer_email || '—'}</div>
        </div>
      ),
    },
    {
      key: 'plan',
      header: isAr ? 'الباقة المختارة' : 'Selected Plan',
      cell: (row) => (
        <div>
          <div className="text-sm font-medium">{isAr ? row.plan?.name_ar : row.plan?.name_en}</div>
          <div className="text-[11px] text-ink-muted">
            {row.billing_cycle === 'yearly' ? (isAr ? 'اشتراك سنوي' : 'Yearly') : isAr ? 'اشتراك شهري' : 'Monthly'}
          </div>
        </div>
      ),
    },
    {
      key: 'total',
      header: isAr ? 'المبلغ شامل الضريبة' : 'Total incl. Tax',
      cell: (row) => (
        <FinancialAmount
          amount={row.total}
          currency={asGccCurrency(row.currency)}
          locale={amountLocale}
        />
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (row) => (
        <Badge
          dot
          variant={
            row.status === 'awaiting_bank_approval'
              ? 'warning'
              : row.status === 'completed' || row.status === 'paid'
                ? 'success'
                : 'danger'
          }
        >
          {sessionStatusLabel(row.status, isAr)}
        </Badge>
      ),
    },
    {
      key: 'created_at',
      header: isAr ? 'تاريخ الطلب' : 'Submitted',
      cell: (row) => (
        <span className="text-xs text-ink-secondary">{formatHumanDateTime(row.created_at, locale)}</span>
      ),
    },
    {
      key: 'actions',
      header: isAr ? 'المراجعة والاعتماد' : 'Review',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {row.has_bank_receipt && (
            <Button
              variant="outline"
              size="sm"
              loading={actionBusyId === row.id}
              onClick={() => void handlePreviewReceipt(row)}
            >
              <Eye className="h-3.5 w-3.5" />
              {isAr ? 'معاينة الإيصال' : 'Preview'}
            </Button>
          )}
          {row.status === 'awaiting_bank_approval' && (
            <>
              <Button
                variant="primary"
                size="sm"
                loading={actionBusyId === row.id}
                onClick={() => void handleApproveBank(row)}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isAr ? 'اعتماد وإرسال رابط التفعيل' : 'Approve & Send Link'}
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  setRejectTarget(row);
                  setRejectReason('');
                }}
              >
                <XCircle className="h-3.5 w-3.5" />
                {isAr ? 'رفض' : 'Reject'}
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? 'إدارة الاشتراكات والتحويلات البنكية' : 'Subscriptions & Bank Transfers'}
        subtitle={
          isAr
            ? 'متابعة اشتراكات الشركات وتجديدها، ومراجعة إيصالات التحويل البنكي لإرسال روابط التفعيل الفوري.'
            : 'Manage company subscriptions and review direct bank transfer receipts for instant activation.'
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void loadAll()} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              {isAr ? 'تحديث' : 'Refresh'}
            </Button>
            <Button variant="primary" size="sm" onClick={openCreateSub}>
              <Plus className="h-4 w-4" />
              {isAr ? 'إضافة اشتراك' : 'New Subscription'}
            </Button>
          </div>
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          setActiveTab(val);
          setSearchParams(
            val === 'bank_transfers'
              ? { tab: 'bank_transfers' }
              : val === 'plan_changes'
                ? { tab: 'plan_changes' }
                : {}
          );
        }}
      >
        <TabsList>
          <TabsTrigger value="subscriptions">
            <Repeat className="me-1.5 h-4 w-4" />
            {isAr ? 'الاشتراكات النشطة والمنتهية' : 'Active & Past Subscriptions'}
          </TabsTrigger>
          <TabsTrigger value="bank_transfers">
            <Landmark className="me-1.5 h-4 w-4" />
            {isAr ? 'طلبات التحويل البنكي قيد المراجعة' : 'Bank Transfer Reviews'}
            {pendingBankCount > 0 && (
              <Badge variant="warning" className="ms-2">
                {pendingBankCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="plan_changes" data-testid="tab-plan-changes">
            <ArrowUpCircle className="me-1.5 h-4 w-4" />
            {isAr ? 'طلبات تغيير الباقة' : 'Plan Change Requests'}
            {pendingPlanChangeCount > 0 && (
              <Badge variant="warning" className="ms-2">
                {pendingPlanChangeCount}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="subscriptions" className="mt-4">
          <SectionCard
            title={isAr ? 'سجل اشتراكات الشركات' : 'Company Subscriptions Registry'}
            description={
              isAr
                ? 'تحديث الباقة أو الحالة ينعكس فورياً على صلاحيات الشركة المشتركة.'
                : 'Updating a subscription immediately synchronizes company status and plan features.'
            }
          >
            <DataTable
              columns={subscriptionColumns}
              data={subscriptions}
              getRowKey={(r) => r.id}
              loading={loading}
              emptyTitle={isAr ? 'لا توجد اشتراكات مسجلة بعد' : 'No subscriptions yet'}
            />
          </SectionCard>
        </TabsContent>

        <TabsContent value="bank_transfers" className="mt-4">
          <SectionCard
            title={isAr ? 'إيصالات التحويل البنكي' : 'Bank Transfer Receipts'}
            description={
              isAr
                ? 'راجع الإيصال المرفق ثم اضغط «اعتماد وإرسال رابط التفعيل» لتمكين العميل من تأسيس شركته فوراً.'
                : 'Review uploaded transfer receipts and approve to email the one-time company setup link.'
            }
          >
            <DataTable
              columns={bankColumns}
              data={pendingBankSessions}
              getRowKey={(r) => r.id}
              loading={loading}
              emptyTitle={isAr ? 'لا توجد طلبات تحويل بنكي حالياً' : 'No bank transfer requests'}
            />
          </SectionCard>
        </TabsContent>

        <TabsContent value="plan_changes" className="mt-4">
          <SectionCard
            title={isAr ? 'طلبات ترقية وتغيير باقات الشركات' : 'Company Plan Change Requests'}
            description={
              isAr
                ? 'مراجعة طلبات التخفيض والتسعير الخاص ومتابعة الترقيات الذاتية الصادرة تلقائياً.'
                : 'Review downgrade and custom-quote requests and monitor automatic self-serve upgrades.'
            }
          >
            <DataTable
              columns={planChangeColumns}
              data={planRequests}
              getRowKey={(r) => r.id}
              loading={loading}
              emptyTitle={isAr ? 'لا توجد طلبات تغيير باقة حالياً' : 'No plan change requests yet'}
            />
          </SectionCard>
        </TabsContent>
      </Tabs>

      {/* Approve Plan Change Dialog */}
      <Dialog open={approvePcrTarget !== null} onOpenChange={(o) => !o && setApprovePcrTarget(null)}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>
              {isAr
                ? `اعتماد طلب تغيير الباقة ${approvePcrTarget?.request_number ?? ''}`
                : `Approve Plan Change ${approvePcrTarget?.request_number ?? ''}`}
            </DialogTitle>
            <DialogDescription>
              {approvePcrTarget?.tenant?.name} ·{' '}
              {isAr ? approvePcrTarget?.requested_plan?.name_ar : approvePcrTarget?.requested_plan?.name_en}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleApprovePcr(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <DialogBody>
              {approvePcrTarget && approvePcrTarget.quota_conflicts.length > 0 && (
                <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-start dark:border-rose-900/60 dark:bg-rose-950/30">
                  <div className="flex items-center gap-2 text-xs font-bold text-rose-800 dark:text-rose-200">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{isAr ? 'تعارض في حدود الاستهلاك مع الباقة المستهدفة' : 'Quota Conflicts Detected'}</span>
                  </div>
                  <ul className="list-disc space-y-1 ps-5 text-xs text-rose-700 dark:text-rose-300">
                    {approvePcrTarget.quota_conflicts.map((c, idx) => (
                      <li key={idx}>
                        {c.metric}: {c.current} / {c.target_limit}
                      </li>
                    ))}
                  </ul>
                  <SwitchCard
                    data-testid="pcr-force-conflicts-switch"
                    title={isAr ? 'تأكيد الاعتماد رغم تعارض الحدود' : 'Override Quota Conflicts and Approve'}
                    checked={pcrForceConflicts}
                    onCheckedChange={setPcrForceConflicts}
                  />
                </div>
              )}

              <FormField
                htmlFor="pcr-custom-subtotal"
                label={isAr ? 'سعر خاص / خصم قبل الضريبة (اختياري)' : 'Custom Subtotal Before Tax (Optional)'}
                hint={
                  isAr
                    ? 'اتركه فارغاً لاعتماد السعر الرسمي للباقة تلقائياً.'
                    : 'Leave blank to use the standard plan rate.'
                }
              >
                <Input
                  id="pcr-custom-subtotal"
                  type="number"
                  step="0.01"
                  min="0"
                  dir="ltr"
                  value={pcrCustomSubtotal}
                  onChange={(e) => setPcrCustomSubtotal(e.target.value)}
                />
              </FormField>

              <SwitchCard
                data-testid="pcr-activate-immediately-switch"
                title={isAr ? 'تفعيل الباقة فوراً وتوثيق السداد اليدوي' : 'Activate Immediately & Mark Paid'}
                description={
                  isAr
                    ? 'عند التفعيل تصدر الفاتورة مدفوعة وتترقى الشركة فوراً؛ وعند الإيقاف يُرسل رابط السداد المباشر للشركة.'
                    : 'When enabled, the invoice is marked paid immediately; otherwise a direct payment link is emailed.'
                }
                checked={pcrActivateImmediately}
                onCheckedChange={setPcrActivateImmediately}
              />

              <FormField htmlFor="pcr-admin-notes" label={isAr ? 'ملاحظات إدارية (اختياري)' : 'Admin Notes (Optional)'}>
                <Textarea
                  id="pcr-admin-notes"
                  rows={2}
                  value={pcrAdminNotes}
                  onChange={(e) => setPcrAdminNotes(e.target.value)}
                />
              </FormField>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setApprovePcrTarget(null)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={actionBusyId === approvePcrTarget?.id}
                data-testid="confirm-approve-pcr-btn"
              >
                <CheckCircle2 className="h-4 w-4" />
                {isAr ? 'تأكيد الاعتماد' : 'Confirm Approval'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reject Plan Change Dialog */}
      <Dialog open={rejectPcrTarget !== null} onOpenChange={(o) => !o && setRejectPcrTarget(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{isAr ? 'رفض طلب تغيير الباقة' : 'Reject Plan Change Request'}</DialogTitle>
            <DialogDescription>{rejectPcrTarget?.request_number}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleRejectPcr(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <DialogBody>
              <FormField htmlFor="pcr-reject-reason" required label={isAr ? 'سبب الرفض (يُرسل للشركة)' : 'Rejection Reason'}>
                <Textarea
                  id="pcr-reject-reason"
                  required
                  rows={3}
                  value={pcrRejectReason}
                  onChange={(e) => setPcrRejectReason(e.target.value)}
                />
              </FormField>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRejectPcrTarget(null)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" variant="destructive" loading={actionBusyId === rejectPcrTarget?.id}>
                {isAr ? 'تأكيد الرفض' : 'Confirm Rejection'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Subscription Dialog */}
      <Dialog open={subDialogOpen} onOpenChange={setSubDialogOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>
              {editingSub
                ? isAr ? 'تعديل اشتراك الشركة' : 'Edit Company Subscription'
                : isAr ? 'إضافة اشتراك جديد لشركة' : 'Add New Subscription'}
            </DialogTitle>
            <DialogDescription>
              {isAr
                ? 'سيتم مزامنة الباقة وتاريخ الانتهاء وحالة الشركة تلقائياً.'
                : 'Plan, expiry date, and company status will be synchronized automatically.'}
            </DialogDescription>
          </DialogHeader>

          <form
            id="sa-sub-form"
            onSubmit={(e) => void handleSaveSub(e)}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <DialogBody>
              <Grid cols={12} gap="md">
                {!editingSub && (
                  <GridItem colSpan={12}>
                    <FormField htmlFor="sub-tenant" required label={isAr ? 'الشركة' : 'Company'}>
                      <StyledSelect
                        id="sub-tenant"
                        required
                        value={subForm.tenant_id}
                        onChange={(e) => setSubForm((f) => ({ ...f, tenant_id: e.target.value }))}
                      >
                        <option value="">{isAr ? 'اختر الشركة...' : 'Select company...'}</option>
                        {tenants.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.slug})
                          </option>
                        ))}
                      </StyledSelect>
                    </FormField>
                  </GridItem>
                )}

                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="sub-plan" required label={isAr ? 'الباقة' : 'Plan'}>
                    <StyledSelect
                      id="sub-plan"
                      required
                      value={subForm.plan_id}
                      onChange={(e) => {
                        const chosen = plans.find((p) => p.id === e.target.value);
                        setSubForm((f) => ({
                          ...f,
                          plan_id: e.target.value,
                          price_amount: chosen
                            ? f.billing_cycle === 'yearly'
                              ? chosen.price_yearly
                              : chosen.price_monthly
                            : f.price_amount,
                        }));
                      }}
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
                  <FormField htmlFor="sub-cycle" label={isAr ? 'دورة الفوترة' : 'Billing Cycle'}>
                    <StyledSelect
                      id="sub-cycle"
                      value={subForm.billing_cycle}
                      onChange={(e) => {
                        const cycle = e.target.value as 'monthly' | 'yearly';
                        const chosen = plans.find((p) => p.id === subForm.plan_id);
                        setSubForm((f) => ({
                          ...f,
                          billing_cycle: cycle,
                          price_amount: chosen
                            ? cycle === 'yearly'
                              ? chosen.price_yearly
                              : chosen.price_monthly
                            : f.price_amount,
                        }));
                      }}
                    >
                      <option value="monthly">{isAr ? 'شهري' : 'Monthly'}</option>
                      <option value="yearly">{isAr ? 'سنوي' : 'Yearly'}</option>
                    </StyledSelect>
                  </FormField>
                </GridItem>

                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="sub-status" label={isAr ? 'حالة الاشتراك' : 'Status'}>
                    <StyledSelect
                      id="sub-status"
                      value={subForm.status}
                      onChange={(e) => setSubForm((f) => ({ ...f, status: e.target.value as SubscriptionStatus }))}
                    >
                      <option value="active">{isAr ? 'نشط' : 'Active'}</option>
                      <option value="trial">{isAr ? 'فترة تجريبية' : 'Trial'}</option>
                      <option value="past_due">{isAr ? 'متأخر السداد' : 'Past Due'}</option>
                      <option value="expired">{isAr ? 'منتهي' : 'Expired'}</option>
                      <option value="cancelled">{isAr ? 'ملغى' : 'Cancelled'}</option>
                    </StyledSelect>
                  </FormField>
                </GridItem>

                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="sub-price" label={isAr ? 'قيمة الاشتراك' : 'Subscription Price'}>
                    <Input
                      id="sub-price"
                      type="number"
                      step="0.01"
                      value={subForm.price_amount}
                      onChange={(e) => setSubForm((f) => ({ ...f, price_amount: e.target.value }))}
                      className="tabular-nums"
                    />
                  </FormField>
                </GridItem>

                <GridItem colSpan={12} smColSpan={6}>
                  <FormField htmlFor="sub-ends" label={isAr ? 'تاريخ انتهاء الاشتراك' : 'End Date'}>
                    <Input
                      id="sub-ends"
                      type="date"
                      value={subForm.ends_at}
                      onChange={(e) => setSubForm((f) => ({ ...f, ends_at: e.target.value }))}
                    />
                  </FormField>
                </GridItem>

                <GridItem colSpan={12} smColSpan={6}>
                  <SwitchCard
                    title={isAr ? 'تجديد تلقائي' : 'Auto-Renew'}
                    description={isAr ? 'تجديد الاشتراك تلقائياً عند الانتهاء' : 'Auto-renew at period end'}
                    checked={subForm.auto_renew}
                    onCheckedChange={(checked) => setSubForm((f) => ({ ...f, auto_renew: checked }))}
                  />
                </GridItem>

                <GridItem colSpan={12}>
                  <FormField htmlFor="sub-notes" label={isAr ? 'ملاحظات إدارية' : 'Internal Notes'}>
                    <Textarea
                      id="sub-notes"
                      rows={2}
                      value={subForm.notes}
                      onChange={(e) => setSubForm((f) => ({ ...f, notes: e.target.value }))}
                    />
                  </FormField>
                </GridItem>
              </Grid>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSubDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" variant="primary" loading={savingSub}>
                {isAr ? 'حفظ الاشتراك' : 'Save Subscription'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bank Receipt Preview Dialog */}
      <Dialog
        open={receiptPreview !== null}
        onOpenChange={(open) => {
          if (!open && receiptPreview) {
            URL.revokeObjectURL(receiptPreview.blobUrl);
            setReceiptPreview(null);
          }
        }}
      >
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle>{isAr ? 'معاينة إيصال التحويل البنكي' : 'Bank Transfer Receipt Preview'}</DialogTitle>
            <DialogDescription>
              {receiptPreview?.session.payer_name} — {receiptPreview?.session.payer_email}
            </DialogDescription>
          </DialogHeader>
          {receiptPreview && (
            <DialogBody>
              <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-surface-muted p-2 dark:border-slate-800">
                {receiptPreview.mimeType.includes('pdf') ? (
                  <iframe
                    src={receiptPreview.blobUrl}
                    title="Bank Receipt"
                    className="h-[460px] w-full rounded-lg bg-white"
                  />
                ) : (
                  <img
                    src={receiptPreview.blobUrl}
                    alt={receiptPreview.session.bank_receipt_original_name ?? 'Receipt'}
                    className="mx-auto max-h-[460px] rounded-lg object-contain"
                  />
                )}
              </div>
            </DialogBody>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReceiptPreview(null)}>
              {isAr ? 'إغلاق' : 'Close'}
            </Button>
            {receiptPreview?.session.status === 'awaiting_bank_approval' && (
              <Button
                variant="primary"
                loading={actionBusyId === receiptPreview.session.id}
                onClick={() => void handleApproveBank(receiptPreview.session)}
              >
                <CheckCircle2 className="h-4 w-4" />
                {isAr ? 'اعتماد وإرسال رابط التفعيل' : 'Approve & Send Activation Link'}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Bank Transfer Dialog */}
      <Dialog open={rejectTarget !== null} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{isAr ? 'رفض إيصال التحويل البنكي' : 'Reject Bank Transfer'}</DialogTitle>
            <DialogDescription>
              {isAr ? 'أدخل سبب الرفض لتوثيقه في سجل الطلب.' : 'Provide the rejection reason for audit logging.'}
            </DialogDescription>
          </DialogHeader>
          <form
            id="sa-reject-bank"
            onSubmit={(e) => void handleRejectBank(e)}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <DialogBody>
              <FormField htmlFor="reject-reason" required label={isAr ? 'سبب الرفض' : 'Rejection Reason'}>
                <Textarea
                  id="reject-reason"
                  required
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder={isAr ? 'مثال: المبلغ المحوّل لا يطابق إجمالي الفاتورة...' : 'e.g., Transferred amount does not match invoice total'}
                />
              </FormField>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                loading={actionBusyId === rejectTarget?.id}
              >
                {isAr ? 'تأكيد الرفض' : 'Confirm Rejection'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
