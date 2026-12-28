import { apiRequest } from './client';
import type {
  TenantUserProfileDto,
  TenantActiveSessionDto,
  UnifiedLoginAuthenticatedDto,
  UnifiedLoginResponseDto,
} from './types';

export const tenantAuthApi = {
  // Auth
  unifiedLogin: (payload: {
    email: string;
    password: string;
    portal?: 'tenant' | 'pos';
    tenant_slug?: string;
    device_name?: string;
  }) =>
    apiRequest<UnifiedLoginResponseDto>('/api/v1/auth/unified-login', {
      method: 'POST',
      body: {
        email: payload.email,
        password: payload.password,
        portal: payload.portal ?? 'tenant',
        ...(payload.tenant_slug ? { tenant_slug: payload.tenant_slug } : {}),
        device_name: payload.device_name ?? 'tenant-portal-web',
      },
      tenantSlug: '',
      token: null,
    }),

  selectWorkspace: (payload: {
    selection_token: string;
    tenant_slug: string;
    device_name?: string;
  }) =>
    apiRequest<UnifiedLoginAuthenticatedDto>('/api/v1/auth/select-workspace', {
      method: 'POST',
      body: {
        selection_token: payload.selection_token,
        tenant_slug: payload.tenant_slug,
        device_name: payload.device_name ?? 'tenant-portal-web',
      },
      tenantSlug: '',
      token: null,
    }),

  login: (payload: { email: string; password: string; tenantSlug: string }) =>
    apiRequest<{
      token: string;
      billing_only?: boolean;
      is_readonly?: boolean;
      unpaid_invoice_id?: string | null;
      user: { id: string; name: string; email: string };
    }>('/api/v1/tenant/auth/login', {
      method: 'POST',
      body: { email: payload.email, password: payload.password, device_name: 'tenant-portal-web' },
      tenantSlug: payload.tenantSlug,
      token: null,
    }),

  handoffExchange: (payload: { token: string; tenantSlug: string }) =>
    apiRequest<{
      token_type: string;
      token: string;
      tenant: { id: string; name: string; slug: string };
      user: { id: string; name: string; email: string };
    }>('/api/v1/tenant/auth/handoff-exchange', {
      method: 'POST',
      body: { token: payload.token },
      tenantSlug: payload.tenantSlug,
      token: null,
    }),

  logout: () => apiRequest<null>('/api/v1/tenant/auth/logout', { method: 'POST' }),

  forgotPassword: (payload: { email: string; tenantSlug: string }) =>
    apiRequest<null>('/api/v1/tenant/auth/forgot-password', {
      method: 'POST',
      body: { email: payload.email },
      tenantSlug: payload.tenantSlug,
      token: null,
    }),

  resetPassword: (payload: {
    email: string;
    token: string;
    password: string;
    password_confirmation: string;
    tenantSlug: string;
  }) =>
    apiRequest<null>('/api/v1/tenant/auth/reset-password', {
      method: 'POST',
      body: {
        email: payload.email,
        token: payload.token,
        password: payload.password,
        password_confirmation: payload.password_confirmation,
      },
      tenantSlug: payload.tenantSlug,
      token: null,
    }),


  // Phase 13 — Tenant User Profile, Signed Avatar & Active Sessions
  getProfile: () => apiRequest<{ profile: TenantUserProfileDto }>('/api/v1/tenant/profile'),
  updateProfile: (payload: {
    name?: string;
    phone?: string | null;
    job_title?: string | null;
    locale?: 'ar' | 'en';
    theme_preference?: 'light' | 'dark' | 'system';
  }) =>
    apiRequest<{ profile: TenantUserProfileDto }>('/api/v1/tenant/profile', {
      method: 'PUT',
      body: payload,
    }),
  uploadProfileAvatar: (file: File) => {
    const formData = new FormData();
    formData.append('avatar', file);
    return apiRequest<{ avatar_file_id: string; avatar_url: string; profile: TenantUserProfileDto }>(
      '/api/v1/tenant/profile/avatar',
      { method: 'POST', body: formData }
    );
  },
  updateProfilePassword: (payload: {
    current_password: string;
    password: string;
    password_confirmation: string;
    revoke_other_sessions?: boolean;
  }) =>
    apiRequest<{ revoked_sessions_count: number }>('/api/v1/tenant/profile/password', {
      method: 'PUT',
      body: payload,
    }),
  listProfileSessions: () =>
    apiRequest<{ sessions: TenantActiveSessionDto[] }>('/api/v1/tenant/profile/sessions'),
  revokeProfileSession: (tokenId: string) =>
    apiRequest<null>(`/api/v1/tenant/profile/sessions/${tokenId}`, { method: 'DELETE' }),
  revokeOtherProfileSessions: () =>
    apiRequest<{ revoked_count: number }>('/api/v1/tenant/profile/sessions/revoke-others', {
      method: 'POST',
    }),

};
