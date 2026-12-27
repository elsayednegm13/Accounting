<?php

namespace App\Http\Controllers\Api\V1\Tenant\Operations;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\ChatterEntry;
use App\Models\Invoice;
use App\Models\Quote;
use App\Models\User;
use App\Services\Operations\QuoteService;
use App\Services\Tenancy\BranchScopeService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class QuoteController extends Controller
{
    public function __construct(
        private readonly QuoteService $quoteService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = Quote::query()
            ->with([
                'branch:id,code,name_ar,name_en',
                'contact:id,code,name_ar,name_en,vat_number',
                'convertedInvoice:id,invoice_number,status',
            ])
            ->orderByDesc('issue_date')
            ->orderByDesc('created_at');

        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));

        if ($request->filled('status')) {
            $query->where('status', (string) $request->query('status'));
        }

        if ($request->filled('contact_id')) {
            $query->where('contact_id', (string) $request->query('contact_id'));
        }

        if ($request->filled('search')) {
            $s = trim((string) $request->query('search'));
            $query->where(static function ($q) use ($s): void {
                $q->where('quote_number', 'ilike', "%{$s}%")
                    ->orWhereHas('contact', static fn ($cq) => $cq->where('name_ar', 'ilike', "%{$s}%")->orWhere('name_en', 'ilike', "%{$s}%"));
            });
        }

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'quotes' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Quotes loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'contact_id' => ['required', 'uuid'],
            'issue_date' => ['required', 'date'],
            'expiry_date' => ['nullable', 'date'],
            'currency' => ['nullable', 'string', 'size:3'],
            'exchange_rate' => ['nullable', 'numeric', 'gt:0'],
            'notes_ar' => ['nullable', 'string', 'max:2000'],
            'notes_en' => ['nullable', 'string', 'max:2000'],
            'terms_ar' => ['nullable', 'string', 'max:2000'],
            'terms_en' => ['nullable', 'string', 'max:2000'],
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
        ]);

        $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id'] ?? null);

        $quote = $this->quoteService->create($validated, $actor, $request);

        return ApiResponse::success(['quote' => $quote], 'Quote created.', 201);
    }

    public function show(Request $request, Quote $quote): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $quote->branch_id);

        $quote->load([
            'contact',
            'lines.item:id,sku,name_ar,name_en',
            'convertedInvoice:id,invoice_number,status,total',
        ]);

        $arr = $quote->toArray();
        $arr['chatter_count'] = ChatterEntry::query()
            ->where('entity_type', 'quote')
            ->where('entity_id', $quote->id)
            ->count();

        return ApiResponse::success(['quote' => $arr], 'Quote loaded.');
    }

    public function update(Request $request, Quote $quote): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $quote->branch_id);

        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'contact_id' => ['sometimes', 'uuid'],
            'issue_date' => ['sometimes', 'date'],
            'expiry_date' => ['nullable', 'date'],
            'notes_ar' => ['nullable', 'string', 'max:2000'],
            'notes_en' => ['nullable', 'string', 'max:2000'],
            'terms_ar' => ['nullable', 'string', 'max:2000'],
            'terms_en' => ['nullable', 'string', 'max:2000'],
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

        $updated = $this->quoteService->update($quote, $validated, $actor);

        return ApiResponse::success(['quote' => $updated], 'Quote updated.');
    }

    public function destroy(Request $request, Quote $quote): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $quote->branch_id);

        if ($quote->status === 'converted') {
            return ApiResponse::error('Converted quotes cannot be deleted.', 422);
        }

        $quote->delete();

        return ApiResponse::success(null, 'Quote deleted.');
    }

    public function updateStatus(Request $request, Quote $quote): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $quote->branch_id);

        if ($quote->status === 'converted') {
            return ApiResponse::error('Converted quote status cannot be changed.', 422);
        }

        $validated = $request->validate([
            'status' => ['required', 'string', Rule::in(['draft', 'sent', 'accepted', 'rejected', 'expired'])],
        ]);

        $quote->update(['status' => $validated['status']]);

        return ApiResponse::success(['quote' => $quote->fresh('contact')], 'Quote status updated.');
    }

    public function convert(Request $request, Quote $quote): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $quote->branch_id);

        $validated = $request->validate([
            'invoice_type' => ['nullable', 'string', Rule::in([Invoice::TYPE_B2B, Invoice::TYPE_B2C])],
        ]);

        $invoice = $this->quoteService->convertToInvoice(
            quote: $quote,
            actor: $actor,
            invoiceType: $validated['invoice_type'] ?? Invoice::TYPE_B2B,
            request: $request,
        );

        return ApiResponse::success([
            'quote' => $quote->fresh(['contact', 'convertedInvoice:id,invoice_number,status']),
            'invoice' => $invoice,
        ], 'Quote converted to draft invoice.', 201);
    }
}
