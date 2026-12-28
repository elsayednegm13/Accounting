import { apiRequest, type PaginationMeta, type DeploymentPresetKey } from './client';
import type {
  SuperAdminProfile,
  PlanRecord,
  TenantRecord,
  PlatformSettingRecord,
  DashboardResponse,
  CmsMediaSlot,
  CmsMediaUploadResult,
} from './types';

export const superAdminPlatformApi = {
  login: (email: string, password: string) =>
    apiRequest<{ token: string; super_admin: SuperAdminProfile }>('/super-admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, device_name: 'super-admin-web' }),
    }),
  me: () => apiRequest<{ super_admin: SuperAdminProfile }>('/super-admin/auth/me'),
  logout: () => apiRequest<null>('/super-admin/auth/logout', { method: 'POST' }),

  dashboard: () => apiRequest<DashboardResponse>('/super-admin/dashboard'),

  listPlans: () => apiRequest<{ plans: PlanRecord[] }>('/super-admin/plans'),
  createPlan: (body: Record<string, unknown>) =>
    apiRequest<{ plan: PlanRecord }>('/super-admin/plans', { method: 'POST', body: JSON.stringify(body) }),
  updatePlan: (id: string, body: Record<string, unknown>) =>
    apiRequest<{ plan: PlanRecord }>(`/super-admin/plans/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deletePlan: (id: string) =>
    apiRequest<null>(`/super-admin/plans/${id}`, { method: 'DELETE' }),

  listTenants: (params?: { search?: string; status?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.status) qs.set('status', params.status);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ tenants: TenantRecord[]; meta?: PaginationMeta }>(`/super-admin/tenants${suffix}`, {
      bypassCache: params?.bypassCache,
    });
  },
  createTenant: (body: Record<string, unknown>) =>
    apiRequest<{ tenant: TenantRecord; admin_user: { id: string; name: string; email: string } }>(
      '/super-admin/tenants',
      { method: 'POST', body: JSON.stringify(body) }
    ),
  updateTenant: (id: string, body: Record<string, unknown>) =>
    apiRequest<{ tenant: TenantRecord }>(`/super-admin/tenants/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  updateTenantCustomization: (
    id: string,
    body: {
      deployment_preset: DeploymentPresetKey;
      apply_preset_defaults?: boolean;
      feature_overrides: Record<string, boolean>;
      quota_overrides: Record<string, number | null>;
    }
  ) =>
    apiRequest<{
      tenant: TenantRecord;
      effective_features: Record<string, boolean>;
      effective_quotas: Record<string, number>;
      is_pos_only: boolean;
    }>(`/super-admin/tenants/${id}/customization`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  getCms: (options?: { bypassCache?: boolean }) =>
    apiRequest<{ settings: Record<string, PlatformSettingRecord>; public_preview: Record<string, unknown> }>(
      '/super-admin/cms',
      { bypassCache: options?.bypassCache }
    ),
  updateCms: (settings: Array<{ key: string; group: string; value_ar: Record<string, unknown>; value_en: Record<string, unknown>; meta?: Record<string, unknown> }>) =>
    apiRequest<{
      updated_keys: string[];
      settings: Record<string, PlatformSettingRecord>;
      public_preview?: Record<string, unknown>;
    }>('/super-admin/cms', { method: 'PUT', body: JSON.stringify({ settings }) }),
  uploadCmsMedia: (slot: CmsMediaSlot, file: File) => {
    const formData = new FormData();
    formData.append('slot', slot);
    formData.append('file', file);
    return apiRequest<{
      media: CmsMediaUploadResult;
      settings: Record<string, PlatformSettingRecord>;
      public_preview?: Record<string, unknown>;
    }>('/super-admin/cms/media', { method: 'POST', body: formData });
  },
  deleteCmsMedia: (slot: CmsMediaSlot) =>
    apiRequest<{
      slot: CmsMediaSlot;
      url: null;
      settings: Record<string, PlatformSettingRecord>;
      public_preview?: Record<string, unknown>;
    }>(`/super-admin/cms/media/${encodeURIComponent(slot)}`, { method: 'DELETE' }),

};
