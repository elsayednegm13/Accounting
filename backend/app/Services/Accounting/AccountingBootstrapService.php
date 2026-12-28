<?php

namespace App\Services\Accounting;

use App\Models\Account;
use App\Models\AccountingPeriod;
use App\Models\Branch;
use App\Models\Contact;
use App\Models\FiscalYear;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\TreasuryAccount;
use App\Services\Print\PrintTemplatePresetService;
use Carbon\CarbonImmutable;

class AccountingBootstrapService
{
    private const ARABIC_MONTHS = [
        1 => 'يناير',
        2 => 'فبراير',
        3 => 'مارس',
        4 => 'أبريل',
        5 => 'مايو',
        6 => 'يونيو',
        7 => 'يوليو',
        8 => 'أغسطس',
        9 => 'سبتمبر',
        10 => 'أكتوبر',
        11 => 'نوفمبر',
        12 => 'ديسمبر',
    ];

    public function __construct(
        private readonly ChartOfAccountsTemplateService $templateService
    ) {}

    /**
     * Normalize short sector aliases (`services`, `retail`, `pharmacy`, `fnb`) and canonical
     * template identifiers to a valid ChartOfAccountsTemplateService constant.
     */
    public static function normalizeTemplate(?string $template): string
    {
        $key = strtolower(trim((string) $template));

        return match ($key) {
            'retail', 'pharmacy', ChartOfAccountsTemplateService::TEMPLATE_RETAIL => ChartOfAccountsTemplateService::TEMPLATE_RETAIL,
            'fnb', 'restaurant', 'cafe', ChartOfAccountsTemplateService::TEMPLATE_FNB => ChartOfAccountsTemplateService::TEMPLATE_FNB,
            'services', ChartOfAccountsTemplateService::TEMPLATE_SERVICES => ChartOfAccountsTemplateService::TEMPLATE_SERVICES,
            default => ChartOfAccountsTemplateService::TEMPLATE_SERVICES,
        };
    }

    /**
     * Idempotently bootstrap Fiscal Year (12 open periods), Sector Chart of Accounts,
     * GCC ZATCA Tax Rates, and default Main Treasury for the current TenantContext.
     *
     * @return array{fiscal_year: FiscalYear, accounts_created: int, accounts_total: int, tax_rates_count: int}
     */
    public function initializeForTenant(
        Tenant $tenant,
        string $template = ChartOfAccountsTemplateService::TEMPLATE_SERVICES,
        ?int $year = null
    ): array {
        $resolvedTemplate = self::normalizeTemplate($template);

        $targetYear = $year ?? (int) now()->format('Y');
        $fiscalYear = $this->ensureFiscalYear($targetYear);

        $coaStats = $this->applyTemplate($tenant, $resolvedTemplate);

        $outputVat = Account::query()->where('code', '2121')->first();
        $inputVat = Account::query()->where('code', '1140')->first();

        foreach ($this->templateService->getDefaultGccTaxRates() as $taxDef) {
            TaxRate::query()->firstOrCreate(
                ['code' => $taxDef['code']],
                array_merge($taxDef, [
                    'output_account_id' => $outputVat?->id,
                    'input_account_id' => $inputVat?->id,
                    'is_active' => true,
                ])
            );
        }

        // Seed default Main Cash Safe linked to account 1111 if none exist yet
        if (! TreasuryAccount::query()->exists()) {
            $cashAccount = Account::query()->where('code', '1111')->first();
            $mainBranch = Branch::query()->orderByDesc('is_main')->first();

            if ($cashAccount !== null) {
                TreasuryAccount::query()->create([
                    'branch_id' => $mainBranch?->id,
                    'account_id' => $cashAccount->id,
                    'type' => 'cash',
                    'name_ar' => 'الصندوق الرئيسي',
                    'name_en' => 'Main Cash Safe',
                    'currency' => $tenant->currency ?: 'SAR',
                    'opening_balance' => '0.0000',
                    'is_default' => true,
                    'is_active' => true,
                ]);
            }
        }

        // Seed default Walk-in Customer (used by B2C simplified invoices & Phase 7 POS)
        Contact::query()->firstOrCreate(
            ['code' => 'WALK-IN'],
            [
                'type' => 'customer',
                'name_ar' => 'عميل نقدي',
                'name_en' => 'Walk-in Customer',
                'payment_terms_days' => 0,
                'is_walk_in' => true,
                'is_active' => true,
            ]
        );

        // Seed 4 default editable Print Templates idempotently (Phase 8)
        app(PrintTemplatePresetService::class)->ensureDefaultsForCurrentTenant($tenant);

        return [
            'fiscal_year' => $fiscalYear,
            'accounts_created' => $coaStats['created'],
            'accounts_total' => $coaStats['total'],
            'tax_rates_count' => TaxRate::query()->count(),
        ];
    }

