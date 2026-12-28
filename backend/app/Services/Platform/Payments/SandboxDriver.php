<?php

namespace App\Services\Platform\Payments;

use App\Models\CheckoutSession;
use App\Models\PaymentGateway;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class SandboxDriver implements PaymentGatewayDriverInterface
{
    public function code(): string
    {
        return PaymentGateway::CODE_SANDBOX;
    }

    public function initiatePayment(CheckoutSession $session, PaymentGateway $gateway, array $input = []): array
    {
        $reference = 'sbx_pay_'.Str::lower(Str::random(16));

        return [
            'action' => 'instant_sandbox',
            'gateway_code' => $this->code(),
            'mode' => PaymentGateway::MODE_SANDBOX,
            'gateway_payment_id' => $reference,
            'amount' => (string) $session->total,
            'currency' => $session->currency,
            'supports_inline_confirmation' => true,
        ];
    }

    public function verifyCallback(CheckoutSession $session, PaymentGateway $gateway, array $payload = []): array
    {
        $simulate = strtolower((string) ($payload['simulate_result'] ?? 'paid'));
        if ($simulate === 'failed') {
            return [
                'paid' => false,
                'gateway_payment_id' => $session->gateway_payment_id,
                'message' => 'Simulated sandbox payment failure.',
                'raw' => $payload,
            ];
        }

        return [
            'paid' => true,
            'gateway_payment_id' => $session->gateway_payment_id ?: 'sbx_pay_'.Str::lower(Str::random(14)),
            'message' => 'Sandbox payment approved immediately.',
            'raw' => $payload,
        ];
    }

    public function verifyWebhookSignature(Request $request, PaymentGateway $gateway): bool
    {
        // Never allow sandbox webhooks in production environments.
        if (app()->isProduction()) {
            return false;
        }

        $creds = $gateway->decryptedCredentials();
        $secret = isset($creds['webhook_secret']) ? trim((string) $creds['webhook_secret']) : '';

        // Fail closed whenever webhook_secret is missing/empty.
        if ($secret === '') {
            return false;
        }

        $signature = (string) $request->header('X-Webhook-Signature', '');
        if ($signature === '') {
            return false;
        }

        return hash_equals(hash_hmac('sha256', (string) $request->getContent(), $secret), trim($signature));
    }
}
