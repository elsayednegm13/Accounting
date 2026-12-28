import { apiRequest, type PaginationMeta } from './client';
import type {
  AccountType,
  CoaTemplate,
  AccountDto,
  AccountLedgerDto,
  AccountingPeriodDto,
  FiscalYearDto,
  TaxRateDto,
  TreasuryAccountDto,
  CompanyPartnerDto,
  JournalEntryDto,
  TrialBalanceDto,
  AccountingOverviewDto,
} from './types';

export const tenantAccountingApi = {
  // Accounting Core (Phase 5)
  getAccountingOverview: (params?: { branch_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<AccountingOverviewDto>(`/api/v1/tenant/accounting/overview${suffix}`);
  },

  getTrialBalance: (params?: { from_date?: string; to_date?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from_date) qs.set('from_date', params.from_date);
    if (params?.to_date) qs.set('to_date', params.to_date);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<TrialBalanceDto>(`/api/v1/tenant/accounting/trial-balance${suffix}`);
  },

  listAccounts: (params?: { type?: AccountType; postable_only?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.type) qs.set('type', params.type);
    if (params?.postable_only) qs.set('postable_only', '1');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ accounts: AccountDto[]; templates: CoaTemplate[] }>(
      `/api/v1/tenant/accounting/accounts${suffix}`
    );
  },

  createAccount: (payload: {
    parent_id?: string | null;
    code: string;
    name_ar: string;
    name_en: string;
    type: AccountType;
    sub_type?: string;
    is_group?: boolean;
    description_ar?: string;
    description_en?: string;
  }) =>
    apiRequest<{ account: AccountDto }>('/api/v1/tenant/accounting/accounts', {
      method: 'POST',
      body: payload,
    }),

  updateAccount: (id: string, payload: Partial<AccountDto>) =>
    apiRequest<{ account: AccountDto }>(`/api/v1/tenant/accounting/accounts/${id}`, {
      method: 'PUT',
      body: payload,
    }),

  deleteAccount: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/accounting/accounts/${id}`, { method: 'DELETE' }),

  applyCoaTemplate: (template: CoaTemplate) =>
    apiRequest<{ template: CoaTemplate; created: number; total: number }>(
      '/api/v1/tenant/accounting/accounts/apply-template',
      { method: 'POST', body: { template } }
    ),

  getAccountLedger: (accountId: string, params?: { from_date?: string; to_date?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from_date) qs.set('from_date', params.from_date);
    if (params?.to_date) qs.set('to_date', params.to_date);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<AccountLedgerDto>(
      `/api/v1/tenant/accounting/accounts/${accountId}/ledger${suffix}`
    );
  },

  listJournals: (params?: { status?: string; source_type?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.source_type) qs.set('source_type', params.source_type);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ journals: JournalEntryDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/accounting/journals${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },

  getJournal: (id: string) =>
    apiRequest<{ journal: JournalEntryDto }>(`/api/v1/tenant/accounting/journals/${id}`),

  createJournal: (payload: {
    entry_date: string;
    description: string;
    reference?: string;
    post_immediately?: boolean;
    idempotency_key?: string;
    lines: Array<{
      account_id: string;
      cost_center_id?: string | null;
      description?: string;
      debit: string;
      credit: string;
    }>;
  }) =>
    apiRequest<{ journal: JournalEntryDto }>('/api/v1/tenant/accounting/journals', {
      method: 'POST',
      body: payload,
    }),

  postJournal: (id: string) =>
    apiRequest<{ journal: JournalEntryDto }>(`/api/v1/tenant/accounting/journals/${id}/post`, {
      method: 'POST',
    }),

  reverseJournal: (id: string, payload: { reversal_date: string; reason: string }) =>
    apiRequest<{ reversal_journal: JournalEntryDto; original_journal: JournalEntryDto }>(
      `/api/v1/tenant/accounting/journals/${id}/reverse`,
      { method: 'POST', body: payload }
    ),

  deleteJournal: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/accounting/journals/${id}`, { method: 'DELETE' }),

  listTreasuries: () =>
    apiRequest<{ treasuries: TreasuryAccountDto[] }>('/api/v1/tenant/accounting/treasury'),

  createTreasury: (payload: {
    type: 'cash' | 'bank' | 'mada_wallet';
    name_ar: string;
    name_en: string;
    bank_name?: string;
    iban?: string;
    account_number?: string;
    opening_balance?: string;
    opening_date?: string;
    is_default?: boolean;
  }) =>
    apiRequest<{ treasury: TreasuryAccountDto; opening_journal: JournalEntryDto | null }>(
      '/api/v1/tenant/accounting/treasury',
      { method: 'POST', body: payload }
    ),

  transferTreasury: (payload: {
    from_treasury_id: string;
    to_treasury_id: string;
    amount: string;
    entry_date: string;
    description?: string;
  }) =>
    apiRequest<{ journal: JournalEntryDto }>('/api/v1/tenant/accounting/treasury/transfer', {
      method: 'POST',
      body: payload,
    }),

  listPartners: () =>
    apiRequest<{ partners: CompanyPartnerDto[] }>('/api/v1/tenant/accounting/partners'),

  createPartner: (payload: {
    name_ar: string;
    name_en: string;
    national_id?: string;
    ownership_percentage?: string;
  }) =>
    apiRequest<{ partner: CompanyPartnerDto }>('/api/v1/tenant/accounting/partners', {
      method: 'POST',
      body: payload,
    }),

  recordPartnerMovement: (
    partnerId: string,
    payload: {
      direction: 'contribution' | 'withdrawal';
      treasury_account_id: string;
      amount: string;
      entry_date: string;
      description?: string;
    }
  ) =>
    apiRequest<{ journal: JournalEntryDto; net_balance: string }>(
      `/api/v1/tenant/accounting/partners/${partnerId}/movements`,
      { method: 'POST', body: payload }
    ),

  listTaxRates: () =>
    apiRequest<{ tax_rates: TaxRateDto[] }>('/api/v1/tenant/accounting/tax-rates'),

  createTaxRate: (payload: {
    code: string;
    name_ar: string;
    name_en: string;
    rate: string;
    category: TaxRateDto['category'];
    zatca_code: TaxRateDto['zatca_code'];
    scope: TaxRateDto['scope'];
    output_account_id?: string | null;
    input_account_id?: string | null;
    is_default?: boolean;
  }) =>
    apiRequest<{ tax_rate: TaxRateDto }>('/api/v1/tenant/accounting/tax-rates', {
      method: 'POST',
      body: payload,
    }),

  updateTaxRate: (id: string, payload: Partial<TaxRateDto>) =>
    apiRequest<{ tax_rate: TaxRateDto }>(`/api/v1/tenant/accounting/tax-rates/${id}`, {
      method: 'PUT',
      body: payload,
    }),

  listAccountingPeriods: () =>
    apiRequest<{ fiscal_years: FiscalYearDto[] }>('/api/v1/tenant/accounting/periods'),

  lockAccountingPeriod: (periodId: string) =>
    apiRequest<{ period: AccountingPeriodDto }>(
      `/api/v1/tenant/accounting/periods/${periodId}/lock`,
      { method: 'POST' }
    ),

  unlockAccountingPeriod: (periodId: string) =>
    apiRequest<{ period: AccountingPeriodDto }>(
      `/api/v1/tenant/accounting/periods/${periodId}/unlock`,
      { method: 'POST' }
    ),

};
