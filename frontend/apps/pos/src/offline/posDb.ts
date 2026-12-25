import Dexie, { type Table } from 'dexie';
import type {
  PosCategoryDto,
  PosContactDto,
  PosDiningAreaDto,
  PosItemDto,
  PosModifierGroupDto,
  PosOrderLinePayload,
  PosOrderPaymentPayload,
  PosRegisterDto,
  PosSessionDto,
  PosTableDto,
  PosTaxRateDto,
  PosThermalTemplateSchema,
} from '../lib/api';

export interface PosKvRecord {
  key: string;
  value: unknown;
}

export interface LocalHeldOrderRecord {
  id: string;
  label: string;
  contactId?: string | null;
  serviceType: 'counter' | 'dine_in' | 'takeaway' | 'delivery';
  tableId?: string | null;
  lines: PosOrderLinePayload[];
  total: string;
  createdAt: string;
  serverOrderId?: string | null;
}

export interface PendingSyncOrderRecord {
  clientUuid: string;
  idempotencyKey: string;
  sessionId: string;
  contactId?: string | null;
  serviceType: 'counter' | 'dine_in' | 'takeaway' | 'delivery';
  tableId?: string | null;
  lines: PosOrderLinePayload[];
  payments: PosOrderPaymentPayload[];
  managerPin?: string;
  overrideReason?: string;
  notes?: string;
  offlineCreatedAt: string;
  localReceiptNumber: string;
  localZatcaQrTlv: string;
  total: string;
  taxTotal: string;
  status: 'pending' | 'syncing' | 'failed';
  retryCount: number;
  lastError?: string | null;
}

export interface LocalReceiptRecord {
  clientUuid: string;
  receiptNumber: string;
  serverOrderId?: string | null;
  serverOrderNumber?: string | null;
  zatcaIcv?: number | null;
  zatcaQrTlv: string;
  sellerNameAr: string;
  sellerNameEn: string;
  vatNumber: string;
  currency: string;
  thermalWidthMm: 58 | 80;
  thermalTemplateSchema?: PosThermalTemplateSchema | null;
  headerAr?: string | null;
  footerAr?: string | null;
  serviceType: string;
  tableLabel?: string | null;
  createdAt: string;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
  changeAmount: string;
  isOfflinePending: boolean;
  lines: Array<{
    itemName: string;
    quantity: string;
    unitPrice: string;
    modifiersLabel?: string;
    total: string;
  }>;
  payments: Array<{
    method: 'cash' | 'mada' | 'card';
    amount: string;
    tenderedAmount?: string;
  }>;
}

export class TenantPosDatabase extends Dexie {
  public items!: Table<PosItemDto, string>;
  public categories!: Table<PosCategoryDto, string>;
  public modifierGroups!: Table<PosModifierGroupDto, string>;
  public taxRates!: Table<PosTaxRateDto, string>;
  public contacts!: Table<PosContactDto, string>;
  public diningAreas!: Table<PosDiningAreaDto, string>;
  public diningTables!: Table<PosTableDto, string>;
  public kvState!: Table<PosKvRecord, string>;
  public heldOrders!: Table<LocalHeldOrderRecord, string>;
  public pendingSyncOrders!: Table<PendingSyncOrderRecord, string>;
  public receipts!: Table<LocalReceiptRecord, string>;

  constructor(tenantSlug: string) {
    const safeSlug = tenantSlug.replace(/[^a-z0-9_-]/gi, '_').toLowerCase() || 'default';
    super(`accounting_pos_${safeSlug}`);

    this.version(1).stores({
      items: 'id, sku, barcode, category_id, type',
      categories: 'id, code, sort_order',
      modifierGroups: 'id',
      taxRates: 'id, code, is_default',
      contacts: 'id, code, is_walk_in',
      diningAreas: 'id, branch_id, sort_order',
      diningTables: 'id, branch_id, dining_area_id, code, status',
      kvState: 'key',
      heldOrders: 'id, createdAt',
      pendingSyncOrders: 'clientUuid, idempotencyKey, status, offlineCreatedAt',
      receipts: 'clientUuid, receiptNumber, createdAt, isOfflinePending',
    });
  }
}

const dbCache = new Map<string, TenantPosDatabase>();

export function getPosDb(tenantSlug: string): TenantPosDatabase {
  const normalized = tenantSlug.trim().toLowerCase() || 'default';
  let db = dbCache.get(normalized);
  if (!db) {
    db = new TenantPosDatabase(normalized);
    dbCache.set(normalized, db);
  }
  return db;
}

export async function getKvState<T>(db: TenantPosDatabase, key: string): Promise<T | null> {
  const row = await db.kvState.get(key);
  return row ? (row.value as T) : null;
}

export async function setKvState(db: TenantPosDatabase, key: string, value: unknown): Promise<void> {
  await db.kvState.put({ key, value });
}

export type CachedPosSession = PosSessionDto;
export type CachedPosRegister = PosRegisterDto;
