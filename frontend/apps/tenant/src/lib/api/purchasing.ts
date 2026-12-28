import { apiRequest, downloadAuthenticatedBinary, type PaginationMeta } from './client';
import type {
  CostCenterDto,
  PurchaseOrderDto,
  PurchaseBillDto,
  PurchaseReturnDto,
} from './types';

export const tenantPurchasingApi = {
  // Phase 12B — Cost Centers & Purchasing Cycle
  listCostCenters: (params?: { is_active?: boolean; branch_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.is_active !== undefined) qs.set('is_active', params.is_active ? '1' : '0');
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ cost_centers: CostCenterDto[] }>(`/api/v1/tenant/accounting/cost-centers${suffix}`);
  },
  createCostCenter: (payload: {
    code: string;
    name_ar: string;
    name_en?: string;
    parent_id?: string | null;
    branch_id?: string | null;
    description?: string | null;
    is_active?: boolean;
  }) =>
    apiRequest<{ cost_center: CostCenterDto }>('/api/v1/tenant/accounting/cost-centers', {
      method: 'POST',
      body: payload,
    }),
  updateCostCenter: (id: string, payload: Partial<CostCenterDto>) =>
    apiRequest<{ cost_center: CostCenterDto }>(`/api/v1/tenant/accounting/cost-centers/${id}`, {
      method: 'PUT',
      body: payload,
    }),
  deleteCostCenter: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/accounting/cost-centers/${id}`, { method: 'DELETE' }),

  listPurchaseOrders: (params?: { status?: string; branch_id?: string; contact_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.contact_id) qs.set('contact_id', params.contact_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ orders: PurchaseOrderDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/purchasing/orders${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getPurchaseOrder: (id: string) =>
    apiRequest<{ order: PurchaseOrderDto }>(`/api/v1/tenant/purchasing/orders/${id}`),
  createPurchaseOrder: (payload: Record<string, unknown>) =>
    apiRequest<{ order: PurchaseOrderDto }>('/api/v1/tenant/purchasing/orders', { method: 'POST', body: payload }),
  approvePurchaseOrder: (id: string) =>
    apiRequest<{ order: PurchaseOrderDto }>(`/api/v1/tenant/purchasing/orders/${id}/approve`, { method: 'POST' }),
  cancelPurchaseOrder: (id: string) =>
    apiRequest<{ order: PurchaseOrderDto }>(`/api/v1/tenant/purchasing/orders/${id}/cancel`, { method: 'POST' }),
  convertPurchaseOrderToBill: (id: string, payload?: Record<string, unknown>) =>
    apiRequest<{ bill: PurchaseBillDto }>(`/api/v1/tenant/purchasing/orders/${id}/convert-to-bill`, {
      method: 'POST',
      body: payload ?? {},
    }),
  downloadPurchaseOrderPdf: (id: string, poNumber: string) =>
    downloadAuthenticatedBinary(`/api/v1/tenant/print/purchase-orders/${id}/pdf`, `${poNumber}.pdf`),

  listPurchaseBills: (params?: { status?: string; branch_id?: string; contact_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.contact_id) qs.set('contact_id', params.contact_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ bills: PurchaseBillDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/purchasing/bills${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getPurchaseBill: (id: string) =>
    apiRequest<{ bill: PurchaseBillDto }>(`/api/v1/tenant/purchasing/bills/${id}`),
  createPurchaseBill: (payload: Record<string, unknown>) =>
    apiRequest<{ bill: PurchaseBillDto }>('/api/v1/tenant/purchasing/bills', { method: 'POST', body: payload }),
  postPurchaseBill: (id: string) =>
    apiRequest<{ bill: PurchaseBillDto }>(`/api/v1/tenant/purchasing/bills/${id}/post`, { method: 'POST' }),
  cancelPurchaseBill: (id: string) =>
    apiRequest<{ bill: PurchaseBillDto }>(`/api/v1/tenant/purchasing/bills/${id}/cancel`, { method: 'POST' }),
  downloadPurchaseBillPdf: (id: string, billNumber: string) =>
    downloadAuthenticatedBinary(`/api/v1/tenant/print/purchase-bills/${id}/pdf`, `${billNumber}.pdf`),

  listPurchaseReturns: (params?: { status?: string; branch_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ returns: PurchaseReturnDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/purchasing/returns${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getPurchaseReturn: (id: string) =>
    apiRequest<{ return: PurchaseReturnDto }>(`/api/v1/tenant/purchasing/returns/${id}`),
  createPurchaseReturn: (payload: Record<string, unknown>) =>
    apiRequest<{ return: PurchaseReturnDto }>('/api/v1/tenant/purchasing/returns', { method: 'POST', body: payload }),
  postPurchaseReturn: (id: string) =>
    apiRequest<{ return: PurchaseReturnDto }>(`/api/v1/tenant/purchasing/returns/${id}/post`, { method: 'POST' }),
  cancelPurchaseReturn: (id: string) =>
    apiRequest<{ return: PurchaseReturnDto }>(`/api/v1/tenant/purchasing/returns/${id}/cancel`, { method: 'POST' }),

};
