<?php

namespace App\Services\Platform\Payments;

use App\Models\CheckoutSession;
use App\Models\PaymentGateway;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

abstract class AbstractCardGatewayDriver implements PaymentGatewayDriverInterface
{
    protected string $signatureHeader = 'X-Webhook-Signature';

    public function initiatePayment(CheckoutSession $session, PaymentGateway $gateway, array $input = []): array
    {
        $reference = sprintf('%s_%s', $this->code(), Str::lower(Str::random(16)));
        $publicConfig = is_array($gateway->public_config) ? $gateway->public_config : [];

        return [
            'action' => 'confirm_or_redirect',
            'gateway_code' => $this->code(),
            'mode' => $gateway->mode,
            'gateway_payment_id' => $reference,
            'publishable_key' => $publicConfig['publishable_key'] ?? null,
            'amount' => (string) $session->total,
            'currency' => $session->currency,
            'supports_inline_confirmation' => $gateway->mode === PaymentGateway::MODE_SANDBOX,
        ];
    }

    public function verifyCallback(CheckoutSession $session, PaymentGateway $gateway, array $payload = []): array
    {
        // Live mode MUST never auto-approve payments without real upstream provider API verification.
        if ($gateway->mode === PaymentGateway::MODE_LIVE) {
            return [
                'paid' => false,
                'gateway_payment_id' => isset($payload['gateway_payment_id']) && trim((string) $payload['gateway_payment_id']) !== ''
                    ? trim((string) $payload['gateway_payment_id'])
                    : $session->gateway_payment_id,
                'message' => 'Live payment confirmation requires upstream provider API verification and cannot be auto-approved.',
                'raw' => $payload,
            ];
        }

        $simulate = strtolower((string) ($payload['simulate_result'] ?? 'paid'));
        if ($simulate === 'failed') {
            return [
                'paid' => false,
                'gateway_payment_id' => isset($payload['gateway_payment_id']) ? (string) $payload['gateway_payment_id'] : null,
                'message' => 'Payment authorization declined by provider.',
                'raw' => $payload,
            ];
        }

        $paymentId = isset($payload['gateway_payment_id']) && trim((string) $payload['gateway_payment_id']) !== ''
            ? trim((string) $payload['gateway_payment_id'])
            : ($session->gateway_payment_id ?: sprintf('%s_pay_%s', $this->code(), Str::lower(Str::random(14))));

        return [
            'paid' => true,
            'gateway_payment_id' => $paymentId,
            'message' => 'Payment verified.',
            'raw' => $payload,
        ];
    }

    public function verifyWebhookSignature(Request $request, PaymentGateway $gateway): bool
    {
        $creds = $gateway->decryptedCredentials();
        $secret = isset($creds['webhook_secret']) && is_string($creds['webhook_secret'])
            ? trim($creds['webhook_secret'])
            : '';

        if ($secret === '') {
            return false;
        }

        $signature = (string) (
            $request->header($this->signatureHeader)
            ?: $request->header('X-Webhook-Signature')
            ?: ''
        );

        if ($signature === '') {
            return false;
        }

        $computed = hash_hmac('sha256', (string) $request->getContent(), $secret);

        return hash_equals($computed, trim($signature));
    }
}
