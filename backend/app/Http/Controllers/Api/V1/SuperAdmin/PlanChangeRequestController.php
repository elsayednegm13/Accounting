<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\PlanChangeRequest;
use App\Models\SuperAdmin;
use App\Services\Platform\PlanChangeRequestService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PlanChangeRequestController extends Controller
{
    public function __construct(
        private readonly PlanChangeRequestService $planChangeService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = PlanChangeRequest::query()
            ->with([
                'tenant:id,name,slug,status,currency',
                'currentPlan:id,code,name_ar,name_en,price_monthly,price_yearly,currency',
                'requestedPlan:id,code,name_ar,name_en,price_monthly,price_yearly,currency,preset_type',
                'platformInvoice:id,invoice_number,status,total,currency,paid_at',
                'reviewer:id,name,email',
            ])
            ->orderByDesc('created_at');

        if ($status = trim((string) $request->query('status', ''))) {
            $query->where('status', $status);
        }
        if ($mode = trim((string) $request->query('approval_mode', ''))) {
            $query->where('approval_mode', $mode);
        }
        if ($type = trim((string) $request->query('change_type', ''))) {
            $query->where('change_type', $type);
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(static function ($q) use ($search): void {
                $q->where('request_number', 'ILIKE', "%{$search}%")
                    ->orWhereHas('tenant', static fn ($tq) => $tq->where('name', 'ILIKE', "%{$search}%"));
            });
        }

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'requests' => $paged['items'],
            'meta' => $paged['meta'],
            'summary' => [
                'pending_count' => PlanChangeRequest::query()->where('status', PlanChangeRequest::STATUS_PENDING)->count(),
                'awaiting_payment_count' => PlanChangeRequest::query()->where('status', PlanChangeRequest::STATUS_APPROVED_AWAITING_PAYMENT)->count(),
                'completed_count' => PlanChangeRequest::query()->where('status', PlanChangeRequest::STATUS_COMPLETED)->count(),
            ],
        ], 'Plan change requests fetched.');
    }

    public function approve(Request $request, PlanChangeRequest $planChangeRequest): JsonResponse
    {
        $validated = $request->validate([
            'custom_subtotal' => ['nullable', 'numeric', 'min:0'],
            'activate_immediately' => ['nullable', 'boolean'],
            'force_with_quota_conflicts' => ['nullable', 'boolean'],
            'admin_notes' => ['nullable', 'string', 'max:2000'],
            'payment_gateway_code' => ['nullable', 'string', 'max:40'],
            'payment_reference' => ['nullable', 'string', 'max:120'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $result = $this->planChangeService->approve($planChangeRequest, $admin, $validated, $request);

        return ApiResponse::success($result, 'Plan change request approved.');
    }

    public function reject(Request $request, PlanChangeRequest $planChangeRequest): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:1000'],
            'admin_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updated = $this->planChangeService->reject(
            $planChangeRequest,
            $admin,
            $validated['reason'],
            $validated['admin_notes'] ?? null,
            $request
        );

        return ApiResponse::success(['request' => $updated], 'Plan change request rejected.');
    }
}
