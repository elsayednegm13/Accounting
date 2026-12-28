<?php

namespace App\Services\Platform\Payments;

use App\Models\PaymentGateway;
use Illuminate\Http\Request;

class StripeDriver extends AbstractCardGatewayDriver
{
    public const SIGNATURE_TOLERANCE_SECONDS = 300;

    protected string $signatureHeader = 'Stripe-Signature';

    public function code(): string
    {
        return PaymentGateway::CODE_STRIPE;
    }

    /**
     * Verify official Stripe webhook signature format (`t=<unix_ts>,v1=<hmac_sha256_hex>`)
     * over `"{$timestamp}.{$rawBody}"` using constant-time comparison and 5-minute replay tolerance.
     */
    public function verifyWebhookSignature(Request $request, PaymentGateway $gateway): bool
    {
        $creds = $gateway->decryptedCredentials();
        $secret = isset($creds['webhook_secret']) && is_string($creds['webhook_secret'])
            ? trim($creds['webhook_secret'])
            : '';

        if ($secret === '') {
            return false;
        }

        $header = trim((string) $request->header($this->signatureHeader, ''));
        if ($header === '') {
            return false;
        }

        $timestamp = null;
        $v1Signatures = [];

        foreach (explode(',', $header) as $segment) {
            $parts = explode('=', trim($segment), 2);
            if (count($parts) !== 2) {
                continue;
            }
            [$key, $val] = [trim($parts[0]), trim($parts[1])];
            if ($key === 't' && ctype_digit($val)) {
                $timestamp = (int) $val;
            } elseif ($key === 'v1' && $val !== '') {
                $v1Signatures[] = $val;
            }
        }

        if ($timestamp === null || $timestamp <= 0 || $v1Signatures === []) {
            return false;
        }

        if (abs(time() - $timestamp) > self::SIGNATURE_TOLERANCE_SECONDS) {
            return false;
        }

        $signedPayload = sprintf('%d.%s', $timestamp, (string) $request->getContent());
        $expected = hash_hmac('sha256', $signedPayload, $secret);

        foreach ($v1Signatures as $candidate) {
            if (hash_equals($expected, $candidate)) {
                return true;
            }
        }

        return false;
    }
}
