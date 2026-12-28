<?php

namespace App\Http\Controllers\Api\V1\PublicSite;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\CheckoutSession;
use App\Models\PaymentGateway;
use App\Models\Plan;
use App\Models\PlatformSubscription;
use App\Services\Platform\Payments\PaymentGatewayManager;
use App\Services\Platform\SelfServeCheckoutService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class CheckoutController extends Controller
{
    public function __construct(
        private readonly PaymentGatewayManager $gatewayManager,
        private readonly SelfServeCheckoutService $checkoutService,
    ) {}

    public function options(): JsonResponse
    {
        $plans = Plan::query()
            ->where('is_public', true)
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('price_monthly')
            ->get()
            ->map(static fn (Plan $plan): array => [
                'id' => $plan->id,
                'code' => $plan->code,
                'name_ar' => $plan->name_ar,
                'name_en' => $plan->name_en,
                'description_ar' => $plan->description_ar,
                'description_en' => $plan->description_en,
                'price_monthly' => (string) $plan->price_monthly,
                'price_yearly' => (string) $plan->price_yearly,
                'currency' => $plan->currency,
                'trial_days' => $plan->trial_days,
                'quotas' => $plan->quotas ?? [],
                'features' => $plan->features ?? [],
            ])
            ->values()
            ->all();

        return ApiResponse::success([
            'vat_rate' => SelfServeCheckoutService::DEFAULT_VAT_RATE,
            'plans' => $plans,
            'gateways' => $this->gatewayManager->listPublicOptions(),
        ], 'Public checkout options loaded.');
    }

    public function createSession(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'plan_id' => ['required', 'uuid', 'exists:plans,id'],
            'billing_cycle' => ['required', 'string', Rule::in(PlatformSubscription::VALID_CYCLES)],
            'gateway_code' => ['required', 'string', Rule::in(PaymentGateway::VALID_CODES)],
            'idempotency_key' => ['nullable', 'string', 'max:100'],
            'payer_name' => ['nullable', 'string', 'max:255'],
            'payer_email' => ['nullable', 'string', 'email', 'max:255'],
            'payer_phone' => ['nullable', 'string', 'max:40'],
            'locale' => ['nullable', 'string', Rule::in(['ar', 'en'])],
        ]);

        if (empty($validated['idempotency_key']) && $request->hasHeader('Idempotency-Key')) {
            $validated['idempotency_key'] = trim((string) $request->header('Idempotency-Key'));
        }

        $result = $this->checkoutService->createSession($validated);

        return ApiResponse::success(
            $result,
            $result['idempotent_replay'] ? 'Existing checkout session returned.' : 'Checkout session created.',
            $result['idempotent_replay'] ? 200 : 201
        );
    }

    public function showSession(string $token): JsonResponse
    {
        $session = CheckoutSession::query()
            ->with('plan:id,code,name_ar,name_en,price_monthly,price_yearly,currency,features,quotas')
            ->where('session_token', $token)
            ->first();

        if ($session === null) {
            return ApiResponse::error('Checkout session not found.', 404);
        }

        return ApiResponse::success([
            'session' => $session,
        ], 'Checkout session loaded.');
    }

    public function confirmSession(Request $request, string $token): JsonResponse
    {
        $session = CheckoutSession::query()->where('session_token', $token)->first();
        if ($session === null) {
            return ApiResponse::error('Checkout session not found.', 404);
        }

        $validated = $request->validate([
            'payer_name' => ['nullable', 'string', 'max:255'],
            'payer_email' => ['nullable', 'string', 'email', 'max:255'],
            'payer_phone' => ['nullable', 'string', 'max:40'],
            'gateway_payment_id' => ['nullable', 'string', 'max:160'],
            'simulate_result' => ['nullable', 'string', Rule::in(['paid', 'failed'])],
        ]);

        $result = $this->checkoutService->confirmPayment($session, $validated);

        if (! $result['paid']) {
            return ApiResponse::error($result['message'], 422, ['payment' => [$result['message']]]);
        }

        return ApiResponse::success($result, 'Payment confirmed. Proceed to company setup.');
    }

    public function uploadBankReceipt(Request $request, string $token): JsonResponse
    {
        $session = CheckoutSession::query()->where('session_token', $token)->first();
        if ($session === null) {
            return ApiResponse::error('Checkout session not found.', 404);
        }

        $validated = $request->validate([
            'payer_name' => ['required', 'string', 'max:255'],
            'payer_email' => ['required', 'string', 'email', 'max:255'],
            'payer_phone' => ['nullable', 'string', 'max:40'],
            'receipt' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:10240'],
        ]);

        $updated = $this->checkoutService->uploadBankReceipt(
            $session,
            $request->file('receipt'),
            $validated
        );

        return ApiResponse::success(
            ['session' => $updated],
            'Bank transfer receipt uploaded and queued for review.'
        );
    }

    public function webhook(Request $request, string $provider): JsonResponse
    {
        if (! in_array($provider, PaymentGateway::VALID_CODES, true)) {
            return ApiResponse::error('Unknown payment provider.', 404);
        }

        $this->gatewayManager->ensureSeededGateways();

        /** @var PaymentGateway|null $gateway */
        $gateway = PaymentGateway::query()->where('code', $provider)->first();
        if ($gateway === null) {
            return ApiResponse::error('Payment gateway not configured.', 404);
        }

        if (! $gateway->is_enabled) {
            return ApiResponse::error('Payment gateway is disabled.', 403);
        }

        $driver = $this->gatewayManager->driver($provider);
        if (! $driver->verifyWebhookSignature($request, $gateway)) {
            return ApiResponse::error('Invalid webhook signature.', 403);
        }

        $validated = $request->validate([
            'session_token' => ['nullable', 'string', 'max:120'],
            'metadata' => ['nullable', 'array'],
            'metadata.session_token' => ['nullable', 'string', 'max:120'],
            'gateway_payment_id' => ['nullable', 'string', 'max:160'],
            'event_id' => ['nullable', 'string', 'max:160'],
            'simulate_result' => ['nullable', 'string', Rule::in(['paid', 'failed'])],
        ]);

        $sessionToken = trim((string) ($validated['session_token'] ?? data_get($validated, 'metadata.session_token') ?? ''));
        if ($sessionToken === '') {
            return ApiResponse::success(['received' => true], 'Webhook accepted.');
        }

        $session = CheckoutSession::query()->where('session_token', $sessionToken)->first();
        if ($session === null) {
            return ApiResponse::success(['received' => true], 'Webhook processed.');
        }

        if ($session->gateway_code !== $provider) {
            return ApiResponse::error('Webhook provider does not match checkout session gateway.', 403);
        }

        if (in_array($session->status, [CheckoutSession::STATUS_PAID, CheckoutSession::STATUS_COMPLETED], true)) {
            return ApiResponse::success(['received' => true, 'status' => $session->status], 'Webhook processed.');
        }

        $safePayload = array_filter([
            'gateway_payment_id' => $validated['gateway_payment_id'] ?? null,
            'event_id' => $validated['event_id'] ?? null,
            'simulate_result' => $gateway->mode === PaymentGateway::MODE_SANDBOX
                ? ($validated['simulate_result'] ?? null)
                : null,
        ], static fn (mixed $value): bool => $value !== null && $value !== '');

        $result = $this->checkoutService->confirmPayment($session, $safePayload, sendOnboardingEmail: true);

        return ApiResponse::success([
            'received' => true,
            'paid' => $result['paid'],
            'status' => $result['session']->status,
        ], 'Webhook processed successfully.');
    }

    public function checkSlug(Request $request): JsonResponse
    {
        $slug = (string) $request->query('slug', '');
        $check = $this->checkoutService->checkSlugAvailability($slug);

        return ApiResponse::success($check, 'Slug availability checked.');
    }

    public function completeOnboarding(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'onboarding_token' => ['required', 'string', 'max:200'],
            'company_name' => ['required', 'string', 'max:180'],
            'company_name_ar' => ['nullable', 'string', 'max:180'],
            'company_name_en' => ['nullable', 'string', 'max:180'],
            'slug' => ['required', 'string', 'max:63'],
            'industry_template' => ['nullable', 'string', Rule::in([
                'services', 'retail', 'pharmacy', 'fnb',
                'services_startup', 'retail_pos', 'fnb_restaurant',
            ])],
            'coa_template' => ['nullable', 'string', Rule::in([
                'services', 'retail', 'pharmacy', 'fnb',
                'services_startup', 'retail_pos', 'fnb_restaurant',
            ])],
            'locale' => ['nullable', 'string', Rule::in(['ar', 'en'])],
            'currency' => ['nullable', 'string', 'size:3'],
            'timezone' => ['nullable', 'string', 'max:64'],
            'vat_number' => ['nullable', 'string', 'max:40'],
            'cr_number' => ['nullable', 'string', 'max:40'],
            'admin_name' => ['required', 'string', 'max:150'],
            'admin_email' => ['required', 'string', 'email', 'max:255'],
            'admin_password' => ['required', 'string', Password::min(8)],
        ]);

        $result = $this->checkoutService->completeOnboarding($validated, $request);

        return ApiResponse::success($result, 'Company workspace provisioned successfully.', 201);
    }
}
