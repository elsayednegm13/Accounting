<?php

namespace App\Services\Operations;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\ChatterEntry;
use App\Models\Contact;
use App\Models\Invoice;
use App\Models\Item;
use App\Models\Quote;
use App\Models\QuoteLine;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class QuoteService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly LineCalculationService $calc,
        private readonly InvoiceService $invoiceService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $payload
     */
    public function create(array $payload, User $actor, ?Request $request = null): Quote
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var Contact $contact */
        $contact = Contact::query()->findOrFail($payload['contact_id']);
        $currency = strtoupper((string) ($payload['currency'] ?? $tenant->currency ?? 'SAR'));
        $issueDate = (string) $payload['issue_date'];

        return DB::connection('pgsql')->transaction(function () use ($payload, $actor, $tenant, $contact, $currency, $issueDate, $request): Quote {
            $year = substr($issueDate, 0, 4);
            $quoteNumber = $this->allocateNextQuoteNumber($tenant->id, $year);

            $prepared = $this->prepareLines($payload['lines'] ?? []);

            /** @var Quote $quote */
            $quote = Quote::query()->create([
                'branch_id' => $payload['branch_id'] ?? null,
                'contact_id' => $contact->id,
                'quote_number' => $quoteNumber,
                'issue_date' => $issueDate,
                'expiry_date' => $payload['expiry_date'] ?? null,
                'status' => 'draft',
                'currency' => $currency,
                'exchange_rate' => $this->calc->roundHalfUp((string) ($payload['exchange_rate'] ?? '1'), 6),
                'subtotal' => $prepared['totals']['subtotal'],
                'discount_total' => $prepared['totals']['discount_total'],
                'taxable_amount' => $prepared['totals']['taxable_amount'],
                'tax_total' => $prepared['totals']['tax_total'],
                'total' => $prepared['totals']['total'],
                'notes_ar' => $payload['notes_ar'] ?? null,
                'notes_en' => $payload['notes_en'] ?? null,
                'terms_ar' => $payload['terms_ar'] ?? null,
                'terms_en' => $payload['terms_en'] ?? null,
                'created_by' => $actor->id,
            ]);

            foreach ($prepared['lines'] as $lineData) {
                QuoteLine::query()->create(array_merge($lineData, ['quote_id' => $quote->id]));
            }

            ChatterEntry::query()->create([
                'entity_type' => 'quote',
                'entity_id' => $quote->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم إنشاء عرض السعر {$quoteNumber} بإجمالي {$quote->total} {$quote->currency} | Quote created.",
            ]);

            $this->auditLogger->record(
                event: 'operations.quote.created',
                actor: $actor,
                auditable: $quote,
                newValues: ['quote_number' => $quoteNumber, 'total' => $quote->total],
                request: $request,
                tenantId: $tenant->id,
            );

            return $quote->load(['contact', 'lines.item:id,sku,name_ar,name_en']);
        });
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    public function update(Quote $quote, array $payload, User $actor): Quote
    {
        if ($quote->status === 'converted') {
            throw new HttpResponseException(ApiResponse::error('Converted quotes cannot be modified.', 422));
        }

        return DB::connection('pgsql')->transaction(function () use ($quote, $payload): Quote {
            $update = [
                'contact_id' => $payload['contact_id'] ?? $quote->contact_id,
                'branch_id' => array_key_exists('branch_id', $payload) ? $payload['branch_id'] : $quote->branch_id,
                'issue_date' => $payload['issue_date'] ?? $quote->issue_date->format('Y-m-d'),
                'expiry_date' => array_key_exists('expiry_date', $payload) ? $payload['expiry_date'] : $quote->expiry_date?->format('Y-m-d'),
                'notes_ar' => array_key_exists('notes_ar', $payload) ? $payload['notes_ar'] : $quote->notes_ar,
                'notes_en' => array_key_exists('notes_en', $payload) ? $payload['notes_en'] : $quote->notes_en,
                'terms_ar' => array_key_exists('terms_ar', $payload) ? $payload['terms_ar'] : $quote->terms_ar,
                'terms_en' => array_key_exists('terms_en', $payload) ? $payload['terms_en'] : $quote->terms_en,
            ];

            if (is_array($payload['lines'] ?? null)) {
                $prepared = $this->prepareLines($payload['lines']);
                $quote->lines()->delete();
                foreach ($prepared['lines'] as $lineData) {
                    QuoteLine::query()->create(array_merge($lineData, ['quote_id' => $quote->id]));
                }
                $update = array_merge($update, $prepared['totals']);
            }

            $quote->update($update);

            return $quote->fresh(['contact', 'lines.item:id,sku,name_ar,name_en']);
        });
    }

    public function convertToInvoice(
        Quote $quote,
        User $actor,
        string $invoiceType = Invoice::TYPE_B2B,
        ?Request $request = null
    ): Invoice {
        if ($quote->status === 'converted' && $quote->converted_invoice_id !== null) {
            throw new HttpResponseException(ApiResponse::error(
                'تم تحويل عرض السعر إلى فاتورة مسبقاً | Quote has already been converted to an invoice.',
                422
            ));
        }

        return DB::connection('pgsql')->transaction(function () use ($quote, $actor, $invoiceType, $request): Invoice {
            $quote->load('lines');

            $invoiceLines = [];
            foreach ($quote->lines as $line) {
                $invoiceLines[] = [
                    'item_id' => $line->item_id,
                    'description' => $line->description,
                    'quantity' => (string) $line->quantity,
                    'unit_price' => (string) $line->unit_price,
                    'discount_type' => $line->discount_type,
                    'discount_value' => (string) $line->discount_value,
                    'tax_rate_id' => $line->tax_rate_id,
                    'tax_rate' => (string) $line->tax_rate,
                    'tax_inclusive' => $line->tax_inclusive,
                ];
            }

            $invoice = $this->invoiceService->createDraft([
                'branch_id' => $quote->branch_id,
                'contact_id' => $quote->contact_id,
                'document_type' => Invoice::DOC_INVOICE,
                'invoice_type' => $invoiceType,
                'quote_id' => $quote->id,
                'issue_date' => now()->toDateString(),
                'currency' => $quote->currency,
                'exchange_rate' => (string) $quote->exchange_rate,
                'notes_ar' => $quote->notes_ar,
                'notes_en' => $quote->notes_en,
                'lines' => $invoiceLines,
            ], $actor);

            $quote->update([
                'status' => 'converted',
                'converted_invoice_id' => $invoice->id,
            ]);

            ChatterEntry::query()->create([
                'entity_type' => 'quote',
                'entity_id' => $quote->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم تحويل عرض السعر إلى مسودة فاتورة ({$invoice->invoice_number}) | Converted to draft invoice.",
                'meta' => ['converted_invoice_id' => $invoice->id],
            ]);

            $this->auditLogger->record(
                event: 'operations.quote.converted',
                actor: $actor,
                auditable: $quote,
                newValues: ['converted_invoice_id' => $invoice->id],
                request: $request,
                tenantId: $quote->tenant_id,
            );

            return $invoice;
        });
    }

    /**
     * @param  list<array<string, mixed>>  $rawLines
     * @return array{lines: list<array<string, mixed>>, totals: array<string, string>}
     */
    private function prepareLines(array $rawLines): array
    {
        if (count($rawLines) < 1) {
            throw new HttpResponseException(ApiResponse::error('At least one line item is required.', 422));
        }

        $taxRatesById = TaxRate::query()->get()->keyBy('id');
        $itemsById = Item::query()->get()->keyBy('id');

        $prepared = [];
        $subtotal = '0.0000';
        $discount = '0.0000';
        $taxable = '0.0000';
        $tax = '0.0000';
        $total = '0.0000';

        foreach ($rawLines as $idx => $raw) {
            /** @var Item|null $item */
            $item = ! empty($raw['item_id']) ? $itemsById->get($raw['item_id']) : null;
            /** @var TaxRate|null $taxRateModel */
            $taxRateModel = ! empty($raw['tax_rate_id'])
                ? $taxRatesById->get($raw['tax_rate_id'])
                : ($item?->tax_rate_id ? $taxRatesById->get($item->tax_rate_id) : null);

            $rateVal = isset($raw['tax_rate'])
                ? (string) $raw['tax_rate']
                : ($taxRateModel ? (string) $taxRateModel->rate : '0');

            $calc = $this->calc->calculateLine(
                quantity: (string) ($raw['quantity'] ?? '1'),
                unitPrice: (string) ($raw['unit_price'] ?? ($item?->sale_price ?? '0')),
                discountType: (string) ($raw['discount_type'] ?? 'none'),
                discountValue: (string) ($raw['discount_value'] ?? '0'),
                taxRate: $rateVal,
                taxInclusive: (bool) ($raw['tax_inclusive'] ?? $item?->tax_inclusive ?? false),
            );

            $subtotal = bcadd($subtotal, $calc['subtotal'], 4);
            $discount = bcadd($discount, $calc['discount_amount'], 4);
            $taxable = bcadd($taxable, $calc['taxable_amount'], 4);
            $tax = bcadd($tax, $calc['tax_amount'], 4);
            $total = bcadd($total, $calc['total'], 4);

            $prepared[] = array_merge($calc, [
                'line_number' => $idx + 1,
                'item_id' => $item?->id,
                'description' => trim((string) ($raw['description'] ?? ($item?->name_ar ?? 'Item'))),
                'tax_rate_id' => $taxRateModel?->id,
            ]);
        }

        return [
            'lines' => $prepared,
            'totals' => [
                'subtotal' => $subtotal,
                'discount_total' => $discount,
                'taxable_amount' => $taxable,
                'tax_total' => $tax,
                'total' => $total,
            ],
        ];
    }

    private function allocateNextQuoteNumber(string $tenantId, string $year): string
    {
        DB::connection('pgsql')->select('SELECT pg_advisory_xact_lock(?)', [crc32("qt-seq:{$tenantId}:{$year}")]);
        $prefix = "QT-{$year}-";
        $latest = Quote::query()->withTrashed()->where('quote_number', 'like', $prefix.'%')->orderByDesc('quote_number')->value('quote_number');
        $next = 1;
        if (is_string($latest) && preg_match('/^QT-\d{4}-(\d+)$/', $latest, $m)) {
            $next = ((int) $m[1]) + 1;
        }

        return sprintf('QT-%s-%04d', $year, $next);
    }
}
