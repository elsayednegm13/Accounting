import { apiRequest, apiFetchBlobUrl, type PaginationMeta } from './client';
import type {
  PlatformSubscriptionRecord,
  CheckoutSessionRecord,
  PlatformInvoiceRecord,
  PlatformInvoicesSummary,
  PlanChangeRequestRecord,
  BillingAutomationConfigRecord,
  BillingAutomationRunSummary,
  PaymentGatewayRecord,
} from './types';

export const superAdminCommerceApi = {
  // Phase 11 — Subscriptions & Bank Transfers
  listSubscriptions: (params?: { status?: string; tenant_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.tenant_id) qs.set('tenant_id', params.tenant_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ subscriptions: PlatformSubscriptionRecord[] }>(`/super-admin/subscriptions${suffix}`);
  },
  createSubscription: (body: Record<string, unknown>) =>
    apiRequest<{ subscription: PlatformSubscriptionRecord }>('/super-admin/subscriptions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateSubscription: (id: string, body: Record<string, unknown>) =>
    apiRequest<{ subscription: PlatformSubscriptionRecord }>(`/super-admin/subscriptions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  listCheckoutSessions: (params?: { status?: string; gateway_code?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.gateway_code) qs.set('gateway_code', params.gateway_code);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ sessions: CheckoutSessionRecord[] }>(`/super-admin/checkout-sessions${suffix}`);
  },
  approveBankTransfer: (sessionId: string) =>
    apiRequest<{ session: CheckoutSessionRecord; emailed_to: string }>(
      `/super-admin/checkout-sessions/${sessionId}/approve-bank`,
      { method: 'POST' }
    ),
  rejectBankTransfer: (sessionId: string, reason: string) =>
    apiRequest<{ session: CheckoutSessionRecord }>(
      `/super-admin/checkout-sessions/${sessionId}/reject-bank`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),
  fetchBankReceiptBlobUrl: (sessionId: string) =>
    apiFetchBlobUrl(`/super-admin/checkout-sessions/${sessionId}/receipt`),

  // Phase 11 — Platform Billing Invoices
  listInvoices: (params?: { status?: string; search?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ invoices: PlatformInvoiceRecord[]; summary: PlatformInvoicesSummary; meta?: PaginationMeta }>(
      `/super-admin/invoices${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  createInvoice: (body: Record<string, unknown>) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>('/super-admin/invoices', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getInvoice: (id: string) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>(`/super-admin/invoices/${id}`),
  fetchInvoicePdfBlobUrl: (id: string) =>
    apiFetchBlobUrl(`/super-admin/invoices/${id}/pdf`),
  sendInvoiceEmail: (id: string, recipientEmail?: string) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>(`/super-admin/invoices/${id}/send-email`, {
      method: 'POST',
      body: JSON.stringify(recipientEmail ? { recipient_email: recipientEmail } : {}),
    }),
  sendInvoiceReminder: (id: string) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>(`/super-admin/invoices/${id}/send-reminder`, {
      method: 'POST',
    }),
  markInvoicePaid: (id: string, body: { payment_gateway_code?: string; payment_reference?: string }) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>(`/super-admin/invoices/${id}/mark-paid`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  approveInvoiceBank: (id: string, paymentReference?: string) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>(`/super-admin/invoices/${id}/approve-bank`, {
      method: 'POST',
      body: JSON.stringify(paymentReference ? { payment_reference: paymentReference } : {}),
    }),
  rejectInvoiceBank: (id: string, reason: string) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>(`/super-admin/invoices/${id}/reject-bank`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  fetchInvoiceReceiptBlobUrl: (id: string) =>
    apiFetchBlobUrl(`/super-admin/invoices/${id}/receipt`),
  voidInvoice: (id: string) =>
    apiRequest<{ invoice: PlatformInvoiceRecord }>(`/super-admin/invoices/${id}/void`, {
      method: 'POST',
    }),

  // Phase 17 — Hybrid Plan Change Requests & Billing Automation
  listPlanChangeRequests: (params?: { status?: string; search?: string; page?: number; per_page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      requests: PlanChangeRequestRecord[];
      meta?: PaginationMeta;
      summary: { pending_count: number; awaiting_payment_count: number; completed_count: number };
    }>(`/super-admin/plan-change-requests${suffix}`);
  },
  approvePlanChangeRequest: (
    id: string,
    body: {
      custom_subtotal?: string | number | null;
      activate_immediately?: boolean;
      force_with_quota_conflicts?: boolean;
      admin_notes?: string;
    }
  ) =>
    apiRequest<{ request: PlanChangeRequestRecord; invoice: PlatformInvoiceRecord; payment_url: string }>(
      `/super-admin/plan-change-requests/${id}/approve`,
      { method: 'POST', body: JSON.stringify(body) }
    ),
  rejectPlanChangeRequest: (id: string, body: { reason: string; admin_notes?: string }) =>
    apiRequest<{ request: PlanChangeRequestRecord }>(
      `/super-admin/plan-change-requests/${id}/reject`,
      { method: 'POST', body: JSON.stringify(body) }
    ),
  getBillingAutomationSettings: () =>
    apiRequest<{ config: BillingAutomationConfigRecord }>('/super-admin/billing/automation-settings'),
  updateBillingAutomationSettings: (body: Partial<BillingAutomationConfigRecord>) =>
    apiRequest<{ config: BillingAutomationConfigRecord }>('/super-admin/billing/automation-settings', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  runBillingReminders: () =>
    apiRequest<BillingAutomationRunSummary>('/super-admin/billing/run-reminders', {
      method: 'POST',
    }),

  // Phase 11 — Payment Gateways & Mail (Resend)
  listPaymentGateways: () =>
    apiRequest<{ gateways: PaymentGatewayRecord[] }>('/super-admin/payment-gateways'),
  updatePaymentGateway: (code: string, body: Record<string, unknown>) =>
    apiRequest<{ gateway: PaymentGatewayRecord }>(`/super-admin/payment-gateways/${code}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
};
