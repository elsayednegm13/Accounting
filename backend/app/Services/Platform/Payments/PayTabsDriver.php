<?php

namespace App\Services\Platform\Payments;

use App\Models\PaymentGateway;

class PayTabsDriver extends AbstractCardGatewayDriver
{
    protected string $signatureHeader = 'Signature';

    public function code(): string
    {
        return PaymentGateway::CODE_PAYTABS;
    }
}
