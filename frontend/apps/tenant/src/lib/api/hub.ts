import { apiRequest } from './client';
import type {
  TenantBranding,
  TenantSettingsData,
  TenantQuotaSummary,
  TenantBranch,
  TenantBootstrap,
  TenantRoleDto,
  PermissionGroupDto,
  TenantUserDto,
  TenantFileDto,
  ChatChannelDto,
  ChatReactionSummaryDto,
  ChatMessageDto,
  ChatterEntryDto,
  TenantNotificationDto,
  TenantTicketDto,
} from './types';

export const tenantHubApi = {
  // Bootstrap & Settings
  getBootstrap: () => apiRequest<TenantBootstrap>('/api/v1/tenant/bootstrap'),

  getSettings: () =>
    apiRequest<{ tenant: TenantBootstrap['tenant'] }>('/api/v1/tenant/settings'),

  updateSettings: (payload: {
    name?: string;
    locale?: 'ar' | 'en';
    currency?: string;
    timezone?: string;
    settings?: TenantSettingsData;
    branding?: Omit<TenantBranding, 'logo_url'>;
  }) =>
    apiRequest<{ tenant: TenantBootstrap['tenant'] }>('/api/v1/tenant/settings', {
      method: 'PUT',
      body: payload,
    }),

  // Branches
  listBranches: () => apiRequest<{ branches: TenantBranch[] }>('/api/v1/tenant/branches'),
  createBranch: (payload: Partial<TenantBranch>) =>
    apiRequest<{ branch: TenantBranch }>('/api/v1/tenant/branches', { method: 'POST', body: payload }),
  updateBranch: (id: string, payload: Partial<TenantBranch>) =>
    apiRequest<{ branch: TenantBranch }>(`/api/v1/tenant/branches/${id}`, { method: 'PUT', body: payload }),
  deleteBranch: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/branches/${id}`, { method: 'DELETE' }),

  // Roles & Permissions
  listPermissions: () =>
    apiRequest<{ groups: PermissionGroupDto[]; codes: string[] }>('/api/v1/tenant/permissions'),
  listRoles: () => apiRequest<{ roles: TenantRoleDto[] }>('/api/v1/tenant/roles'),
  createRole: (payload: { code: string; name_ar: string; name_en: string; permissions: string[] }) =>
    apiRequest<{ role: TenantRoleDto }>('/api/v1/tenant/roles', { method: 'POST', body: payload }),
  updateRole: (id: string, payload: { name_ar?: string; name_en?: string; permissions?: string[] }) =>
    apiRequest<{ role: TenantRoleDto }>(`/api/v1/tenant/roles/${id}`, { method: 'PUT', body: payload }),
  deleteRole: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/roles/${id}`, { method: 'DELETE' }),

  // Team Users
  listUsers: () =>
    apiRequest<{ users: TenantUserDto[]; quotas: TenantQuotaSummary }>('/api/v1/tenant/users'),
  createUser: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    job_title?: string;
    default_branch_id?: string | null;
    branch_access_mode?: 'all' | 'assigned';
    assigned_branch_ids?: string[];
    role_ids: string[];
  }) => apiRequest<{ user: TenantUserDto }>('/api/v1/tenant/users', { method: 'POST', body: payload }),
  updateUser: (
    id: string,
    payload: {
      name?: string;
      phone?: string;
      job_title?: string;
      is_active?: boolean;
      default_branch_id?: string | null;
      branch_access_mode?: 'all' | 'assigned';
      assigned_branch_ids?: string[];
      role_ids?: string[];
    }
  ) => apiRequest<{ user: TenantUserDto }>(`/api/v1/tenant/users/${id}`, { method: 'PUT', body: payload }),
  deleteUser: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/users/${id}`, { method: 'DELETE' }),

  // Private Tenant Files
  uploadFile: (file: File, category: 'logo' | 'avatar' | 'chat' | 'chatter' | 'document' = 'document') => {
    const form = new FormData();
    form.append('file', file);
    form.append('category', category);
    return apiRequest<{ file: TenantFileDto }>('/api/v1/tenant/files', {
      method: 'POST',
      body: form,
    });
  },

  // Internal Real-Time Chat
  listChatChannels: () =>
    apiRequest<{
      channels: ChatChannelDto[];
      colleagues: Array<{ id: string; name: string; email: string; job_title?: string | null }>;
    }>('/api/v1/tenant/chat/channels'),

  createChatChannel: (payload: {
    type: 'direct' | 'group';
    name?: string;
    description?: string;
    member_ids: string[];
  }) => apiRequest<{ channel: ChatChannelDto }>('/api/v1/tenant/chat/channels', { method: 'POST', body: payload }),

  listChatMessages: (channelId: string) =>
    apiRequest<{
      messages: ChatMessageDto[];
      pagination: { current_page: number; last_page: number; total: number };
    }>(`/api/v1/tenant/chat/channels/${channelId}/messages`),

  sendChatMessage: (
    channelId: string,
    payload: { body?: string; reply_to_message_id?: string | null; attachment_file_id?: string | null }
  ) =>
    apiRequest<{ message: ChatMessageDto }>(`/api/v1/tenant/chat/channels/${channelId}/messages`, {
      method: 'POST',
      body: payload,
    }),

  markChatChannelRead: (channelId: string) =>
    apiRequest<{ last_read_at: string | null }>(`/api/v1/tenant/chat/channels/${channelId}/read`, {
      method: 'POST',
    }),

  toggleChatReaction: (messageId: string, emoji: string) =>
    apiRequest<{ action: 'added' | 'removed'; reactions: ChatReactionSummaryDto[] }>(
      `/api/v1/tenant/chat/messages/${messageId}/reactions`,
      { method: 'POST', body: { emoji } }
    ),

  // Odoo DocumentChatter
  listChatter: (entityType: string, entityId: string) =>
    apiRequest<{ entries: ChatterEntryDto[] }>(`/api/v1/tenant/chatter/${entityType}/${entityId}`),

  addChatterEntry: (
    entityType: string,
    entityId: string,
    payload: { body: string; entry_type?: 'note' | 'activity'; attachment_file_id?: string | null }
  ) =>
    apiRequest<{ entry: ChatterEntryDto }>(`/api/v1/tenant/chatter/${entityType}/${entityId}`, {
      method: 'POST',
      body: payload,
    }),

  // Notifications
  listNotifications: () =>
    apiRequest<{ notifications: TenantNotificationDto[]; unread_count: number }>('/api/v1/tenant/notifications'),

  markNotificationRead: (id: string) =>
    apiRequest<{ notification: TenantNotificationDto }>(`/api/v1/tenant/notifications/${id}/read`, {
      method: 'POST',
    }),

  markAllNotificationsRead: () =>
    apiRequest<null>('/api/v1/tenant/notifications/read-all', { method: 'POST' }),

  // Support Tickets
  listTickets: () => apiRequest<{ tickets: TenantTicketDto[] }>('/api/v1/tenant/tickets'),
  getTicket: (id: string) => apiRequest<{ ticket: TenantTicketDto }>(`/api/v1/tenant/tickets/${id}`),
  createTicket: (payload: {
    department: TenantTicketDto['department'];
    priority: TenantTicketDto['priority'];
    subject: string;
    message: string;
  }) => apiRequest<{ ticket: TenantTicketDto }>('/api/v1/tenant/tickets', { method: 'POST', body: payload }),
  replyTicket: (id: string, body: string) =>
    apiRequest<{ ticket: TenantTicketDto }>(`/api/v1/tenant/tickets/${id}/replies`, {
      method: 'POST',
      body: { body },
    }),

};