    /**
     * Idempotently apply a sector COA template without duplicating or deleting existing accounts.
     *
     * @return array{template: string, created: int, total: int}
     */
    public function applyTemplate(Tenant $tenant, string $template): array
    {
        $resolvedTemplate = in_array($template, ChartOfAccountsTemplateService::VALID_TEMPLATES, true)
            ? $template
            : ChartOfAccountsTemplateService::TEMPLATE_SERVICES;

        $currency = $tenant->currency ?: 'SAR';
        $rows = $this->templateService->getAccountsForTemplate($resolvedTemplate);

        /** @var array<string, string> $codeToId */
        $codeToId = Account::query()->pluck('id', 'code')->all();
        $createdCount = 0;

        foreach ($rows as $row) {
            if (isset($codeToId[$row['code']])) {
                continue;
            }

            $parentId = $row['parent_code'] !== null ? ($codeToId[$row['parent_code']] ?? null) : null;

            /** @var Account $account */
            $account = Account::query()->create([
                'parent_id' => $parentId,
                'code' => $row['code'],
                'name_ar' => $row['name_ar'],
                'name_en' => $row['name_en'],
                'type' => $row['type'],
                'sub_type' => $row['sub_type'],
                'normal_balance' => $row['normal_balance'],
                'is_group' => $row['is_group'],
                'is_system' => $row['is_system'],
                'is_active' => true,
                'currency' => $currency,
            ]);

            $codeToId[$account->code] = $account->id;
            $createdCount++;
        }

        return [
            'template' => $resolvedTemplate,
            'created' => $createdCount,
            'total' => count($codeToId),
        ];
    }

    public function inferTemplateFromFeatures(array $features): string
    {
        if (! empty($features['pos_fnb'])) {
            return ChartOfAccountsTemplateService::TEMPLATE_FNB;
        }

        if (! empty($features['pos_retail'])) {
            return ChartOfAccountsTemplateService::TEMPLATE_RETAIL;
        }

        return ChartOfAccountsTemplateService::TEMPLATE_SERVICES;
    }

    public function ensureFiscalYear(int $year): FiscalYear
    {
        $name = "FY-{$year}";
        $start = CarbonImmutable::create($year, 1, 1);
        $end = CarbonImmutable::create($year, 12, 31);

        /** @var FiscalYear $fiscalYear */
        $fiscalYear = FiscalYear::query()->firstOrCreate(
            ['name' => $name],
            [
                'start_date' => $start->toDateString(),
                'end_date' => $end->toDateString(),
                'status' => FiscalYear::STATUS_OPEN,
            ]
        );

        for ($month = 1; $month <= 12; $month++) {
            $mStart = CarbonImmutable::create($year, $month, 1);
            $mEnd = $mStart->endOfMonth();

            AccountingPeriod::query()->firstOrCreate(
                [
                    'fiscal_year_id' => $fiscalYear->id,
                    'period_number' => $month,
                ],
                [
                    'name_ar' => self::ARABIC_MONTHS[$month]." {$year}",
                    'name_en' => $mStart->format('F Y'),
                    'start_date' => $mStart->toDateString(),
                    'end_date' => $mEnd->toDateString(),
                    'status' => AccountingPeriod::STATUS_OPEN,
                ]
            );
        }

        return $fiscalYear->load('periods');
    }

