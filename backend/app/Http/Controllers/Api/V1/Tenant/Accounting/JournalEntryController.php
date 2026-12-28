<?php

namespace App\Http\Controllers\Api\V1\Tenant\Accounting;

use App\Core\Http\ApiResponse;
use App\Core\Rbac\TenantPermissions;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\ChatterEntry;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\JournalEngineService;
use App\Services\Tenancy\BranchScopeService;
use App\Services\TenantHub\TenantRbacService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class JournalEntryController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly JournalEngineService $journalEngine,
        private readonly TenantRbacService $rbacService,
        private readonly BranchScopeService $branchScope,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $query = JournalEntry::query()
            ->with(['period:id,name_ar,name_en,status', 'createdBy:id,name', 'postedBy:id,name'])
            ->withCount('lines')
            ->orderByDesc('entry_date')
            ->orderByDesc('created_at');

        $this->branchScope->scopeQuery($query, $actor, 'branch_id', $request->query('branch_id'));

        if ($request->filled('status') && in_array($request->query('status'), ['draft', 'posted', 'reversed'], true)) {
            $query->where('status', $request->query('status'));
        }
        if ($request->filled('source_type') && in_array($request->query('source_type'), JournalEntry::SOURCE_TYPES, true)) {
            $query->where('source_type', $request->query('source_type'));
        }
        if ($request->filled('from_date')) {
            $query->whereDate('entry_date', '>=', (string) $request->query('from_date'));
        }
        if ($request->filled('to_date')) {
            $query->whereDate('entry_date', '<=', (string) $request->query('to_date'));
        }

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'journals' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Journal entries fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'entry_date' => ['required', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'uuid'],
            'description' => ['required', 'string', 'max:2000'],
            'reference' => ['nullable', 'string', 'max:120'],
            'currency' => ['nullable', 'string', 'size:3'],
            'exchange_rate' => ['nullable', 'numeric', 'gt:0'],
            'idempotency_key' => ['nullable', 'string', 'max:100'],
            'post_immediately' => ['nullable', 'boolean'],
            'lines' => ['required', 'array', 'min:2'],
            'lines.*.account_id' => ['required', 'uuid'],
            'lines.*.branch_id' => ['nullable', 'uuid'],
            'lines.*.cost_center_id' => ['nullable', 'uuid'],
            'lines.*.description' => ['nullable', 'string', 'max:500'],
            'lines.*.debit' => ['nullable', 'numeric', 'min:0'],
            'lines.*.credit' => ['nullable', 'numeric', 'min:0'],
        ]);

        $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id'] ?? null);
        if (! $this->branchScope->isUnrestricted($actor)) {
            foreach ($validated['lines'] as &$line) {
                $line['branch_id'] = $this->branchScope->resolveBranchIdForWrite(
                    $actor,
                    $line['branch_id'] ?? $validated['branch_id']
                );
            }
            unset($line);
        }

        $postNow = (bool) ($validated['post_immediately'] ?? false);
        if ($postNow && ! $this->rbacService->userHasPermission($tenant, $actor, TenantPermissions::ACCOUNTING_JOURNALS_POST)) {
            return ApiResponse::error('Missing permission [accounting.journals.post] to post immediately.', 403);
        }

        $entry = $postNow
            ? $this->journalEngine->createAndPost($validated, $actor, $request)
            : $this->journalEngine->createDraft($validated, $actor);

        return ApiResponse::success(
            ['journal' => $entry],
            $postNow ? 'Journal entry created and posted.' : 'Draft journal entry created.',
            201
        );
    }

    public function show(Request $request, JournalEntry $journal): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $journal->branch_id);

        $journal->load([
            'lines.account:id,code,name_ar,name_en,type,normal_balance',
            'lines.costCenter:id,code,name_ar,name_en',
            'period:id,name_ar,name_en,start_date,end_date,status',
            'branch:id,code,name_ar,name_en',
            'createdBy:id,name,email',
            'postedBy:id,name,email',
            'reversedEntry:id,entry_number,entry_date',
            'reversalEntry:id,entry_number,entry_date',
        ]);

        $chatterCount = ChatterEntry::query()
            ->where('entity_type', 'journal_entry')
            ->where('entity_id', $journal->id)
            ->count();

        return ApiResponse::success([
            'journal' => array_merge($journal->toArray(), [
                'chatter_count' => $chatterCount,
            ]),
        ], 'Journal entry fetched.');
    }

    public function update(Request $request, JournalEntry $journal): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $journal->branch_id);

        $validated = $request->validate([
            'entry_date' => ['sometimes', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'uuid'],
            'description' => ['sometimes', 'string', 'max:2000'],
            'reference' => ['nullable', 'string', 'max:120'],
            'currency' => ['sometimes', 'string', 'size:3'],
            'exchange_rate' => ['sometimes', 'numeric', 'gt:0'],
            'lines' => ['sometimes', 'array', 'min:2'],
            'lines.*.account_id' => ['required_with:lines', 'uuid'],
            'lines.*.branch_id' => ['nullable', 'uuid'],
            'lines.*.cost_center_id' => ['nullable', 'uuid'],
            'lines.*.description' => ['nullable', 'string', 'max:500'],
            'lines.*.debit' => ['nullable', 'numeric', 'min:0'],
            'lines.*.credit' => ['nullable', 'numeric', 'min:0'],
        ]);

        if (array_key_exists('branch_id', $validated)) {
            $validated['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $validated['branch_id']);
        }
        if (isset($validated['lines']) && ! $this->branchScope->isUnrestricted($actor)) {
            $fallbackBranch = $validated['branch_id'] ?? $journal->branch_id;
            foreach ($validated['lines'] as &$line) {
                $line['branch_id'] = $this->branchScope->resolveBranchIdForWrite($actor, $line['branch_id'] ?? $fallbackBranch);
            }
            unset($line);
        }

        $updated = $this->journalEngine->updateDraft($journal, $validated, $actor);

        return ApiResponse::success(['journal' => $updated], 'Draft journal entry updated.');
    }

    public function destroy(Request $request, JournalEntry $journal): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $journal->branch_id);

        $this->journalEngine->deleteDraft($journal);

        return ApiResponse::success(null, 'Draft journal entry deleted.');
    }

    public function post(Request $request, JournalEntry $journal): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $journal->branch_id);

        $posted = $this->journalEngine->post($journal, $actor, $request);

        return ApiResponse::success(['journal' => $posted], 'Journal entry posted successfully.');
    }

    public function reverse(Request $request, JournalEntry $journal): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');
        $this->branchScope->assertBranchAccess($actor, $journal->branch_id);

        $validated = $request->validate([
            'reversal_date' => ['required', 'date_format:Y-m-d'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $reversal = $this->journalEngine->reverse(
            entry: $journal,
            reversalDate: $validated['reversal_date'],
            reason: $validated['reason'],
            actor: $actor,
            request: $request,
        );

        return ApiResponse::success([
            'reversal_journal' => $reversal,
            'original_journal' => $journal->fresh(['reversalEntry:id,entry_number']),
        ], 'Journal entry reversed successfully.', 201);
    }
}
