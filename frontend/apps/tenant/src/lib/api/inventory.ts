import { apiRequest, API_BASE_URL, TenantApiError, type PaginationMeta } from './client';
import { getActiveTenantSlug, getTenantToken } from '../tenant';
import type {
  InventoryMovementDto,
  BranchItemStockDto,
  ItemBatchDto,
  ItemDto,
  InventoryOverviewDto,
  StockTransferDto,
  StocktakeDto,
} from './types';

export const tenantInventoryApi = {
  // Phase 12A — Advanced Multi-Branch Inventory Engine
  getInventoryOverview: (params?: { branch_id?: string; days?: number }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.days) qs.set('days', String(params.days));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<InventoryOverviewDto>(`/api/v1/tenant/inventory/overview${suffix}`);
  },
  listBranchStocks: (params?: { branch_id?: string; health?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.health) qs.set('health', params.health);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ stocks: BranchItemStockDto[] }>(`/api/v1/tenant/inventory/branch-stocks${suffix}`);
  },
  listItemBatches: (params?: { branch_id?: string; item_id?: string; status?: string; expiring_within_days?: number }) => {
    const qs = new URLSearchParams();
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.item_id) qs.set('item_id', params.item_id);
    if (params?.status) qs.set('status', params.status);
    if (params?.expiring_within_days !== undefined) qs.set('expiring_within_days', String(params.expiring_within_days));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ batches: ItemBatchDto[] }>(`/api/v1/tenant/inventory/batches${suffix}`);
  },
  createItemBatch: (payload: {
    item_id: string;
    branch_id?: string | null;
    batch_number: string;
    manufacture_date?: string | null;
    expiry_date: string;
    quantity: string;
    unit_cost: string;
    notes?: string;
  }) =>
    apiRequest<{ batch: ItemBatchDto; movement: InventoryMovementDto }>('/api/v1/tenant/inventory/batches', {
      method: 'POST',
      body: payload,
    }),
  createVariantsMatrix: (payload: Record<string, unknown>) =>
    apiRequest<{ parent: ItemDto; variants: ItemDto[] }>('/api/v1/tenant/inventory/items/variants-matrix', {
      method: 'POST',
      body: payload,
    }),
  syncItemBundle: (itemId: string, components: Array<{ component_item_id: string; quantity: string }>) =>
    apiRequest<{ item: ItemDto; available_quantity: string }>(`/api/v1/tenant/inventory/items/${itemId}/bundle`, {
      method: 'PUT',
      body: { components },
    }),

  listStockTransfers: (params?: { status?: string; branch_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ transfers: StockTransferDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/inventory/transfers${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getStockTransfer: (id: string) =>
    apiRequest<{ transfer: StockTransferDto }>(`/api/v1/tenant/inventory/transfers/${id}`),
  createStockTransfer: (payload: {
    from_branch_id: string;
    to_branch_id: string;
    transfer_mode: 'two_step' | 'instant';
    auto_execute?: boolean;
    transfer_date?: string;
    notes?: string;
    lines: Array<{ item_id: string; source_batch_id?: string | null; quantity: string; notes?: string }>;
  }) =>
    apiRequest<{ transfer: StockTransferDto }>('/api/v1/tenant/inventory/transfers', {
      method: 'POST',
      body: payload,
    }),
  shipStockTransfer: (id: string) =>
    apiRequest<{ transfer: StockTransferDto }>(`/api/v1/tenant/inventory/transfers/${id}/ship`, { method: 'POST' }),
  receiveStockTransfer: (id: string) =>
    apiRequest<{ transfer: StockTransferDto }>(`/api/v1/tenant/inventory/transfers/${id}/receive`, { method: 'POST' }),
  cancelStockTransfer: (id: string) =>
    apiRequest<{ transfer: StockTransferDto }>(`/api/v1/tenant/inventory/transfers/${id}/cancel`, { method: 'POST' }),

  listStocktakes: (params?: { status?: string; branch_id?: string; page?: number; per_page?: number; bypassCache?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.branch_id) qs.set('branch_id', params.branch_id);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.per_page) qs.set('per_page', String(params.per_page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ stocktakes: StocktakeDto[]; meta?: PaginationMeta }>(
      `/api/v1/tenant/inventory/stocktakes${suffix}`,
      { bypassCache: params?.bypassCache }
    );
  },
  getStocktake: (id: string) =>
    apiRequest<{ stocktake: StocktakeDto }>(`/api/v1/tenant/inventory/stocktakes/${id}`),
  startStocktake: (payload: {
    branch_id: string;
    scope: 'full' | 'category' | 'partial';
    category_id?: string | null;
    item_ids?: string[];
    notes?: string;
  }) =>
    apiRequest<{ stocktake: StocktakeDto }>('/api/v1/tenant/inventory/stocktakes', {
      method: 'POST',
      body: payload,
    }),
  updateStocktakeCounts: (
    id: string,
    lines: Array<{ line_id?: string; item_id?: string; batch_id?: string | null; counted_qty: string; notes?: string }>
  ) =>
    apiRequest<{ stocktake: StocktakeDto }>(`/api/v1/tenant/inventory/stocktakes/${id}/counts`, {
      method: 'PUT',
      body: { lines },
    }),
  postStocktake: (id: string) =>
    apiRequest<{ stocktake: StocktakeDto }>(`/api/v1/tenant/inventory/stocktakes/${id}/post`, { method: 'POST' }),

  previewBarcodeLabels: (payload: {
    label_size: '50x25mm' | '40x30mm' | 'a4';
    show_company_name: boolean;
    show_item_name: boolean;
    show_price: boolean;
    show_expiry: boolean;
    items: Array<{ item_id: string; quantity: number; expiry_date?: string | null }>;
  }) =>
    apiRequest<{ html: string }>('/api/v1/tenant/inventory/barcode-labels/preview', {
      method: 'POST',
      body: payload,
    }),

  downloadBarcodeLabelsPdf: async (payload: {
    label_size: '50x25mm' | '40x30mm' | 'a4';
    show_company_name: boolean;
    show_item_name: boolean;
    show_price: boolean;
    show_expiry: boolean;
    items: Array<{ item_id: string; quantity: number; expiry_date?: string | null }>;
  }): Promise<void> => {
    const token = getTenantToken();
    const slug = getActiveTenantSlug();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/pdf',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (slug) headers['X-Tenant-Slug'] = slug;

    const res = await fetch(`${API_BASE_URL}/api/v1/tenant/inventory/barcode-labels/pdf`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new TenantApiError('تعذر توليد ملف طباعة الملصقات', res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'barcode-labels.pdf';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },

};
