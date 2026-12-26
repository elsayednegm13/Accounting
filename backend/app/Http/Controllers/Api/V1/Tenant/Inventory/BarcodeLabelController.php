<?php

namespace App\Http\Controllers\Api\V1\Tenant\Inventory;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Services\Inventory\BarcodeLabelService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class BarcodeLabelController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly BarcodeLabelService $barcodeService,
    ) {}

    public function preview(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $validated = $this->validateRequest($request);

        $html = $this->barcodeService->renderLabelsHtml($tenant, $validated['items'], $validated);

        return ApiResponse::success(['html' => $html], 'Barcode labels preview generated.');
    }

    public function pdf(Request $request): Response
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $validated = $this->validateRequest($request);

        $pdfBytes = $this->barcodeService->generateLabelsPdf($tenant, $validated['items'], $validated);

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="barcode-labels.pdf"',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateRequest(Request $request): array
    {
        return $request->validate([
            'label_size' => ['nullable', 'string', Rule::in(['50x25mm', '40x30mm', 'a4'])],
            'show_company_name' => ['nullable', 'boolean'],
            'show_item_name' => ['nullable', 'boolean'],
            'show_price' => ['nullable', 'boolean'],
            'show_expiry' => ['nullable', 'boolean'],
            'items' => ['required', 'array', 'min:1', 'max:50'],
            'items.*.item_id' => ['required', 'uuid'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:200'],
            'items.*.expiry_date' => ['nullable', 'date'],
        ]);
    }
}
