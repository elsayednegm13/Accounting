<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\PlatformInvoice;
use App\Models\PlatformSubscription;
use App\Models\Tenant;
use App\Services\Platform\PlatformInvoicePdfService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

class BillingInvoiceController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly PlatformInvoicePdfService $pdfService,
    ) {}

    public function index(): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $invoices = PlatformInvoice::query()
            ->with('plan:id,code,name_ar,name_en')
            ->where('tenant_id', $tenant->id)
            ->orderByDesc('issue_date')
            ->orderByDesc('created_at')
            ->get();

        $subscription = PlatformSubscription::query()
            ->with('plan:id,code,name_ar,name_en,price_monthly,price_yearly,currency')
            ->where('tenant_id', $tenant->id)
            ->orderByDesc('starts_at')
            ->first();

        return ApiResponse::success([
            'invoices' => $invoices,
            'subscription' => $subscription,
        ], 'Tenant subscription invoices fetched.');
    }

    public function pdf(PlatformInvoice $invoice): Response|JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        if ($invoice->tenant_id !== $tenant->id) {
            return ApiResponse::error('You are not authorized to access this subscription invoice.', 403);
        }

        $pdfBytes = $this->pdfService->generatePdf($invoice);

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => sprintf('inline; filename="%s.pdf"', $invoice->invoice_number),
            'Cache-Control' => 'private, no-store',
        ]);
    }
}
