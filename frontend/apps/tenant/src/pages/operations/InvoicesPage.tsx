import * as React from 'react';
import { Eye, Plus, ReceiptText } from 'lucide-react';
import {
  asGccCurrency,
  formatHumanDate,
  getInvoiceStatusLabel,
  getInvoiceTypeLabel,
  normalizeAppLocale,
  tBusiness,
} from '@accounting/shared';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  FinancialAmount,
  PageHeader,
  SectionCard,
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { useTenantAuth } from '../../context/TenantAuthContext';
import {
  tenantApi,
  type ContactDto,
  type CostCenterDto,
  type InvoiceDto,
  type ItemDto,
  type PaginationMeta,
  type TreasuryAccountDto,
} from '../../lib/api';
import { CollectPaymentDialog } from './invoices/CollectPaymentDialog';
import { CreditNoteDialog } from './invoices/CreditNoteDialog';
import { InvoiceDetailSheet } from './invoices/InvoiceDetailSheet';
import { InvoiceFormModal } from './invoices/InvoiceFormModal';

export function InvoicesPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const isArRef = React.useRef(isAr);
  isArRef.current = isAr;

  const appLocale = normalizeAppLocale(direction);
  const locale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap, activeBranchFilter, hasPermission, hasFeature, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);

  const canManage = hasPermission('operations.invoices.manage') && !isReadOnly;
  const canPost = hasPermission('operations.invoices.post') && !isReadOnly;
  const canPay = hasPermission('operations.payments.manage') && !isReadOnly;

  const [invoices, setInvoices] = React.useState<InvoiceDto[]>([]);
  const [meta, setMeta] = React.useState<PaginationMeta | null>(null);
  const [page, setPage] = React.useState(1);
  const [perPage, setPerPage] = React.useState(15);
  const [contacts, setContacts] = React.useState<ContactDto[]>([]);
  const [items, setItems] = React.useState<ItemDto[]>([]);
  const [treasuries, setTreasuries] = React.useState<TreasuryAccountDto[]>([]);
  const [costCenters, setCostCenters] = React.useState<CostCenterDto[]>([]);
  const [filterDocType, setFilterDocType] = React.useState<'all' | 'invoice' | 'credit_note'>('all');
  const [loading, setLoading] = React.useState(true);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [activeInvoice, setActiveInvoice] = React.useState<InvoiceDto | null>(null);
  const [posting, setPosting] = React.useState(false);
  const [payDialogOpen, setPayDialogOpen] = React.useState(false);
  const [cnDialogOpen, setCnDialogOpen] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, contRes, itemRes] = await Promise.all([
        tenantApi.listInvoices({
          document_type: filterDocType === 'all' ? undefined : filterDocType,
          branch_id: activeBranchFilter,
          page,
          per_page: perPage,
        }),
        tenantApi.listContacts({ type: 'customer' }),
        tenantApi.listItems(),
      ]);
      setInvoices(invRes.invoices);
      setMeta(invRes.meta ?? null);
      setContacts(contRes.contacts);
      setItems(itemRes.items);
      setLoading(false);

      if (hasPermission('accounting.view') && hasFeature('accounting_suite')) {
        void Promise.all([
          tenantApi.listTreasuries().catch(() => ({ treasuries: [] })),
          tenantApi.listCostCenters({ is_active: true }).catch(() => ({ cost_centers: [] })),
        ]).then(([trRes, ccRes]) => {
          setTreasuries(trRes.treasuries);
          setCostCenters(ccRes.cost_centers);
        });
      }
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : isArRef.current ? 'تعذر تحميل الفواتير' : 'Failed to load invoices'
      );
      setLoading(false);
    }
  }, [activeBranchFilter, filterDocType, page, perPage, hasFeature, hasPermission]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openInvoiceDetail = async (inv: InvoiceDto): Promise<void> => {
    try {
      const res = await tenantApi.getInvoice(inv.id);
      setActiveInvoice(res.invoice);
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : isAr ? 'تعذر تحميل تفاصيل الفاتورة' : 'Failed to load invoice details'
      );
    }
  };

  const handlePostActive = async (): Promise<void> => {
    if (!activeInvoice) return;
    setPosting(true);
    try {
      const res = await tenantApi.postInvoice(activeInvoice.id);
      setActiveInvoice(res.invoice);
      notify.success(
        isAr
          ? `تم اعتماد وترحيل الفاتورة (${res.invoice.invoice_number}) — التسلسل الضريبي #${res.invoice.zatca_icv}`
          : `Posted ${res.invoice.invoice_number} (Sequence #${res.invoice.zatca_icv})`
      );
      await loadAll();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر ترحيل الفاتورة' : 'Post failed');
    } finally {
      setPosting(false);
    }
  };

  const filtered = React.useMemo(
    () => (filterDocType === 'all' ? invoices : invoices.filter((i) => i.document_type === filterDocType)),
    [invoices, filterDocType]
  );

  const columns: DataTableColumn<InvoiceDto>[] = [
    {
      key: 'number',
      header: isAr ? 'رقم المستند' : 'Document #',
      accessor: (r) => r.invoice_number,
      cell: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs font-bold text-ink-primary">{r.invoice_number}</span>
          {r.document_type === 'credit_note' && (
            <Badge variant="warning">{tBusiness('creditNote', appLocale)}</Badge>
          )}
          <Badge variant="brand">{getInvoiceTypeLabel(r.invoice_type, appLocale)}</Badge>
        </div>
      ),
    },
    {
      key: 'contact',
      header: isAr ? 'العميل' : 'Customer',
      accessor: (r) => r.contact?.name_ar ?? '',
      cell: (r) => (r.contact ? (isAr ? r.contact.name_ar : r.contact.name_en) : '—'),
    },
    {
      key: 'date',
      header: isAr ? 'تاريخ الإصدار' : 'Issue Date',
      cell: (r) => (
        <span className="text-xs text-ink-secondary tabular-nums">
          {formatHumanDate(r.issue_date, appLocale)}
        </span>
      ),
    },
    {
      key: 'status',
      header: isAr ? 'الحالة' : 'Status',
      cell: (r) => (
        <Badge
          dot
          variant={
            r.status === 'paid'
              ? 'success'
              : r.status === 'posted' || r.status === 'partially_paid'
                ? 'info'
                : r.status === 'credited'
                  ? 'warning'
                  : 'default'
          }
        >
          {getInvoiceStatusLabel(r.status, appLocale)}
        </Badge>
      ),
    },
    {
      key: 'total',
      header: isAr ? 'الإجمالي' : 'Total',
      numeric: true,
      cell: (r) => <FinancialAmount amount={r.total} currency={asGccCurrency(r.currency)} locale={locale} />,
    },
    {
      key: 'balance_due',
      header: isAr ? 'المتبقي' : 'Balance Due',
      numeric: true,
      cell: (r) => <FinancialAmount amount={r.balance_due} currency={asGccCurrency(r.currency)} locale={locale} />,
    },
    {
      key: 'actions',
      header: isAr ? 'عرض' : 'Inspect',
      numeric: true,
      cell: (r) => (
        <Button
          size="sm"
          variant="outline"
          data-testid={`inspect-invoice-${r.id}`}
          onClick={(e) => {
            e.stopPropagation();
            void openInvoiceDetail(r);
          }}
        >
          <Eye className="h-3.5 w-3.5" />
          <span>{isAr ? 'التفاصيل' : 'Inspect'}</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={isAr ? 'الفواتير الضريبية والإشعارات الدائنة' : 'Tax Invoices & Credit Notes'}
        subtitle={
          isAr
            ? 'إصدار فواتير المنشآت والفواتير المبسطة المتوافقة مع الفوترة الإلكترونية المعتمدة مع الترحيل المحاسبي التلقائي.'
            : 'Issue certified business & simplified tax invoices with automated double-entry ledger posting.'
        }
        actions={
          canManage ? (
            <Button size="sm" data-testid="new-invoice-btn" onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'فاتورة ضريبية جديدة' : 'New Tax Invoice'}</span>
            </Button>
          ) : undefined
        }
      />

      <SectionCard
        title={isAr ? 'سجل الفواتير والإشعارات' : 'Invoices & Credit Notes'}
        headerAction={
          <div className="flex items-center gap-1.5">
            {(['all', 'invoice', 'credit_note'] as const).map((k) => (
              <Button
                key={k}
                size="sm"
                variant={filterDocType === k ? 'primary' : 'outline'}
                onClick={() => setFilterDocType(k)}
              >
                {k === 'all'
                  ? isAr
                    ? 'الكل'
                    : 'All'
                  : k === 'invoice'
                    ? isAr
                      ? 'الفواتير'
                      : 'Invoices'
                    : isAr
                      ? 'الإشعارات الدائنة'
                      : 'Credit Notes'}
              </Button>
            ))}
          </div>
        }
      >
        {filtered.length === 0 && !loading ? (
          <EmptyState
            icon={<ReceiptText className="h-8 w-8" />}
            title={isAr ? 'لا توجد فواتير ضريبية بعد' : 'No tax invoices yet'}
            description={
              isAr
                ? 'أنشئ أول فاتورة ضريبية متوافقة مع الفوترة الإلكترونية المعتمدة.'
                : 'Create your first certified tax invoice.'
            }
          />
        ) : (
          <DataTable
            data={filtered}
            columns={columns}
            getRowKey={(r) => r.id}
            loading={loading}
            searchPlaceholder={isAr ? 'ابحث برقم الفاتورة أو اسم العميل...' : 'Search by invoice # or customer...'}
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
            onRowClick={(r) => void openInvoiceDetail(r)}
          />
        )}
      </SectionCard>

      <InvoiceFormModal
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        contacts={contacts}
        items={items}
        costCenters={costCenters}
        currency={currency}
        locale={locale}
        appLocale={appLocale}
        isAr={isAr}
        canPost={canPost}
        activeBranchFilter={activeBranchFilter}
        onCustomerCreated={(contact) => setContacts((prev) => [contact, ...prev])}
        onCreated={async (invoice) => {
          await loadAll();
          setActiveInvoice(invoice);
        }}
      />

      <InvoiceDetailSheet
        invoice={activeInvoice}
        onClose={() => setActiveInvoice(null)}
        locale={locale}
        appLocale={appLocale}
        isAr={isAr}
        canPost={canPost}
        canPay={canPay}
        canManage={canManage}
        isReadOnly={isReadOnly}
        canUploadFiles={hasPermission('files.upload')}
        posting={posting}
        onPost={handlePostActive}
        onOpenPay={() => setPayDialogOpen(true)}
        onOpenCreditNote={() => setCnDialogOpen(true)}
      />

      <CollectPaymentDialog
        invoice={activeInvoice}
        open={payDialogOpen}
        onOpenChange={setPayDialogOpen}
        treasuries={treasuries}
        appLocale={appLocale}
        isAr={isAr}
        onCollected={async (updated) => {
          setActiveInvoice(updated);
          await loadAll();
        }}
      />

      <CreditNoteDialog
        invoice={activeInvoice}
        open={cnDialogOpen}
        onOpenChange={setCnDialogOpen}
        isAr={isAr}
        canPost={canPost}
        onIssued={async (creditNote) => {
          setActiveInvoice(creditNote);
          await loadAll();
        }}
      />
    </div>
  );
}
