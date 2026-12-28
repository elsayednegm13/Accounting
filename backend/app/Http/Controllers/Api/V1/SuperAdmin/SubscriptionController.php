<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\CheckoutSession;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Services\Platform\PlatformBillingService;
use App\Services\Platform\SelfServeCheckoutService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class SubscriptionController extends Controller
{
    public function __construct(
        private readonly PlatformBillingService $billingService,
        private readonly SelfServeCheckoutService $checkoutService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = PlatformSubscription::query()
            ->with([
                'tenant:id,name,slug,status,currency',
                'plan:id,code,name_ar,name_en,price_monthly,price_yearly,currency',
            ])
            ->orderByDesc('created_at');

        if ($status = trim((string) $request->query('status', ''))) {
            $query->where('status', $status);
        }
        if ($tenantId = trim((string) $request->query('tenant_id', ''))) {
            $query->where('tenant_id', $tenantId);
        }

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'subscriptions' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Platform subscriptions fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'tenant_id' => ['required', 'uuid', 'exists:tenants,id'],
            'plan_id' => ['required', 'uuid', 'exists:plans,id'],
            'billing_cycle' => ['required', 'string', Rule::in(PlatformSubscription::VALID_CYCLES)],
            'status' => ['nullable', 'string', Rule::in(PlatformSubscription::VALID_STATUSES)],
            'price_amount' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'size:3'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date'],
            'auto_renew' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $subscription = $this->billingService->createSubscription($validated, $admin, $request);

        return ApiResponse::success(['subscription' => $subscription], 'Subscription created successfully.', 201);
    }

    public function update(Request $request, PlatformSubscription $subscription): JsonResponse
    {
        $validated = $request->validate([
            'plan_id' => ['sometimes', 'uuid', 'exists:plans,id'],
            'billing_cycle' => ['sometimes', 'string', Rule::in(PlatformSubscription::VALID_CYCLES)],
            'status' => ['sometimes', 'string', Rule::in(PlatformSubscription::VALID_STATUSES)],
            'price_amount' => ['sometimes', 'numeric', 'min:0'],
            'starts_at' => ['sometimes', 'date'],
            'ends_at' => ['sometimes', 'date'],
            'auto_renew' => ['sometimes', 'boolean'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updated = $this->billingService->updateSubscription($subscription, $validated, $admin, $request);

        return ApiResponse::success(['subscription' => $updated], 'Subscription updated successfully.');
    }

    public function checkoutSessions(Request $request): JsonResponse
    {
        $query = CheckoutSession::query()
            ->with([
                'plan:id,code,name_ar,name_en,currency',
                'provisionedTenant:id,name,slug',
                'platformInvoice:id,invoice_number,total,currency,status',
                'reviewer:id,name,email',
            ])
            ->orderByDesc('created_at');

        if ($status = trim((string) $request->query('status', ''))) {
            $query->where('status', $status);
        }
        if ($gateway = trim((string) $request->query('gateway_code', ''))) {
            $query->where('gateway_code', $gateway);
        }

        $sessions = $query->limit(100)->get()->map(static function (CheckoutSession $s): array {
            $arr = $s->toArray();
            $arr['has_bank_receipt'] = ! empty($s->bank_receipt_path);

            return $arr;
        });

        return ApiResponse::success([
            'sessions' => $sessions,
        ], 'Checkout sessions fetched.');
    }

    public function approveBank(Request $request, CheckoutSession $session): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $result = $this->checkoutService->approveBankTransfer($session, $admin, $request);

        return ApiResponse::success($result, 'Bank transfer approved and onboarding link sent.');
    }

    public function rejectBank(Request $request, CheckoutSession $session): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:1000'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updated = $this->checkoutService->rejectBankTransfer($session, $admin, $validated['reason'], $request);

        return ApiResponse::success(['session' => $updated], 'Bank transfer rejected.');
    }

    public function receipt(CheckoutSession $session): Response|JsonResponse
    {
        if (empty($session->bank_receipt_path) || ! Storage::disk('local_private')->exists($session->bank_receipt_path)) {
            return ApiResponse::error('Bank transfer receipt not found.', 404);
        }

        $bytes = Storage::disk('local_private')->get($session->bank_receipt_path);
        $mime = Storage::disk('local_private')->mimeType($session->bank_receipt_path) ?: 'application/octet-stream';
        $rawName = $session->bank_receipt_original_name ?: basename($session->bank_receipt_path);
        $safeFilename = preg_replace('/[\r\n"\\\\\/<>|:*?\x00-\x1F]/', '_', basename($rawName)) ?: 'receipt';
        $safeFilename = trim($safeFilename, " .\t") ?: 'receipt';
        $disposition = $mime === 'application/pdf' ? 'attachment' : 'inline';

        return response($bytes, 200, [
            'Content-Type' => $mime,
            'Content-Disposition' => sprintf('%s; filename="%s"', $disposition, mb_substr($safeFilename, 0, 180)),
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }
}
