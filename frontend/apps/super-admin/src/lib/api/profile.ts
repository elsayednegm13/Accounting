import { apiRequest, getApiBaseUrl, getSuperAdminToken, ApiError, type ApiEnvelope } from './client';
import type {
  SuperAdminProfile,
  ActiveSessionRecord,
} from './types';

export const superAdminProfileApi = {
  // Phase 13 — Super Admin Profile, Avatar & Active Sessions
  getProfile: () => apiRequest<{ profile: SuperAdminProfile }>('/super-admin/profile'),
  updateProfile: (body: {
    name?: string;
    phone?: string | null;
    job_title?: string | null;
    locale?: 'ar' | 'en';
    theme_preference?: 'light' | 'dark' | 'system';
  }) =>
    apiRequest<{ profile: SuperAdminProfile }>('/super-admin/profile', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  uploadAvatar: async (file: File): Promise<{ avatar_url: string | null; profile: SuperAdminProfile }> => {
    const token = getSuperAdminToken();
    const form = new FormData();
    form.append('avatar', file);
    const headers = new Headers();
    headers.set('Accept', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const response = await fetch(`${getApiBaseUrl()}/super-admin/profile/avatar`, {
      method: 'POST',
      headers,
      body: form,
    });
    const payload = (await response.json().catch(() => null)) as ApiEnvelope<{
      avatar_url: string | null;
      profile: SuperAdminProfile;
    }> | null;
    if (!response.ok || !payload?.success) {
      throw new ApiError(
        payload?.message || `Upload failed (${response.status})`,
        response.status,
        payload?.errors ?? null
      );
    }
    return payload.data;
  },
  updatePassword: (body: {
    current_password: string;
    password: string;
    password_confirmation: string;
    revoke_other_sessions?: boolean;
  }) =>
    apiRequest<{ revoked_sessions_count: number }>('/super-admin/profile/password', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  listSessions: () => apiRequest<{ sessions: ActiveSessionRecord[] }>('/super-admin/profile/sessions'),
  revokeSession: (tokenId: string) =>
    apiRequest<null>(`/super-admin/profile/sessions/${tokenId}`, { method: 'DELETE' }),
  revokeOtherSessions: () =>
    apiRequest<{ revoked_count: number }>('/super-admin/profile/sessions/revoke-others', {
      method: 'POST',
    }),
};
