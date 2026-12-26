<?php

namespace App\Services\Purchasing;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\Branch;
use App\Models\ChatterEntry;
use App\Models\Contact;
use App\Models\CostCenter;
use App\Models\Item;
use App\Models\PurchaseBill;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Operations\InventoryService;
use App\Services\Operations\LineCalculationService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PurchaseOrderService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly LineCalculationService $calc,
        private readonly InventoryService $inventoryService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $payload
     */
    public function create(array $payload, User $actor, ?Request $request = null): PurchaseOrder
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $branchId = $this->inventoryService->resolveBranchId($payload['branch_id'] ?? null);
        if (! Branch::query()->whereKey($branchId)->exists()) {
            throw new HttpResponseException(ApiResponse::error('Selected branch not found.', 422));
        }

        /** @var Contact|null $supplier */
        $supplier = Contact::query()->whereKey($payload['contact_id'])->first();
        if ($supplier === null) {
            throw new HttpResponseException(ApiResponse::error('Selected supplier not found.', 422));
        }

        if (! empty($payload['cost_center_id']) && ! CostCenter::query()->whereKey($payload['cost_center_id'])->exists()) {
            throw new HttpResponseException(ApiResponse::error('Selected cost center not found.', 422));
        }

        $orderDate = isset($payload['order_date']) ? (string) $payload['order_date'] : now()->toDateString();
        $expectedDate = ! empty($payload['expected_date']) ? (string) $payload['expected_date'] : null;
        $currency = strtoupper((string) ($payload['currency'] ?? $tenant->currency ?? 'SAR'));
        $prepared = $this->prepareLines($payload['lines'] ?? []);

        return DB::connection('pgsql')->transaction(function () use (
            $tenant,
            $branchId,
            $supplier,
            $payload,
            $orderDate,
            $expectedDate,
            $currency,
            $prepared,
            $actor,
            $request
        ): PurchaseOrder {
            DB::connection('pgsql')->select('SELECT pg_advisory_xact_lock(?)', [crc32("po-seq:{$tenant->id}")]);
            $poNumber = $this->allocateNextPoNumber(substr($orderDate, 0, 4));

            /** @var PurchaseOrder $po */
            $po = PurchaseOrder::query()->create([
                'branch_id' => $branchId,
                'contact_id' => $supplier->id,
                'cost_center_id' => $payload['cost_center_id'] ?? null,
                'po_number' => $poNumber,
                'status' => PurchaseOrder::STATUS_DRAFT,
                'order_date' => $orderDate,
                'expected_date' => $expectedDate,
                'currency' => $currency,
                'subtotal' => $prepared['totals']['subtotal'],
                'discount_total' => $prepared['totals']['discount_total'],
                'taxable_amount' => $prepared['totals']['taxable_amount'],
                'tax_total' => $prepared['totals']['tax_total'],
                'total' => $prepared['totals']['total'],
                'notes' => $payload['notes'] ?? null,
                'created_by' => $actor->id,
            ]);

            foreach ($prepared['lines'] as $lineData) {
                PurchaseOrderLine::query()->create(array_merge($lineData, [
                    'purchase_order_id' => $po->id,
                ]));
            }

            ChatterEntry::query()->create([
                'entity_type' => 'purchase_order',
                'entity_id' => $po->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم إنشاء أمر الشراء {$poNumber} للمورد {$supplier->name_ar} بقيمة إجمالية {$po->total} {$currency}.",
            ]);

            $this->auditLogger->record(
                event: 'purchasing.order.created',
                actor: $actor,
                auditable: $po,
                newValues: ['po_number' => $poNumber, 'total' => (string) $po->total],
                request: $request,
                tenantId: $tenant->id,
            );

            return $po->load(['branch', 'contact', 'costCenter', 'lines.item:id,sku,name_ar,name_en,track_batch_expiry']);
        });
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    public function updateDraft(PurchaseOrder $po, array $payload): PurchaseOrder
    {
        if ($po->status !== PurchaseOrder::STATUS_DRAFT) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يمكن تعديل أمر الشراء بعد اعتماده أو استلامه | Only draft purchase orders can be edited.',
                422
            ));
        }

        if (! empty($payload['cost_center_id']) && ! CostCenter::query()->whereKey($payload['cost_center_id'])->exists()) {
            throw new HttpResponseException(ApiResponse::error('Selected cost center not found.', 422));
        }

        return DB::connection('pgsql')->transaction(function () use ($po, $payload): PurchaseOrder {
            $update = [
                'branch_id' => $payload['branch_id'] ?? $po->branch_id,
                'contact_id' => $payload['contact_id'] ?? $po->contact_id,
                'cost_center_id' => array_key_exists('cost_center_id', $payload) ? $payload['cost_center_id'] : $po->cost_center_id,
                'order_date' => $payload['order_date'] ?? $po->order_date->format('Y-m-d'),
                'expected_date' => array_key_exists('expected_date', $payload) ? $payload['expected_date'] : $po->expected_date?->format('Y-m-d'),
                'notes' => array_key_exists('notes', $payload) ? $payload['notes'] : $po->notes,
            ];

            if (is_array($payload['lines'] ?? null)) {
                $prepared = $this->prepareLines($payload['lines']);
                $po->lines()->delete();
                foreach ($prepared['lines'] as $lineData) {
                    PurchaseOrderLine::query()->create(array_merge($lineData, ['purchase_order_id' => $po->id]));
                }
                $update = array_merge($update, $prepared['totals']);
            }

            $po->update($update);

            return $po->fresh(['branch', 'contact', 'costCenter', 'lines.item:id,sku,name_ar,name_en,track_batch_expiry']);
        });
    }

    public function approve(PurchaseOrder $po, User $actor, ?Request $request = null): PurchaseOrder
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        if ($po->status !== PurchaseOrder::STATUS_DRAFT) {
            throw new HttpResponseException(ApiResponse::error(
                'يمكن اعتماد أمر الشراء فقط وهو في حالة مسودة | Only draft purchase orders can be approved.',
                422
            ));
        }

        $po->update([
            'status' => PurchaseOrder::STATUS_APPROVED,
            'approved_by' => $actor->id,
            'approved_at' => now(),
        ]);

        ChatterEntry::query()->create([
            'entity_type' => 'purchase_order',
            'entity_id' => $po->id,
            'author_id' => $actor->id,
            'entry_type' => 'system_log',
            'body' => "تم اعتماد أمر الشراء {$po->po_number} وهو جاهز الآن للاستلام وإصدار فاتورة المشتريات.",
        ]);

        $this->auditLogger->record(
            event: 'purchasing.order.approved',
            actor: $actor,
            auditable: $po,
            newValues: ['po_number' => $po->po_number, 'status' => PurchaseOrder::STATUS_APPROVED],
            request: $request,
            tenantId: $tenant->id,
        );

        return $po->fresh(['branch', 'contact', 'costCenter', 'lines.item:id,sku,name_ar,name_en,track_batch_expiry', 'approver:id,name']);
    }

    public function cancel(PurchaseOrder $po, User $actor, ?Request $request = null): PurchaseOrder
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        if (! in_array($po->status, [PurchaseOrder::STATUS_DRAFT, PurchaseOrder::STATUS_APPROVED], true)) {
            throw new HttpResponseException(ApiResponse::error(
                'لا يمكن إلغاء أمر شراء تم استلامه جزئياً أو كلياً | Cannot cancel a purchase order with received quantities.',
                422
            ));
        }

        $po->update(['status' => PurchaseOrder::STATUS_CANCELLED]);

        ChatterEntry::query()->create([
            'entity_type' => 'purchase_order',
            'entity_id' => $po->id,
            'author_id' => $actor->id,
            'entry_type' => 'system_log',
            'body' => "تم إلغاء أمر الشراء {$po->po_number}.",
        ]);

        $this->auditLogger->record(
            event: 'purchasing.order.cancelled',
            actor: $actor,
            auditable: $po,
            newValues: ['po_number' => $po->po_number, 'status' => PurchaseOrder::STATUS_CANCELLED],
            request: $request,
            tenantId: $tenant->id,
        );

        return $po->fresh(['branch', 'contact', 'costCenter', 'lines.item']);
    }

    /**
     * Convert remaining unreceived quantities of an approved/partially-received PO into a draft PurchaseBill.
     *
     * @param  array<string, mixed>  $overrides
     */
    public function convertToPurchaseBill(
        PurchaseOrder $po,
        array $overrides,
        User $actor,
        PurchaseBillService $billService
    ): PurchaseBill {
        if (! in_array($po->status, [PurchaseOrder::STATUS_APPROVED, PurchaseOrder::STATUS_PARTIALLY_RECEIVED], true)) {
            throw new HttpResponseException(ApiResponse::error(
                'يجب اعتماد أمر الشراء أولاً قبل تحويله إلى فاتورة مشتريات | Purchase order must be approved before conversion.',
                422
            ));
        }

        $po->load(['lines.item']);
        $lineBatchMap = [];
        foreach (($overrides['lines'] ?? []) as $ovLine) {
            if (! empty($ovLine['purchase_order_line_id'])) {
                $lineBatchMap[(string) $ovLine['purchase_order_line_id']] = $ovLine;
            }
        }

        $billLines = [];
        foreach ($po->lines as $poLine) {
            $remaining = bcsub((string) $poLine->quantity, (string) $poLine->received_quantity, 4);
            if (bccomp($remaining, '0.0000', 4) <= 0) {
                continue;
            }

            $ov = $lineBatchMap[$poLine->id] ?? [];
            $qtyToBill = isset($ov['quantity']) ? (string) $ov['quantity'] : $remaining;

            $billLines[] = [
                'purchase_order_line_id' => $poLine->id,
                'item_id' => $poLine->item_id,
                'description' => $poLine->description,
                'quantity' => $qtyToBill,
                'unit_cost' => isset($ov['unit_cost']) ? (string) $ov['unit_cost'] : (string) $poLine->unit_cost,
                'discount_type' => $poLine->discount_type,
                'discount_value' => (string) $poLine->discount_value,
                'tax_rate_id' => $poLine->tax_rate_id,
                'tax_rate' => (string) $poLine->tax_rate,
                'tax_inclusive' => (bool) $poLine->tax_inclusive,
                'batch_number' => $ov['batch_number'] ?? null,
                'manufacture_date' => $ov['manufacture_date'] ?? null,
                'expiry_date' => $ov['expiry_date'] ?? null,
            ];
        }

        if ($billLines === []) {
            throw new HttpResponseException(ApiResponse::error(
                'تم استلام جميع بنود أمر الشراء بالفعل | All lines on this purchase order have already been received.',
                422
            ));
        }

        return $billService->createDraft([
            'branch_id' => $overrides['branch_id'] ?? $po->branch_id,
            'contact_id' => $po->contact_id,
            'purchase_order_id' => $po->id,
            'cost_center_id' => $overrides['cost_center_id'] ?? $po->cost_center_id,
            'supplier_invoice_number' => $overrides['supplier_invoice_number'] ?? null,
            'payment_source' => $overrides['payment_source'] ?? PurchaseBill::SOURCE_PAYABLE,
            'treasury_account_id' => $overrides['treasury_account_id'] ?? null,
            'partner_id' => $overrides['partner_id'] ?? null,
            'bill_date' => $overrides['bill_date'] ?? now()->toDateString(),
            'due_date' => $overrides['due_date'] ?? null,
            'currency' => $po->currency,
            'notes' => $overrides['notes'] ?? "محوّلة من أمر الشراء {$po->po_number}",
            'lines' => $billLines,
        ], $actor);
    }

    /**
     * Recompute received quantities and status on a PurchaseOrder after a linked PurchaseBill is posted.
     */
    public function syncReceiptProgress(PurchaseOrder $po): void
    {
        $po->load('lines');

        $receivedByLine = DB::connection('pgsql')
            ->table('purchase_bill_lines as pbl')
            ->join('purchase_bills as pb', 'pb.id', '=', 'pbl.purchase_bill_id')
            ->where('pb.purchase_order_id', $po->id)
            ->whereIn('pb.status', [PurchaseBill::STATUS_POSTED, PurchaseBill::STATUS_PARTIALLY_PAID, PurchaseBill::STATUS_PAID])
            ->whereNotNull('pbl.purchase_order_line_id')
            ->selectRaw('pbl.purchase_order_line_id, COALESCE(SUM(pbl.quantity), 0) as total_rec')
            ->groupBy('pbl.purchase_order_line_id')
            ->pluck('total_rec', 'purchase_order_line_id');

        $allFulfilled = true;
        $anyReceived = false;

        foreach ($po->lines as $line) {
            $rec = bcadd((string) ($receivedByLine[$line->id] ?? '0'), '0', 4);
            $line->update(['received_quantity' => $rec]);

            if (bccomp($rec, '0.0000', 4) > 0) {
                $anyReceived = true;
            }
            if (bccomp($rec, (string) $line->quantity, 4) < 0) {
                $allFulfilled = false;
            }
        }

        if ($allFulfilled && $po->lines->isNotEmpty()) {
            $po->update(['status' => PurchaseOrder::STATUS_RECEIVED]);
        } elseif ($anyReceived) {
            $po->update(['status' => PurchaseOrder::STATUS_PARTIALLY_RECEIVED]);
        }
    }

    /**
     * @param  list<array<string, mixed>>  $rawLines
     * @return array{lines: list<array<string, mixed>>, totals: array<string, string>}
     */
    private function prepareLines(array $rawLines): array
    {
        if ($rawLines === []) {
            throw new HttpResponseException(ApiResponse::error('At least one line item is required.', 422));
        }

        $itemIds = array_values(array_unique(array_filter(array_map(static fn ($l) => $l['item_id'] ?? null, $rawLines))));
        $items = Item::query()->whereIn('id', $itemIds)->get()->keyBy('id');

        $taxIds = array_values(array_unique(array_filter(array_map(static fn ($l) => $l['tax_rate_id'] ?? null, $rawLines))));
        $taxRates = $taxIds !== [] ? TaxRate::query()->whereIn('id', $taxIds)->get()->keyBy('id') : collect();

        $prepared = [];
        $subtotal = '0.0000';
        $discount = '0.0000';
        $taxable = '0.0000';
        $tax = '0.0000';
        $total = '0.0000';

        foreach ($rawLines as $idx => $raw) {
            /** @var Item|null $item */
            $item = $items->get($raw['item_id'] ?? '');
            if ($item === null) {
                throw new HttpResponseException(ApiResponse::error('Selected item not found in catalog.', 422));
            }
            if ($item->item_structure === Item::STRUCTURE_VARIABLE_PARENT) {
                throw new HttpResponseException(ApiResponse::error(
                    'لا يمكن الشراء على المنتج الأب؛ يرجى اختيار المتغير المحدد | Select a specific variant instead of variable parent.',
                    422
                ));
            }

            $taxModel = ! empty($raw['tax_rate_id']) ? $taxRates->get($raw['tax_rate_id']) : null;
            $rateVal = isset($raw['tax_rate'])
                ? (string) $raw['tax_rate']
                : ($taxModel ? (string) $taxModel->rate : '15.0000');

            $calc = $this->calc->calculateLine(
                quantity: (string) ($raw['quantity'] ?? '0'),
                unitPrice: (string) ($raw['unit_cost'] ?? $item->cost_price ?? '0'),
                discountType: (string) ($raw['discount_type'] ?? 'none'),
                discountValue: (string) ($raw['discount_value'] ?? '0'),
                taxRate: $rateVal,
                taxInclusive: (bool) ($raw['tax_inclusive'] ?? false),
            );

            $subtotal = bcadd($subtotal, $calc['subtotal'], 4);
            $discount = bcadd($discount, $calc['discount_amount'], 4);
            $taxable = bcadd($taxable, $calc['taxable_amount'], 4);
            $tax = bcadd($tax, $calc['tax_amount'], 4);
            $total = bcadd($total, $calc['total'], 4);

            $prepared[] = [
                'line_number' => $idx + 1,
                'item_id' => $item->id,
                'description' => trim((string) ($raw['description'] ?? $item->name_ar)),
                'quantity' => $calc['quantity'],
                'received_quantity' => '0.0000',
                'unit_cost' => $calc['unit_price'],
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
        ];
    }

    private function allocateNextPoNumber(string $year): string
    {
        $prefix = "PO-{$year}-";
        $latest = PurchaseOrder::query()
            ->where('po_number', 'like', $prefix.'%')
            ->orderByDesc('po_number')
            ->value('po_number');

        $next = 1;
        if (is_string($latest) && preg_match('/-(\d+)$/', $latest, $m)) {
            $next = ((int) $m[1]) + 1;
        }

        return sprintf('PO-%s-%04d', $year, $next);
    }
}
