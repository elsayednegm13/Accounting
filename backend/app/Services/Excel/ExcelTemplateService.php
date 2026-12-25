<?php

namespace App\Services\Excel;

use InvalidArgumentException;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

class ExcelTemplateService
{
    public const DATASETS = ['accounts', 'items', 'contacts'];

    /**
     * Generate a clean RTL-ready .xlsx template workbook with bilingual headers,
     * a valid sample row, and an instructions worksheet.
     */
    public function generateTemplate(string $dataset, string $locale = 'ar'): string
    {
        if (! in_array($dataset, self::DATASETS, true)) {
            throw new InvalidArgumentException("Unsupported template dataset [{$dataset}].");
        }

        $spreadsheet = new Spreadsheet;
        $dataSheet = $spreadsheet->getActiveSheet();
        $dataSheet->setTitle($locale === 'ar' ? 'البيانات' : 'Data');
        $dataSheet->setRightToLeft($locale === 'ar');

        [$headers, $sampleRow, $instructions] = match ($dataset) {
            'accounts' => [
                ['code', 'name_ar', 'name_en', 'type', 'sub_type', 'parent_code', 'is_group', 'currency'],
                ['5190', 'مصروفات تسويق رقمي', 'Digital Marketing Expenses', 'expense', 'general', '5100', 'false', 'SAR'],
                [
                    ['code', 'رمز الحساب (مطلوب وفريد)', 'Unique account code (required)'],
                    ['name_ar', 'اسم الحساب بالعربية (مطلوب)', 'Arabic account name (required)'],
                    ['name_en', 'اسم الحساب بالإنجليزية', 'English account name'],
                    ['type', 'النوع: asset | liability | equity | revenue | expense', 'Type: asset | liability | equity | revenue | expense'],
                    ['sub_type', 'التصنيف الفرعي (افتراضي general)', 'Sub-type (default: general)'],
                    ['parent_code', 'رمز الحساب الأب (اختياري)', 'Parent account code (optional)'],
                    ['is_group', 'حساب رئيسي (true/false)', 'Is group header (true/false)'],
                    ['currency', 'العملة (SAR, AED, ...)', 'Currency ISO code (SAR, AED, ...)'],
                ],
            ],
            'items' => [
                ['sku', 'name_ar', 'name_en', 'type', 'sale_price', 'cost_price', 'barcode', 'unit', 'category_code', 'tax_code', 'tax_inclusive', 'track_inventory', 'show_in_pos'],
                ['SKU-9001', 'باقة استشارة ضريبية', 'Tax Advisory Package', 'service', '750.00', '0.00', '6281000090011', 'service', '', 'VAT15', 'false', 'false', 'true'],
                [
                    ['sku', 'رمز الصنف SKU (مطلوب وفريد)', 'Unique item SKU (required)'],
                    ['name_ar', 'اسم الصنف بالعربية (مطلوب)', 'Arabic item name (required)'],
                    ['name_en', 'اسم الصنف بالإنجليزية', 'English item name'],
                    ['type', 'النوع: service | product', 'Type: service | product'],
                    ['sale_price', 'سعر البيع (رقم >= 0)', 'Sale price (numeric >= 0)'],
                    ['cost_price', 'سعر التكلفة (رقم >= 0)', 'Cost price (numeric >= 0)'],
                    ['barcode', 'الباركود (اختياري وفريد)', 'Barcode (optional, unique)'],
                    ['unit', 'وحدة القياس (unit, hour, kg)', 'Unit of measure'],
                    ['category_code', 'كود التصنيف (إن وجد)', 'Existing category code'],
                    ['tax_code', 'كود الضريبة (مثل VAT15, VAT0)', 'Existing tax code (e.g. VAT15)'],
                    ['tax_inclusive', 'السعر شامل الضريبة (true/false)', 'Tax inclusive (true/false)'],
                    ['track_inventory', 'تتبع المخزون (true/false)', 'Track inventory (true/false)'],
                    ['show_in_pos', 'إظهار في الكاشير (true/false)', 'Show in POS (true/false)'],
                ],
            ],
            'contacts' => [
                ['code', 'name_ar', 'name_en', 'type', 'email', 'phone', 'vat_number', 'cr_number', 'payment_terms_days'],
                ['CUST-9001', 'شركة آفاق الخليج للتقنية', 'Gulf Horizons Tech LLC', 'customer', 'billing@gulfhorizons.sa', '+966500001234', '310123456700003', '1010998877', '30'],
                [
                    ['code', 'كود العميل/المورد (مطلوب وفريد)', 'Unique contact code (required)'],
                    ['name_ar', 'الاسم بالعربية (مطلوب)', 'Arabic name (required)'],
                    ['name_en', 'الاسم بالإنجليزية', 'English name'],
                    ['type', 'النوع: customer | supplier | both', 'Type: customer | supplier | both'],
                    ['email', 'البريد الإلكتروني (اختياري)', 'Email address (optional)'],
                    ['phone', 'رقم الجوال / الهاتف', 'Phone number'],
                    ['vat_number', 'الرقم الضريبي (15 خانة في السعودية)', 'VAT registration number'],
                    ['cr_number', 'رقم السجل التجاري', 'Commercial Registration number'],
                    ['payment_terms_days', 'أيام السداد (رقم صحيح >= 0)', 'Payment terms in days (>= 0)'],
                ],
            ],
        };

        $dataSheet->fromArray($headers, null, 'A1');
        $dataSheet->fromArray($sampleRow, null, 'A2');

        $lastCol = $dataSheet->getHighestColumn();
        $headerRange = "A1:{$lastCol}1";
        $dataSheet->getStyle($headerRange)->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF'], 'size' => 11],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '0F766E']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
        ]);
        $dataSheet->getRowDimension(1)->setRowHeight(24);
        $dataSheet->freezePane('A2');

        foreach (range('A', $lastCol) as $col) {
            $dataSheet->getColumnDimension($col)->setAutoSize(true);
        }

        // Instructions sheet
        $instSheet = $spreadsheet->createSheet();
        $instSheet->setTitle($locale === 'ar' ? 'التعليمات' : 'Instructions');
        $instSheet->setRightToLeft($locale === 'ar');
        $instSheet->fromArray([['Column', 'الوصف (عربي)', 'Description (English)']], null, 'A1');
        $instSheet->fromArray($instructions, null, 'A2');
        $instSheet->getStyle('A1:C1')->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '1E293B']],
        ]);
        foreach (['A', 'B', 'C'] as $col) {
            $instSheet->getColumnDimension($col)->setAutoSize(true);
        }

        $spreadsheet->setActiveSheetIndex(0);

        $writer = new Xlsx($spreadsheet);
        $stream = fopen('php://temp', 'r+b');
        if ($stream === false) {
            throw new InvalidArgumentException('Unable to open temporary stream for Excel template.');
        }

        $writer->save($stream);
        rewind($stream);
        $binary = (string) stream_get_contents($stream);
        fclose($stream);
        $spreadsheet->disconnectWorksheets();

        return $binary;
    }
}
