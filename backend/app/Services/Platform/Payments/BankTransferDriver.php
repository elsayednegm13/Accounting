<?php

namespace App\Services\Platform\Payments;

use App\Models\CheckoutSession;
use App\Models\PaymentGateway;
use Illuminate\Http\Request;

class BankTransferDriver implements PaymentGatewayDriverInterface
{
    public function code(): string
    {
        return PaymentGateway::CODE_BANK_TRANSFER;
    }

    public function initiatePayment(CheckoutSession $session, PaymentGateway $gateway, array $input = []): array
    {
        $config = is_array($gateway->public_config) ? $gateway->public_config : [];

        return [
            'action' => 'upload_bank_receipt',
            'gateway_code' => $this->code(),
            'mode' => $gateway->mode,
            'bank_details' => [
                'bank_name_ar' => $config['bank_name_ar'] ?? 'مصرف الراجحي',
                'bank_name_en' => $config['bank_name_en'] ?? 'Al Rajhi Bank',
                'account_name_ar' => $config['account_name_ar'] ?? 'منصة المحاسبة السحابية',
                'account_name_en' => $config['account_name_en'] ?? 'Accounting Cloud Platform',
                'iban' => $config['iban'] ?? 'SA0380000000608010167519',
                'account_number' => $config['account_number'] ?? '608010167519',
                'swift' => $config['swift'] ?? 'RJHISARI',
            ],
            'amount' => (string) $session->total,
            'currency' => $session->currency,
            'requires_manual_review' => true,
        ];
    }

    public function verifyCallback(CheckoutSession $session, PaymentGateway $gateway, array $payload = []): array
    {
        return [
            'paid' => false,
            'gateway_payment_id' => null,
            'message' => 'Bank transfers require uploading a transfer receipt and Super Admin approval.',
            'raw' => $payload,
        ];
    }

    public function verifyWebhookSignature(Request $request, PaymentGateway $gateway): bool
    {
        return false;
    }
}
