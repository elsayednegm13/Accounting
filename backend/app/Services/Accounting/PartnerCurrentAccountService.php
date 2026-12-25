<?php

namespace App\Services\Accounting;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\ChatterEntry;
use App\Models\CompanyPartner;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PartnerCurrentAccountService
{
    public const DIRECTION_CONTRIBUTION = 'contribution';

    public const DIRECTION_WITHDRAWAL = 'withdrawal';

    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly JournalEngineService $journalEngine,
        private readonly AccountingMetricsService $metricsService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Create a partner and automatically provision a dedicated sub-account under 2131 (Partners Current Accounts).
     *
     * @param  array<string, mixed>  $data
     */
    public function createPartner(array $data, User $actor, ?Request $request = null): CompanyPartner
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $currency = $tenant->currency ?: 'SAR';

        $partner = DB::connection('pgsql')->transaction(function () use ($data, $actor, $tenant, $currency, $request): CompanyPartner {
            $parent = Account::query()->where('code', '2131')->first();

            $seq = 1;
            do {
                $code = sprintf('2131%02d', $seq);
                $seq++;
            } while (Account::query()->where('code', $code)->exists());

            $nameAr = trim((string) $data['name_ar']);
            $nameEn = trim((string) $data['name_en']);

            /** @var Account $subAccount */
            $subAccount = Account::query()->create([
                'parent_id' => $parent?->id,
                'code' => $code,
                'name_ar' => "جاري الشريك — {$nameAr}",
                'name_en' => "Partner Current — {$nameEn}",
                'type' => 'liability',
                'sub_type' => 'partner_current',
                'normal_balance' => Account::NORMAL_CREDIT,
                'is_group' => false,
                'is_system' => false,
                'is_active' => true,
                'currency' => $currency,
            ]);

            /** @var CompanyPartner $created */
            $created = CompanyPartner::query()->create([
                'name_ar' => $nameAr,
                'name_en' => $nameEn,
                'national_id' => $data['national_id'] ?? null,
                'ownership_percentage' => bcadd((string) ($data['ownership_percentage'] ?? '0'), '0', 4),
                'current_account_id' => $subAccount->id,
                'is_active' => (bool) ($data['is_active'] ?? true),
            ]);

            ChatterEntry::query()->create([
                'entity_type' => 'company_partner',
                'entity_id' => $created->id,
                'author_id' => $actor->id,
                'entry_type' => 'system_log',
                'body' => "تم إنشاء ملف الشريك {$created->name_ar} وربطه بحساب جاري الشريك ({$subAccount->code}) | Partner created.",
            ]);

            $this->auditLogger->record(
                event: 'accounting.partner.created',
                actor: $actor,
                auditable: $created,
                newValues: $created->toArray(),
                request: $request,
                tenantId: $tenant->id,
            );

            return $created->load('currentAccount:id,code,name_ar,name_en');
        });

        $this->metricsService->invalidateCache($tenant->id);

        return $partner;
    }

    /**
     * Record a Partner Current Account movement and auto-post balanced double-entry journal:
     * - `contribution`: Debit Treasury / Credit Partner Current Account
     * - `withdrawal`: Debit Partner Current Account / Credit Treasury
     */
    public function recordMovement(
        CompanyPartner $partner,
        string $direction,
        TreasuryAccount $treasury,
        string $amount,
        string $date,
        string $description,
        User $actor,
        ?string $idempotencyKey = null,
        ?Request $request = null
    ): JournalEntry {
        if (! in_array($direction, [self::DIRECTION_CONTRIBUTION, self::DIRECTION_WITHDRAWAL], true)) {
            throw new HttpResponseException(ApiResponse::error('Invalid partner movement direction.', 422));
        }

        $normalized = bcadd($amount, '0', 4);
        if (bccomp($normalized, '0.0000', 4) <= 0) {
            throw new HttpResponseException(ApiResponse::error('Movement amount must be greater than zero.', 422));
        }

        $isContribution = $direction === self::DIRECTION_CONTRIBUTION;
        $sourceType = $isContribution ? 'partner_contribution' : 'partner_withdrawal';
        $desc = trim($description) !== ''
            ? trim($description)
            : ($isContribution
                ? "تمويل/إيداع من الشريك {$partner->name_ar} في {$treasury->name_ar} | Partner contribution"
                : "سحب/سداد للشريك {$partner->name_ar} من {$treasury->name_ar} | Partner withdrawal");

        $lines = $isContribution
            ? [
                [
                    'account_id' => $treasury->account_id,
                    'branch_id' => $treasury->branch_id,
                    'description' => "إيداع تمويل من الشريك {$partner->name_ar}",
                    'debit' => $normalized,
                    'credit' => '0.0000',
                ],
                [
                    'account_id' => $partner->current_account_id,
                    'branch_id' => $treasury->branch_id,
                    'description' => "جاري الشريك {$partner->name_ar} — تمويل",
                    'debit' => '0.0000',
                    'credit' => $normalized,
                ],
            ]
            : [
                [
                    'account_id' => $partner->current_account_id,
                    'branch_id' => $treasury->branch_id,
                    'description' => "جاري الشريك {$partner->name_ar} — سحب/سداد",
                    'debit' => $normalized,
                    'credit' => '0.0000',
                ],
                [
                    'account_id' => $treasury->account_id,
                    'branch_id' => $treasury->branch_id,
                    'description' => "صرف للشريك {$partner->name_ar}",
                    'debit' => '0.0000',
                    'credit' => $normalized,
                ],
            ];

        $journal = $this->journalEngine->createAndPost([
            'branch_id' => $treasury->branch_id,
            'entry_date' => $date,
            'source_type' => $sourceType,
            'source_id' => $partner->id,
            'description' => $desc,
            'currency' => $treasury->currency,
            'idempotency_key' => $idempotencyKey,
            'lines' => $lines,
        ], $actor, $request);

        ChatterEntry::query()->create([
            'entity_type' => 'company_partner',
            'entity_id' => $partner->id,
            'author_id' => $actor->id,
            'entry_type' => 'system_log',
            'body' => ($isContribution ? 'إيداع/تمويل شريك' : 'سحب/سداد شريك')." بمبلغ {$normalized} {$treasury->currency} — قيد رقم {$journal->entry_number}",
            'meta' => [
                'direction' => $direction,
                'amount' => $normalized,
                'journal_entry_id' => $journal->id,
                'entry_number' => $journal->entry_number,
            ],
        ]);

        return $journal;
    }

    /**
     * Compute exact net balance for a partner (`credit - debit`):
     * Positive => Company owes partner (دائن للشريك); Negative => Partner owes company (مدين على الشريك).
     */
    public function getPartnerNetBalance(CompanyPartner $partner): string
    {
        $totalsMap = $this->metricsService->getPostedAccountTotalsMap();

        return $this->metricsService->computeAccountNetBalance(
            $partner->current_account_id,
            Account::NORMAL_CREDIT,
            $totalsMap
        );
    }
}