    /**
     * Idempotently guarantee core inventory ledger accounts exist for any existing or newly provisioned tenant.
     *
     * @return array{inventory: Account, in_transit: Account, loss: Account, gain: Account}
     */
    public function ensureInventorySystemAccounts(Tenant $tenant): array
    {
        $currency = $tenant->currency ?: 'SAR';

        $inventoryParent = Account::query()->where('code', '1130')->first();
        $revenueParent = Account::query()->where('code', '4000')->first();
        $cogsParent = Account::query()->where('code', '5100')->first()
            ?: Account::query()->where('code', '5000')->first();

        /** @var Account $inventory */
        $inventory = Account::query()
            ->where('sub_type', 'inventory')
            ->where('is_group', false)
            ->orderBy('code')
            ->first()
            ?? Account::query()->create([
                'parent_id' => $inventoryParent?->id,
                'code' => '1131',
                'name_ar' => 'مخزون البضاعة',
                'name_en' => 'Merchandise Inventory',
                'type' => 'asset',
                'sub_type' => 'inventory',
                'normal_balance' => 'debit',
                'is_group' => false,
                'is_system' => true,
                'currency' => $currency,
            ]);

        /** @var Account|null $inTransit */
        $inTransit = Account::query()
            ->where('sub_type', 'inventory_in_transit')
            ->where('is_group', false)
            ->first();

        if ($inTransit === null) {
            $code = Account::query()->where('code', '1132')->exists() ? '1135' : '1132';
            $inTransit = Account::query()->create([
                'parent_id' => $inventoryParent?->id,
                'code' => $code,
                'name_ar' => 'بضاعة في الطريق بين الفروع',
                'name_en' => 'Inventory In Transit',
                'type' => 'asset',
                'sub_type' => 'inventory_in_transit',
                'normal_balance' => 'debit',
                'is_group' => false,
                'is_system' => true,
                'currency' => $currency,
            ]);
        }

        /** @var Account|null $loss */
        $loss = Account::query()
            ->where('sub_type', 'inventory_loss')
            ->where('is_group', false)
            ->first();

        if ($loss === null) {
            $code = Account::query()->where('code', '5120')->exists() ? '5121' : '5120';
            $loss = Account::query()->create([
                'parent_id' => $cogsParent?->id,
                'code' => $code,
                'name_ar' => 'خسائر وعجز الجرد المخزني',
                'name_en' => 'Inventory Shrinkage & Loss',
                'type' => 'expense',
                'sub_type' => 'inventory_loss',
                'normal_balance' => 'debit',
                'is_group' => false,
                'is_system' => true,
                'currency' => $currency,
            ]);
        }

        /** @var Account|null $gain */
        $gain = Account::query()
            ->where('sub_type', 'inventory_gain')
            ->where('is_group', false)
            ->first();

        if ($gain === null) {
            $code = Account::query()->where('code', '4210')->exists() ? '4211' : '4210';
            $gain = Account::query()->create([
                'parent_id' => $revenueParent?->id,
                'code' => $code,
                'name_ar' => 'فروق وزيادة الجرد المخزني',
                'name_en' => 'Inventory Overage Gain',
                'type' => 'revenue',
                'sub_type' => 'inventory_gain',
                'normal_balance' => 'credit',
                'is_group' => false,
                'is_system' => true,
                'currency' => $currency,
            ]);
        }

        return [
            'inventory' => $inventory,
            'in_transit' => $inTransit,
            'loss' => $loss,
            'gain' => $gain,
        ];
    }
}
