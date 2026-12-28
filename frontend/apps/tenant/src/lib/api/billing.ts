import { apiRequest, downloadAuthenticatedBinary } from './client';
import type {
  TenantSubscriptionDto,
  TenantBillingInvoiceDto,
  PlanChangeEvaluationDto,
  PlanChangeRequestDto,
  TenantBillingOverviewDto,
  TenantBillingInvoiceDetailDto,
} from './types';

export const tenantBillingApi = {
  // Phase 13 & 17 — Tenant Subscription, Hybrid Plan Changes & Direct Invoice Payment
  listBillingInvoices: () =>
    apiRequest<{
      invoices: TenantBillingInvoiceDto[];
      subscription?: TenantSubscriptionDto | null;
    }>('/api/v1/tenant/billing/invoices'),
  getBillingOverview: () =>
    apiRequest<TenantBillingOverviewDto>('/api/v1/tenant/billing/overview'),
  submitPlanChangeRequest: (payload: {
    requested_plan_id: string;
    billing_cycle: 'monthly' | 'yearly';
    tenant_notes?: string;
    request_custom_quote?: boolean;
  }) =>
    apiRequest<{
      request: PlanChangeRequestDto;
      invoice: TenantBillingInvoiceDto | null;
      payment_url: string | null;
      immediate_payment_required: boolean;
      evaluation: PlanChangeEvaluationDto;
    }>('/api/v1/tenant/billing/plan-change-requests', {
      method: 'POST',
      body: payload,
    }),
  cancelPlanChangeRequest: (requestId: string) =>
    apiRequest<{ request: PlanChangeRequestDto }>(
      `/api/v1/tenant/billing/plan-change-requests/${requestId}/cancel`,
      { method: 'POST' }
    ),
  getBillingInvoice: (invoiceId: string) =>
    apiRequest<TenantBillingInvoiceDetailDto>(`/api/v1/tenant/billing/invoices/${invoiceId}`),
  payBillingInvoice: (
    invoiceId: string,
    payload: { gateway_code: string; simulate_result?: 'paid' | 'failed'; idempotency_key?: string },
    idempotencyKey?: string
  ) =>
    apiRequest<{
      invoice: TenantBillingInvoiceDto;
      paid: boolean;
      idempotent_replay: boolean;
      message: string;
    }>(`/api/v1/tenant/billing/invoices/${invoiceId}/pay`, {
      method: 'POST',
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
      body: payload,
    }),
  uploadBillingInvoiceReceipt: async (
    invoiceId: string,
    file: File
  ): Promise<{ invoice: TenantBillingInvoiceDto }> => {
    const form = new FormData();
    form.append('receipt', file);
    return apiRequest<{ invoice: TenantBillingInvoiceDto }>(
      `/api/v1/tenant/billing/invoices/${invoiceId}/bank-receipt`,
      {
        method: 'POST',
        body: form,
      }
    );
  },
  downloadBillingInvoicePdf: (invoiceId: string, invoiceNumber: string) =>
    downloadAuthenticatedBinary(`/api/v1/tenant/billing/invoices/${invoiceId}/pdf`, `${invoiceNumber}.pdf`),
};
