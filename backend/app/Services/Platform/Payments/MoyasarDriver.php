<?php

namespace App\Services\Platform\Payments;

use App\Models\PaymentGateway;

class MoyasarDriver extends AbstractCardGatewayDriver
{
    protected string $signatureHeader = 'X-Moyasar-Signature';

    public function code(): string
    {
        return PaymentGateway::CODE_MOYASAR;
    }
}
