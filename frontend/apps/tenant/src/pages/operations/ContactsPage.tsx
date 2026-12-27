import * as React from 'react';
import { Clock, Eye, Plus, Users } from 'lucide-react';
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
  FinancialAmount,
  Grid,
  GridItem,
  Input,
  KpiCard,
  Label,
  PageHeader,
  SectionCard,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  notify,
  useAccountingUi,
  type DataTableColumn,
} from '@accounting/ui';
import { DocumentChatter } from '../../components/DocumentChatter';
import { useTenantAuth } from '../../context/TenantAuthContext';
import {
  asGccCurrency,
  tenantApi,
  type AgingReportDto,
  type ContactDto,
  type ContactStatementDto,
  type PaginationMeta,
} from '../../lib/api';

export function ContactsPage(): React.JSX.Element {
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';
  const { bootstrap, hasPermission, isReadOnly } = useTenantAuth();
  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const canManage = hasPermission('operations.contacts.manage') && !isReadOnly;

  const [contacts, setContacts] = React.useState<ContactDto[]>([]);
  const [meta, setMeta] = React.useState<PaginationMeta | null>(null);
  const [page, setPage] = React.useState(1);
  const [perPage, setPerPage] = React.useState(15);
  const [agingType, setAgingType] = React.useState<'customer' | 'supplier'>('customer');
  const [agingAsOf, setAgingAsOf] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [agingReport, setAgingReport] = React.useState<AgingReportDto | null>(null);
  const [loading, setLoading] = React.useState(true);

  // Create Dialog
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [type, setType] = React.useState<'customer' | 'supplier' | 'both'>('customer');
  const [nameAr, setNameAr] = React.useState('');
  const [nameEn, setNameEn] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [vatNumber, setVatNumber] = React.useState('');
  const [crNumber, setCrNumber] = React.useState('');
  const [termsDays, setTermsDays] = React.useState('30');
  const [saving, setSaving] = React.useState(false);

  // Statement & Chatter Sheet
  const [activeContact, setActiveContact] = React.useState<ContactDto | null>(null);
  const [statement, setStatement] = React.useState<ContactStatementDto | null>(null);
  const [loadingStatement, setLoadingStatement] = React.useState(false);

  const loadContacts = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await tenantApi.listContacts({ page, per_page: perPage });
      setContacts(res.contacts);
      setMeta(res.meta ?? null);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل الجهات' : 'Failed to load contacts');
    } finally {
      setLoading(false);
    }
  }, [page, perPage, isAr]);

  const loadAging = React.useCallback(async () => {
    try {
      const rep = await tenantApi.getAgingReport({ type: agingType, as_of_date: agingAsOf });
      setAgingReport(rep);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : isAr ? 'تعذر تحميل أعمار الديون' : 'Failed to load aging report');
    }
  }, [agingType, agingAsOf, isAr]);

  React.useEffect(() => {
    void loadContacts();
  }, [loadContacts]);

  React.useEffect(() => {
    void loadAging();
  }, [loadAging]);

  const openStatement = async (contact: ContactDto): Promise<void> => {
    setActiveContact(contact);
    setStatement(null);
    setLoadingStatement(true);
    try {
      const st = await tenantApi.getContactStatement(contact.id);
      setStatement(st);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load statement');
    } finally {
      setLoadingStatement(false);
    }
  };

  const handleCreate = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setSaving(true);
    try {
      await tenantApi.createContact({
        type,
        name_ar: nameAr.trim(),
        name_en: nameEn.trim() || nameAr.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        vat_number: vatNumber.trim() || undefined,
        cr_number: crNumber.trim() || undefined,
        payment_terms_days: Number(termsDays) || 0,
      });
      notify.success(isAr ? 'تم إضافة جهة التعامل بنجاح' : 'Contact created');
      setDialogOpen(false);
      setNameAr('');
      setNameEn('');
      setPhone('');
      setEmail('');
      setVatNumber('');
      setCrNumber('');
      await loadContacts();
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const customers = React.useMemo(
    () => contacts.filter((c) => c.type === 'customer' || c.type === 'both'),
    [contacts]
  );
  const suppliers = React.useMemo(
    () => contacts.filter((c) => c.type === 'supplier' || c.type === 'both'),
    [contacts]
  );

  const buildColumns = (mode: 'customer' | 'supplier'): DataTableColumn<ContactDto>[] => [
    {
      key: 'code',
      header: isAr ? 'الرمز' : 'Code',
      accessor: (r) => r.code,
      cell: (r) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-xs font-semibold text-ink-primary">{r.code}</span>
          {r.is_walk_in && <Badge variant="info">{isAr ? 'نقدي' : 'Walk-in'}</Badge>}
        </div>
      ),
    },
    {
      key: 'name',
      header: isAr ? 'الاسم' : 'Name',
      accessor: (r) => `${r.name_ar} ${r.name_en}`,
      cell: (r) => (
        <div className="text-start">
          <p className="font-medium text-ink-primary">{isAr ? r.name_ar : r.name_en}</p>
          <p className="text-xs text-ink-muted">{r.phone || r.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'vat',
      header: isAr ? 'الرقم الضريبي' : 'VAT Number',
      cell: (r) => <span className="font-mono text-xs text-ink-secondary">{r.vat_number || '—'}</span>,
    },
    {
      key: 'due',
      header: mode === 'customer' ? (isAr ? 'الرصيد المستحق لنا' : 'Receivable Due') : isAr ? 'المستحق للمورد' : 'Payable Due',
      numeric: true,
      cell: (r) => (
        <FinancialAmount
          amount={mode === 'customer' ? (r.receivable_due ?? '0') : (r.payable_due ?? '0')}
          currency={currency}
          locale={locale}
        />
      ),
    },
    {
      key: 'actions',
      header: isAr ? 'كشف الحساب' : 'Statement',
      numeric: true,
      cell: (r) => (
        <Button size="sm" variant="outline" onClick={() => void openStatement(r)}>
          <Eye className="h-3.5 w-3.5" />
          <span>{isAr ? 'كشف حساب' : 'Statement'}</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={isAr ? 'العملاء والموردون وأعمار الديون' : 'Customers, Suppliers & Aging'}
        subtitle={
          isAr
            ? 'إدارة بيانات العملاء والموردين (الرقم الضريبي والسجل التجاري) وكشف الحساب وتقرير أعمار الديون.'
            : 'Manage customer/supplier profiles, ZATCA VAT details, statements, and 4-bucket Aging Reports.'
        }
        actions={
          canManage ? (
            <Button size="sm" data-testid="new-contact-btn" onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'إضافة عميل / مورد' : 'Add Contact'}</span>
            </Button>
          ) : undefined
        }
      />

      <Tabs defaultValue="customers">
        <TabsList>
          <TabsTrigger value="customers">
            <Users className="me-1.5 h-3.5 w-3.5" />
            {isAr ? 'العملاء' : 'Customers'} ({customers.length})
          </TabsTrigger>
          <TabsTrigger value="suppliers">
            {isAr ? 'الموردون' : 'Suppliers'} ({suppliers.length})
          </TabsTrigger>
          <TabsTrigger value="aging" data-testid="tab-aging-report">
            <Clock className="me-1.5 h-3.5 w-3.5" />
            {isAr ? 'تقرير أعمار الديون' : 'Aging Report'}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="customers" className="mt-4">
          <SectionCard title={isAr ? 'دليل العملاء' : 'Customers Directory'}>
            <DataTable
              data={customers}
              columns={buildColumns('customer')}
              getRowKey={(r) => r.id}
              loading={loading}
              searchPlaceholder={isAr ? 'بحث بالاسم أو الرقم الضريبي أو الجوال...' : 'Search by name, VAT, or phone...'}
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

        <TabsContent value="suppliers" className="mt-4">
          <SectionCard title={isAr ? 'دليل الموردين' : 'Suppliers Directory'}>
            <DataTable
              data={suppliers}
              columns={buildColumns('supplier')}
              getRowKey={(r) => r.id}
              loading={loading}
              searchPlaceholder={isAr ? 'بحث في الموردين...' : 'Search suppliers...'}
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

        <TabsContent value="aging" className="mt-4 space-y-4">
          <SectionCard
            title={isAr ? 'تقرير أعمار الديون (0–30 / 31–60 / 61–90 / +90 يوم)' : 'Aging Report (4 Buckets)'}
            headerAction={
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={isAr ? 'نوع التقرير' : 'Aging Type'}
                  value={agingType}
                  onChange={(e) => setAgingType(e.target.value as 'customer' | 'supplier')}
                  className="h-8 rounded-brand border border-edge-strong bg-surface-card px-2.5 text-xs text-ink-primary"
                >
                  <option value="customer">{isAr ? 'أعمار ديون العملاء (ذمم مدينة)' : 'Customer Receivables'}</option>
                  <option value="supplier">{isAr ? 'أعمار ديون الموردين (ذمم دائنة)' : 'Supplier Payables'}</option>
                </select>
                <Input
                  type="date"
                  value={agingAsOf}
                  onChange={(e) => setAgingAsOf(e.target.value)}
                  className="h-8 w-36 text-xs"
                  dir="ltr"
                />
              </div>
            }
          >
            {agingReport && (
              <div className="space-y-4">
                <Grid cols={4} gap="md">
                  <GridItem>
                    <KpiCard
                      title={isAr ? '0 – 30 يوماً' : '0 – 30 Days'}
                      value={<FinancialAmount amount={agingReport.totals.bucket_0_30} currency={currency} locale={locale} />}
                    />
                  </GridItem>
                  <GridItem>
                    <KpiCard
                      title={isAr ? '31 – 60 يوماً' : '31 – 60 Days'}
                      value={<FinancialAmount amount={agingReport.totals.bucket_31_60} currency={currency} locale={locale} />}
                    />
                  </GridItem>
                  <GridItem>
                    <KpiCard
                      title={isAr ? '61 – 90 يوماً' : '61 – 90 Days'}
                      value={<FinancialAmount amount={agingReport.totals.bucket_61_90} currency={currency} locale={locale} />}
                    />
                  </GridItem>
                  <GridItem>
                    <KpiCard
                      title={isAr ? 'أكثر من 90 يوماً' : '90+ Days'}
                      value={<FinancialAmount amount={agingReport.totals.bucket_90_plus} currency={currency} locale={locale} />}
                    />
                  </GridItem>
                </Grid>

                <div className="overflow-x-auto rounded-brand border border-edge-subtle">
                  <table className="w-full text-sm">
                    <thead className="border-b border-edge-subtle bg-surface-muted text-xs text-ink-secondary">
                      <tr>
                        <th className="px-3 py-2.5 text-start">{isAr ? 'الجهة' : 'Contact'}</th>
                        <th className="px-3 py-2.5 text-end">0–30</th>
                        <th className="px-3 py-2.5 text-end">31–60</th>
                        <th className="px-3 py-2.5 text-end">61–90</th>
                        <th className="px-3 py-2.5 text-end">90+</th>
                        <th className="px-3 py-2.5 text-end">{isAr ? 'الإجمالي المستحق' : 'Total Due'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-edge-subtle">
                      {agingReport.rows.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-xs text-ink-muted">
                            {isAr ? 'لا توجد ذمم مفتوحة حتى هذا التاريخ.' : 'No open balances as of this date.'}
                          </td>
                        </tr>
                      ) : (
                        agingReport.rows.map((row) => (
                          <tr key={row.contact_id} className="hover:bg-surface-muted/40">
                            <td className="px-3 py-2.5 text-start font-medium text-ink-primary">
                              {isAr ? row.name_ar : row.name_en}
                              <span className="ms-2 font-mono text-xs text-ink-muted">{row.code}</span>
                            </td>
                            <td className="px-3 py-2.5 text-end"><FinancialAmount amount={row.bucket_0_30} currency={currency} locale={locale} showSymbol={false} /></td>
                            <td className="px-3 py-2.5 text-end"><FinancialAmount amount={row.bucket_31_60} currency={currency} locale={locale} showSymbol={false} /></td>
                            <td className="px-3 py-2.5 text-end"><FinancialAmount amount={row.bucket_61_90} currency={currency} locale={locale} showSymbol={false} /></td>
                            <td className="px-3 py-2.5 text-end"><FinancialAmount amount={row.bucket_90_plus} currency={currency} locale={locale} showSymbol={false} /></td>
                            <td className="px-3 py-2.5 text-end font-bold"><FinancialAmount amount={row.total_due} currency={currency} locale={locale} /></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot className="border-t-2 border-edge-strong bg-surface-muted/60 font-bold">
                      <tr>
                        <td className="px-3 py-2.5 text-start">{isAr ? 'الإجمالي الكلي' : 'Grand Total'}</td>
                        <td className="px-3 py-2.5 text-end"><FinancialAmount amount={agingReport.totals.bucket_0_30} currency={currency} locale={locale} showSymbol={false} /></td>
                        <td className="px-3 py-2.5 text-end"><FinancialAmount amount={agingReport.totals.bucket_31_60} currency={currency} locale={locale} showSymbol={false} /></td>
                        <td className="px-3 py-2.5 text-end"><FinancialAmount amount={agingReport.totals.bucket_61_90} currency={currency} locale={locale} showSymbol={false} /></td>
                        <td className="px-3 py-2.5 text-end"><FinancialAmount amount={agingReport.totals.bucket_90_plus} currency={currency} locale={locale} showSymbol={false} /></td>
                        <td className="px-3 py-2.5 text-end text-brand-primary" data-testid="aging-grand-total">
                          <FinancialAmount amount={agingReport.totals.total_due} currency={currency} locale={locale} />
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}
          </SectionCard>
        </TabsContent>
      </Tabs>

      {/* Create Contact Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{isAr ? 'إضافة عميل أو مورد جديد' : 'New Contact'}</DialogTitle>
            <DialogDescription>
              {isAr ? 'أدخل البيانات الأساسية والرقم الضريبي للتوافق مع فواتير المنشآت.' : 'Enter basic profile and tax registration number for business invoicing.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'التصنيف' : 'Type'}</Label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as 'customer' | 'supplier' | 'both')}
                    className="h-9 w-full rounded-brand border border-edge-strong bg-surface-card px-2.5 text-sm text-ink-primary"
                  >
                    <option value="customer">{isAr ? 'عميل' : 'Customer'}</option>
                    <option value="supplier">{isAr ? 'مورد' : 'Supplier'}</option>
                    <option value="both">{isAr ? 'عميل ومورد' : 'Both'}</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'أيام الاستحقاق' : 'Payment Terms (Days)'}</Label>
                  <Input type="number" min="0" value={termsDays} onChange={(e) => setTermsDays(e.target.value)} dir="ltr" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الاسم بالعربية *' : 'Arabic Name *'}</Label>
                  <Input value={nameAr} onChange={(e) => setNameAr(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الاسم بالإنجليزية' : 'English Name'}</Label>
                  <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} dir="ltr" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الجوال' : 'Phone'}</Label>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} dir="ltr" />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'البريد الإلكتروني' : 'Email'}</Label>
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{isAr ? 'الرقم الضريبي (15 خانة)' : 'VAT Number'}</Label>
                  <Input value={vatNumber} onChange={(e) => setVatNumber(e.target.value)} dir="ltr" placeholder="310..." />
                </div>
                <div className="space-y-1.5">
                  <Label>{isAr ? 'السجل التجاري' : 'CR Number'}</Label>
                  <Input value={crNumber} onChange={(e) => setCrNumber(e.target.value)} dir="ltr" />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" loading={saving}>
                {isAr ? 'حفظ الجهة' : 'Save Contact'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Contact Statement & Chatter Sheet */}
      <Sheet open={Boolean(activeContact)} onOpenChange={(o) => !o && setActiveContact(null)}>
        <SheetContent side="end" size="xl">
          <SheetHeader>
            <SheetTitle>
              {activeContact ? (isAr ? activeContact.name_ar : activeContact.name_en) : ''}
            </SheetTitle>
            <SheetDescription>
              {activeContact?.code}
              {activeContact?.vat_number
                ? ` · ${isAr ? 'الرقم الضريبي:' : 'Tax #:'} ${activeContact.vat_number}`
                : ''}
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4">
            {loadingStatement ? (
              <p className="text-center text-xs text-ink-muted py-6">{isAr ? 'جاري تحميل كشف الحساب...' : 'Loading statement...'}</p>
            ) : statement ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-brand border border-edge-subtle bg-surface-muted/50 px-4 py-3 text-sm">
                  <span className="font-medium text-ink-secondary">{isAr ? 'الرصيد الختامي' : 'Closing Balance'}</span>
                  <FinancialAmount amount={statement.closing_balance} currency={currency} locale={locale} className="text-base font-bold" />
                </div>
                <div className="overflow-x-auto rounded-brand border border-edge-subtle">
                  <table className="w-full text-xs">
                    <thead className="border-b border-edge-subtle bg-surface-muted text-ink-secondary">
                      <tr>
                        <th className="px-2.5 py-2 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                        <th className="px-2.5 py-2 text-start">{isAr ? 'المستند' : 'Document'}</th>
                        <th className="px-2.5 py-2 text-end">{isAr ? 'مدين' : 'Debit'}</th>
                        <th className="px-2.5 py-2 text-end">{isAr ? 'دائن' : 'Credit'}</th>
                        <th className="px-2.5 py-2 text-end">{isAr ? 'الرصيد' : 'Balance'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-edge-subtle">
                      {statement.entries.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-3 py-6 text-center text-ink-muted">
                            {isAr ? 'لا توجد حركات مالية بعد.' : 'No financial movements yet.'}
                          </td>
                        </tr>
                      ) : (
                        statement.entries.map((entry) => (
                          <tr key={`${entry.type}-${entry.id}`}>
                            <td className="px-2.5 py-2 tabular-nums">{entry.date}</td>
                            <td className="px-2.5 py-2 text-start">
                              <span className="font-mono font-semibold">{entry.number}</span>
                              <p className="text-ink-muted">{entry.description}</p>
                            </td>
                            <td className="px-2.5 py-2 text-end"><FinancialAmount amount={entry.debit} currency={currency} locale={locale} showSymbol={false} /></td>
                            <td className="px-2.5 py-2 text-end"><FinancialAmount amount={entry.credit} currency={currency} locale={locale} showSymbol={false} /></td>
                            <td className="px-2.5 py-2 text-end font-semibold"><FinancialAmount amount={entry.running_balance} currency={currency} locale={locale} showSymbol={false} /></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {activeContact && (
              <DocumentChatter
                entityType="contact"
                entityId={activeContact.id}
                isReadOnly={isReadOnly}
                canUploadFiles={hasPermission('files.upload')}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
