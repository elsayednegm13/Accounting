import { apiRequest, type PaginationMeta } from './client';
import type {
  TenantRecord,
  SupportTicketMessageRecord,
  SupportTicketRecord,
  EmailCampaignRecord,
  PlatformSubscriptionRecord,
  PlatformInvoiceRecord,
  PlatformMailConfigRecord,
  EmailDeliveryLogRecord,
  ContactLeadRecord,
  ContactFormConfigRecord,
  SuperAdminNotificationRecord,
} from './types';

export const superAdminCommsApi = {
  listTickets: (params?: { source?: string; department?: string; priority?: string; status?: string; search?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.source) qs.set('source', params.source);
    if (params?.department) qs.set('department', params.department);
    if (params?.priority) qs.set('priority', params.priority);
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ tickets: SupportTicketRecord[]; meta?: PaginationMeta }>(`/super-admin/tickets${suffix}`, {
      bypassCache: params?.bypassCache,
    });
  },
  getTicket: (id: string) =>
    apiRequest<{ ticket: SupportTicketRecord }>(`/super-admin/tickets/${id}`),
  updateTicket: (id: string, body: Record<string, unknown>) =>
    apiRequest<{ ticket: SupportTicketRecord }>(`/super-admin/tickets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  replyTicket: (id: string, body: { body: string; is_internal_note: boolean; status?: string }) =>
    apiRequest<{ message: SupportTicketMessageRecord; ticket: SupportTicketRecord }>(
      `/super-admin/tickets/${id}/replies`,
      { method: 'POST', body: JSON.stringify(body) }
    ),

  listCampaigns: () => apiRequest<{ campaigns: EmailCampaignRecord[] }>('/super-admin/campaigns'),
  createCampaign: (body: Record<string, unknown>) =>
    apiRequest<{ campaign: EmailCampaignRecord }>('/super-admin/campaigns', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  sendCampaign: (id: string) =>
    apiRequest<{ campaign: EmailCampaignRecord }>(`/super-admin/campaigns/${id}/send`, {
      method: 'POST',
    }),


  getMailConfig: () =>
    apiRequest<{ config: PlatformMailConfigRecord }>('/super-admin/integrations/mail'),
  updateMailConfig: (body: Record<string, unknown>) =>
    apiRequest<{ config: PlatformMailConfigRecord }>('/super-admin/integrations/mail', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  sendTestEmail: (toEmail: string) =>
    apiRequest<{ config: PlatformMailConfigRecord; log: EmailDeliveryLogRecord }>(
      '/super-admin/integrations/mail/test',
      { method: 'POST', body: JSON.stringify({ to_email: toEmail }) }
    ),
  listMailLogs: (params?: { status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ logs: EmailDeliveryLogRecord[] }>(`/super-admin/integrations/mail/logs${suffix}`);
  },

  // Phase 11 — Leads & Contact Form Config
  listLeads: (params?: { inquiry_type?: string; status?: string; search?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.inquiry_type) qs.set('inquiry_type', params.inquiry_type);
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ leads: ContactLeadRecord[]; meta?: PaginationMeta }>(`/super-admin/leads${suffix}`, {
      bypassCache: params?.bypassCache,
    });
  },
  updateLead: (id: string, body: Record<string, unknown>) =>
    apiRequest<{ lead: ContactLeadRecord }>(`/super-admin/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  replyLead: (id: string, body: { subject: string; body: string; status?: string }) =>
    apiRequest<{ lead: ContactLeadRecord }>(`/super-admin/leads/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  convertLeadToInvoice: (id: string, body: Record<string, unknown>) =>
    apiRequest<{
      lead: ContactLeadRecord;
      tenant: TenantRecord;
      subscription: PlatformSubscriptionRecord;
      invoice: PlatformInvoiceRecord;
    }>(`/super-admin/leads/${id}/convert-to-invoice`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getContactFormConfig: () =>
    apiRequest<{ config: ContactFormConfigRecord }>('/super-admin/contact-form-config'),
  updateContactFormConfig: (body: ContactFormConfigRecord) =>
    apiRequest<{ config: ContactFormConfigRecord }>('/super-admin/contact-form-config', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  // Phase 11 — Super Admin Notifications
  listNotifications: () =>
    apiRequest<{ notifications: SuperAdminNotificationRecord[]; unread_count: number }>(
      '/super-admin/notifications'
    ),
  markNotificationRead: (id: string) =>
    apiRequest<{ notification: SuperAdminNotificationRecord }>(
      `/super-admin/notifications/${id}/read`,
      { method: 'POST' }
    ),
  markAllNotificationsRead: () =>
    apiRequest<{ marked_count: number }>('/super-admin/notifications/read-all', {
      method: 'POST',
    }),

};
