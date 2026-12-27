<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\PlatformInvoice;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Services\Platform\PlatformBillingService;
use App\Services\Platform\PlatformInvoicePdfService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class PlatformInvoiceController extends Controller
{
    public function __construct(
        private readonly PlatformBillingService $billingService,
        private readonly PlatformInvoicePdfService $pdfService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = PlatformInvoice::query()
            ->with([
                'tenant:id,name,slug,status,settings',
                'plan:id,code,name_ar,name_en',
                'subscription:id,billing_cycle,status,starts_at,ends_at',
            ])
            ->orderByDesc('issue_date')
            ->orderByDesc('created_at');

        if ($status = trim((string) $request->query('status', ''))) {
            $query->where('status', $status);
        }
        if ($tenantId = trim((string) $request->query('tenant_id', ''))) {
            $query->where('tenant_id', $tenantId);
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(static function ($q) use ($search): void {
                $q->where('invoice_number', 'ILIKE', "%{$search}%")
                    ->orWhere('recipient_email', 'ILIKE', "%{$search}%")
                    ->orWhereHas('tenant', static fn ($tq) => $tq->where('name', 'ILIKE', "%{$search}%"));
            });
        }

        $paged = ApiPaginator::paginate($query, $request);

        // Exact bcmath KPI summary across all non-void invoices
        $all = PlatformInvoice::query()->select(['status', 'total'])->get();
        $collected = '0.0000';
        $outstanding = '0.0000';
        $overdue = '0.0000';

        foreach ($all as $row) {
            if ($row->status === PlatformInvoice::STATUS_PAID) {
                $collected = bcadd($collected, (string) $row->total, 4);
            } elseif ($row->status === PlatformInvoice::STATUS_ISSUED) {
                $outstanding = bcadd($outstanding, (string) $row->total, 4);
            } elseif ($row->status === PlatformInvoice::STATUS_OVERDUE) {
                $overdue = bcadd($overdue, (string) $row->total, 4);
                $outstanding = bcadd($outstanding, (string) $row->total, 4);
            }
        }

        return ApiResponse::success([
            'invoices' => $paged['items'],
            'meta' => $paged['meta'],
            'summary' => [
                'collected_total' => $collected,
                'outstanding_total' => $outstanding,
                'overdue_total' => $overdue,
                'total_count' => $all->count(),
                'currency' => 'SAR',
            ],
        ], 'Platform invoices fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'tenant_id' => ['required', 'uuid', 'exists:tenants,id'],
            'subscription_id' => ['nullable', 'uuid', 'exists:platform_subscriptions,id'],
            'plan_id' => ['nullable', 'uuid', 'exists:plans,id'],
            'billing_cycle' => ['nullable', 'string', Rule::in(PlatformSubscription::VALID_CYCLES)],
            'issue_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'currency' => ['nullable', 'string', 'size:3'],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'recipient_email' => ['nullable', 'string', 'email', 'max:255'],
            'notes_ar' => ['nullable', 'string', 'max:2000'],
            'notes_en' => ['nullable', 'string', 'max:2000'],
            'send_email' => ['nullable', 'boolean'],
            'line_items' => ['nullable', 'array'],
            'line_items.*.description_ar' => ['required_with:line_items', 'string', 'max:255'],
            'line_items.*.description_en' => ['nullable', 'string', 'max:255'],
            'line_items.*.quantity' => ['required_with:line_items', 'numeric', 'gt:0'],
            'line_items.*.unit_price' => ['required_with:line_items', 'numeric', 'min:0'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $invoice = $this->billingService->createInvoice($validated, $admin, $request);

        return ApiResponse::success(['invoice' => $invoice], 'Platform invoice issued successfully.', 201);
    }

    public function show(PlatformInvoice $invoice): JsonResponse
    {
        $invoice->load(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription']);

        return ApiResponse::success(['invoice' => $invoice], 'Platform invoice fetched.');
    }

    public function pdf(PlatformInvoice $invoice): Response
    {
        $pdfBytes = $this->pdfService->generatePdf($invoice);

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => sprintf('inline; filename="%s.pdf"', $invoice->invoice_number),
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function sendEmail(Request $request, PlatformInvoice $invoice): JsonResponse
    {
        $validated = $request->validate([
            'recipient_email' => ['nullable', 'string', 'email', 'max:255'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updated = $this->billingService->sendInvoiceEmail(
            $invoice,
            $admin,
            $request,
            $validated['recipient_email'] ?? null
        );

        return ApiResponse::success(['invoice' => $updated], 'Invoice email queued for delivery.');
    }

    public function markPaid(Request $request, PlatformInvoice $invoice): JsonResponse
    {
        $validated = $request->validate([
            'payment_gateway_code' => ['nullable', 'string', 'max:40'],
            'payment_reference' => ['nullable', 'string', 'max:120'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updated = $this->billingService->markInvoicePaid(
            $invoice,
            (string) ($validated['payment_gateway_code'] ?? 'bank_transfer'),
            $validated['payment_reference'] ?? null,
            $admin,
            $request
        );

        return ApiResponse::success(['invoice' => $updated], 'Invoice marked as paid.');
    }

    public function void(Request $request, PlatformInvoice $invoice): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updated = $this->billingService->voidInvoice($invoice, $admin, $request);

        return ApiResponse::success(['invoice' => $updated], 'Invoice voided.');
    }
}
