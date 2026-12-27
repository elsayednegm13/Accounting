<?php

namespace App\Http\Controllers\Api\V1\Tenant\Operations;

use App\Core\Http\ApiResponse;
use App\Core\Rbac\TenantPermissions;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\ChatterEntry;
use App\Models\Invoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Operations\InvoiceService;
use App\Services\Operations\ZatcaQrService;
use App\Services\Tenancy\BranchScopeService;
use App\Services\TenantHub\TenantRbacService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InvoiceController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly InvoiceService $invoiceService,
        private readonly ZatcaQrService $zatcaQr,
        private readonly TenantRbacService $rbac,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = Invoice::query()
            ->with([
                'branch:id,code,name_ar,name_en',
                'contact:id,code,name_ar,name_en,vat_number',
                'costCenter:id,code,name_ar,name_en',
                'journalEntry:id,entry_number,status',
                'originalInvoice:id,invoice_number',
            ])
            ->orderByDesc('issue_date')
            ->orderByDesc('created_at');

        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));

        if ($request->filled('document_type')) {
            $query->where('document_type', (string) $request->query('document_type'));
        }

        if ($request->filled('invoice_type')) {
            $query->where('invoice_type', (string) $request->query('invoice_type'));
        }

        if ($request->filled('status')) {
            $query->where('status', (string) $request->query('status'));
        }

        if ($request->filled('contact_id')) {
            $query->where('contact_id', (string) $request->query('contact_id'));
        }

        if ($request->filled('search')) {
            $s = trim((string) $request->query('search'));
            $query->where(static function ($q) use ($s): void {
                $q->where('invoice_number', 'ilike', "%{$s}%")
                    ->orWhereHas('contact', static fn ($cq) => $cq->where('name_ar', 'ilike', "%{$s}%")->orWhere('name_en', 'ilike', "%{$s}%"));
            });
        }

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'invoices' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Invoices loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'cost_center_id' => ['nullable', 'uuid'],
            'contact_id' => ['required', 'uuid'],
            'invoice_type' => ['required', 'string', Rule::in([Invoice::TYPE_B2B, Invoice::TYPE_B2C])],
            'issue_date' => ['required', 'date'],
            'due_date' => ['nullable', 'date'],
            'hijri_date' => ['nullable', 'string', 'max:32'],
            'currency' => ['nullable', 'string', 'size:3'],
            'exchange_rate' => ['nullable', 'numeric', 'gt:0'],
            'notes_ar' => ['nullable', 'string', 'max:2000'],
            'notes_en' => ['nullable', 'string', 'max:2000'],
            'idempotency_key' => ['nullable', 'string', 'max:100'],
            'post_immediately' => ['nullable', 'boolean'],
            'lines' => ['required', 'array', 'min:1'],
            'lines.*.item_id' => ['nullable', 'uuid'],
            'lines.*.description' => ['required', 'string', 'max:255'],
            'lines.*.quantity' => ['required', 'numeric', 'gt:0'],
            'lines.*.unit_price' => ['required', 'numeric', 'min:0'],
            'lines.*.discount_type' => ['nullable', 'string', Rule::in(['none', 'percent', 'percentage', 'fixed'])],
            'lines.*.discount_value' => ['nullable', 'numeric', 'min:0'],
            'lines.*.tax_rate_id' => ['nullable', 'uuid'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'lines.*.tax_inclusive' => ['nullable', 'boolean'],
            'lines.*.revenue_account_id' => ['nullable', 'uuid'],
        ]);

        $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id'] ?? null);

        $postImmediately = (bool) ($validated['post_immediately'] ?? false);
        if ($postImmediately && ! $this->rbac->userHasPermission($tenant, $actor, TenantPermissions::OPERATIONS_INVOICES_POST)) {
            return ApiResponse::error('You do not have permission to post invoices.', 403);
        }

        $invoice = $this->invoiceService->createDraft($validated, $actor);

        if ($postImmediately) {
            $invoice = $this->invoiceService->post($invoice, $actor, $request);
        }

        return ApiResponse::success(
            ['invoice' => $this->formatDetailedInvoice($invoice)],
            $postImmediately ? 'Invoice created and posted.' : 'Invoice draft created.',
            201
        );
    }

    public function show(Request $request, Invoice $invoice): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $invoice->branch_id);

        $invoice->load([
            'contact',
            'lines.item:id,sku,name_ar,name_en,track_inventory,current_stock',
            'journalEntry:id,entry_number,status,total_debit,total_credit,entry_date',
            'payments.treasuryAccount:id,name_ar,name_en,type',
            'creditNotes:id,original_invoice_id,invoice_number,status,total,issue_date,zatca_icv',
            'originalInvoice:id,invoice_number,total,balance_due,status',
        ]);

        return ApiResponse::success(
            ['invoice' => $this->formatDetailedInvoice($invoice)],
            'Invoice loaded.'
        );
    }

    public function update(Request $request, Invoice $invoice): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $invoice->branch_id);

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'contact_id' => ['sometimes', 'uuid'],
            'invoice_type' => ['sometimes', 'string', Rule::in([Invoice::TYPE_B2B, Invoice::TYPE_B2C])],
            'cost_center_id' => ['nullable', 'uuid'],
            'issue_date' => ['sometimes', 'date'],
            'due_date' => ['nullable', 'date'],
            'notes_ar' => ['nullable', 'string', 'max:2000'],
            'notes_en' => ['nullable', 'string', 'max:2000'],
            'lines' => ['sometimes', 'array', 'min:1'],
            'lines.*.item_id' => ['nullable', 'uuid'],
            'lines.*.description' => ['required_with:lines', 'string', 'max:255'],
            'lines.*.quantity' => ['required_with:lines', 'numeric', 'gt:0'],
            'lines.*.unit_price' => ['required_with:lines', 'numeric', 'min:0'],
            'lines.*.discount_type' => ['nullable', 'string', Rule::in(['none', 'percent', 'percentage', 'fixed'])],
            'lines.*.discount_value' => ['nullable', 'numeric', 'min:0'],
            'lines.*.tax_rate_id' => ['nullable', 'uuid'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'lines.*.tax_inclusive' => ['nullable', 'boolean'],
        ]);

        if (array_key_exists('branch_id', $validated)) {
            $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id']);
        }

        $updated = $this->invoiceService->updateDraft($invoice, $validated);

        return ApiResponse::success(['invoice' => $this->formatDetailedInvoice($updated)], 'Invoice draft updated.');
    }

    public function destroy(Request $request, Invoice $invoice): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $invoice->branch_id);

        $this->invoiceService->deleteDraft($invoice);

        return ApiResponse::success(null, 'Invoice draft deleted.');
    }

    public function post(Request $request, Invoice $invoice): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $invoice->branch_id);

        $posted = $this->invoiceService->post($invoice, $actor, $request);

        return ApiResponse::success(
            ['invoice' => $this->formatDetailedInvoice($posted)],
            'Invoice posted with ZATCA TLV QR & automated journal entry.'
        );
    }

    public function creditNote(Request $request, Invoice $invoice): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $invoice->branch_id);

        $validated = $request->validate([
            'issue_date' => ['nullable', 'date'],
            'reason' => ['required', 'string', 'max:500'],
            'notes_ar' => ['nullable', 'string', 'max:2000'],
            'notes_en' => ['nullable', 'string', 'max:2000'],
            'post_immediately' => ['nullable', 'boolean'],
            'lines' => ['nullable', 'array', 'min:1'],
            'lines.*.item_id' => ['nullable', 'uuid'],
            'lines.*.description' => ['required_with:lines', 'string', 'max:255'],
            'lines.*.quantity' => ['required_with:lines', 'numeric', 'gt:0'],
            'lines.*.unit_price' => ['required_with:lines', 'numeric', 'min:0'],
            'lines.*.discount_type' => ['nullable', 'string', Rule::in(['none', 'percent', 'percentage', 'fixed'])],
            'lines.*.discount_value' => ['nullable', 'numeric', 'min:0'],
            'lines.*.tax_rate_id' => ['nullable', 'uuid'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'lines.*.tax_inclusive' => ['nullable', 'boolean'],
        ]);

        $postImmediately = (bool) ($validated['post_immediately'] ?? true);
        if ($postImmediately && ! $this->rbac->userHasPermission($tenant, $actor, TenantPermissions::OPERATIONS_INVOICES_POST)) {
            return ApiResponse::error('You do not have permission to post credit notes.', 403);
        }

        $validated['post_immediately'] = $postImmediately;
        $creditNote = $this->invoiceService->createCreditNote($invoice, $validated, $actor, $request);

        return ApiResponse::success(
            ['credit_note' => $this->formatDetailedInvoice($creditNote)],
            'Credit note issued.',
            201
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function formatDetailedInvoice(Invoice $invoice): array
    {
        $arr = $invoice->toArray();
        $arr['chatter_count'] = ChatterEntry::query()
            ->where('entity_type', 'invoice')
            ->where('entity_id', $invoice->id)
            ->count();

        if (! empty($invoice->zatca_qr_tlv)) {
            try {
                $arr['zatca_decoded'] = $this->zatcaQr->decodeTlv($invoice->zatca_qr_tlv);
            } catch (\Throwable) {
                $arr['zatca_decoded'] = null;
            }
        } else {
            $arr['zatca_decoded'] = null;
        }

        return $arr;
    }
}
