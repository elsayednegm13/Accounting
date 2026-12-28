<?php

namespace App\Services\Excel;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Jobs\CommitExcelImportJob;
use App\Models\Account;
use App\Models\AuditLog;
use App\Models\Contact;
use App\Models\ExcelImportJob;
use App\Models\Item;
use App\Models\ItemCategory;
use App\Models\TaxRate;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingMetricsService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use PhpOffice\PhpSpreadsheet\IOFactory;

class ExcelImportService
{
    public const MAX_IMPORT_ROWS = 5000;

    public const ASYNC_ROW_THRESHOLD = 200;

    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AccountingMetricsService $metricsService,
    ) {}

    /**
     * Dry-run preview: parse .xlsx/.csv, validate every row thoroughly without inserting
     * any production record, and persist staged rows + structured row errors.
     */
    public function preview(string $dataset, UploadedFile $uploadedFile, User $actor): ExcelImportJob
    {
        if (! in_array($dataset, ExcelImportJob::DATASETS, true)) {
            throw new HttpResponseException(ApiResponse::error('Unsupported import dataset.', 422));
        }

        $realPath = $uploadedFile->getRealPath();
        if ($realPath === false || ! is_file($realPath)) {
            throw new HttpResponseException(ApiResponse::error('Uploaded spreadsheet file could not be read.', 422));
        }

        try {
            $reader = IOFactory::createReaderForFile($realPath);
            $reader->setReadDataOnly(true);
            $spreadsheet = $reader->load($realPath);
        } catch (\Throwable $e) {
            throw new HttpResponseException(ApiResponse::error('Invalid spreadsheet format: '.$e->getMessage(), 422));
        }

        $sheet = $spreadsheet->getSheet(0);
        $rawRows = $sheet->toArray(null, false, false, false);
        $spreadsheet->disconnectWorksheets();

        if (count($rawRows) < 2) {
            throw new HttpResponseException(ApiResponse::error('Spreadsheet must include a header row and at least one data row.', 422));
        }

        $headerRow = array_shift($rawRows);
        $columnMap = $this->mapHeaderRow($dataset, $headerRow);

        // Filter out completely blank rows while preserving exact 1-based Excel row numbers
        $dataRows = [];
        foreach ($rawRows as $idx => $cells) {
            $excelRowNumber = $idx + 2;
            $hasNonEmpty = false;
            foreach ($cells as $val) {
                if (trim((string) ($val ?? '')) !== '') {
                    $hasNonEmpty = true;
                    break;
                }
            }
            if ($hasNonEmpty) {
                $dataRows[] = ['row_number' => $excelRowNumber, 'cells' => $cells];
            }
        }

        if ($dataRows === []) {
            throw new HttpResponseException(ApiResponse::error('No non-empty data rows found in spreadsheet.', 422));
        }

        if (count($dataRows) > self::MAX_IMPORT_ROWS) {
            throw new HttpResponseException(ApiResponse::error(
                'Spreadsheet exceeds the maximum limit of '.self::MAX_IMPORT_ROWS.' rows per import.',
                422
            ));
        }

        [$stagingRows, $rowErrors, $summary] = match ($dataset) {
            'accounts' => $this->validateAccountRows($dataRows, $columnMap),
            'items' => $this->validateItemRows($dataRows, $columnMap),
            'contacts' => $this->validateContactRows($dataRows, $columnMap),
        };

        $totalRows = count($dataRows);
        $validRows = count($stagingRows);
        $errorRows = $totalRows - $validRows;

        return ExcelImportJob::query()->create([
            'created_by' => $actor->id,
            'dataset' => $dataset,
            'original_filename' => $uploadedFile->getClientOriginalName(),
            'status' => ExcelImportJob::STATUS_PREVIEWED,
            'total_rows' => $totalRows,
            'valid_rows' => $validRows,
            'error_rows' => $errorRows,
            'imported_rows' => 0,
            'skipped_rows' => 0,
            'validation_summary' => $summary,
            'row_errors' => $rowErrors,
            'staging_rows' => $stagingRows,
        ]);
    }

    /**
     * Commit a previously previewed ExcelImportJob synchronously or via Redis Queue.
     *
     * @return array{job: ExcelImportJob, queued: bool}
     */
    public function commit(
        ExcelImportJob $job,
        bool $skipErrors,
        User $actor,
        bool $async = false,
        ?Request $request = null,
    ): array {
        if ($job->status !== ExcelImportJob::STATUS_PREVIEWED) {
            throw new HttpResponseException(ApiResponse::error(
                "Import job cannot be committed from status [{$job->status}].",
                422
            ));
        }

        if ($job->error_rows > 0 && ! $skipErrors) {
            throw new HttpResponseException(ApiResponse::error(
                'Validation errors detected. Fix the spreadsheet or pass skip_errors=true to import only valid rows.',
                422,
                ['error_rows' => [$job->error_rows]]
            ));
        }

        if ($job->valid_rows === 0) {
            throw new HttpResponseException(ApiResponse::error('There are no valid rows to import.', 422));
        }

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        if ($async || $job->valid_rows > self::ASYNC_ROW_THRESHOLD) {
            $job->update([
                'status' => ExcelImportJob::STATUS_QUEUED,
                'skipped_rows' => $job->error_rows,
            ]);

            CommitExcelImportJob::dispatch($tenant->id, $job->id, $actor->id);

            return [
                'job' => $job->fresh(),
                'queued' => true,
            ];
        }

        $completed = $this->executeCommit($job, $actor, $request);

        return [
            'job' => $completed,
            'queued' => false,
        ];
    }

    /**
     * Execute staged inserts atomically inside a PostgreSQL transaction and record an immutable audit log.
     */
    public function executeCommit(ExcelImportJob $job, ?User $actor = null, ?Request $request = null): ExcelImportJob
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $job->update([
            'status' => ExcelImportJob::STATUS_PROCESSING,
            'started_at' => now(),
            'error_message' => null,
        ]);

        try {
            $importedCount = DB::connection('pgsql')->transaction(function () use ($job): int {
                $rows = is_array($job->staging_rows) ? $job->staging_rows : [];

                return match ($job->dataset) {
                    'accounts' => $this->insertAccounts($rows),
                    'items' => $this->insertItems($rows),
                    'contacts' => $this->insertContacts($rows),
                    default => 0,
                };
            });

            $job->update([
                'status' => ExcelImportJob::STATUS_COMPLETED,
                'imported_rows' => $importedCount,
                'skipped_rows' => $job->error_rows,
                'completed_at' => now(),
            ]);

            AuditLog::query()->create([
                'tenant_id' => $tenant->id,
                'actor_type' => $actor ? 'tenant_user' : 'system',
                'actor_id' => $actor?->id,
                'event' => 'excel.import.committed',
                'auditable_type' => ExcelImportJob::class,
                'auditable_id' => $job->id,
                'old_values' => null,
                'new_values' => [
                    'dataset' => $job->dataset,
                    'original_filename' => $job->original_filename,
                    'imported_rows' => $importedCount,
                    'skipped_rows' => $job->error_rows,
                ],
                'ip_address' => $request?->ip(),
                'user_agent' => $request?->userAgent(),
                'created_at' => now(),
            ]);

            $this->metricsService->invalidateCache($tenant->id);
        } catch (\Throwable $e) {
            $job->update([
                'status' => ExcelImportJob::STATUS_FAILED,
                'error_message' => mb_substr($e->getMessage(), 0, 1000),
                'completed_at' => now(),
            ]);

            throw $e;
        }

        return $job->fresh();
    }

    /**
     * @param  array<int, mixed>  $headerRow
     * @return array<string, int>
     */
    private function mapHeaderRow(string $dataset, array $headerRow): array
    {
        $aliases = match ($dataset) {
            'accounts' => [
                'code' => ['code', 'account_code', 'الكود', 'رمز الحساب', 'رقم الحساب'],
                'name_ar' => ['name_ar', 'arabic_name', 'الاسم بالعربية', 'اسم الحساب', 'الاسم'],
                'name_en' => ['name_en', 'english_name', 'الاسم بالإنجليزية', 'name'],
                'type' => ['type', 'account_type', 'النوع', 'نوع الحساب'],
                'sub_type' => ['sub_type', 'subtype', 'التصنيف الفرعي'],
                'parent_code' => ['parent_code', 'parent', 'الحساب الأب', 'رمز الحساب الأب'],
                'is_group' => ['is_group', 'group', 'حساب رئيسي'],
                'currency' => ['currency', 'العملة'],
            ],
            'items' => [
                'sku' => ['sku', 'code', 'item_code', 'رمز الصنف', 'الكود'],
                'name_ar' => ['name_ar', 'arabic_name', 'الاسم بالعربية', 'اسم الصنف', 'الاسم'],
                'name_en' => ['name_en', 'english_name', 'الاسم بالإنجليزية', 'name'],
                'type' => ['type', 'item_type', 'النوع'],
                'sale_price' => ['sale_price', 'price', 'سعر البيع', 'السعر'],
                'cost_price' => ['cost_price', 'cost', 'سعر التكلفة', 'التكلفة'],
                'barcode' => ['barcode', 'الباركود'],
                'unit' => ['unit', 'الوحدة'],
                'category_code' => ['category_code', 'category', 'التصنيف', 'كود التصنيف'],
                'tax_code' => ['tax_code', 'tax', 'كود الضريبة', 'الضريبة'],
                'tax_inclusive' => ['tax_inclusive', 'شامل الضريبة'],
                'track_inventory' => ['track_inventory', 'تتبع المخزون'],
                'show_in_pos' => ['show_in_pos', 'إظهار في الكاشير'],
            ],
            'contacts' => [
                'code' => ['code', 'contact_code', 'الكود', 'الرمز'],
                'name_ar' => ['name_ar', 'arabic_name', 'الاسم بالعربية', 'الاسم'],
                'name_en' => ['name_en', 'english_name', 'الاسم بالإنجليزية', 'name'],
                'type' => ['type', 'contact_type', 'النوع'],
                'email' => ['email', 'البريد الإلكتروني', 'البريد'],
                'phone' => ['phone', 'mobile', 'الهاتف', 'الجوال'],
                'vat_number' => ['vat_number', 'vat', 'الرقم الضريبي'],
                'cr_number' => ['cr_number', 'cr', 'السجل التجاري'],
                'payment_terms_days' => ['payment_terms_days', 'payment_terms', 'أيام السداد'],
            ],
            default => [],
        };

        $map = [];
        foreach ($headerRow as $colIndex => $rawHeader) {
            $normalized = mb_strtolower(trim((string) ($rawHeader ?? '')));
            $normalized = str_replace([' ', '-'], '_', $normalized);
            $rawTrim = mb_strtolower(trim((string) ($rawHeader ?? '')));

            foreach ($aliases as $canonical => $variants) {
                if (isset($map[$canonical])) {
                    continue;
                }
                foreach ($variants as $variant) {
                    $vNorm = mb_strtolower(str_replace([' ', '-'], '_', $variant));
                    if ($normalized === $vNorm || $rawTrim === mb_strtolower($variant)) {
                        $map[$canonical] = (int) $colIndex;
                        break 2;
                    }
                }
            }
        }

        return $map;
    }

    /**
     * @param  list<array{row_number: int, cells: array<int, mixed>}>  $dataRows
     * @param  array<string, int>  $map
     * @return array{0: list<array<string, mixed>>, 1: list<array<string, mixed>>, 2: array<string, mixed>}
     */
    private function validateAccountRows(array $dataRows, array $map): array
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $defaultCurrency = $tenant->currency ?: 'SAR';

        $existingCodes = Account::query()->withTrashed()->pluck('id', 'code')->all();
        $seenCodes = [];
        $staged = [];
        $errors = [];

        foreach ($dataRows as $entry) {
            $rowNum = $entry['row_number'];
            $cells = $entry['cells'];
            $rowErrs = [];

            $code = $this->cellStr($cells, $map, 'code');
            $nameAr = $this->cellStr($cells, $map, 'name_ar');
            $nameEn = $this->cellStr($cells, $map, 'name_en') ?: $nameAr;
            $type = mb_strtolower($this->cellStr($cells, $map, 'type'));
            $subType = mb_strtolower($this->cellStr($cells, $map, 'sub_type') ?: 'general');
            $parentCode = $this->cellStr($cells, $map, 'parent_code');
            $isGroup = $this->parseBool($this->cellStr($cells, $map, 'is_group'), false);
            $currency = strtoupper($this->cellStr($cells, $map, 'currency') ?: $defaultCurrency);

            if ($code === '') {
                $rowErrs[] = $this->err($rowNum, 'code', 'required', 'رمز الحساب مطلوب.', 'Account code is required.');
            } elseif (isset($existingCodes[$code])) {
                $rowErrs[] = $this->err($rowNum, 'code', 'duplicate_db', "رمز الحساب [{$code}] موجود مسبقاً.", "Account code [{$code}] already exists.");
            } elseif (isset($seenCodes[$code])) {
                $rowErrs[] = $this->err($rowNum, 'code', 'duplicate_file', "رمز الحساب [{$code}] مكرر داخل الملف.", "Account code [{$code}] is duplicated in file.");
            }

            if ($nameAr === '') {
                $rowErrs[] = $this->err($rowNum, 'name_ar', 'required', 'اسم الحساب بالعربية مطلوب.', 'Arabic account name is required.');
            }

            if (! in_array($type, Account::TYPES, true)) {
                $rowErrs[] = $this->err($rowNum, 'type', 'invalid_enum', 'نوع الحساب غير صحيح (asset/liability/equity/revenue/expense).', 'Invalid account type.');
            }

            if (! in_array($subType, Account::SUB_TYPES, true)) {
                $rowErrs[] = $this->err($rowNum, 'sub_type', 'invalid_enum', "التصنيف الفرعي [{$subType}] غير مدعوم.", "Unsupported sub_type [{$subType}].");
            }

            if ($parentCode !== '' && ! isset($existingCodes[$parentCode]) && ! isset($seenCodes[$parentCode])) {
                $rowErrs[] = $this->err($rowNum, 'parent_code', 'not_found', "الحساب الأب [{$parentCode}] غير موجود.", "Parent account [{$parentCode}] not found.");
            }

            if (strlen($currency) !== 3) {
                $rowErrs[] = $this->err($rowNum, 'currency', 'invalid_format', 'رمز العملة يجب أن يكون 3 أحرف (مثل SAR).', 'Currency must be a 3-letter ISO code.');
            }

            if ($rowErrs !== []) {
                array_push($errors, ...$rowErrs);

                continue;
            }

            $seenCodes[$code] = true;
            $staged[] = [
                'code' => $code,
                'name_ar' => $nameAr,
                'name_en' => $nameEn,
                'type' => $type,
                'sub_type' => $subType,
                'parent_code' => $parentCode !== '' ? $parentCode : null,
                'is_group' => $isGroup,
                'currency' => $currency,
            ];
        }

        return [$staged, $errors, ['dataset' => 'accounts', 'mapped_columns' => array_keys($map)]];
    }

    /**
     * @param  list<array{row_number: int, cells: array<int, mixed>}>  $dataRows
     * @param  array<string, int>  $map
     * @return array{0: list<array<string, mixed>>, 1: list<array<string, mixed>>, 2: array<string, mixed>}
     */
    private function validateItemRows(array $dataRows, array $map): array
    {
        $existingSkus = Item::query()->withTrashed()->pluck('id', 'sku')->all();
        $existingBarcodes = Item::query()->withTrashed()->whereNotNull('barcode')->pluck('id', 'barcode')->all();
        $categoriesByCode = ItemCategory::query()->pluck('id', 'code')->all();
        $taxesByCode = TaxRate::query()->pluck('id', 'code')->all();

        $seenSkus = [];
        $seenBarcodes = [];
        $staged = [];
        $errors = [];

        foreach ($dataRows as $entry) {
            $rowNum = $entry['row_number'];
            $cells = $entry['cells'];
            $rowErrs = [];

            $sku = $this->cellStr($cells, $map, 'sku');
            $nameAr = $this->cellStr($cells, $map, 'name_ar');
            $nameEn = $this->cellStr($cells, $map, 'name_en') ?: $nameAr;
            $type = mb_strtolower($this->cellStr($cells, $map, 'type') ?: Item::TYPE_SERVICE);
            $salePriceRaw = $this->cellStr($cells, $map, 'sale_price');
            $costPriceRaw = $this->cellStr($cells, $map, 'cost_price') ?: '0';
            $barcode = $this->cellStr($cells, $map, 'barcode');
            $unit = $this->cellStr($cells, $map, 'unit') ?: 'unit';
            $categoryCode = $this->cellStr($cells, $map, 'category_code');
            $taxCode = strtoupper($this->cellStr($cells, $map, 'tax_code'));

            if ($sku === '') {
                $rowErrs[] = $this->err($rowNum, 'sku', 'required', 'رمز الصنف (SKU) مطلوب.', 'Item SKU is required.');
            } elseif (isset($existingSkus[$sku])) {
                $rowErrs[] = $this->err($rowNum, 'sku', 'duplicate_db', "رمز الصنف [{$sku}] موجود مسبقاً.", "Item SKU [{$sku}] already exists.");
            } elseif (isset($seenSkus[$sku])) {
                $rowErrs[] = $this->err($rowNum, 'sku', 'duplicate_file', "رمز الصنف [{$sku}] مكرر داخل الملف.", "Item SKU [{$sku}] is duplicated in file.");
            }

            if ($nameAr === '') {
                $rowErrs[] = $this->err($rowNum, 'name_ar', 'required', 'اسم الصنف بالعربية مطلوب.', 'Arabic item name is required.');
            }

            if (! in_array($type, [Item::TYPE_SERVICE, Item::TYPE_PRODUCT], true)) {
                $rowErrs[] = $this->err($rowNum, 'type', 'invalid_enum', 'نوع الصنف يجب أن يكون service أو product.', 'Item type must be service or product.');
            }

            $salePrice = $this->parseNonNegativeDecimal($salePriceRaw);
            if ($salePrice === null) {
                $rowErrs[] = $this->err($rowNum, 'sale_price', 'invalid_number', 'سعر البيع يجب أن يكون رقماً غير سالب.', 'Sale price must be a non-negative number.');
            }

            $costPrice = $this->parseNonNegativeDecimal($costPriceRaw);
            if ($costPrice === null) {
                $rowErrs[] = $this->err($rowNum, 'cost_price', 'invalid_number', 'سعر التكلفة يجب أن يكون رقماً غير سالب.', 'Cost price must be a non-negative number.');
            }

            if ($barcode !== '') {
                if (isset($existingBarcodes[$barcode])) {
                    $rowErrs[] = $this->err($rowNum, 'barcode', 'duplicate_db', "الباركود [{$barcode}] مستخدم لصنف آخر.", "Barcode [{$barcode}] already exists.");
                } elseif (isset($seenBarcodes[$barcode])) {
                    $rowErrs[] = $this->err($rowNum, 'barcode', 'duplicate_file', "الباركود [{$barcode}] مكرر داخل الملف.", "Barcode [{$barcode}] is duplicated in file.");
                }
            }

            if ($categoryCode !== '' && ! isset($categoriesByCode[$categoryCode])) {
                $rowErrs[] = $this->err($rowNum, 'category_code', 'not_found', "كود التصنيف [{$categoryCode}] غير موجود.", "Category code [{$categoryCode}] not found.");
            }

            if ($taxCode !== '' && ! isset($taxesByCode[$taxCode])) {
                $rowErrs[] = $this->err($rowNum, 'tax_code', 'not_found', "كود الضريبة [{$taxCode}] غير موجود.", "Tax code [{$taxCode}] not found.");
            }

            if ($rowErrs !== []) {
                array_push($errors, ...$rowErrs);

                continue;
            }

            $seenSkus[$sku] = true;
            if ($barcode !== '') {
                $seenBarcodes[$barcode] = true;
            }

            $staged[] = [
                'sku' => $sku,
                'name_ar' => $nameAr,
                'name_en' => $nameEn,
                'type' => $type,
                'sale_price' => $salePrice,
                'cost_price' => $costPrice,
                'barcode' => $barcode !== '' ? $barcode : null,
                'unit' => $unit,
                'category_id' => $categoryCode !== '' ? $categoriesByCode[$categoryCode] : null,
                'tax_rate_id' => $taxCode !== '' ? $taxesByCode[$taxCode] : null,
                'tax_inclusive' => $this->parseBool($this->cellStr($cells, $map, 'tax_inclusive'), false),
                'track_inventory' => $this->parseBool($this->cellStr($cells, $map, 'track_inventory'), false),
                'show_in_pos' => $this->parseBool($this->cellStr($cells, $map, 'show_in_pos'), true),
            ];
        }

        return [$staged, $errors, ['dataset' => 'items', 'mapped_columns' => array_keys($map)]];
    }

    /**
     * @param  list<array{row_number: int, cells: array<int, mixed>}>  $dataRows
     * @param  array<string, int>  $map
     * @return array{0: list<array<string, mixed>>, 1: list<array<string, mixed>>, 2: array<string, mixed>}
     */
    private function validateContactRows(array $dataRows, array $map): array
    {
        $existingCodes = Contact::query()->withTrashed()->pluck('id', 'code')->all();
        $seenCodes = [];
        $staged = [];
        $errors = [];

        foreach ($dataRows as $entry) {
            $rowNum = $entry['row_number'];
            $cells = $entry['cells'];
            $rowErrs = [];

            $code = $this->cellStr($cells, $map, 'code');
            $nameAr = $this->cellStr($cells, $map, 'name_ar');
            $nameEn = $this->cellStr($cells, $map, 'name_en') ?: $nameAr;
            $type = mb_strtolower($this->cellStr($cells, $map, 'type') ?: 'customer');
            $email = $this->cellStr($cells, $map, 'email');
            $phone = $this->cellStr($cells, $map, 'phone');
            $vatNumber = $this->cellStr($cells, $map, 'vat_number');
            $crNumber = $this->cellStr($cells, $map, 'cr_number');
            $termsRaw = $this->cellStr($cells, $map, 'payment_terms_days') ?: '0';

            if ($code === '') {
                $rowErrs[] = $this->err($rowNum, 'code', 'required', 'كود الجهة مطلوب.', 'Contact code is required.');
            } elseif (isset($existingCodes[$code])) {
                $rowErrs[] = $this->err($rowNum, 'code', 'duplicate_db', "الكود [{$code}] موجود مسبقاً.", "Contact code [{$code}] already exists.");
            } elseif (isset($seenCodes[$code])) {
                $rowErrs[] = $this->err($rowNum, 'code', 'duplicate_file', "الكود [{$code}] مكرر داخل الملف.", "Contact code [{$code}] is duplicated in file.");
            }

            if ($nameAr === '') {
                $rowErrs[] = $this->err($rowNum, 'name_ar', 'required', 'الاسم بالعربية مطلوب.', 'Arabic name is required.');
            }

            if (! in_array($type, Contact::TYPES, true)) {
                $rowErrs[] = $this->err($rowNum, 'type', 'invalid_enum', 'النوع يجب أن يكون customer أو supplier أو both.', 'Type must be customer, supplier, or both.');
            }

            if ($email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
                $rowErrs[] = $this->err($rowNum, 'email', 'invalid_email', 'صيغة البريد الإلكتروني غير صحيحة.', 'Invalid email address format.');
            }

            if (! ctype_digit($termsRaw)) {
                $rowErrs[] = $this->err($rowNum, 'payment_terms_days', 'invalid_integer', 'أيام السداد يجب أن تكون رقماً صحيحاً غير سالب.', 'Payment terms days must be a non-negative integer.');
            }

            if ($rowErrs !== []) {
                array_push($errors, ...$rowErrs);

                continue;
            }

            $seenCodes[$code] = true;
            $staged[] = [
                'code' => $code,
                'name_ar' => $nameAr,
                'name_en' => $nameEn,
                'type' => $type,
                'email' => $email !== '' ? $email : null,
                'phone' => $phone !== '' ? $phone : null,
                'vat_number' => $vatNumber !== '' ? $vatNumber : null,
                'cr_number' => $crNumber !== '' ? $crNumber : null,
                'payment_terms_days' => (int) $termsRaw,
            ];
        }

        return [$staged, $errors, ['dataset' => 'contacts', 'mapped_columns' => array_keys($map)]];
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     */
    private function insertAccounts(array $rows): int
    {
        $codeToId = Account::query()->pluck('id', 'code')->all();
        $count = 0;

        foreach ($rows as $row) {
            $parentId = ! empty($row['parent_code']) ? ($codeToId[$row['parent_code']] ?? null) : null;

            $created = Account::query()->create([
                'parent_id' => $parentId,
                'code' => $row['code'],
                'name_ar' => $row['name_ar'],
                'name_en' => $row['name_en'],
                'type' => $row['type'],
                'sub_type' => $row['sub_type'],
                'normal_balance' => Account::defaultNormalBalanceForType($row['type']),
                'is_group' => $row['is_group'],
                'is_system' => false,
                'is_active' => true,
                'currency' => $row['currency'],
            ]);

            $codeToId[$created->code] = $created->id;
            $count++;
        }

        return $count;
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     */
    private function insertItems(array $rows): int
    {
        $defaultTaxId = TaxRate::query()->where('is_default', true)->value('id');
        $defaultRevenueId = Account::query()->where('sub_type', 'sales_revenue')->where('is_group', false)->value('id');
        $defaultCogsId = Account::query()->where('sub_type', 'cogs')->where('is_group', false)->value('id');
        $defaultInventoryId = Account::query()->where('sub_type', 'inventory')->where('is_group', false)->value('id');

        $count = 0;
        foreach ($rows as $row) {
            Item::query()->create([
                'category_id' => $row['category_id'],
                'type' => $row['type'],
                'sku' => $row['sku'],
                'barcode' => $row['barcode'],
                'name_ar' => $row['name_ar'],
                'name_en' => $row['name_en'],
                'unit' => $row['unit'],
                'sale_price' => $row['sale_price'],
                'cost_price' => $row['cost_price'],
                'tax_rate_id' => $row['tax_rate_id'] ?? $defaultTaxId,
                'tax_inclusive' => $row['tax_inclusive'],
                'revenue_account_id' => $defaultRevenueId,
                'cogs_account_id' => $row['type'] === Item::TYPE_PRODUCT ? $defaultCogsId : null,
                'inventory_account_id' => $row['track_inventory'] ? $defaultInventoryId : null,
                'track_inventory' => $row['track_inventory'],
                'show_in_pos' => $row['show_in_pos'],
                'is_active' => true,
            ]);
            $count++;
        }

        return $count;
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     */
    private function insertContacts(array $rows): int
    {
        $defaultReceivableId = Account::query()->where('sub_type', 'receivable')->where('is_group', false)->value('id');
        $defaultPayableId = Account::query()->where('sub_type', 'payable')->where('is_group', false)->value('id');

        $count = 0;
        foreach ($rows as $row) {
            Contact::query()->create([
                'type' => $row['type'],
                'code' => $row['code'],
                'name_ar' => $row['name_ar'],
                'name_en' => $row['name_en'],
                'email' => $row['email'],
                'phone' => $row['phone'],
                'vat_number' => $row['vat_number'],
                'cr_number' => $row['cr_number'],
                'payment_terms_days' => $row['payment_terms_days'],
                'receivable_account_id' => in_array($row['type'], ['customer', 'both'], true) ? $defaultReceivableId : null,
                'payable_account_id' => in_array($row['type'], ['supplier', 'both'], true) ? $defaultPayableId : null,
                'is_active' => true,
            ]);
            $count++;
        }

        return $count;
    }

    /**
     * @param  array<int, mixed>  $cells
     * @param  array<string, int>  $map
     */
    private function cellStr(array $cells, array $map, string $key): string
    {
        if (! isset($map[$key])) {
            return '';
        }

        return trim((string) ($cells[$map[$key]] ?? ''));
    }

    private function parseBool(string $value, bool $default): bool
    {
        if ($value === '') {
            return $default;
        }

        $low = mb_strtolower($value);
        if (in_array($low, ['1', 'true', 'yes', 'y', 'نعم'], true)) {
            return true;
        }
        if (in_array($low, ['0', 'false', 'no', 'n', 'لا'], true)) {
            return false;
        }

        return $default;
    }

    private function parseNonNegativeDecimal(string $raw): ?string
    {
        $clean = str_replace([',', ' '], '', trim($raw));
        if ($clean === '' || ! preg_match('/^\d+(\.\d+)?$/', $clean)) {
            return null;
        }

        return bcadd($clean, '0', 4);
    }

    /**
     * @return array<string, mixed>
     */
    private function err(int $row, string $column, string $code, string $messageAr, string $messageEn): array
    {
        return [
            'row' => $row,
            'column' => $column,
            'code' => $code,
            'message_ar' => $messageAr,
            'message_en' => $messageEn,
        ];
    }
}
