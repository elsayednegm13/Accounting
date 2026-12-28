<?php

namespace App\Services\Pos;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Rbac\TenantPermissions;
use App\Core\Tenancy\TenantContext;
use App\Models\Account;
use App\Models\PosCashMovement;
use App\Models\PosSession;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingMetricsService;
use App\Services\Accounting\JournalEngineService;
use App\Services\Operations\LineCalculationService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PosCashMovementService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly LineCalculationService $calc,
        private readonly PosPinService $pinService,
        private readonly TenantRbacService $rbac,
        private readonly JournalEngineService $journalEngine,
        private readonly AccountingMetricsService $metricsService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Record a Cash In or Cash Out movement inside an open POS shift, enforcing Manager PIN on Cash Out
     * when the actor lacks `pos.override`, and posting a balanced double-entry journal immediately.
     *
     * @param  array<string, mixed>  $payload
     */
    public function record(PosSession $session, array $payload, User $actor, ?Request $request = null): PosCashMovement
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $movementType = (string) $payload['movement_type'];
        if (! in_array($movementType, PosCashMovement::VALID_TYPES, true)) {
            throw new HttpResponseException(ApiResponse::error('Invalid movement_type.', 422));
        }

        $amount = $this->calc->roundHalfUp((string) $payload['amount'], 4);
        if (bccomp($amount, '0.0000', 4) <= 0) {
            throw new HttpResponseException(ApiResponse::error(
                'مبلغ الحركة النقدية يجب أن يكون أكبر من صفر | Amount must be greater than zero.',
                422
            ));
        }

        $reason = trim((string) ($payload['reason'] ?? ''));
        if ($reason === '') {
            throw new HttpResponseException(ApiResponse::error('Reason is required.', 422));
        }

        /** @var Account|null $counterAccount */
        $counterAccount = Account::query()
            ->whereKey($payload['counter_account_id'])
            ->where('is_group', false)
            ->where('is_active', true)
            ->first();

        if ($counterAccount === null) {
            throw new HttpResponseException(ApiResponse::error(
                'الحساب المقابل غير موجود أو غير نشط أو حساب رئيسي | Valid active postable counter_account_id is required.',
                422
            ));
        }

        // Enforce Manager PIN on cash_out when user lacks pos.override (or if PIN explicitly passed)
        $approver = null;
        if ($movementType === PosCashMovement::TYPE_CASH_OUT) {
            $hasOverride = $this->rbac->userHasPermission($tenant, $actor, TenantPermissions::POS_OVERRIDE);
            if (! $hasOverride) {
                $approver = $this->pinService->requireManagerPin(
                    isset($payload['manager_pin']) ? (string) $payload['manager_pin'] : null,
                    'سحب نقدي من درج الكاشير',
                    $session->branch_id
                );
            } elseif (! empty($payload['manager_pin'])) {
                $approver = $this->pinService->requireManagerPin(
                    (string) $payload['manager_pin'],
                    'سحب نقدي من درج الكاشير',
                    $session->branch_id
                );
            } else {
                $approver = $actor;
            }
        }

        $movement = DB::connection('pgsql')->transaction(function () use (
            $tenant,
            $session,
            $movementType,
            $amount,
            $reason,
            $counterAccount,
            $actor,
            $approver,
            $request
        ): PosCashMovement {
            /** @var PosSession $locked */
            $locked = PosSession::query()
                ->whereKey($session->id)
                ->with(['register.cashTreasury'])
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status !== PosSession::STATUS_OPEN) {
                throw new HttpResponseException(ApiResponse::error(
                    'لا يمكن تسجيل إيداع أو سحب نقدي على وردية مغلقة | Cannot record cash movement on a closed POS shift.',
                    422
                ));
            }

            $cashAccountId = $locked->register->cashTreasury->account_id;
            if ($counterAccount->id === $cashAccountId) {
                throw new HttpResponseException(ApiResponse::error(
                    'يجب أن يكون الحساب المقابل مختلفاً عن حساب خزينة الكاشير | Counter account must differ from register cash account.',
                    422
                ));
            }

            // Build balanced double-entry journal:
            // cash_in:  Dr Register Cash / Cr Counter Account
            // cash_out: Dr Counter Account / Cr Register Cash
            $isCashIn = $movementType === PosCashMovement::TYPE_CASH_IN;
            $label = $isCashIn ? 'إيداع نقدي في درج الكاشير' : 'سحب نقدي من درج الكاشير';

            $journalLines = $isCashIn
                ? [
                    [
                        'account_id' => $cashAccountId,
                        'branch_id' => $locked->branch_id,
                        'description' => "{$label} ({$locked->session_number}): {$reason}",
                        'debit' => $amount,
                        'credit' => '0.0000',
                    ],
                    [
                        'account_id' => $counterAccount->id,
                        'branch_id' => $locked->branch_id,
                        'description' => "{$label} ({$locked->session_number}): {$reason}",
                        'debit' => '0.0000',
                        'credit' => $amount,
                    ],
                ]
                : [
                    [
                        'account_id' => $counterAccount->id,
                        'branch_id' => $locked->branch_id,
                        'description' => "{$label} ({$locked->session_number}): {$reason}",
                        'debit' => $amount,
                        'credit' => '0.0000',
                    ],
                    [
                        'account_id' => $cashAccountId,
                        'branch_id' => $locked->branch_id,
                        'description' => "{$label} ({$locked->session_number}): {$reason}",
                        'debit' => '0.0000',
                        'credit' => $amount,
                    ],
                ];

            $journal = $this->journalEngine->createAndPost([
                'branch_id' => $locked->branch_id,
                'entry_date' => now()->toDateString(),
                'source_type' => 'pos_cash_movement',
                'source_id' => $locked->id,
                'description' => "{$label} — {$locked->session_number}: {$reason}",
                'reference' => $locked->session_number,
                'currency' => $tenant->currency ?: 'SAR',
                'lines' => $journalLines,
            ], $actor, $request);

            /** @var PosCashMovement $created */
            $created = PosCashMovement::query()->create([
                'branch_id' => $locked->branch_id,
                'register_id' => $locked->register_id,
                'session_id' => $locked->id,
                'movement_type' => $movementType,
                'amount' => $amount,
                'reason' => $reason,
                'counter_account_id' => $counterAccount->id,
                'journal_entry_id' => $journal->id,
                'created_by' => $actor->id,
                'approved_by' => $approver?->id,
            ]);

            if ($isCashIn) {
                $newIn = bcadd((string) $locked->cash_in_total, $amount, 4);
                $locked->update([
                    'cash_in_total' => $newIn,
                    'expected_cash' => bcadd((string) $locked->expected_cash, $amount, 4),
                ]);
            } else {
                $newOut = bcadd((string) $locked->cash_out_total, $amount, 4);
                $locked->update([
                    'cash_out_total' => $newOut,
                    'expected_cash' => bcsub((string) $locked->expected_cash, $amount, 4),
                ]);
            }

            $this->auditLogger->record(
                event: $isCashIn ? 'pos.cash_movement.in' : 'pos.cash_movement.out',
                actor: $actor,
                auditable: $created,
                newValues: [
                    'session_number' => $locked->session_number,
                    'movement_type' => $movementType,
                    'amount' => $amount,
                    'reason' => $reason,
                    'counter_account_id' => $counterAccount->id,
                    'approved_by' => $approver?->id,
                    'journal_entry_id' => $journal->id,
                ],
                request: $request,
                tenantId: $tenant->id,
            );

            return $created->load(['counterAccount:id,code,name_ar,name_en', 'creator:id,name', 'approver:id,name', 'journalEntry:id,entry_number,status']);
        });

        $this->metricsService->invalidateCache($tenant->id);

        return $movement;
    }
}
