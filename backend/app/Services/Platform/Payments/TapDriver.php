<?php

namespace App\Services\Platform\Payments;

use App\Models\PaymentGateway;

class TapDriver extends AbstractCardGatewayDriver
{
    protected string $signatureHeader = 'Hashstring';

    public function code(): string
    {
        return PaymentGateway::CODE_TAP;
    }
}
