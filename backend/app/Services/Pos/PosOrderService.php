<?php

namespace App\Services\Pos;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Events\PosKitchenTicketUpdated;
use App\Events\PosTableStatusUpdated;
use App\Models\Contact;
use App\Models\Item;
use App\Models\ItemModifier;
use App\Models\PosKitchenTicket;
use App\Models\PosOrder;
use App\Models\PosOrderLine;
use App\Models\PosOrderPayment;
use App\Models\PosRegister;
use App\Models\PosSession;
use App\Models\PosTable;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Operations\InventoryService;
use App\Services\Operations\LineCalculationService;
use App\Services\Operations\ZatcaQrService;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PosOrderService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly LineCalculationService $calc,
        private readonly ZatcaQrService $zatcaQr,
        private readonly InventoryService $inventoryService,
        private readonly PosPinService $pinService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Create a POS Sale (completed or held) with exact bcmath math, modifiers, optional Manager PIN override,
     * split payments, ZATCA B2C TLV QR chain, optional Inventory COGS deduction, and F&B table/KDS dispatch.
     *
     * @param  array<string, mixed>  $payload
     * @return array{order: PosOrder, duplicate: bool}
     */
    public function createOrder(
        array $payload,
        User $cashier,
        bool $isOfflineSynced = false,
        ?Request $request = null
    ): array {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $idempotencyKey = isset($payload['idempotency_key']) && trim((string) $payload['idempotency_key']) !== ''
            ? trim((string) $payload['idempotency_key'])
            : null;
        $clientUuid = isset($payload['client_uuid']) && trim((string) $payload['client_uuid']) !== ''
            ? trim((string) $payload['client_uuid'])
            : null;

        // Idempotency fast-path: prevent duplicate orders, payments, or stock deductions on retry/offline sync
        if ($idempotencyKey !== null || $clientUuid !== null) {
            $existing = PosOrder::query()
                ->where(static function ($q) use ($idempotencyKey, $clientUuid): void {
                    if ($idempotencyKey !== null) {
                        $q->orWhere('idempotency_key', $idempotencyKey);
                    }
                    if ($clientUuid !== null) {
                        $q->orWhere('client_uuid', $clientUuid);
                    }
                })
                ->with(['lines', 'payments', 'contact', 'table', 'kitchenTickets'])
                ->first();

            if ($existing !== null) {
                return ['order' => $existing, 'duplicate' => true];
            }
        }

        /** @var PosSession $session */
        $session = PosSession::query()->with('register')->findOrFail($payload['session_id']);
        if ($session->status !== PosSession::STATUS_OPEN) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يمكن تنفيذ طلب على وردية مغلقة | Cannot place an order on a closed POS session.',
                422
            ));
        }

        /** @var PosRegister $register */
        $register = $session->register;
        $isHold = (bool) ($payload['hold'] ?? false);
        $serviceType = (string) ($payload['service_type'] ?? 'counter');

        if ($serviceType === 'dine_in' && ! $tenant->hasFeature('pos_fnb')) {
            throw new HttpResponseException(ApiResponse::error(
                'وضع الطاولات والمطاعم غير مفعّل في باقتك | F&B dine-in requires pos_fnb feature.',
                403
            ));
        }

        /** @var Contact $contact */
        $contact = ! empty($payload['contact_id'])
            ? Contact::query()->findOrFail($payload['contact_id'])
            : Contact::query()->where('is_walk_in', true)->first()
                ?? Contact::query()->firstOrCreate(
                    ['code' => 'WALK-IN'],
                    ['type' => 'customer', 'name_ar' => 'عميل نقدي', 'name_en' => 'Walk-in Customer', 'is_walk_in' => true]
                );

        /** @var PosTable|null $table */
        $table = ! empty($payload['table_id']) ? PosTable::query()->findOrFail($payload['table_id']) : null;

        $prepared = $this->prepareOrderLines($payload['lines'] ?? [], $register);

        // Enforce Manager PIN when discount exceeds register's max_cashier_discount_percent
        $managerApprover = null;
        if ($prepared['requires_override']) {
            $managerApprover = $this->pinService->requireManagerPin(
                $payload['manager_pin'] ?? null,
                'تجاوز الحد المسموح للخصم / Discount exceeds cashier threshold',
                $register->branch_id
            );
        }

        $normalizedPayments = [];
        $paidTotal = '0.0000';
        $changeTotal = '0.0000';
        if (! $isHold) {
            [$normalizedPayments, $paidTotal, $changeTotal] = $this->validateAndNormalizePayments(
                $payload['payments'] ?? [],
                $prepared['totals']['total']
            );
        }

        $createdOrder = DB::connection('pgsql')->transaction(function () use (
            $tenant,
            $session,
            $register,
            $contact,
            $cashier,
            $serviceType,
            $table,
            $prepared,
            $isHold,
            $normalizedPayments,
            $paidTotal,
            $changeTotal,
            $clientUuid,
            $idempotencyKey,
            $isOfflineSynced,
            $payload,
            $managerApprover,
            $request
        ): PosOrder {
            DB::connection('pgsql')->select('SELECT pg_advisory_xact_lock(?)', [crc32("pos-order:{$tenant->id}")]);

            $nowUtc = ! empty($payload['offline_created_at'])
                ? CarbonImmutable::parse((string) $payload['offline_created_at'])->utc()
                : now()->utc();
            $year = $nowUtc->format('Y');
            $orderNumber = $isHold
                ? 'HOLD-'.$year.'-'.strtoupper(Str::random(6))
                : $this->allocateNextOrderNumber('POS', $year);

            // Step 1: Create order in `held` state first so child lines & payments can be inserted cleanly before immutability lock
            /** @var PosOrder $order */
            $order = PosOrder::query()->create([
                'branch_id' => $session->branch_id,
                'register_id' => $register->id,
                'session_id' => $session->id,
                'contact_id' => $contact->id,
                'cashier_id' => $cashier->id,
                'order_number' => $orderNumber,
                'order_kind' => PosOrder::KIND_SALE,
                'service_type' => $serviceType,
                'table_id' => $table?->id,
                'status' => PosOrder::STATUS_HELD,
                'currency' => $tenant->currency ?: 'SAR',
                'subtotal' => $prepared['totals']['subtotal'],
                'discount_total' => $prepared['totals']['discount_total'],
                'taxable_amount' => $prepared['totals']['taxable_amount'],
                'tax_total' => $prepared['totals']['tax_total'],
                'total' => $prepared['totals']['total'],
                'paid_total' => $isHold ? '0.0000' : $paidTotal,
                'change_amount' => $isHold ? '0.0000' : $changeTotal,
                'client_uuid' => $clientUuid,
                'idempotency_key' => $idempotencyKey,
                'is_offline_synced' => $isOfflineSynced,
                'offline_created_at' => $isOfflineSynced ? $nowUtc : null,
                'synced_at' => $isOfflineSynced ? now() : null,
                'manager_approved_by' => $managerApprover?->id,
                'override_reason' => $payload['override_reason'] ?? ($managerApprover ? 'Discount override' : null),
                'notes' => $payload['notes'] ?? null,
            ]);

            $createdLines = [];
            foreach ($prepared['lines'] as $lineData) {
                $createdLines[] = PosOrderLine::query()->create(array_merge($lineData, [
                    'pos_order_id' => $order->id,
                ]));
            }

            if ($isHold) {
                if ($table !== null && $tenant->hasFeature('pos_fnb')) {
                    $table->update(['status' => 'occupied', 'current_order_id' => $order->id]);
                    event(PosTableStatusUpdated::fromModel($table->fresh()));
                }

                return $order->load(['lines', 'payments', 'contact', 'table', 'kitchenTickets']);
            }

            foreach ($normalizedPayments as $pData) {
                PosOrderPayment::query()->create(array_merge($pData, [
                    'pos_order_id' => $order->id,
                ]));
            }

            // Deduct optional inventory & calculate COGS (with offline stock/FEFO warning capture)
            $warnings = [];
            $cogsTotal = $this->applyInventoryMovements($tenant, $order, $createdLines, false, $cashier, $warnings);

            // Generate ZATCA Phase 1 & 2 B2C chain fields
            $zatcaData = $this->generateZatcaFields($tenant, $order, $orderNumber, $nowUtc);

            // Step 2: Transition to `completed` (activates PostgreSQL immutability trigger)
            $order->update(array_merge($zatcaData, [
                'cogs_total' => $cogsTotal,
                'offline_stock_warning' => $warnings !== [] ? implode(' | ', $warnings) : null,
                'status' => PosOrder::STATUS_COMPLETED,
            ]));

            // F&B table occupancy + KDS Kitchen Tickets
            if ($tenant->hasFeature('pos_fnb')) {
                if ($table !== null && $serviceType === 'dine_in') {
                    $table->update(['status' => 'occupied', 'current_order_id' => $order->id]);
                    event(PosTableStatusUpdated::fromModel($table->fresh()));
                }

                $this->dispatchKitchenTickets($order, $createdLines, $table);
            }

            $this->auditLogger->record(
                event: $isOfflineSynced ? 'pos.order.synced' : 'pos.order.completed',
                actor: $cashier,
                auditable: $order,
                newValues: [
                    'order_number' => $orderNumber,
                    'total' => (string) $order->total,
                    'zatca_icv' => $order->zatca_icv,
                    'is_offline_synced' => $isOfflineSynced,
                ],
                request: $request,
                tenantId: $tenant->id,
            );

            return $order->fresh(['lines', 'payments', 'contact', 'table', 'kitchenTickets']);
        });

        return ['order' => $createdOrder, 'duplicate' => false];
    }

    /**
     * Complete a previously held POS order.
     *
     * @param  array<string, mixed>  $payload
     */
    public function completeHeldOrder(PosOrder $order, array $payload, User $cashier, ?Request $request = null): PosOrder
    {
        if ($order->status !== PosOrder::STATUS_HELD) {
            throw new HttpResponseException(ApiResponse::error('Only held orders can be completed.', 422));
        }

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $order->load(['lines.item', 'session', 'table']);

        if ($order->session->status !== PosSession::STATUS_OPEN) {
            throw new HttpResponseException(ApiResponse::error('The POS session for this held order is closed.', 422));
        }

        [$normalizedPayments, $paidTotal, $changeTotal] = $this->validateAndNormalizePayments(
            $payload['payments'] ?? [],
            (string) $order->total
        );

        return DB::connection('pgsql')->transaction(function () use (
            $tenant,
            $order,
            $normalizedPayments,
            $paidTotal,
            $changeTotal,
            $cashier,
            $request
        ): PosOrder {
            DB::connection('pgsql')->select('SELECT pg_advisory_xact_lock(?)', [crc32("pos-order:{$tenant->id}")]);

            $nowUtc = now()->utc();
            $orderNumber = $this->allocateNextOrderNumber('POS', $nowUtc->format('Y'));

            foreach ($normalizedPayments as $pData) {
                PosOrderPayment::query()->create(array_merge($pData, [
                    'pos_order_id' => $order->id,
                ]));
            }

            $cogsTotal = $this->applyInventoryMovements($tenant, $order, $order->lines->all(), false, $cashier);
            $zatcaData = $this->generateZatcaFields($tenant, $order, $orderNumber, $nowUtc);

            $order->update(array_merge($zatcaData, [
                'order_number' => $orderNumber,
                'paid_total' => $paidTotal,
                'change_amount' => $changeTotal,
                'cogs_total' => $cogsTotal,
                'status' => PosOrder::STATUS_COMPLETED,
            ]));

            if ($tenant->hasFeature('pos_fnb')) {
                $this->dispatchKitchenTickets($order, $order->lines->all(), $order->table);
            }

            $this->auditLogger->record(
                event: 'pos.order.held_completed',
                actor: $cashier,
                auditable: $order,
                newValues: ['order_number' => $orderNumber, 'total' => (string) $order->total],
                request: $request,
                tenantId: $tenant->id,
            );

            return $order->fresh(['lines', 'payments', 'contact', 'table', 'kitchenTickets']);
        });
    }

    public function voidHeldOrder(PosOrder $order, User $actor, ?Request $request = null): PosOrder
    {
        if ($order->status !== PosOrder::STATUS_HELD) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يمكن إلغاء طلب مكتمل؛ استخدم المرتجع برقم المشرف | Completed orders cannot be voided; use a Manager PIN refund.',
                422
            ));
        }

        return DB::connection('pgsql')->transaction(function () use ($order, $actor, $request): PosOrder {
            $order->update(['status' => PosOrder::STATUS_VOIDED]);

            if ($order->table_id !== null) {
                $table = PosTable::query()->whereKey($order->table_id)->first();
                if ($table !== null && $table->current_order_id === $order->id) {
                    $table->update(['status' => 'available', 'current_order_id' => null]);
                    event(PosTableStatusUpdated::fromModel($table->fresh()));
                }
            }

            $this->auditLogger->record(
                event: 'pos.order.voided',
                actor: $actor,
                auditable: $order,
                newValues: ['status' => PosOrder::STATUS_VOIDED],
                request: $request,
                tenantId: $order->tenant_id,
            );

            return $order->fresh(['lines', 'table']);
        });
    }

    /**
     * Issue a Manager-PIN-approved POS Refund against a completed sale order.
     *
     * @param  array<string, mixed>  $payload
     */
    public function refundOrder(PosOrder $originalOrder, array $payload, User $cashier, ?Request $request = null): PosOrder
    {
        $manager = $this->pinService->requireManagerPin(
            $payload['manager_pin'] ?? null,
            'اعتماد مرتجع مبيعات / POS Refund authorization',
            $originalOrder->branch_id
        );

        if ($originalOrder->order_kind !== PosOrder::KIND_SALE || $originalOrder->status !== PosOrder::STATUS_COMPLETED) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يمكن عمل مرتجع إلا لطلب بيع مكتمل غير مسترجع مسبقاً | Only completed non-refunded sale orders can be refunded.',
                422
            ));
        }

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $originalOrder->load(['lines.item', 'payments']);

        /** @var PosSession $targetSession */
        $targetSession = ! empty($payload['session_id'])
            ? PosSession::query()->findOrFail($payload['session_id'])
            : PosSession::query()->where('register_id', $originalOrder->register_id)->where('status', PosSession::STATUS_OPEN)->firstOrFail();

        if ($targetSession->status !== PosSession::STATUS_OPEN) {
            throw new HttpResponseException(ApiResponse::error('An open POS session is required to process a refund.', 422));
        }

        $refundMethod = (string) ($payload['refund_method'] ?? ($originalOrder->payments->first()?->method ?? 'cash'));

        return DB::connection('pgsql')->transaction(function () use (
            $tenant,
            $originalOrder,
            $targetSession,
            $cashier,
            $manager,
            $refundMethod,
            $payload,
            $request
        ): PosOrder {
            DB::connection('pgsql')->select('SELECT pg_advisory_xact_lock(?)', [crc32("pos-order:{$tenant->id}")]);

            $nowUtc = now()->utc();
            $refundNumber = $this->allocateNextOrderNumber('POS-RF', $nowUtc->format('Y'));

            /** @var PosOrder $refundOrder */
            $refundOrder = PosOrder::query()->create([
                'branch_id' => $targetSession->branch_id,
                'register_id' => $targetSession->register_id,
                'session_id' => $targetSession->id,
                'contact_id' => $originalOrder->contact_id,
                'cashier_id' => $cashier->id,
                'order_number' => $refundNumber,
                'order_kind' => PosOrder::KIND_REFUND,
                'service_type' => $originalOrder->service_type,
                'original_order_id' => $originalOrder->id,
                'status' => PosOrder::STATUS_HELD,
                'currency' => $originalOrder->currency,
                'subtotal' => (string) $originalOrder->subtotal,
                'discount_total' => (string) $originalOrder->discount_total,
                'taxable_amount' => (string) $originalOrder->taxable_amount,
                'tax_total' => (string) $originalOrder->tax_total,
                'total' => (string) $originalOrder->total,
                'paid_total' => (string) $originalOrder->total,
                'change_amount' => '0.0000',
                'manager_approved_by' => $manager->id,
                'override_reason' => trim((string) ($payload['reason'] ?? 'مرتجع كاشير / POS Refund')),
                'notes' => $payload['notes'] ?? null,
            ]);

            $refundLines = [];
            foreach ($originalOrder->lines as $origLine) {
                $refundLines[] = PosOrderLine::query()->create([
                    'pos_order_id' => $refundOrder->id,
                    'line_number' => $origLine->line_number,
                    'item_id' => $origLine->item_id,
                    'item_name' => $origLine->item_name,
                    'barcode' => $origLine->barcode,
                    'quantity' => (string) $origLine->quantity,
                    'unit_price' => (string) $origLine->unit_price,
                    'modifiers_json' => $origLine->modifiers_json,
                    'modifiers_total' => (string) $origLine->modifiers_total,
                    'discount_type' => $origLine->discount_type,
                    'discount_value' => (string) $origLine->discount_value,
                    'tax_rate_id' => $origLine->tax_rate_id,
                    'tax_rate' => (string) $origLine->tax_rate,
                    'tax_inclusive' => $origLine->tax_inclusive,
                    'subtotal' => (string) $origLine->subtotal,
                    'discount_amount' => (string) $origLine->discount_amount,
                    'taxable_amount' => (string) $origLine->taxable_amount,
                    'tax_amount' => (string) $origLine->tax_amount,
                    'total' => (string) $origLine->total,
                    'cost_unit_price' => (string) $origLine->cost_unit_price,
                    'cogs_amount' => (string) $origLine->cogs_amount,
                    'kitchen_station' => $origLine->kitchen_station,
                ]);
            }

            PosOrderPayment::query()->create([
                'pos_order_id' => $refundOrder->id,
                'method' => in_array($refundMethod, PosOrderPayment::METHODS, true) ? $refundMethod : 'cash',
                'amount' => (string) $originalOrder->total,
                'tendered_amount' => (string) $originalOrder->total,
                'change_amount' => '0.0000',
                'reference' => $originalOrder->order_number,
            ]);

            $cogsTotal = $this->applyInventoryMovements($tenant, $refundOrder, $refundLines, true, $cashier);
            $zatcaData = $this->generateZatcaFields($tenant, $refundOrder, $refundNumber, $nowUtc);

            $refundOrder->update(array_merge($zatcaData, [
                'cogs_total' => $cogsTotal,
                'status' => PosOrder::STATUS_COMPLETED,
            ]));

            // Mark original order refunded (explicitly allowed by trg_pos_orders_immutability)
            $originalOrder->update(['status' => PosOrder::STATUS_REFUNDED]);

            $this->auditLogger->record(
                event: 'pos.order.refunded',
                actor: $cashier,
                auditable: $refundOrder,
                newValues: [
                    'original_order_id' => $originalOrder->id,
                    'refund_number' => $refundNumber,
                    'total' => (string) $refundOrder->total,
                    'manager_approved_by' => $manager->id,
                ],
                request: $request,
                tenantId: $tenant->id,
            );

            return $refundOrder->fresh(['lines', 'payments', 'originalOrder', 'managerApprover:id,name']);
        });
    }

    /**
     * @param  list<array<string, mixed>>  $rawLines
     * @return array{lines: list<array<string, mixed>>, totals: array<string, string>, requires_override: bool}
     */
    private function prepareOrderLines(array $rawLines, PosRegister $register): array
    {
        if (count($rawLines) < 1) {
            throw new HttpResponseException(ApiResponse::error('At least one line item is required.', 422));
        }

        $itemsById = Item::query()->get()->keyBy('id');
        $taxRatesById = TaxRate::query()->get()->keyBy('id');
        $modifiersById = ItemModifier::query()->get()->keyBy('id');
        $maxCashierDiscount = (string) $register->max_cashier_discount_percent;

        $prepared = [];
        $subtotal = '0.0000';
        $discount = '0.0000';
        $taxable = '0.0000';
        $tax = '0.0000';
        $total = '0.0000';
        $requiresOverride = false;

        foreach ($rawLines as $idx => $raw) {
            /** @var Item|null $item */
            $item = ! empty($raw['item_id']) ? $itemsById->get($raw['item_id']) : null;
            /** @var TaxRate|null $taxModel */
            $taxModel = ! empty($raw['tax_rate_id'])
                ? $taxRatesById->get($raw['tax_rate_id'])
                : ($item?->tax_rate_id ? $taxRatesById->get($item->tax_rate_id) : null);

            $basePrice = isset($raw['unit_price'])
                ? $this->calc->roundHalfUp((string) $raw['unit_price'], 4)
                : ($item ? (string) $item->sale_price : '0.0000');

            // Resolve modifiers from DB (or pre-resolved offline snapshot objects)
            $modifiersSnapshot = [];
            $modifiersTotal = '0.0000';
            $modifierIds = is_array($raw['modifier_ids'] ?? null) ? $raw['modifier_ids'] : [];
            $rawModifiers = is_array($raw['modifiers'] ?? null) ? $raw['modifiers'] : [];

            if ($modifierIds !== []) {
                foreach ($modifierIds as $modId) {
                    /** @var ItemModifier|null $mod */
                    $mod = $modifiersById->get($modId);
                    if ($mod !== null) {
                        $delta = bcadd((string) $mod->price_delta, '0', 4);
                        $modifiersTotal = bcadd($modifiersTotal, $delta, 4);
                        $modifiersSnapshot[] = [
                            'id' => $mod->id,
                            'name_ar' => $mod->name_ar,
                            'name_en' => $mod->name_en,
                            'price_delta' => $delta,
                        ];
                    }
                }
            } elseif ($rawModifiers !== []) {
                foreach ($rawModifiers as $rm) {
                    $mod = ! empty($rm['id']) ? $modifiersById->get($rm['id']) : null;
                    $delta = $mod !== null
                        ? bcadd((string) $mod->price_delta, '0', 4)
                        : $this->calc->roundHalfUp((string) ($rm['price_delta'] ?? '0'), 4);
                    $modifiersTotal = bcadd($modifiersTotal, $delta, 4);
                    $modifiersSnapshot[] = [
                        'id' => $mod?->id ?? ($rm['id'] ?? null),
                        'name_ar' => $mod?->name_ar ?? (string) ($rm['name_ar'] ?? ''),
                        'name_en' => $mod?->name_en ?? (string) ($rm['name_en'] ?? ($rm['name_ar'] ?? '')),
                        'price_delta' => $delta,
                    ];
                }
            }

            $effectiveUnitPrice = bcadd($basePrice, $modifiersTotal, 4);
            $rateVal = isset($raw['tax_rate'])
                ? (string) $raw['tax_rate']
                : ($taxModel ? (string) $taxModel->rate : '15.0000');
            $taxInclusive = (bool) ($raw['tax_inclusive'] ?? $item?->tax_inclusive ?? false);

            $calc = $this->calc->calculateLine(
                quantity: (string) ($raw['quantity'] ?? '1'),
                unitPrice: $effectiveUnitPrice,
                discountType: (string) ($raw['discount_type'] ?? 'none'),
                discountValue: (string) ($raw['discount_value'] ?? '0'),
                taxRate: $rateVal,
                taxInclusive: $taxInclusive,
            );

            // Check discount percentage threshold against register limit
            if (bccomp($calc['discount_amount'], '0.0000', 4) > 0 && bccomp($calc['subtotal'], '0.0000', 4) > 0) {
                $effectivePct = bcmul(bcdiv($calc['discount_amount'], $calc['subtotal'], 8), '100', 4);
                if (bccomp($effectivePct, $maxCashierDiscount, 4) > 0) {
                    $requiresOverride = true;
                }
            }

            $subtotal = bcadd($subtotal, $calc['subtotal'], 4);
            $discount = bcadd($discount, $calc['discount_amount'], 4);
            $taxable = bcadd($taxable, $calc['taxable_amount'], 4);
            $tax = bcadd($tax, $calc['tax_amount'], 4);
            $total = bcadd($total, $calc['total'], 4);

            $prepared[] = [
                'line_number' => $idx + 1,
                'item_id' => $item?->id,
                'item_name' => trim((string) ($raw['item_name'] ?? ($item?->name_ar ?? 'صنف'))),
                'barcode' => $item?->barcode ?? ($raw['barcode'] ?? null),
                'quantity' => $calc['quantity'],
                'unit_price' => $basePrice,
                'modifiers_json' => $modifiersSnapshot,
                'modifiers_total' => $modifiersTotal,
                'discount_type' => $calc['discount_type'],
                'discount_value' => $calc['discount_value'],
                'tax_rate_id' => $taxModel?->id,
                'tax_rate' => $calc['tax_rate'],
                'tax_inclusive' => $calc['tax_inclusive'],
                'subtotal' => $calc['subtotal'],
                'discount_amount' => $calc['discount_amount'],
                'taxable_amount' => $calc['taxable_amount'],
                'tax_amount' => $calc['tax_amount'],
                'total' => $calc['total'],
                'cost_unit_price' => $item ? (string) $item->cost_price : '0.0000',
                'cogs_amount' => '0.0000',
                'kitchen_station' => $raw['kitchen_station'] ?? $item?->kitchen_station ?? 'main',
                'notes' => $raw['notes'] ?? null,
            ];
        }

        return [
            'lines' => $prepared,
            'totals' => [
                'subtotal' => $subtotal,
                'discount_total' => $discount,
                'taxable_amount' => $taxable,
                'tax_total' => $tax,
                'total' => $total,
            ],
            'requires_override' => $requiresOverride,
        ];
    }

    /**
     * Validate split payments and compute exact tendered & change amounts via bcmath.
     *
     * @param  list<array<string, mixed>>  $rawPayments
     * @return array{0: list<array<string, mixed>>, 1: string, 2: string}
     */
    private function validateAndNormalizePayments(array $rawPayments, string $orderTotal): array
    {
        if (count($rawPayments) < 1) {
            throw new HttpResponseException(ApiResponse::error('At least one payment entry is required to complete an order.', 422));
        }

        $normalized = [];
        $appliedSum = '0.0000';
        $changeTotal = '0.0000';
        $remaining = $orderTotal;

        foreach ($rawPayments as $raw) {
            $method = (string) ($raw['method'] ?? 'cash');
            if (! in_array($method, PosOrderPayment::METHODS, true)) {
                throw new HttpResponseException(ApiResponse::error("Unsupported payment method [{$method}].", 422));
            }

            $submittedAmount = $this->calc->roundHalfUp((string) ($raw['amount'] ?? '0'), 4);
            $tendered = isset($raw['tendered_amount'])
                ? $this->calc->roundHalfUp((string) $raw['tendered_amount'], 4)
                : $submittedAmount;

            if (bccomp($submittedAmount, '0.0000', 4) <= 0) {
                throw new HttpResponseException(ApiResponse::error('Payment amount must be greater than zero.', 422));
            }

            // If cash payment exceeds remaining total, cap applied amount at remaining and compute change
            $applied = $submittedAmount;
            $change = '0.0000';

            if ($method === 'cash' && bccomp($submittedAmount, $remaining, 4) > 0 && bccomp($remaining, '0.0000', 4) > 0) {
                $tendered = bccomp($tendered, $submittedAmount, 4) >= 0 ? $tendered : $submittedAmount;
                $applied = $remaining;
                $change = bcsub($tendered, $applied, 4);
            } elseif ($method === 'cash' && bccomp($tendered, $applied, 4) > 0) {
                $change = bcsub($tendered, $applied, 4);
            }

            $appliedSum = bcadd($appliedSum, $applied, 4);
            $changeTotal = bcadd($changeTotal, $change, 4);
            $remaining = bcsub($remaining, $applied, 4);

            $normalized[] = [
                'method' => $method,
                'amount' => $applied,
                'tendered_amount' => $tendered,
                'change_amount' => $change,
                'reference' => $raw['reference'] ?? null,
            ];
        }

        if (bccomp($appliedSum, $orderTotal, 4) !== 0) {
            throw new HttpResponseException(ApiResponse::error(
                "مجموع المدفوعات ({$appliedSum}) لا يطابق إجمالي الطلب ({$orderTotal}) | Split payments total ({$appliedSum}) does not match order total ({$orderTotal}).",
                422,
                ['payments' => ['Payments total must equal order total.']]
            ));
        }

        return [$normalized, $appliedSum, $changeTotal];
    }

    /**
     * @param  list<PosOrderLine>  $lines
     */
    private function applyInventoryMovements(
        Tenant $tenant,
        PosOrder $order,
        array $lines,
        bool $isRefund,
        User $actor,
        array &$warnings = []
    ): string {
        if (! $tenant->hasFeature('inventory')) {
            return '0.0000';
        }

        $cogsTotal = '0.0000';
        $itemsById = Item::query()
            ->whereIn('id', collect($lines)->pluck('item_id')->filter()->all())
            ->get()
            ->keyBy('id');

        foreach ($lines as $line) {
            if ($line->item_id === null) {
                continue;
            }
            /** @var Item|null $item */
            $item = $itemsById->get($line->item_id);
            if ($item === null || ! $item->track_inventory || $item->type !== Item::TYPE_PRODUCT) {
                continue;
            }

            $qty = (string) $line->quantity;
            $unitCost = bccomp((string) $line->cost_unit_price, '0.0000', 4) > 0
                ? (string) $line->cost_unit_price
                : (string) $item->cost_price;

            if (! $isRefund && $order->is_offline_synced) {
                $availBefore = $this->inventoryService->getAvailableQuantity($item, $order->branch_id);
                if (bccomp($availBefore, $qty, 4) < 0) {
                    $warnings[] = "انحراف مخزون Offline للصنف {$item->name_ar} ({$item->sku}): المتاح {$availBefore} مقابل مبيعات {$qty}";
                }

                $deduction = $this->inventoryService->deductStock(
                    item: $item,
                    quantity: $qty,
                    branchId: $order->branch_id,
                    movementType: 'pos_sale',
                    referenceType: 'pos_order',
                    referenceId: $order->id,
                    notes: $order->order_number,
                    actor: $actor,
                    forceAllowNegative: true,
                );

                // Warn if FEFO batch deduction had unbatched negative remainder
                if ($item->track_batch_expiry) {
                    foreach ($deduction['batch_allocations'] as $alloc) {
                        if ($alloc['batch_id'] === null) {
                            $warnings[] = "نقص تشغيلات صالحة للصنف {$item->name_ar} ({$item->sku}) بكمية {$alloc['quantity']} أثناء مزامنة Offline";
                            break;
                        }
                    }
                }

                $line->update(['cogs_amount' => $deduction['total_cost']]);
                $cogsTotal = bcadd($cogsTotal, $deduction['total_cost'], 4);
                continue;
            }

            $movement = $this->inventoryService->recordMovement(
                item: $item,
                movementType: $isRefund ? 'credit_note_return' : 'pos_sale',
                quantityDelta: $isRefund ? $qty : '-'.$qty,
                unitCost: $unitCost,
                branchId: $order->branch_id,
                referenceType: 'pos_order',
                referenceId: $order->id,
                notes: $order->order_number,
                actor: $actor,
                allowNegativeStock: $order->is_offline_synced,
            );

            $line->update(['cogs_amount' => (string) $movement->total_cost]);
            $cogsTotal = bcadd($cogsTotal, (string) $movement->total_cost, 4);
        }

        return $cogsTotal;
    }

    /**
     * @return array<string, mixed>
     */
    private function generateZatcaFields(Tenant $tenant, PosOrder $order, string $orderNumber, CarbonInterface $timestamp): array
    {
        $lastOrder = PosOrder::query()
            ->whereNotNull('zatca_icv')
            ->orderByDesc('zatca_icv')
            ->first(['zatca_icv', 'zatca_hash']);

        $nextIcv = $lastOrder !== null ? ((int) $lastOrder->zatca_icv + 1) : 1;
        $pih = $lastOrder?->zatca_hash ?: $this->zatcaQr->genesisPreviousInvoiceHash();
        $uuid = Str::uuid()->toString();
        $iso = $timestamp->format('Y-m-d\TH:i:s\Z');

        $sellerName = (string) (data_get($tenant->settings, 'name_ar') ?: $tenant->name);
        $sellerVat = (string) (data_get($tenant->settings, 'vat_number') ?: '300000000000003');
        $totalTwoDec = $this->calc->roundHalfUp((string) $order->total, 2);
        $vatTwoDec = $this->calc->roundHalfUp((string) $order->tax_total, 2);

        $qrTlv = $this->zatcaQr->encodeTlv($sellerName, $sellerVat, $iso, $totalTwoDec, $vatTwoDec);
        $hash = $this->zatcaQr->computeInvoiceHash([
            'tenant_id' => $tenant->id,
            'uuid' => $uuid,
            'icv' => $nextIcv,
            'pih' => $pih,
            'order_number' => $orderNumber,
            'order_kind' => $order->order_kind,
            'timestamp' => $iso,
            'total' => (string) $order->total,
            'tax_total' => (string) $order->tax_total,
        ]);

        return [
            'zatca_uuid' => $uuid,
            'zatca_icv' => $nextIcv,
            'zatca_pih' => $pih,
            'zatca_hash' => $hash,
            'zatca_qr_tlv' => $qrTlv,
        ];
    }

    /**
     * @param  list<PosOrderLine>  $lines
     */
    private function dispatchKitchenTickets(PosOrder $order, array $lines, ?PosTable $table): void
    {
        $byStation = [];
        foreach ($lines as $line) {
            $station = trim((string) ($line->kitchen_station ?: 'main')) ?: 'main';
            $byStation[$station][] = [
                'line_id' => $line->id,
                'item_name' => $line->item_name,
                'quantity' => (string) $line->quantity,
                'modifiers' => $line->modifiers_json ?? [],
                'notes' => $line->notes,
            ];
        }

        $ticketIdx = 1;
        foreach ($byStation as $station => $itemsSnapshot) {
            /** @var PosKitchenTicket $ticket */
            $ticket = PosKitchenTicket::query()->create([
                'branch_id' => $order->branch_id,
                'pos_order_id' => $order->id,
                'ticket_number' => sprintf('KDS-%s-%d', substr($order->order_number, -4), $ticketIdx++),
                'station' => $station,
                'service_type' => $order->service_type,
                'table_label' => $table ? ($table->code.' — '.$table->name_ar) : null,
                'status' => 'pending',
                'items_snapshot' => $itemsSnapshot,
                'notes' => $order->notes,
            ]);

            event(PosKitchenTicketUpdated::fromModel($ticket));
        }
    }

    private function allocateNextOrderNumber(string $prefixType, string $year): string
    {
        $prefix = "{$prefixType}-{$year}-";
        $latest = PosOrder::query()
            ->where('order_number', 'like', $prefix.'%')
            ->orderByDesc('order_number')
            ->value('order_number');

        $next = 1;
        if (is_string($latest) && preg_match('/-(\d+)$/', $latest, $m)) {
            $next = ((int) $m[1]) + 1;
        }

        return sprintf('%s-%s-%04d', $prefixType, $year, $next);
    }
}
