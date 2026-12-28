<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Plan;
use App\Models\PlanChangeRequest;
use App\Models\PlatformInvoice;
use App\Models\PlatformSubscription;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Platform\Payments\PaymentGatewayManager;
use App\Services\Platform\PlanChangeRequestService;
use App\Services\Platform\PlatformBillingService;
use App\Services\Platform\PlatformCacheService;
use App\Services\Platform\PlatformInvoicePdfService;
use App\Services\TenantHub\TenantQuotaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class BillingInvoiceController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly PlatformInvoicePdfService $pdfService,
        private readonly PlatformBillingService $billingService,
        private readonly PlanChangeRequestService $planChangeService,
        private readonly PlatformCacheService $platformCache,
        private readonly TenantQuotaService $quotaService,
        private readonly PaymentGatewayManager $gatewayManager,
    ) {}

    public function index(): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $invoices = PlatformInvoice::query()
            ->with(['plan:id,code,name_ar,name_en', 'planChangeRequest:id,request_number,status,change_type'])
            ->where('tenant_id', $tenant->id)
            ->orderByDesc('issue_date')
            ->orderByDesc('created_at')
            ->get()
            ->map(function (PlatformInvoice $inv) use ($tenant): array {
                $inv->setRelation('tenant', $tenant);
                $arr = $inv->toArray();
                unset($arr['bank_receipt_path'], $arr['tenant']);
                $arr['has_bank_receipt'] = ! empty($inv->bank_receipt_path);
                $arr['payment_url'] = $this->billingService->buildTenantPaymentUrl($inv);

                return $arr;
            })
            ->values();

        $subscription = PlatformSubscription::query()
            ->with('plan:id,code,name_ar,name_en,price_monthly,price_yearly,currency,preset_type')
            ->where('tenant_id', $tenant->id)
            ->orderByDesc('starts_at')
            ->first();

        return ApiResponse::success([
            'invoices' => $invoices,
            'subscription' => $subscription,
        ], 'Tenant subscription invoices fetched.');
    }

    /**
     * Full subscription overview: remaining days, quotas, available plans with hybrid routing preview,
     * plan change request history, and open payable invoices.
     */
    public function overview(): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $tenant->loadMissing('plan');

        $subscription = PlatformSubscription::query()
            ->with('plan:id,code,name_ar,name_en,price_monthly,price_yearly,currency,preset_type,quotas,features')
            ->where('tenant_id', $tenant->id)
            ->orderByDesc('starts_at')
            ->first();

        $expiryAt = $subscription?->ends_at ?? $tenant->subscription_ends_at ?? $tenant->trial_ends_at;
        $daysRemaining = $expiryAt !== null
            ? (int) now()->startOfDay()->diffInDays($expiryAt->copy()->startOfDay(), false)
            : null;

        $quotas = $this->quotaService->summary($tenant);
        $automationConfig = $this->platformCache->getBillingAutomationConfig();

        $plans = Plan::query()
            ->where('is_active', true)
            ->where(static function ($q) use ($tenant): void {
                $q->where('is_public', true);
                if ($tenant->plan_id) {
                    $q->orWhere('id', $tenant->plan_id);
                }
            })
            ->orderBy('sort_order')
            ->orderBy('price_monthly')
            ->get();

        $availablePlans = $plans->map(function (Plan $plan) use ($tenant, $quotas, $automationConfig, $subscription): array {
            $evalMonthly = $this->planChangeService->evaluatePlanChange(
                $tenant,
                $plan,
                PlanChangeRequest::CYCLE_MONTHLY,
                false,
                $quotas,
                $tenant->plan,
                $automationConfig,
                $subscription,
                true
            );
            $evalYearly = $this->planChangeService->evaluatePlanChange(
                $tenant,
                $plan,
                PlanChangeRequest::CYCLE_YEARLY,
                false,
                $quotas,
                $tenant->plan,
                $automationConfig,
                $subscription,
                true
            );

            return [
                'id' => $plan->id,
                'code' => $plan->code,
                'preset_type' => $plan->preset_type,
                'name_ar' => $plan->name_ar,
                'name_en' => $plan->name_en,
                'description_ar' => $plan->description_ar,
                'description_en' => $plan->description_en,
                'price_monthly' => (string) $plan->price_monthly,
                'price_yearly' => (string) $plan->price_yearly,
                'currency' => $plan->currency,
                'quotas' => $plan->quotas ?? [],
                'features' => $plan->features ?? [],
                'is_current' => $tenant->plan_id === $plan->id,
                'evaluation_monthly' => $evalMonthly,
                'evaluation_yearly' => $evalYearly,
            ];
        })->values()->all();

        $requests = PlanChangeRequest::query()
            ->with([
                'currentPlan:id,code,name_ar,name_en',
                'requestedPlan:id,code,name_ar,name_en,price_monthly,price_yearly,currency',
                'platformInvoice:id,invoice_number,status,total,currency,paid_at,bank_transfer_status',
            ])
            ->where('tenant_id', $tenant->id)
            ->orderByDesc('created_at')
            ->limit(25)
            ->get()
            ->map(function (PlanChangeRequest $req) use ($tenant): array {
                if ($req->platformInvoice !== null) {
                    $req->platformInvoice->setRelation('tenant', $tenant);
                }
                $arr = $req->toArray();
                unset($arr['admin_notes']);
                if (isset($arr['platform_invoice']['tenant'])) {
                    unset($arr['platform_invoice']['tenant']);
                }
                $arr['payment_url'] = $req->platformInvoice
                    ? $this->billingService->buildTenantPaymentUrl($req->platformInvoice)
                    : null;

                return $arr;
            })
            ->values()
            ->all();

        $openInvoices = PlatformInvoice::query()
            ->with('plan:id,code,name_ar,name_en')
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', [PlatformInvoice::STATUS_ISSUED, PlatformInvoice::STATUS_OVERDUE])
            ->orderBy('due_date')
            ->get()
            ->map(function (PlatformInvoice $inv) use ($tenant): array {
                $inv->setRelation('tenant', $tenant);
                $arr = $inv->toArray();
                unset($arr['bank_receipt_path'], $arr['tenant']);
                $arr['has_bank_receipt'] = ! empty($inv->bank_receipt_path);
                $arr['payment_url'] = $this->billingService->buildTenantPaymentUrl($inv);

                return $arr;
            })
            ->values()
            ->all();

        return ApiResponse::success([
            'tenant_status' => $tenant->status,
            'current_plan' => $tenant->plan,
            'subscription' => $subscription,
            'expiry_date' => $expiryAt?->toIso8601String(),
            'days_remaining' => $daysRemaining,
            'quotas' => $quotas,
            'allow_self_serve_upgrades' => (bool) $automationConfig['allow_self_serve_upgrades'],
            'available_plans' => $availablePlans,
            'plan_change_requests' => $requests,
            'open_invoices' => $openInvoices,
        ], 'Tenant billing overview fetched.');
    }

    public function storePlanChangeRequest(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'requested_plan_id' => ['required', 'uuid', 'exists:plans,id'],
            'billing_cycle' => ['required', 'string', Rule::in(PlanChangeRequest::VALID_CYCLES)],
            'tenant_notes' => ['nullable', 'string', 'max:2000'],
            'request_custom_quote' => ['nullable', 'boolean'],
        ]);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $result = $this->planChangeService->submitFromTenant($tenant, $actor, $validated, $request);
        if ($result['request'] instanceof PlanChangeRequest) {
            $reqArr = $result['request']->toArray();
            unset($reqArr['admin_notes']);
            $result['request'] = $reqArr;
        }

        return ApiResponse::success($result, 'Plan change request submitted.', 201);
    }

    public function cancelPlanChangeRequest(Request $request, PlanChangeRequest $planChangeRequest): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        if ($planChangeRequest->tenant_id !== $tenant->id) {
            return ApiResponse::error('You are not authorized to cancel this plan change request.', 403);
        }

        /** @var User $actor */
        $actor = $request->user('tenant');

        $updated = $this->planChangeService->cancelByTenant($planChangeRequest, $tenant, $actor, $request);
        $reqArr = $updated->toArray();
        unset($reqArr['admin_notes']);

        return ApiResponse::success(['request' => $reqArr], 'Plan change request cancelled.');
    }

    public function show(PlatformInvoice $invoice): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        if ($invoice->tenant_id !== $tenant->id) {
            return ApiResponse::error('You are not authorized to access this subscription invoice.', 403);
        }

        $invoice->load([
            'tenant:id,name,slug,status,currency',
            'plan:id,code,name_ar,name_en,price_monthly,price_yearly,currency',
            'subscription:id,billing_cycle,status,starts_at,ends_at',
            'planChangeRequest:id,request_number,status,change_type,requested_plan_id,billing_cycle',
        ]);

        $invoiceData = $invoice->toArray();
        $invoiceData['has_bank_receipt'] = ! empty($invoice->bank_receipt_path);
        unset($invoiceData['bank_receipt_path']);

        return ApiResponse::success([
            'invoice' => $invoiceData,
            'payment_url' => $this->billingService->buildTenantPaymentUrl($invoice),
            'payment_gateways' => $this->gatewayManager->listPublicOptions(),
        ], 'Subscription invoice fetched.');
    }

    public function pay(Request $request, PlatformInvoice $invoice): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        if ($invoice->tenant_id !== $tenant->id) {
            return ApiResponse::error('You are not authorized to pay this subscription invoice.', 403);
        }

        $validated = $request->validate([
            'gateway_code' => ['required', 'string', 'max:40'],
            'simulate_result' => ['nullable', 'string', Rule::in(['paid', 'failed'])],
            'idempotency_key' => ['nullable', 'string', 'max:120'],
        ]);

        /** @var User $actor */
        $actor = $request->user('tenant');

        $idempotencyKey = $request->header('Idempotency-Key')
            ?: ($validated['idempotency_key'] ?? null);

        $result = $this->billingService->payInvoiceByTenant(
            invoice: $invoice,
            tenant: $tenant,
            gatewayCode: (string) $validated['gateway_code'],
            payload: $validated,
            idempotencyKey: is_string($idempotencyKey) ? $idempotencyKey : null,
            actor: $actor,
            request: $request,
        );

        if (! $result['paid']) {
            return ApiResponse::error($result['message'], 422, ['payment' => [$result['message']]]);
        }

        return ApiResponse::success($result, 'Invoice paid and subscription activated successfully.');
    }

    public function uploadBankReceipt(Request $request, PlatformInvoice $invoice): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        if ($invoice->tenant_id !== $tenant->id) {
            return ApiResponse::error('You are not authorized to upload a receipt for this invoice.', 403);
        }

        $request->validate([
            'receipt' => ['required', 'file', 'mimes:png,jpg,jpeg,webp,pdf', 'max:5120'],
        ]);

        /** @var User $actor */
        $actor = $request->user('tenant');

        $updated = $this->billingService->uploadInvoiceBankReceipt(
            invoice: $invoice,
            tenant: $tenant,
            file: $request->file('receipt'),
            actor: $actor,
            request: $request,
        );

        $data = $updated->toArray();
        $data['has_bank_receipt'] = ! empty($updated->bank_receipt_path);
        unset($data['bank_receipt_path']);

        return ApiResponse::success(['invoice' => $data], 'Bank transfer receipt uploaded for review.');
    }

    public function pdf(PlatformInvoice $invoice): Response|JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        if ($invoice->tenant_id !== $tenant->id) {
            return ApiResponse::error('You are not authorized to access this subscription invoice.', 403);
        }

        $pdfBytes = $this->pdfService->generatePdf($invoice);

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => sprintf('inline; filename="%s.pdf"', $invoice->invoice_number),
            'Cache-Control' => 'private, no-store',
        ]);
    }
}
