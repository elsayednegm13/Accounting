<?php

namespace App\Services\Excel;

use App\Core\Tenancy\TenantContext;
use App\Models\Contact;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Item;
use App\Models\PurchaseBill;
use App\Models\Tenant;
use App\Services\Accounting\AccountingMetricsService;
use App\Services\Reports\FinancialReportService;
use InvalidArgumentException;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

class ExcelExportService
{
    public const MAX_EXPORT_ROWS = 10000;

    public const DATASETS = [
        'invoices',
        'expenses',
        'purchase_bills',
        'contacts',
        'items',
        'trial_balance',
        'income_statement',
        'balance_sheet',
        'vat_return',
        'pos_shifts',
    ];

    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AccountingMetricsService $metricsService,
        private readonly FinancialReportService $reportService,
    ) {}

    /**
     * Export any supported operational or financial dataset as a styled RTL-aware .xlsx workbook.
     *
     * @param  array<string, mixed>  $filters
     */
    public function export(string $dataset, array $filters = [], string $locale = 'ar'): string
    {
        if (! in_array($dataset, self::DATASETS, true)) {
            throw new InvalidArgumentException("Unsupported export dataset [{$dataset}].");
        }

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $fromDate = (string) ($filters['from_date'] ?? now()->startOfYear()->toDateString());
        $toDate = (string) ($filters['to_date'] ?? now()->toDateString());
        $asOfDate = (string) ($filters['as_of_date'] ?? $toDate);
        $branchId = isset($filters['branch_id']) && $filters['branch_id'] !== '' ? (string) $filters['branch_id'] : null;
        /** @var list<string>|null $allowedBranchIds */
        $allowedBranchIds = is_array($filters['allowed_branch_ids'] ?? null) ? $filters['allowed_branch_ids'] : null;

        [$title, $headers, $rows, $numericColumns] = match ($dataset) {
            'invoices' => $this->buildInvoicesExport($fromDate, $toDate, $branchId, $allowedBranchIds, $locale),
            'expenses' => $this->buildExpensesExport($fromDate, $toDate, $branchId, $allowedBranchIds, $locale),
            'purchase_bills' => $this->buildPurchaseBillsExport($fromDate, $toDate, $branchId, $allowedBranchIds, $locale),
            'contacts' => $this->buildContactsExport($locale),
            'items' => $this->buildItemsExport($locale),
            'trial_balance' => $this->buildTrialBalanceExport($fromDate, $toDate, $branchId, $allowedBranchIds, $locale),
            'income_statement' => $this->buildIncomeStatementExport($fromDate, $toDate, $branchId, $allowedBranchIds, $locale),
            'balance_sheet' => $this->buildBalanceSheetExport($asOfDate, $branchId, $allowedBranchIds, $locale),
            'vat_return' => $this->buildVatReturnExport($fromDate, $toDate, $branchId, $allowedBranchIds, $locale),
            'pos_shifts' => $this->buildPosShiftsExport($fromDate, $toDate, $branchId, $allowedBranchIds, $locale),
        };

        $sanitizedRows = $this->sanitizeRowsForSpreadsheet($rows, $numericColumns);

        $spreadsheet = new Spreadsheet;
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle(mb_substr($title, 0, 31));
        $sheet->setRightToLeft($locale === 'ar');

        $sheet->fromArray($headers, null, 'A1');
        if ($sanitizedRows !== []) {
            $sheet->fromArray($sanitizedRows, null, 'A2');
        }

        $colCount = count($headers);
        $lastCol = Coordinate::stringFromColumnIndex($colCount);
        $lastRow = max(1, count($rows) + 1);

        $brandHex = ltrim((string) (data_get($tenant->branding, 'primary_color') ?: '#0F766E'), '#');
        if (! preg_match('/^[0-9a-fA-F]{6}$/', $brandHex)) {
            $brandHex = '0F766E';
        }

        $sheet->getStyle("A1:{$lastCol}1")->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF'], 'size' => 11],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => strtoupper($brandHex)]],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
        ]);
        $sheet->getRowDimension(1)->setRowHeight(24);
        $sheet->freezePane('A2');

        if ($lastRow >= 2) {
            foreach ($numericColumns as $colIdx) {
                $colLetter = Coordinate::stringFromColumnIndex($colIdx);
                $sheet->getStyle("{$colLetter}2:{$colLetter}{$lastRow}")
                    ->getNumberFormat()
                    ->setFormatCode('#,##0.00');
            }
        }

        for ($i = 1; $i <= $colCount; $i++) {
            $colLetter = Coordinate::stringFromColumnIndex($i);
            $sheet->getColumnDimension($colLetter)->setAutoSize(true);
        }

        $writer = new Xlsx($spreadsheet);
        $stream = fopen('php://temp', 'r+b');
        if ($stream === false) {
            throw new InvalidArgumentException('Unable to open temporary stream for Excel export.');
        }

        $writer->save($stream);
        rewind($stream);
        $binary = (string) stream_get_contents($stream);
        fclose($stream);
        $spreadsheet->disconnectWorksheets();

        return $binary;
    }

    /**
     * @param  list<string>|null  $allowedBranchIds
     * @return array{0: string, 1: list<string>, 2: list<list<mixed>>, 3: list<int>}
     */
    private function buildInvoicesExport(string $fromDate, string $toDate, ?string $branchId, ?array $allowedBranchIds, string $locale): array
    {
        $query = Invoice::query()
            ->with('contact:id,name_ar,name_en,vat_number')
            ->whereBetween('issue_date', [$fromDate, $toDate])
            ->orderByDesc('issue_date')
            ->limit(self::MAX_EXPORT_ROWS);

        $this->applyExportBranchFilter($query, $branchId, $allowedBranchIds);

        $headers = $locale === 'ar'
            ? ['رقم الفاتورة', 'النوع', 'التاريخ', 'العميل', 'الرقم الضريبي', 'الحالة', 'المبلغ الخاضع للضريبة', 'الضريبة', 'الإجمالي', 'المدفوع', 'المتبقي']
            : ['Invoice No', 'Type', 'Issue Date', 'Customer', 'VAT No', 'Status', 'Taxable Amount', 'VAT', 'Total', 'Paid', 'Balance Due'];

        $rows = [];
        foreach ($query->get() as $inv) {
            $rows[] = [
                $inv->invoice_number,
                strtoupper($inv->document_type.' / '.$inv->invoice_type),
                $inv->issue_date?->format('Y-m-d'),
                $locale === 'ar' ? ($inv->contact?->name_ar ?? '') : ($inv->contact?->name_en ?? ''),
                $inv->contact?->vat_number ?? '',
                $inv->status,
                bcadd((string) $inv->taxable_amount, '0', 2),
                bcadd((string) $inv->tax_total, '0', 2),
                bcadd((string) $inv->total, '0', 2),
                bcadd((string) $inv->paid_amount, '0', 2),
                bcadd((string) $inv->balance_due, '0', 2),
            ];
        }

        return [$locale === 'ar' ? 'الفواتير' : 'Invoices', $headers, $rows, [7, 8, 9, 10, 11]];
    }

    /**
     * @param  list<string>|null  $allowedBranchIds
     * @return array{0: string, 1: list<string>, 2: list<list<mixed>>, 3: list<int>}
     */
    private function buildPurchaseBillsExport(string $fromDate, string $toDate, ?string $branchId, ?array $allowedBranchIds, string $locale): array
    {
        $query = PurchaseBill::query()
            ->with(['contact:id,name_ar,name_en,vat_number', 'branch:id,name_ar,name_en'])
            ->whereBetween('bill_date', [$fromDate, $toDate])
            ->orderByDesc('bill_date')
            ->limit(self::MAX_EXPORT_ROWS);

        $this->applyExportBranchFilter($query, $branchId, $allowedBranchIds);

        $headers = $locale === 'ar'
            ? ['رقم الفاتورة', 'رقم فاتورة المورد', 'التاريخ', 'الفرع', 'المورد', 'مصدر السداد', 'الحالة', 'الصافي الخاضع للضريبة', 'ضريبة المدخلات', 'الإجمالي', 'المدفوع', 'المرتجع', 'المتبقي']
            : ['Bill No', 'Supplier Ref', 'Bill Date', 'Branch', 'Supplier', 'Payment Source', 'Status', 'Taxable Amount', 'Input VAT', 'Total', 'Paid', 'Returned', 'Balance Due'];

        $rows = [];
        foreach ($query->get() as $bill) {
            $rows[] = [
                $bill->bill_number,
                $bill->supplier_invoice_number ?? '',
                $bill->bill_date?->format('Y-m-d'),
                $locale === 'ar' ? ($bill->branch?->name_ar ?? '') : ($bill->branch?->name_en ?? ''),
                $locale === 'ar' ? ($bill->contact?->name_ar ?? '') : ($bill->contact?->name_en ?? ''),
                $bill->payment_source,
                $bill->status,
                bcadd((string) $bill->taxable_amount, '0', 2),
                bcadd((string) $bill->tax_total, '0', 2),
                bcadd((string) $bill->total, '0', 2),
                bcadd((string) $bill->paid_amount, '0', 2),
                bcadd((string) $bill->returned_amount, '0', 2),
                bcadd((string) $bill->balance_due, '0', 2),
            ];
        }

        return [$locale === 'ar' ? 'فواتير المشتريات' : 'Purchase Bills', $headers, $rows, [8, 9, 10, 11, 12, 13]];
    }

    /**
     * @param  list<string>|null  $allowedBranchIds
     * @return array{0: string, 1: list<string>, 2: list<list<mixed>>, 3: list<int>}
     */
    private function buildExpensesExport(string $fromDate, string $toDate, ?string $branchId, ?array $allowedBranchIds, string $locale): array
    {
        $query = Expense::query()
            ->with('contact:id,name_ar,name_en')
            ->whereBetween('expense_date', [$fromDate, $toDate])
            ->orderByDesc('expense_date')
            ->limit(self::MAX_EXPORT_ROWS);

        $this->applyExportBranchFilter($query, $branchId, $allowedBranchIds);

        $headers = $locale === 'ar'
            ? ['رقم المصروف', 'النوع', 'التاريخ', 'المورد', 'مصدر الدفع', 'الحالة', 'الصافي', 'الضريبة', 'الإجمالي', 'المتبقي']
            : ['Expense No', 'Type', 'Date', 'Supplier', 'Payment Source', 'Status', 'Subtotal', 'VAT', 'Total', 'Balance Due'];

        $rows = [];
        foreach ($query->get() as $exp) {
            $rows[] = [
                $exp->expense_number,
                $exp->expense_type,
                $exp->expense_date?->format('Y-m-d'),
                $locale === 'ar' ? ($exp->contact?->name_ar ?? '') : ($exp->contact?->name_en ?? ''),
                $exp->payment_source,
                $exp->status,
                bcadd((string) $exp->subtotal, '0', 2),
                bcadd((string) $exp->tax_total, '0', 2),
                bcadd((string) $exp->total, '0', 2),
                bcadd((string) $exp->balance_due, '0', 2),
            ];
        }

        return [$locale === 'ar' ? 'المصروفات' : 'Expenses', $headers, $rows, [7, 8, 9, 10]];
    }

    /**
     * @return array{0: string, 1: list<string>, 2: list<list<mixed>>, 3: list<int>}
     */
    private function buildContactsExport(string $locale): array
    {
        $headers = $locale === 'ar'
            ? ['الكود', 'الاسم بالعربية', 'الاسم بالإنجليزية', 'النوع', 'البريد الإلكتروني', 'الهاتف', 'الرقم الضريبي', 'السجل التجاري', 'أيام السداد']
            : ['Code', 'Name (AR)', 'Name (EN)', 'Type', 'Email', 'Phone', 'VAT Number', 'CR Number', 'Payment Terms'];

        $rows = [];
        foreach (Contact::query()->orderBy('code')->limit(self::MAX_EXPORT_ROWS)->get() as $c) {
            $rows[] = [
                $c->code, $c->name_ar, $c->name_en, $c->type,
                $c->email ?? '', $c->phone ?? '', $c->vat_number ?? '', $c->cr_number ?? '', $c->payment_terms_days,
            ];
        }

        return [$locale === 'ar' ? 'العملاء والموردون' : 'Contacts', $headers, $rows, []];
    }

    /**
     * @return array{0: string, 1: list<string>, 2: list<list<mixed>>, 3: list<int>}
     */
    private function buildItemsExport(string $locale): array
    {
        $headers = $locale === 'ar'
            ? ['SKU', 'الباركود', 'الاسم بالعربية', 'الاسم بالإنجليزية', 'النوع', 'الوحدة', 'سعر البيع', 'سعر التكلفة', 'الرصيد المخزني']
            : ['SKU', 'Barcode', 'Name (AR)', 'Name (EN)', 'Type', 'Unit', 'Sale Price', 'Cost Price', 'Current Stock'];

        $rows = [];
        foreach (Item::query()->orderBy('sku')->limit(self::MAX_EXPORT_ROWS)->get() as $item) {
            $rows[] = [
                $item->sku,
                $item->barcode ?? '',
                $item->name_ar,
                $item->name_en,
                $item->type,
                $item->unit,
                bcadd((string) $item->sale_price, '0', 2),
                bcadd((string) $item->cost_price, '0', 2),
                bcadd((string) $item->current_stock, '0', 2),
            ];
        }

        return [$locale === 'ar' ? 'الأصناف' : 'Items', $headers, $rows, [7, 8, 9]];
    }

    /**
     * @param  list<string>|null  $allowedBranchIds
     * @return array{0: string, 1: list<string>, 2: list<list<mixed>>, 3: list<int>}
     */
    private function buildTrialBalanceExport(string $fromDate, string $toDate, ?string $branchId, ?array $allowedBranchIds, string $locale): array
    {
        $report = $this->metricsService->getTrialBalance($fromDate, $toDate, $branchId, $allowedBranchIds);
        $headers = $locale === 'ar'
            ? ['كود الحساب', 'اسم الحساب', 'النوع', 'حركة مدين', 'حركة دائن', 'رصيد مدين', 'رصيد دائن']
            : ['Account Code', 'Account Name', 'Type', 'Period Debit', 'Period Credit', 'Debit Balance', 'Credit Balance'];

        $rows = [];
        foreach ($report['rows'] as $r) {
            $rows[] = [
                $r['code'],
                $locale === 'ar' ? $r['name_ar'] : $r['name_en'],
                $r['type'],
                bcadd((string) $r['total_debit'], '0', 2),
                bcadd((string) $r['total_credit'], '0', 2),
                bcadd((string) $r['debit_balance'], '0', 2),
                bcadd((string) $r['credit_balance'], '0', 2),
            ];
        }

        $rows[] = [
            '',
            $locale === 'ar' ? 'الإجمالي' : 'Totals',
            '',
            bcadd((string) $report['totals']['total_debit'], '0', 2),
            bcadd((string) $report['totals']['total_credit'], '0', 2),
            bcadd((string) $report['totals']['debit_balance'], '0', 2),
            bcadd((string) $report['totals']['credit_balance'], '0', 2),
        ];

        return [$locale === 'ar' ? 'ميزان المراجعة' : 'Trial Balance', $headers, $rows, [4, 5, 6, 7]];
    }

    /**
     * @param  list<string>|null  $allowedBranchIds
     * @return array{0: string, 1: list<string>, 2: list<list<mixed>>, 3: list<int>}
     */
    private function buildIncomeStatementExport(string $fromDate, string $toDate, ?string $branchId, ?array $allowedBranchIds, string $locale): array
    {
        $report = $this->reportService->getIncomeStatement($fromDate, $toDate, $branchId, null, $allowedBranchIds);
        $headers = $locale === 'ar'
            ? ['القسم', 'كود الحساب', 'اسم الحساب', 'المبلغ']
            : ['Section', 'Code', 'Account', 'Amount'];

        $rows = [];
        foreach ($report['revenues'] as $r) {
            $rows[] = [$locale === 'ar' ? 'الإيرادات' : 'Revenue', $r['code'], $locale === 'ar' ? $r['name_ar'] : $r['name_en'], bcadd((string) $r['amount'], '0', 2)];
        }
        $rows[] = [$locale === 'ar' ? 'إجمالي الإيرادات' : 'Total Revenue', '', '', bcadd((string) $report['total_revenue'], '0', 2)];

        foreach ($report['cogs_lines'] as $r) {
            $rows[] = [$locale === 'ar' ? 'تكلفة المبيعات' : 'COGS', $r['code'], $locale === 'ar' ? $r['name_ar'] : $r['name_en'], bcadd((string) $r['amount'], '0', 2)];
        }
        $rows[] = [$locale === 'ar' ? 'مجمل الربح' : 'Gross Profit', '', '', bcadd((string) $report['gross_profit'], '0', 2)];

        foreach ($report['operating_expenses'] as $r) {
            $rows[] = [$locale === 'ar' ? 'المصروفات التشغيلية' : 'Operating Expenses', $r['code'], $locale === 'ar' ? $r['name_ar'] : $r['name_en'], bcadd((string) $r['amount'], '0', 2)];
        }
        $rows[] = [$locale === 'ar' ? 'صافي الربح / الخسارة' : 'Net Income', '', '', bcadd((string) $report['net_income'], '0', 2)];

        return [$locale === 'ar' ? 'قائمة الدخل' : 'Income Statement', $headers, $rows, [4]];
    }

    /**
     * @param  list<string>|null  $allowedBranchIds
     * @return array{0: string, 1: list<string>, 2: list<list<mixed>>, 3: list<int>}
     */
    private function buildBalanceSheetExport(string $asOfDate, ?string $branchId, ?array $allowedBranchIds, string $locale): array
    {
        $report = $this->reportService->getBalanceSheet($asOfDate, $branchId, $allowedBranchIds);
        $headers = $locale === 'ar'
            ? ['القسم', 'كود الحساب', 'اسم الحساب', 'الرصيد']
            : ['Section', 'Code', 'Account', 'Balance'];

        $rows = [];
        foreach ($report['assets'] as $r) {
            $rows[] = [$locale === 'ar' ? 'الأصول' : 'Assets', $r['code'], $locale === 'ar' ? $r['name_ar'] : $r['name_en'], bcadd((string) $r['balance'], '0', 2)];
        }
        $rows[] = [$locale === 'ar' ? 'إجمالي الأصول' : 'Total Assets', '', '', bcadd((string) $report['total_assets'], '0', 2)];

        foreach ($report['liabilities'] as $r) {
            $rows[] = [$locale === 'ar' ? 'الالتزامات' : 'Liabilities', $r['code'], $locale === 'ar' ? $r['name_ar'] : $r['name_en'], bcadd((string) $r['balance'], '0', 2)];
        }
        $rows[] = [$locale === 'ar' ? 'إجمالي الالتزامات' : 'Total Liabilities', '', '', bcadd((string) $report['total_liabilities'], '0', 2)];

        foreach ($report['equity'] as $r) {
            $rows[] = [$locale === 'ar' ? 'حقوق الملكية' : 'Equity', $r['code'], $locale === 'ar' ? $r['name_ar'] : $r['name_en'], bcadd((string) $r['balance'], '0', 2)];
        }
        $rows[] = [$locale === 'ar' ? 'صافي ربح الفترة المفتوحة' : 'Current Period Net Income', '', '', bcadd((string) $report['current_period_net_income'], '0', 2)];
        $rows[] = [$locale === 'ar' ? 'إجمالي الالتزامات وحقوق الملكية' : 'Total Liabilities & Equity', '', '', bcadd((string) $report['total_liabilities_and_equity'], '0', 2)];

        return [$locale === 'ar' ? 'الميزانية العمومية' : 'Balance Sheet', $headers, $rows, [4]];
    }

    /**
     * @param  list<string>|null  $allowedBranchIds
     * @return array{0: string, 1: list<string>, 2: list<list<mixed>>, 3: list<int>}
     */
    private function buildVatReturnExport(string $fromDate, string $toDate, ?string $branchId, ?array $allowedBranchIds, string $locale): array
    {
        $report = $this->reportService->getVatReturnReport($fromDate, $toDate, $branchId, $allowedBranchIds);
        $headers = $locale === 'ar'
            ? ['البند الضريبي (ZATCA)', 'المبلغ الأساسي', 'ضريبة القيمة المضافة']
            : ['ZATCA VAT Box', 'Taxable Base', 'VAT Amount'];

        $sales = $report['sales'];
        $purchases = $report['purchases'];
        $summary = $report['summary'];

        $rows = [
            [$locale === 'ar' ? 'المبيعات الخاضعة للنسبة الأساسية' : 'Standard-Rated Sales', bcadd((string) $sales['standard_rated']['taxable_amount'], '0', 2), bcadd((string) $sales['standard_rated']['vat_amount'], '0', 2)],
            [$locale === 'ar' ? 'الإشعارات الدائنة ومرتجعات الكاشير' : 'Credit Notes & POS Refunds', bcadd((string) $sales['credit_notes_and_refunds']['taxable_amount'], '0', 2), bcadd((string) $sales['credit_notes_and_refunds']['vat_amount'], '0', 2)],
            [$locale === 'ar' ? 'المبيعات الخاضعة لنسبة الصفر' : 'Zero-Rated Sales', bcadd((string) $sales['zero_rated']['taxable_amount'], '0', 2), '0.00'],
            [$locale === 'ar' ? 'المبيعات المعفاة' : 'Exempt Sales', bcadd((string) $sales['exempt']['taxable_amount'], '0', 2), '0.00'],
            [$locale === 'ar' ? 'إجمالي ضريبة المخرجات' : 'Total Output VAT', bcadd((string) $sales['total_taxable_amount'], '0', 2), bcadd((string) $sales['total_output_vat'], '0', 2)],
            [$locale === 'ar' ? 'المشتريات والمصروفات الخاضعة للضريبة' : 'Standard-Rated Purchases', bcadd((string) $purchases['standard_rated']['taxable_amount'], '0', 2), bcadd((string) $purchases['standard_rated']['vat_amount'], '0', 2)],
            [$locale === 'ar' ? 'إجمالي ضريبة المدخلات' : 'Total Input VAT', bcadd((string) $purchases['total_taxable_amount'], '0', 2), bcadd((string) $purchases['total_input_vat'], '0', 2)],
            [$locale === 'ar' ? 'صافي الضريبة المستحقة / المستردة' : 'Net VAT Due', '', bcadd((string) $summary['net_vat_due'], '0', 2)],
        ];

        return [$locale === 'ar' ? 'الإقرار الضريبي VAT' : 'VAT Return', $headers, $rows, [2, 3]];
    }

    /**
     * @param  list<string>|null  $allowedBranchIds
     * @return array{0: string, 1: list<string>, 2: list<list<mixed>>, 3: list<int>}
     */
    private function buildPosShiftsExport(string $fromDate, string $toDate, ?string $branchId, ?array $allowedBranchIds, string $locale): array
    {
        $report = $this->reportService->getBranchAndPosReport($fromDate, $toDate, $branchId, $allowedBranchIds);
        $headers = $locale === 'ar'
            ? ['رقم الوردية', 'الحالة', 'الفرع', 'الجهاز', 'إجمالي المبيعات', 'المرتجعات', 'صافي المبيعات', 'نقدي', 'مدى', 'بطاقة', 'فارق الصندوق', 'عدد الطلبات']
            : ['Session No', 'Status', 'Branch', 'Register', 'Gross Sales', 'Refunds', 'Net Sales', 'Cash', 'Mada', 'Card', 'Cash Diff', 'Orders'];

        $rows = [];
        foreach ($report['pos_shifts'] as $s) {
            $rows[] = [
                $s['session_number'],
                $s['status'],
                $locale === 'ar' ? ($s['branch_name_ar'] ?? '') : ($s['branch_name_en'] ?? ''),
                $locale === 'ar' ? ($s['register_name_ar'] ?? '') : ($s['register_name_en'] ?? ''),
                bcadd((string) $s['gross_sales'], '0', 2),
                bcadd((string) $s['total_refunds'], '0', 2),
                bcadd((string) $s['net_sales'], '0', 2),
                bcadd((string) $s['cash_sales'], '0', 2),
                bcadd((string) $s['mada_sales'], '0', 2),
                bcadd((string) $s['card_sales'], '0', 2),
                bcadd((string) $s['cash_difference'], '0', 2),
                $s['orders_count'],
            ];
        }

        return [$locale === 'ar' ? 'ورديات الكاشير' : 'POS Shifts', $headers, $rows, [5, 6, 7, 8, 9, 10, 11]];
    }

    /**
     * Neutralize Excel/CSV formula injection (`=`, `+`, `-`, `@`, tab, CR) on text cells
     * while preserving genuine numeric columns (e.g. negative financial amounts).
     *
     * @param  list<list<mixed>>  $rows
     * @param  list<int>  $numericColumns  1-indexed column positions
     * @return list<list<mixed>>
     */
    public function sanitizeRowsForSpreadsheet(array $rows, array $numericColumns = []): array
    {
        $numericSet = array_flip($numericColumns);
        $clean = [];

        foreach ($rows as $row) {
            $safeRow = [];
            foreach ($row as $idx => $cell) {
                $colPos = $idx + 1;
                if (is_string($cell) && ! isset($numericSet[$colPos])) {
                    $safeRow[] = self::sanitizeFormulaCell($cell);
                } else {
                    $safeRow[] = $cell;
                }
            }
            $clean[] = $safeRow;
        }

        return $clean;
    }

    public static function sanitizeFormulaCell(string $value): string
    {
        if ($value === '') {
            return $value;
        }

        $first = $value[0];
        if (in_array($first, ['=', '+', '-', '@', "\t", "\r"], true)) {
            if (($first === '-' || $first === '+') && is_numeric($value)) {
                return $value;
            }

            return "'".$value;
        }

        return $value;
    }

    /**
     * @param  \Illuminate\Database\Eloquent\Builder  $query
     * @param  list<string>|null  $allowedBranchIds
     */
    private function applyExportBranchFilter(object $query, ?string $branchId, ?array $allowedBranchIds): void
    {
        if ($branchId !== null && $branchId !== '') {
            $query->where('branch_id', $branchId);

            return;
        }

        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('branch_id', $allowedBranchIds);
            }
        }
    }
}
