<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\PlatformInvoice;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Services\Platform\BillingReminderService;
use App\Services\Platform\PlatformBillingService;
use App\Services\Platform\PlatformCacheService;
use App\Services\Platform\PlatformInvoicePdfService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class PlatformInvoiceController extends Controller
{
    public function __construct(
        private readonly PlatformBillingService $billingService,
        private readonly PlatformInvoicePdfService $pdfService,
        private readonly BillingReminderService $reminderService,
        private readonly PlatformCacheService $platformCache,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = PlatformInvoice::query()
            ->with([
                'tenant:id,name,slug,status,settings',
                'plan:id,code,name_ar,name_en',
                'subscription:id,billing_cycle,status,starts_at,ends_at',
                'planChangeRequest:id,request_number,status,change_type',
            ])
            ->orderByDesc('issue_date')
            ->orderByDesc('created_at');

        if ($status = trim((string) $request->query('status', ''))) {
            $query->where('status', $status);
        }
        if ($bankStatus = trim((string) $request->query('bank_transfer_status', ''))) {
            $query->where('bank_transfer_status', $bankStatus);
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
        $items = collect($paged['items'])->map(function (PlatformInvoice $inv): array {
            $arr = $inv->toArray();
            $arr['has_bank_receipt'] = ! empty($inv->bank_receipt_path);
            $arr['payment_url'] = $this->billingService->buildTenantPaymentUrl($inv);

            return $arr;
        })->values()->all();

        // Exact SQL NUMERIC KPI summary (zero PHP memory scan)
        $kpi = PlatformInvoice::query()
            ->selectRaw(
                "COALESCE(SUM(CASE WHEN status = ? THEN total ELSE 0 END), 0) AS collected_total,
                 COALESCE(SUM(CASE WHEN status IN (?, ?) THEN total ELSE 0 END), 0) AS outstanding_total,
                 COALESCE(SUM(CASE WHEN status = ? THEN total ELSE 0 END), 0) AS overdue_total,
                 COUNT(*) AS total_count,
                 SUM(CASE WHEN bank_transfer_status = ? THEN 1 ELSE 0 END) AS pending_bank_count",
                [
                    PlatformInvoice::STATUS_PAID,
                    PlatformInvoice::STATUS_ISSUED,
                    PlatformInvoice::STATUS_OVERDUE,
                    PlatformInvoice::STATUS_OVERDUE,
                    PlatformInvoice::BANK_PENDING_REVIEW,
                ]
            )
            ->first();

        return ApiResponse::success([
            'invoices' => $items,
            'meta' => $paged['meta'],
            'summary' => [
                'collected_total' => bcadd((string) ($kpi->collected_total ?? '0'), '0', 4),
                'outstanding_total' => bcadd((string) ($kpi->outstanding_total ?? '0'), '0', 4),
                'overdue_total' => bcadd((string) ($kpi->overdue_total ?? '0'), '0', 4),
                'total_count' => (int) ($kpi->total_count ?? 0),
                'pending_bank_count' => (int) ($kpi->pending_bank_count ?? 0),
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
            'invoice_purpose' => ['nullable', 'string', Rule::in(PlatformInvoice::VALID_PURPOSES)],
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

        return ApiResponse::success([
            'invoice' => $this->serializeInvoice($invoice),
        ], 'Platform invoice issued successfully.', 201);
    }

    public function show(PlatformInvoice $invoice): JsonResponse
    {
        $invoice->load(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription', 'planChangeRequest']);

        return ApiResponse::success(['invoice' => $this->serializeInvoice($invoice)], 'Platform invoice fetched.');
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

        return ApiResponse::success(['invoice' => $this->serializeInvoice($updated)], 'Invoice email queued for delivery.');
    }

    public function sendReminder(Request $request, PlatformInvoice $invoice): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updated = $this->reminderService->sendManualReminder($invoice, $admin, $request);

        return ApiResponse::success(['invoice' => $this->serializeInvoice($updated)], 'Payment reminder queued for delivery.');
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

        return ApiResponse::success(['invoice' => $this->serializeInvoice($updated)], 'Invoice marked as paid.');
    }

    public function approveBank(Request $request, PlatformInvoice $invoice): JsonResponse
    {
        $validated = $request->validate([
            'payment_reference' => ['nullable', 'string', 'max:120'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updated = $this->billingService->approveInvoiceBankTransfer(
            $invoice,
            $admin,
            $validated['payment_reference'] ?? null,
            $request
        );

        return ApiResponse::success(['invoice' => $this->serializeInvoice($updated)], 'Bank transfer approved and invoice activated.');
    }

    public function rejectBank(Request $request, PlatformInvoice $invoice): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:1000'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updated = $this->billingService->rejectInvoiceBankTransfer(
            $invoice,
            $admin,
            $validated['reason'],
            $request
        );

        return ApiResponse::success(['invoice' => $this->serializeInvoice($updated)], 'Bank transfer receipt rejected.');
    }

    public function receipt(PlatformInvoice $invoice): Response|JsonResponse
    {
        if (empty($invoice->bank_receipt_path) || ! Storage::disk('local_private')->exists($invoice->bank_receipt_path)) {
            return ApiResponse::error('Bank transfer receipt not found.', 404);
        }

        $bytes = Storage::disk('local_private')->get($invoice->bank_receipt_path);
        $ext = strtolower(pathinfo($invoice->bank_receipt_path, PATHINFO_EXTENSION));
        $mime = match ($ext) {
            'pdf' => 'application/pdf',
            'png' => 'image/png',
            'webp' => 'image/webp',
            default => 'image/jpeg',
        };

        $rawName = $invoice->bank_receipt_original_name ?: basename($invoice->bank_receipt_path);
        $safeFilename = preg_replace('/[\r\n"\\\\\/<>|:*?\x00-\x1F]/', '_', basename($rawName)) ?: 'receipt';
        $safeFilename = trim($safeFilename, " .\t") ?: 'receipt';
        $disposition = $mime === 'application/pdf' ? 'attachment' : 'inline';

        return response($bytes, 200, [
            'Content-Type' => $mime,
            'Content-Disposition' => sprintf('%s; filename="%s"', $disposition, mb_substr($safeFilename, 0, 180)),
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function void(Request $request, PlatformInvoice $invoice): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updated = $this->billingService->voidInvoice($invoice, $admin, $request);

        return ApiResponse::success(['invoice' => $this->serializeInvoice($updated)], 'Invoice voided.');
    }

    public function automationSettings(): JsonResponse
    {
        return ApiResponse::success([
            'config' => $this->platformCache->getBillingAutomationConfig(),
        ], 'Billing automation settings fetched.');
    }

    public function updateAutomationSettings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'allow_self_serve_upgrades' => ['sometimes', 'boolean'],
            'auto_renewal_days_before' => ['sometimes', 'integer', 'min:1', 'max:60'],
            'reminder_schedule_days' => ['sometimes', 'array', 'min:1', 'max:10'],
            'reminder_schedule_days.*' => ['integer', 'min:0', 'max:90'],
            'max_reminders_per_invoice' => ['sometimes', 'integer', 'min:1', 'max:20'],
            'auto_suspend_overdue_days' => ['sometimes', 'integer', 'min:0', 'max:180'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $config = $this->platformCache->updateBillingAutomationConfig($validated, $admin->id);

        $this->auditLogger->record(
            event: 'platform.billing_automation.updated',
            actor: $admin,
            auditable: null,
            newValues: $config,
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success(['config' => $config], 'Billing automation settings updated.');
    }

    public function runReminders(Request $request): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $summary = $this->reminderService->runAutomationCycle($admin, $request);

        return ApiResponse::success($summary, 'Billing reminder & renewal cycle completed.');
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeInvoice(PlatformInvoice $invoice): array
    {
        $arr = $invoice->toArray();
        $arr['has_bank_receipt'] = ! empty($invoice->bank_receipt_path);
        $arr['payment_url'] = $this->billingService->buildTenantPaymentUrl($invoice);

        return $arr;
    }
}
