import { apiRequest, type PaginationMeta } from './client';
import type {
  ItemCategoryDto,
  ItemModifierGroupDto,
  InventoryMovementDto,
  ItemDto,
  ContactDto,
  ContactStatementDto,
  AgingReportDto,
  QuoteDto,
  InvoiceDto,
  ExpenseDto,
  PaymentDto,
} from './types';

export const tenantOperationsApi = {
  // Daily Operations Engine (Phase 6)
  listItemCategories: () =>
    apiRequest<{ categories: ItemCategoryDto[] }>('/api/v1/tenant/operations/item-categories'),
  createItemCategory: (payload: {
    code: string;
    name_ar: string;
    name_en: string;
    show_in_pos?: boolean;
    sort_order?: number;
  }) =>
    apiRequest<{ category: ItemCategoryDto }>('/api/v1/tenant/operations/item-categories', {
      method: 'POST',
      body: payload,
    }),
  deleteItemCategory: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/operations/item-categories/${id}`, { method: 'DELETE' }),

  listItems: (params?: { type?: 'service' | 'product'; search?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.type) qs.set('type', params.type);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ items: ItemDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/operations/items${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getItem: (id: string) =>
    apiRequest<{ item: ItemDto; available_quantity?: string }>(`/api/v1/tenant/operations/items/${id}`),
  createItem: (payload: {
    category_id?: string | null;
    type: 'service' | 'product';
    item_structure?: 'simple' | 'variable_parent' | 'variant' | 'composite';
    sku: string;
    barcode?: string | null;
    name_ar: string;
    name_en?: string;
    unit?: string;
    sale_price: string;
    cost_price?: string;
    tax_rate_id?: string | null;
    tax_inclusive?: boolean;
    track_inventory?: boolean;
    track_batch_expiry?: boolean;
    expiry_alert_days?: number;
    opening_stock?: string;
    opening_branch_id?: string | null;
    opening_batch_number?: string | null;
    opening_expiry_date?: string | null;
    reorder_level?: string;
    show_in_pos?: boolean;
    kitchen_station?: string | null;
    modifier_group_ids?: string[];
  }) =>
    apiRequest<{ item: ItemDto }>('/api/v1/tenant/operations/items', {
      method: 'POST',
      body: payload,
    }),
  updateItem: (id: string, payload: Record<string, unknown>) =>
    apiRequest<{ item: ItemDto }>(`/api/v1/tenant/operations/items/${id}`, {
      method: 'PUT',
      body: payload,
    }),
  deleteItem: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/operations/items/${id}`, { method: 'DELETE' }),
  adjustItemStock: (
    id: string,
    payload: {
      movement_type: 'manual_in' | 'manual_out';
      quantity: string;
      unit_cost?: string;
      branch_id?: string | null;
      batch_number?: string | null;
      expiry_date?: string | null;
      notes?: string;
    }
  ) =>
    apiRequest<{ item: ItemDto; movement: InventoryMovementDto }>(
      `/api/v1/tenant/operations/items/${id}/adjust-stock`,
      { method: 'POST', body: payload }
    ),

  listModifierGroups: () =>
    apiRequest<{ modifier_groups: ItemModifierGroupDto[] }>('/api/v1/tenant/operations/modifier-groups'),
  createModifierGroup: (payload: {
    name_ar: string;
    name_en: string;
    selection_type: 'single' | 'multiple';
    is_required?: boolean;
    modifiers: Array<{ name_ar: string; name_en?: string; price_delta?: string }>;
  }) =>
    apiRequest<{ modifier_group: ItemModifierGroupDto }>('/api/v1/tenant/operations/modifier-groups', {
      method: 'POST',
      body: payload,
    }),
  deleteModifierGroup: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/operations/modifier-groups/${id}`, { method: 'DELETE' }),

  listContacts: (params?: { type?: 'customer' | 'supplier' | 'both'; search?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.type) qs.set('type', params.type);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ contacts: ContactDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/operations/contacts${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  createContact: (payload: {
    type: 'customer' | 'supplier' | 'both';
    code?: string;
    name_ar: string;
    name_en?: string;
    phone?: string;
    email?: string;
    vat_number?: string;
    cr_number?: string;
    payment_terms_days?: number;
    notes?: string;
  }) =>
    apiRequest<{ contact: ContactDto }>('/api/v1/tenant/operations/contacts', {
      method: 'POST',
      body: payload,
    }),
  updateContact: (id: string, payload: Partial<ContactDto>) =>
    apiRequest<{ contact: ContactDto }>(`/api/v1/tenant/operations/contacts/${id}`, {
      method: 'PUT',
      body: payload,
    }),
  deleteContact: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/operations/contacts/${id}`, { method: 'DELETE' }),
  getContactStatement: (id: string) =>
    apiRequest<ContactStatementDto>(`/api/v1/tenant/operations/contacts/${id}/statement`),
  getAgingReport: (params?: { type?: 'customer' | 'supplier'; as_of_date?: string }) => {
    const qs = new URLSearchParams();
    if (params?.type) qs.set('type', params.type);
    if (params?.as_of_date) qs.set('as_of_date', params.as_of_date);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<AgingReportDto>(`/api/v1/tenant/operations/contacts/aging${suffix}`);
  },

  listQuotes: (params?: { status?: string; branch_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ quotes: QuoteDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/operations/quotes${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getQuote: (id: string) =>
    apiRequest<{ quote: QuoteDto }>(`/api/v1/tenant/operations/quotes/${id}`),
  createQuote: (payload: {
    branch_id?: string | null;
    contact_id: string;
    issue_date: string;
    expiry_date?: string;
    notes_ar?: string;
    lines: Array<{
      item_id?: string | null;
      description: string;
      quantity: string;
      unit_price: string;
      discount_type?: string;
      discount_value?: string;
      tax_rate?: string;
      tax_inclusive?: boolean;
    }>;
  }) =>
    apiRequest<{ quote: QuoteDto }>('/api/v1/tenant/operations/quotes', {
      method: 'POST',
      body: payload,
    }),
  updateQuoteStatus: (id: string, status: QuoteDto['status']) =>
    apiRequest<{ quote: QuoteDto }>(`/api/v1/tenant/operations/quotes/${id}/status`, {
      method: 'PATCH',
      body: { status },
    }),
  convertQuoteToInvoice: (id: string, invoiceType: 'b2b' | 'b2c' = 'b2b') =>
    apiRequest<{ quote: QuoteDto; invoice: InvoiceDto }>(
      `/api/v1/tenant/operations/quotes/${id}/convert`,
      { method: 'POST', body: { invoice_type: invoiceType } }
    ),

  listInvoices: (params?: { document_type?: string; status?: string; branch_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.document_type) qs.set('document_type', params.document_type);
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ invoices: InvoiceDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/operations/invoices${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getInvoice: (id: string) =>
    apiRequest<{ invoice: InvoiceDto }>(`/api/v1/tenant/operations/invoices/${id}`),
  createInvoice: (payload: {
    branch_id?: string | null;
    contact_id: string;
    cost_center_id?: string | null;
    invoice_type: 'b2b' | 'b2c';
    issue_date: string;
    due_date?: string;
    notes_ar?: string;
    post_immediately?: boolean;
    lines: Array<{
      item_id?: string | null;
      description: string;
      quantity: string;
      unit_price: string;
      discount_type?: string;
      discount_value?: string;
      tax_rate?: string;
      tax_inclusive?: boolean;
    }>;
  }) =>
    apiRequest<{ invoice: InvoiceDto }>('/api/v1/tenant/operations/invoices', {
      method: 'POST',
      body: payload,
    }),
  postInvoice: (id: string) =>
    apiRequest<{ invoice: InvoiceDto }>(`/api/v1/tenant/operations/invoices/${id}/post`, {
      method: 'POST',
    }),
  deleteInvoice: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/operations/invoices/${id}`, { method: 'DELETE' }),
  issueCreditNote: (id: string, payload: { reason: string; post_immediately?: boolean }) =>
    apiRequest<{ credit_note: InvoiceDto }>(`/api/v1/tenant/operations/invoices/${id}/credit-note`, {
      method: 'POST',
      body: payload,
    }),

  listExpenses: (params?: { payment_source?: string; status?: string; branch_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.payment_source) qs.set('payment_source', params.payment_source);
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ expenses: ExpenseDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/operations/expenses${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getExpense: (id: string) =>
    apiRequest<{ expense: ExpenseDto }>(`/api/v1/tenant/operations/expenses/${id}`),
  createExpense: (payload: {
    branch_id?: string | null;
    contact_id?: string | null;
    cost_center_id?: string | null;
    expense_type: 'direct_expense' | 'supplier_bill';
    vendor_invoice_number?: string;
    expense_date: string;
    due_date?: string;
    payment_source: 'payable' | 'treasury' | 'partner';
    treasury_account_id?: string | null;
    company_partner_id?: string | null;
    receipt_file_id?: string | null;
    notes?: string;
    post_immediately?: boolean;
    lines: Array<{
      account_id: string;
      description: string;
      quantity?: string;
      unit_price: string;
      tax_rate?: string;
      tax_inclusive?: boolean;
    }>;
  }) =>
    apiRequest<{ expense: ExpenseDto }>('/api/v1/tenant/operations/expenses', {
      method: 'POST',
      body: payload,
    }),
  postExpense: (id: string) =>
    apiRequest<{ expense: ExpenseDto }>(`/api/v1/tenant/operations/expenses/${id}/post`, {
      method: 'POST',
    }),

  listPayments: (params?: { direction?: 'inbound' | 'outbound'; branch_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.direction) qs.set('direction', params.direction);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      payments: PaymentDto[];
      meta?: PaginationMeta;
      summary: { total_inbound: string; total_outbound: string; net_flow: string };
    }>(`/api/v1/tenant/operations/payments${suffix}`, { bypassCache: params?.bypassCache });
  },
  recordPayment: (payload: {
    branch_id?: string | null;
    direction: 'inbound' | 'outbound';
    contact_id?: string | null;
    invoice_id?: string | null;
    expense_id?: string | null;
    purchase_bill_id?: string | null;
    treasury_account_id: string;
    payment_method: PaymentDto['payment_method'];
    payment_date: string;
    amount: string;
    reference?: string;
    notes?: string;
    idempotency_key?: string;
  }) =>
    apiRequest<{ payment: PaymentDto }>('/api/v1/tenant/operations/payments', {
      method: 'POST',
      body: payload,
    }),

};
