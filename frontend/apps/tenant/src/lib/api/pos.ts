import { apiRequest } from './client';
import type {
  TenantQuotaSummary,
  PosDashboardSummaryDto,
  TreasuryAccountDto,
  PosRegisterSetupDto,
  PosSessionSetupDto,
  PosDiningAreaSetupDto,
} from './types';

export const tenantPosApi = {
  // Phase 7 & 16 — POS Setup, Dashboard Summary & Monitoring
  getPosDashboardSummary: (params?: { branch_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<PosDashboardSummaryDto>(`/api/v1/tenant/pos/dashboard-summary${suffix}`);
  },
  listPosRegisters: (params?: { branch_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      registers: PosRegisterSetupDto[];
      treasury_options?: TreasuryAccountDto[];
      quotas: TenantQuotaSummary;
    }>(`/api/v1/tenant/pos/registers${suffix}`);
  },
  createPosRegister: (payload: {
    branch_id: string;
    code: string;
    name_ar: string;
    name_en?: string;
    mode: 'retail' | 'fnb' | 'hybrid';
    cash_treasury_account_id: string;
    mada_treasury_account_id?: string | null;
    thermal_width_mm?: 58 | 80;
    max_cashier_discount_percent?: string;
  }) =>
    apiRequest<{ register: PosRegisterSetupDto }>('/api/v1/tenant/pos/registers', {
      method: 'POST',
      body: payload,
    }),
  deletePosRegister: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/pos/registers/${id}`, { method: 'DELETE' }),
  listPosSessions: (params?: { branch_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ sessions: PosSessionSetupDto[] }>(`/api/v1/tenant/pos/sessions${suffix}`);
  },
  listPosDiningAreas: (params?: { branch_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ dining_areas: PosDiningAreaSetupDto[] }>(`/api/v1/tenant/pos/dining-areas${suffix}`);
  },
  createPosDiningArea: (payload: { branch_id: string; name_ar: string; name_en?: string }) =>
    apiRequest<{ dining_area: PosDiningAreaSetupDto }>('/api/v1/tenant/pos/dining-areas', {
      method: 'POST',
      body: payload,
    }),
  createPosTable: (payload: { dining_area_id: string; code: string; name_ar: string; name_en?: string; capacity?: number }) =>
    apiRequest<{ table: Record<string, unknown> }>('/api/v1/tenant/pos/tables', {
      method: 'POST',
      body: payload,
    }),
  setPosPin: (pin: string) =>
    apiRequest<{ user_id: string; has_pin: boolean }>('/api/v1/tenant/pos/pin/set', {
      method: 'POST',
      body: { pin },
    }),

};
