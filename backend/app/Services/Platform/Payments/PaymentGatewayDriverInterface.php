<?php

namespace App\Services\Platform\Payments;

use App\Models\CheckoutSession;
use App\Models\PaymentGateway;
use Illuminate\Http\Request;

interface PaymentGatewayDriverInterface
{
    public function code(): string;

    /**
     * Prepare payment initiation details for the client/checkout page.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public function initiatePayment(CheckoutSession $session, PaymentGateway $gateway, array $input = []): array;

    /**
     * Verify a callback or direct payment confirmation payload.
     *
     * @param  array<string, mixed>  $payload
     * @return array{paid: bool, gateway_payment_id: ?string, message: ?string, raw: array<string, mixed>}
     */
    public function verifyCallback(CheckoutSession $session, PaymentGateway $gateway, array $payload = []): array;

    /**
     * Verify an incoming HMAC-SHA256 webhook signature from the payment provider.
     */
    public function verifyWebhookSignature(Request $request, PaymentGateway $gateway): bool;
}
