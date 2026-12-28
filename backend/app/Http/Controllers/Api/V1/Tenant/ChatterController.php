<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Http\ApiResponse;
use App\Core\Rbac\TenantPermissions;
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
use App\Services\Tenancy\BranchScopeService;
use App\Services\TenantHub\TenantFileService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ChatterController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantFileService $fileService,
        private readonly TenantRbacService $rbacService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function index(Request $request, string $entityType, string $entityId): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        if ($denied = $this->authorizeAndValidateEntity($tenant, $user, $entityType, $entityId)) {
            return $denied;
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

        if ($denied = $this->authorizeAndValidateEntity($tenant, $user, $entityType, $entityId)) {
            return $denied;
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

    /**
     * Verify entity type validity, RBAC module permission, tenant ownership, and branch scope.
     */
    private function authorizeAndValidateEntity(Tenant $tenant, User $user, string $entityType, string $entityId): ?JsonResponse
    {
        if (! in_array($entityType, ChatterEntry::ALLOWED_ENTITIES, true) || ! preg_match('/^[0-9a-f-]{36}$/i', $entityId)) {
            return ApiResponse::error('Target record not found in this company.', 404);
        }

        $requiredPermission = match ($entityType) {
            'branch' => TenantPermissions::BRANCHES_VIEW,
            'support_ticket' => TenantPermissions::TICKETS_VIEW,
            'user' => TenantPermissions::USERS_VIEW,
            'journal_entry', 'company_partner' => TenantPermissions::ACCOUNTING_VIEW,
            'invoice' => TenantPermissions::OPERATIONS_INVOICES_VIEW,
            'expense' => TenantPermissions::OPERATIONS_EXPENSES_VIEW,
            'quote' => TenantPermissions::OPERATIONS_QUOTES_VIEW,
            'contact' => TenantPermissions::OPERATIONS_CONTACTS_VIEW,
            'item' => TenantPermissions::OPERATIONS_ITEMS_VIEW,
            'stock_transfer', 'stocktake' => TenantPermissions::INVENTORY_VIEW,
            'purchase_order', 'purchase_bill', 'purchase_return' => TenantPermissions::PURCHASING_VIEW,
            default => null,
        };

        if ($requiredPermission !== null && ! $this->rbacService->userHasPermission($tenant, $user, $requiredPermission)) {
            return ApiResponse::error("Missing required permission [{$requiredPermission}] for this chatter record.", 403);
        }

        $record = match ($entityType) {
            'branch' => Branch::query()->find($entityId),
            'support_ticket' => SupportTicket::query()->where('tenant_id', $tenant->id)->whereKey($entityId)->first(),
            'user' => User::query()->find($entityId),
            'journal_entry' => JournalEntry::query()->find($entityId),
            'company_partner' => CompanyPartner::query()->find($entityId),
            'invoice' => Invoice::query()->find($entityId),
            'expense' => Expense::query()->find($entityId),
            'quote' => Quote::query()->find($entityId),
            'contact' => Contact::query()->find($entityId),
            'item' => Item::query()->find($entityId),
            'stock_transfer' => StockTransfer::query()->find($entityId),
            'stocktake' => Stocktake::query()->find($entityId),
            'purchase_order' => PurchaseOrder::query()->find($entityId),
            'purchase_bill' => PurchaseBill::query()->find($entityId),
            'purchase_return' => PurchaseReturn::query()->find($entityId),
            default => null,
        };

        if ($record === null) {
            return ApiResponse::error('Target record not found in this company.', 404);
        }

        // Enforce BranchScopeService for branch-scoped records
        if ($record instanceof Branch) {
            $this->branchScope->assertBranchAccess($user, $record->id);
        } elseif ($record instanceof StockTransfer) {
            $this->branchScope->assertAnyBranchAccess($user, [$record->from_branch_id, $record->to_branch_id]);
        } elseif (
            $record instanceof JournalEntry
            || $record instanceof Invoice
            || $record instanceof Expense
            || $record instanceof Quote
            || $record instanceof Stocktake
            || $record instanceof PurchaseOrder
            || $record instanceof PurchaseBill
            || $record instanceof PurchaseReturn
        ) {
            if ($record->branch_id !== null || ! $this->branchScope->isUnrestricted($user)) {
                $this->branchScope->assertBranchAccess($user, $record->branch_id);
            }
        }

        return null;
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
