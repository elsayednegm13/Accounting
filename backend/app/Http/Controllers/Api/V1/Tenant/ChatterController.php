<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\ChatterEntry;
use App\Models\CompanyPartner;
use App\Models\Contact;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Item;
use App\Models\JournalEntry;
use App\Models\PurchaseBill;
use App\Models\PurchaseOrder;
use App\Models\PurchaseReturn;
use App\Models\Quote;
use App\Models\StockTransfer;
use App\Models\Stocktake;
use App\Models\SupportTicket;
use App\Models\Tenant;
use App\Models\TenantFile;
use App\Models\User;
use App\Services\TenantHub\TenantFileService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ChatterController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantFileService $fileService,
    ) {}

    public function index(string $entityType, string $entityId): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        if (! $this->isValidAndOwnedEntity($entityType, $entityId)) {
            return ApiResponse::error('Target record not found in this company.', 404);
        }

        $entries = ChatterEntry::query()
            ->where('entity_type', $entityType)
            ->where('entity_id', $entityId)
            ->with(['author:id,name,email,job_title', 'attachment'])
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (ChatterEntry $entry): array => $this->formatEntry($tenant, $entry));

        return ApiResponse::success(['entries' => $entries], 'Chatter entries fetched.');
    }

    public function store(Request $request, string $entityType, string $entityId): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        if (! $this->isValidAndOwnedEntity($entityType, $entityId)) {
            return ApiResponse::error('Target record not found in this company.', 404);
        }

        $validated = $request->validate([
            'body' => ['required', 'string', 'min:1', 'max:5000'],
            'entry_type' => ['nullable', 'string', Rule::in(ChatterEntry::ENTRY_TYPES)],
            'attachment_file_id' => ['nullable', 'uuid'],
            'meta' => ['nullable', 'array'],
        ]);

        if (! empty($validated['attachment_file_id']) && ! TenantFile::query()->whereKey($validated['attachment_file_id'])->exists()) {
            return ApiResponse::error('Attachment file not found in this company.', 422);
        }

        /** @var ChatterEntry $entry */
        $entry = ChatterEntry::query()->create([
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'author_id' => $user->id,
            'entry_type' => $validated['entry_type'] ?? 'note',
            'body' => trim($validated['body']),
            'attachment_file_id' => $validated['attachment_file_id'] ?? null,
            'meta' => $validated['meta'] ?? [],
        ]);

        $entry->load(['author:id,name,email,job_title', 'attachment']);

        return ApiResponse::success(
            ['entry' => $this->formatEntry($tenant, $entry)],
            'Chatter entry added.',
            201
        );
    }

    private function isValidAndOwnedEntity(string $entityType, string $entityId): bool
    {
        if (! in_array($entityType, ChatterEntry::ALLOWED_ENTITIES, true)) {
            return false;
        }

        if (! preg_match('/^[0-9a-f-]{36}$/i', $entityId)) {
            return false;
        }

        return match ($entityType) {
            'branch' => Branch::query()->whereKey($entityId)->exists(),
            'support_ticket' => SupportTicket::query()->whereKey($entityId)->exists(),
            'user' => User::query()->whereKey($entityId)->exists(),
            'journal_entry' => JournalEntry::query()->whereKey($entityId)->exists(),
            'company_partner' => CompanyPartner::query()->whereKey($entityId)->exists(),
            'invoice' => Invoice::query()->whereKey($entityId)->exists(),
            'expense' => Expense::query()->whereKey($entityId)->exists(),
            'quote' => Quote::query()->whereKey($entityId)->exists(),
            'contact' => Contact::query()->whereKey($entityId)->exists(),
            'item' => Item::query()->whereKey($entityId)->exists(),
            'stock_transfer' => StockTransfer::query()->whereKey($entityId)->exists(),
            'stocktake' => Stocktake::query()->whereKey($entityId)->exists(),
            'purchase_order' => PurchaseOrder::query()->whereKey($entityId)->exists(),
            'purchase_bill' => PurchaseBill::query()->whereKey($entityId)->exists(),
            'purchase_return' => PurchaseReturn::query()->whereKey($entityId)->exists(),
            default => false,
        };
    }

    /**
     * @return array<string, mixed>
     */
    private function formatEntry(Tenant $tenant, ChatterEntry $entry): array
    {
        $attachment = null;
        if ($entry->attachment !== null) {
            $attachment = [
                'id' => $entry->attachment->id,
                'original_name' => $entry->attachment->original_name,
                'mime_type' => $entry->attachment->mime_type,
                'size_bytes' => $entry->attachment->size_bytes,
                'signed_url' => $this->fileService->generateSignedDownloadUrl($tenant, $entry->attachment),
            ];
        }

        return [
            'id' => $entry->id,
            'entity_type' => $entry->entity_type,
            'entity_id' => $entry->entity_id,
            'entry_type' => $entry->entry_type,
            'body' => $entry->body,
            'author' => $entry->author ? [
                'id' => $entry->author->id,
                'name' => $entry->author->name,
                'email' => $entry->author->email,
                'job_title' => $entry->author->job_title,
            ] : null,
            'attachment' => $attachment,
            'meta' => $entry->meta ?? [],
            'created_at' => $entry->created_at?->toIso8601String(),
        ];
    }
}
