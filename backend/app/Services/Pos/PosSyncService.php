<?php

namespace App\Services\Pos;

use App\Core\Tenancy\TenantContext;
use App\Models\Contact;
use App\Models\Item;
use App\Models\ItemCategory;
use App\Models\ItemModifierGroup;
use App\Models\PosDiningArea;
use App\Models\PosOrder;
use App\Models\PosRegister;
use App\Models\PosSession;
use App\Models\PosTable;
use App\Models\PrintTemplate;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;

class PosSyncService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly PosOrderService $orderService,
    ) {}

    /**
     * Build complete Offline-First snapshot for Dexie.js IndexedDB initialization.
     *
     * @return array<string, mixed>
     */
    public function getBootstrapSnapshot(?PosRegister $register = null): array
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $registers = PosRegister::query()
            ->where('is_active', true)
            ->with(['branch:id,code,name_ar,name_en'])
            ->orderBy('code')
            ->get();

        $selectedRegister = $register ?? $registers->first();
        $openSession = $selectedRegister !== null
            ? PosSession::query()
                ->where('register_id', $selectedRegister->id)
                ->where('status', PosSession::STATUS_OPEN)
                ->with(['opener:id,name'])
                ->first()
            : null;

        $categories = ItemCategory::query()
            ->where('is_active', true)
            ->where('show_in_pos', true)
            ->orderBy('sort_order')
            ->orderBy('code')
            ->get();

        $items = Item::query()
            ->where('is_active', true)
            ->where('show_in_pos', true)
            ->with(['taxRate:id,code,name_ar,name_en,rate,category', 'modifierGroups.modifiers'])
            ->orderBy('sku')
            ->get();

        $modifierGroups = ItemModifierGroup::query()
            ->where('is_active', true)
            ->with('modifiers')
            ->orderBy('name_ar')
            ->get();

        $taxRates = TaxRate::query()
            ->where('is_active', true)
            ->orderByDesc('is_default')
            ->get();

        $contacts = Contact::query()
            ->where('is_active', true)
            ->whereIn('type', ['customer', 'both'])
            ->orderByDesc('is_walk_in')
            ->orderBy('code')
            ->limit(250)
            ->get(['id', 'code', 'name_ar', 'name_en', 'phone', 'vat_number', 'is_walk_in']);

        $fnbEnabled = $tenant->hasFeature('pos_fnb');
        $diningAreas = $fnbEnabled && $selectedRegister !== null
            ? PosDiningArea::query()
                ->where('branch_id', $selectedRegister->branch_id)
                ->where('is_active', true)
                ->orderBy('sort_order')
                ->get()
            : collect();

        $tables = $fnbEnabled && $selectedRegister !== null
            ? PosTable::query()
                ->where('branch_id', $selectedRegister->branch_id)
                ->where('is_active', true)
                ->orderBy('code')
                ->get()
            : collect();

        $heldOrders = $openSession !== null
            ? PosOrder::query()
                ->where('session_id', $openSession->id)
                ->where('status', PosOrder::STATUS_HELD)
                ->with(['lines', 'contact:id,code,name_ar,name_en', 'table:id,code,name_ar,name_en'])
                ->orderByDesc('created_at')
                ->get()
            : collect();

        $thermalTemplate = PrintTemplate::query()
            ->where('document_type', PrintTemplate::DOC_THERMAL_80MM)
            ->orderByDesc('is_default')
            ->orderByDesc('updated_at')
            ->first();

        return [
            'snapshot_at' => now()->toIso8601String(),
            'tenant_tax_profile' => [
                'name_ar' => (string) (data_get($tenant->settings, 'name_ar') ?: $tenant->name),
                'name_en' => (string) (data_get($tenant->settings, 'name_en') ?: $tenant->name),
                'vat_number' => (string) (data_get($tenant->settings, 'vat_number') ?: '300000000000003'),
                'cr_number' => (string) (data_get($tenant->settings, 'cr_number') ?: ''),
                'currency' => $tenant->currency ?: 'SAR',
                'features' => $tenant->features ?? [],
                'branding' => $tenant->branding ?? [],
            ],
            'thermal_template' => $thermalTemplate,
            'registers' => $registers,
            'active_register' => $selectedRegister,
            'open_session' => $openSession,
            'categories' => $categories,
            'items' => $items,
            'modifier_groups' => $modifierGroups,
            'tax_rates' => $taxRates,
            'contacts' => $contacts,
            'dining_areas' => $diningAreas,
            'tables' => $tables,
            'held_orders' => $heldOrders,
        ];
    }

    /**
     * Process a batch of offline-created orders chronologically with per-order isolation & strict idempotency.
     *
     * @param  list<array<string, mixed>>  $orders
     * @return array{results: list<array<string, mixed>>, summary: array{synced: int, duplicate: int, failed: int}}
     */
    public function syncOfflineOrders(array $orders, User $actor, ?Request $request = null): array
    {
        usort($orders, static function (array $a, array $b): int {
            return strcmp((string) ($a['offline_created_at'] ?? ''), (string) ($b['offline_created_at'] ?? ''));
        });

        $results = [];
        $summary = ['synced' => 0, 'duplicate' => 0, 'failed' => 0];

        foreach ($orders as $orderPayload) {
            $clientUuid = $orderPayload['client_uuid'] ?? null;
            $idempotencyKey = $orderPayload['idempotency_key'] ?? null;

            try {
                $outcome = $this->orderService->createOrder(
                    payload: $orderPayload,
                    cashier: $actor,
                    isOfflineSynced: true,
                    request: $request,
                );

                $status = $outcome['duplicate'] ? 'duplicate' : 'synced';
                $summary[$status]++;

                $results[] = [
                    'client_uuid' => $clientUuid,
                    'idempotency_key' => $idempotencyKey,
                    'status' => $status,
                    'order' => $outcome['order'],
                    'error' => null,
                ];
            } catch (HttpResponseException $e) {
                $summary['failed']++;
                $decoded = json_decode((string) $e->getResponse()->getContent(), true);
                $results[] = [
                    'client_uuid' => $clientUuid,
                    'idempotency_key' => $idempotencyKey,
                    'status' => 'failed',
                    'order' => null,
                    'error' => is_array($decoded) ? ($decoded['message'] ?? 'Sync failed.') : 'Sync failed.',
                ];
            } catch (\Throwable $e) {
                $summary['failed']++;
                $results[] = [
                    'client_uuid' => $clientUuid,
                    'idempotency_key' => $idempotencyKey,
                    'status' => 'failed',
                    'order' => null,
                    'error' => $e->getMessage(),
                ];
            }
        }

        return [
            'results' => $results,
            'summary' => $summary,
        ];
    }
}
