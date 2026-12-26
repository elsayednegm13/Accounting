import {
  calculateDocumentTotals,
  encodeZatcaTlvQr,
  toDecimal,
} from '@accounting/shared';
import {
  posApi,
  PosApiError,
  type PosBootstrapSnapshotDto,
  type PosOrderDto,
  type PosOrderLinePayload,
  type PosOrderPaymentPayload,
  type PosRegisterDto,
  type PosThermalTemplateDto,
} from '../lib/api';
import {
  getKvState,
  getPosDb,
  setKvState,
  type LocalReceiptRecord,
  type PendingSyncOrderRecord,
} from './posDb';

export interface TenantTaxProfileSnapshot {
  name_ar: string;
  name_en: string;
  vat_number: string;
  cr_number: string;
  currency: string;
  features: Record<string, boolean>;
  branding: Record<string, string | null | undefined>;
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function downloadSnapshot(
  tenantSlug: string,
  registerId?: string | null
): Promise<PosBootstrapSnapshotDto> {
  const snapshot = await posApi.getBootstrapSnapshot(registerId);
  const db = getPosDb(tenantSlug);

  await db.transaction(
    'rw',
    [
      db.items,
      db.categories,
      db.modifierGroups,
      db.taxRates,
      db.contacts,
      db.diningAreas,
      db.diningTables,
      db.kvState,
    ],
    async () => {
      await db.items.clear();
      if (snapshot.items.length > 0) await db.items.bulkPut(snapshot.items);

      await db.categories.clear();
      if (snapshot.categories.length > 0) await db.categories.bulkPut(snapshot.categories);

      await db.modifierGroups.clear();
      if (snapshot.modifier_groups.length > 0) await db.modifierGroups.bulkPut(snapshot.modifier_groups);

      await db.taxRates.clear();
      if (snapshot.tax_rates.length > 0) await db.taxRates.bulkPut(snapshot.tax_rates);

      await db.contacts.clear();
      if (snapshot.contacts.length > 0) await db.contacts.bulkPut(snapshot.contacts);

      await db.diningAreas.clear();
      if (snapshot.dining_areas.length > 0) await db.diningAreas.bulkPut(snapshot.dining_areas);

      await db.diningTables.clear();
      if (snapshot.tables.length > 0) await db.diningTables.bulkPut(snapshot.tables);

      await setKvState(db, 'tax_profile', snapshot.tenant_tax_profile);
      await setKvState(db, 'thermal_template', snapshot.thermal_template ?? null);
      await setKvState(db, 'counter_accounts', snapshot.counter_accounts ?? []);
      await setKvState(db, 'registers', snapshot.registers);
      await setKvState(db, 'active_register', snapshot.active_register);
      await setKvState(db, 'open_session', snapshot.open_session);
      await setKvState(db, 'last_synced_at', snapshot.snapshot_at);
    }
  );

  return snapshot;
}

export interface CreatePosOrderInput {
  tenantSlug: string;
  sessionId: string;
  register: PosRegisterDto;
  contactId?: string | null;
  serviceType: 'counter' | 'dine_in' | 'takeaway' | 'delivery';
  tableId?: string | null;
  tableLabel?: string | null;
  lines: PosOrderLinePayload[];
  payments: PosOrderPaymentPayload[];
  managerPin?: string;
  overrideReason?: string;
  notes?: string;
}

export interface CreatePosOrderOutcome {
  receipt: LocalReceiptRecord;
  offline: boolean;
  serverOrder?: PosOrderDto;
}

/**
 * Dual Online/Offline Order Creator:
 * - Always computes exact decimal.js totals & local ZATCA TLV QR upfront.
 * - Sends directly to Laravel API when online; queues into Dexie.js IndexedDB when offline or on network outage.
 * - Never swallows 4xx business errors (e.g., invalid Manager PIN 403 or validation 422).
 */
export async function createOrderOfflineOrOnline(
  input: CreatePosOrderInput
): Promise<CreatePosOrderOutcome> {
  const db = getPosDb(input.tenantSlug);
  const taxProfile =
    (await getKvState<TenantTaxProfileSnapshot>(db, 'tax_profile')) ?? {
      name_ar: 'Accounting POS',
      name_en: 'Accounting POS',
      vat_number: '300000000000003',
      cr_number: '',
      currency: 'SAR',
      features: {},
      branding: {},
    };

  const thermalTemplate = await getKvState<PosThermalTemplateDto>(db, 'thermal_template');
  const templateFooterBlock = thermalTemplate?.schema_json?.blocks?.find(
    (b) => b.type === 'footer_notes' && b.visible !== false
  );
  const templateFooterAr =
    typeof templateFooterBlock?.props?.text_ar === 'string'
      ? templateFooterBlock.props.text_ar
      : null;

  // Compute exact line & grand totals using @accounting/shared decimal.js
  const docTotals = calculateDocumentTotals(
    input.lines.map((line) => {
      const modSum = (line.modifiers ?? []).reduce(
        (acc, m) => acc.plus(toDecimal(m.price_delta || '0')),
        toDecimal(0)
      );
      const effectivePrice = toDecimal(line.unit_price || '0').plus(modSum).toFixed(4);
      const dType =
        line.discount_type === 'percent'
          ? 'percentage'
          : line.discount_type === 'fixed'
            ? 'fixed'
            : 'none';
      return {
        quantity: line.quantity,
        unitPrice: effectivePrice,
        discountType: dType,
        discountValue: line.discount_value ?? '0',
        taxRate: line.tax_rate,
        taxInclusive: Boolean(line.tax_inclusive),
      };
    })
  );

  // Compute cash change
  let totalTendered = toDecimal(0);
  for (const p of input.payments) {
    totalTendered = totalTendered.plus(toDecimal(p.tendered_amount ?? p.amount));
  }
  const changeDec = totalTendered.minus(docTotals.decimals.total);
  const changeAmount = changeDec.gt(0) ? changeDec.toFixed(4) : '0.0000';

  const clientUuid = generateUuid();
  const idempotencyKey = `pos-${clientUuid}`;
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const localReceiptNo = `OFF-${clientUuid.slice(0, 8).toUpperCase()}`;

  // Generate ZATCA Phase 1 TLV QR locally in browser (works 100% offline!)
  const localZatcaQrTlv = encodeZatcaTlvQr({
    sellerName: taxProfile.name_ar || taxProfile.name_en,
    vatNumber: taxProfile.vat_number || '300000000000003',
    timestampIso: nowIso,
    totalWithVat: docTotals.decimals.total.toFixed(2),
    vatTotal: docTotals.decimals.taxAmount.toFixed(2),
  });

  const buildReceipt = (
    serverOrder: PosOrderDto | null,
    isOfflinePending: boolean
  ): LocalReceiptRecord => ({
    clientUuid,
    receiptNumber: serverOrder?.order_number ?? localReceiptNo,
    serverOrderId: serverOrder?.id ?? null,
    serverOrderNumber: serverOrder?.order_number ?? null,
    zatcaIcv: serverOrder?.zatca_icv ?? null,
    zatcaQrTlv: serverOrder?.zatca_qr_tlv ?? localZatcaQrTlv,
    sellerNameAr: taxProfile.name_ar,
    sellerNameEn: taxProfile.name_en,
    vatNumber: taxProfile.vat_number,
    currency: taxProfile.currency || 'SAR',
    thermalWidthMm: input.register.thermal_width_mm || 80,
    thermalTemplateSchema: thermalTemplate?.schema_json ?? null,
    headerAr: input.register.receipt_header_ar,
    footerAr: input.register.receipt_footer_ar || templateFooterAr,
    serviceType: input.serviceType,
    tableLabel: input.tableLabel ?? null,
    createdAt: nowIso,
    subtotal: serverOrder?.subtotal ?? docTotals.subtotal,
    discountTotal: serverOrder?.discount_total ?? docTotals.discountAmount,
    taxTotal: serverOrder?.tax_total ?? docTotals.taxAmount,
    total: serverOrder?.total ?? docTotals.total,
    changeAmount: serverOrder?.change_amount ?? changeAmount,
    isOfflinePending,
    lines: input.lines.map((line, idx) => ({
      itemName: line.item_name,
      quantity: line.quantity,
      unitPrice: line.unit_price,
      modifiersLabel: (line.modifiers ?? []).map((m) => m.name_ar).join('، '),
      total: docTotals.lines[idx]?.total ?? '0.0000',
    })),
    payments: input.payments.map((p) => ({
      method: p.method,
      amount: p.amount,
      tenderedAmount: p.tendered_amount,
    })),
  });

  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (online) {
    try {
      const res = await posApi.createOrder({
        session_id: input.sessionId,
        contact_id: input.contactId ?? null,
        service_type: input.serviceType,
        table_id: input.tableId ?? null,
        client_uuid: clientUuid,
        idempotency_key: idempotencyKey,
        manager_pin: input.managerPin,
        override_reason: input.overrideReason,
        notes: input.notes,
        lines: input.lines,
        payments: input.payments,
      });

      const receipt = buildReceipt(res.order, false);
      await db.receipts.put(receipt);
      return { receipt, offline: false, serverOrder: res.order };
    } catch (err) {
      // Business / validation / authorization errors (4xx) MUST surface to the cashier immediately
      if (err instanceof PosApiError && err.status >= 400 && err.status < 500) {
        throw err;
      }
      // Network failure / 5xx falls through transparently into Offline IndexedDB Queue!
    }
  }

  // Offline Queue Path: store idempotent payload in Dexie + local ZATCA receipt immediately
  const pendingRecord: PendingSyncOrderRecord = {
    clientUuid,
    idempotencyKey,
    sessionId: input.sessionId,
    contactId: input.contactId ?? null,
    serviceType: input.serviceType,
    tableId: input.tableId ?? null,
    lines: input.lines,
    payments: input.payments,
    managerPin: input.managerPin,
    overrideReason: input.overrideReason,
    notes: input.notes,
    offlineCreatedAt: nowIso,
    localReceiptNumber: localReceiptNo,
    localZatcaQrTlv,
    total: docTotals.total,
    taxTotal: docTotals.taxAmount,
    status: 'pending',
    retryCount: 0,
    lastError: null,
  };

  const receipt = buildReceipt(null, true);
  await db.transaction('rw', [db.pendingSyncOrders, db.receipts], async () => {
    await db.pendingSyncOrders.put(pendingRecord);
    await db.receipts.put(receipt);
  });

  return { receipt, offline: true };
}

export async function getPendingSyncCount(tenantSlug: string): Promise<number> {
  const db = getPosDb(tenantSlug);
  return db.pendingSyncOrders.count();
}

export async function syncPendingOrders(tenantSlug: string): Promise<{
  synced: number;
  duplicate: number;
  failed: number;
  remaining: number;
}> {
  const db = getPosDb(tenantSlug);
  const queued = await db.pendingSyncOrders.orderBy('offlineCreatedAt').toArray();

  if (queued.length === 0) {
    return { synced: 0, duplicate: 0, failed: 0, remaining: 0 };
  }

  const payload = queued.map((q) => ({
    session_id: q.sessionId,
    client_uuid: q.clientUuid,
    idempotency_key: q.idempotencyKey,
    offline_created_at: q.offlineCreatedAt,
    contact_id: q.contactId ?? null,
    service_type: q.serviceType,
    table_id: q.tableId ?? null,
    manager_pin: q.managerPin,
    override_reason: q.overrideReason,
    notes: q.notes,
    lines: q.lines,
    payments: q.payments,
  }));

  const response = await posApi.syncOrders(payload);

  for (const item of response.results) {
    if (item.status === 'synced' || item.status === 'duplicate') {
      await db.pendingSyncOrders.delete(item.client_uuid);
      if (item.order) {
        const existingReceipt = await db.receipts.get(item.client_uuid);
        if (existingReceipt) {
          await db.receipts.put({
            ...existingReceipt,
            serverOrderId: item.order.id,
            serverOrderNumber: item.order.order_number,
            receiptNumber: item.order.order_number,
            zatcaIcv: item.order.zatca_icv ?? existingReceipt.zatcaIcv,
            zatcaQrTlv: item.order.zatca_qr_tlv ?? existingReceipt.zatcaQrTlv,
            isOfflinePending: false,
          });
        }
      }
    } else {
      const current = await db.pendingSyncOrders.get(item.client_uuid);
      if (current) {
        await db.pendingSyncOrders.put({
          ...current,
          status: 'failed',
          retryCount: current.retryCount + 1,
          lastError: item.error,
        });
      }
    }
  }

  const remaining = await db.pendingSyncOrders.count();

  return {
    synced: response.summary.synced,
    duplicate: response.summary.duplicate,
    failed: response.summary.failed,
    remaining,
  };
}
