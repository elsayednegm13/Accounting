<?php

namespace App\Services\Operations;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\InventoryMovement;
use App\Models\Item;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InventoryService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly LineCalculationService $calc,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function recordMovement(
        Item $item,
        string $movementType,
        string $quantityDelta,
        ?string $unitCost = null,
        ?string $branchId = null,
        ?string $referenceType = null,
        ?string $referenceId = null,
        ?string $notes = null,
        ?User $actor = null,
        bool $allowNegativeStock = false,
        ?Request $request = null
    ): InventoryMovement {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $delta = $this->calc->roundHalfUp($quantityDelta, 4);
        if (bccomp($delta, '0.0000', 4) === 0) {
            throw new HttpResponseException(ApiResponse::error('Stock adjustment quantity delta cannot be zero.', 422));
        }

        return DB::connection('pgsql')->transaction(function () use (
            $item,
            $movementType,
            $delta,
            $unitCost,
            $branchId,
            $referenceType,
            $referenceId,
            $notes,
            $actor,
            $allowNegativeStock,
            $tenant,
            $request
        ): InventoryMovement {
            /** @var Item $locked */
            $locked = Item::query()->whereKey($item->id)->lockForUpdate()->firstOrFail();

            $currentStock = bcadd((string) $locked->current_stock, '0', 4);
            $stockAfter = bcadd($currentStock, $delta, 4);

            if (! $allowNegativeStock && bccomp($stockAfter, '0.0000', 4) < 0) {
                throw new HttpResponseException(ApiResponse::error(
                    "الرصيد المخزني غير كافٍ للصنف ({$locked->name_ar}): المتاح {$currentStock} | Insufficient stock for {$locked->name_en} (available: {$currentStock}).",
                    422,
                    ['stock' => ["Insufficient stock for item {$locked->sku}."]]
                ));
            }

            $resolvedUnitCost = $unitCost !== null
                ? $this->calc->roundHalfUp($unitCost, 4)
                : bcadd((string) $locked->cost_price, '0', 4);

            $absQty = str_starts_with($delta, '-') ? substr($delta, 1) : $delta;
            $totalCost = $this->calc->roundHalfUp(bcmul($absQty, $resolvedUnitCost, 8), 4);

            $locked->update(['current_stock' => $stockAfter]);

            /** @var InventoryMovement $movement */
            $movement = InventoryMovement::query()->create([
                'branch_id' => $branchId,
                'item_id' => $locked->id,
                'movement_type' => $movementType,
                'quantity_delta' => $delta,
                'unit_cost' => $resolvedUnitCost,
                'total_cost' => $totalCost,
                'stock_after' => $stockAfter,
                'reference_type' => $referenceType,
                'reference_id' => $referenceId,
                'notes' => $notes,
                'created_by' => $actor?->id,
            ]);

            if ($actor !== null && in_array($movementType, ['manual_in', 'manual_out'], true)) {
                $this->auditLogger->record(
                    event: 'operations.inventory.adjusted',
                    actor: $actor,
                    auditable: $locked,
                    oldValues: ['current_stock' => $currentStock],
                    newValues: ['current_stock' => $stockAfter, 'delta' => $delta, 'movement_type' => $movementType],
                    request: $request,
                    tenantId: $tenant->id,
                );
            }

            return $movement;
        });
    }
}
