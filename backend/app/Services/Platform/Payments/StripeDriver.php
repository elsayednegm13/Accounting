<?php

namespace App\Services\Platform\Payments;

use App\Models\PaymentGateway;

class StripeDriver extends AbstractCardGatewayDriver
{
    protected string $signatureHeader = 'Stripe-Signature';

    public function code(): string
    {
        return PaymentGateway::CODE_STRIPE;
    }
}
