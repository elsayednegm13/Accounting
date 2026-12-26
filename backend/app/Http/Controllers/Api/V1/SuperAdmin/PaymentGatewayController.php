<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\PaymentGateway;
use App\Models\SuperAdmin;
use App\Services\Platform\Payments\PaymentGatewayManager;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PaymentGatewayController extends Controller
{
    public function __construct(
        private readonly PaymentGatewayManager $gatewayManager,
    ) {}

    public function index(): JsonResponse
    {
        return ApiResponse::success([
            'gateways' => $this->gatewayManager->listForAdmin(),
        ], 'Payment gateways fetched.');
    }

    public function update(Request $request, string $code): JsonResponse
    {
        if (! in_array($code, PaymentGateway::VALID_CODES, true)) {
            return ApiResponse::error('Unknown payment gateway code.', 404);
        }

        $validated = $request->validate([
            'name_ar' => ['sometimes', 'string', 'max:150'],
            'name_en' => ['sometimes', 'string', 'max:150'],
            'description_ar' => ['nullable', 'string', 'max:1000'],
            'description_en' => ['nullable', 'string', 'max:1000'],
            'is_enabled' => ['sometimes', 'boolean'],
            'is_default' => ['sometimes', 'boolean'],
            'mode' => ['sometimes', 'string', Rule::in(PaymentGateway::VALID_MODES)],
            'supported_currencies' => ['sometimes', 'array'],
            'supported_currencies.*' => ['string', 'size:3'],
            'public_config' => ['sometimes', 'array'],
            'credentials' => ['sometimes', 'array'],
            'secret_key' => ['nullable', 'string', 'max:500'],
            'webhook_secret' => ['nullable', 'string', 'max:500'],
            'server_key' => ['nullable', 'string', 'max:500'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updated = $this->gatewayManager->updateGateway($code, $validated, $admin, $request);

        return ApiResponse::success(['gateway' => $updated], 'Payment gateway updated successfully.');
    }
}
