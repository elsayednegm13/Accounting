<?php

namespace App\Services\Print;

use App\Models\PrintTemplate;
use App\Models\Tenant;

class PrintTemplatePresetService
{
    /**
     * Ensure all 4 system default print templates exist idempotently for the current TenantContext.
     */
    public function ensureDefaultsForCurrentTenant(Tenant $tenant): void
    {
        $primary = (string) (data_get($tenant->branding, 'primary_color') ?: '#0F766E');

        foreach ($this->defaultDefinitions($primary) as $def) {
            $exists = PrintTemplate::query()
                ->withTrashed()
                ->where('code', $def['code'])
                ->exists();

            if ($exists) {
                continue;
            }

            $hasDefaultForType = PrintTemplate::query()
                ->where('document_type', $def['document_type'])
                ->where('is_default', true)
                ->exists();

            PrintTemplate::query()->create(array_merge($def, [
                'is_default' => ! $hasDefaultForType,
                'is_system' => true,
            ]));
        }
    }

    /**
     * Built-in editable presets available in the Drag & Drop Print Studio.
     *
     * @return list<array<string, mixed>>
     */
    public function defaultDefinitions(string $primaryColor = '#0F766E'): array
    {
        return [
            [
                'document_type' => PrintTemplate::DOC_INVOICE_A4,
                'code' => 'SYS-INV-A4-ZATCA',
                'name_ar' => 'فاتورة ضريبية ZATCA كلاسيكية (A4)',
                'name_en' => 'Classic ZATCA Tax Invoice (A4)',
                'preset_key' => 'classic_zatca',
                'paper_size' => 'A4',
                'orientation' => 'portrait',
                'language_mode' => 'bilingual',
                'schema_json' => [
                    'theme' => [
                        'primary_color' => $primaryColor,
                        'font_size_px' => 12,
                        'header_align' => 'start',
                        'show_borders' => true,
                    ],
                    'blocks' => [
                        [
                            'id' => 'blk-header',
                            'type' => 'company_header',
                            'visible' => true,
                            'props' => ['show_logo' => true, 'show_vat' => true, 'show_cr' => true, 'show_address' => true],
                        ],
                        [
                            'id' => 'blk-doc-meta',
                            'type' => 'document_meta',
                            'visible' => true,
                            'props' => ['show_hijri' => true, 'show_due_date' => true, 'show_zatca_icv' => true],
                        ],
                        [
                            'id' => 'blk-customer',
                            'type' => 'customer_info',
                            'visible' => true,
                            'props' => ['show_vat' => true, 'show_phone' => true, 'show_address' => true],
                        ],
                        [
                            'id' => 'blk-lines',
                            'type' => 'items_table',
                            'visible' => true,
                            'props' => [
                                'columns' => ['description', 'quantity', 'unit_price', 'discount', 'tax_rate', 'tax_amount', 'total'],
                            ],
                        ],
                        [
                            'id' => 'blk-totals-qr',
                            'type' => 'totals_and_qr',
                            'visible' => true,
                            'props' => ['show_qr' => true, 'qr_size' => 136, 'show_paid_balance' => true],
                        ],
                        [
                            'id' => 'blk-bank',
                            'type' => 'bank_details',
                            'visible' => true,
                            'props' => ['title_ar' => 'بيانات التحويل البنكي', 'title_en' => 'Bank Transfer Details', 'iban' => '', 'bank_name' => ''],
                        ],
                        [
                            'id' => 'blk-stamp',
                            'type' => 'stamp_and_signature',
                            'visible' => true,
                            'props' => ['show_stamp' => true, 'show_signature' => true],
                        ],
                        [
                            'id' => 'blk-footer',
                            'type' => 'footer_notes',
                            'visible' => true,
                            'props' => [
                                'text_ar' => 'شكراً لتعاملكم معنا — هذه الفاتورة صادرة إلكترونياً وفق متطلبات هيئة الزكاة والضريبة والجمارك.',
                                'text_en' => 'Thank you for your business — Electronically generated per ZATCA e-invoicing standards.',
                            ],
                        ],
                    ],
                ],
            ],
            [
                'document_type' => PrintTemplate::DOC_QUOTE_A4,
                'code' => 'SYS-QT-A4-MODERN',
                'name_ar' => 'عرض سعر عصري ثنائي اللغة (A4)',
                'name_en' => 'Modern Bilingual Quote (A4)',
                'preset_key' => 'modern_minimal',
                'paper_size' => 'A4',
                'orientation' => 'portrait',
                'language_mode' => 'bilingual',
                'schema_json' => [
                    'theme' => [
                        'primary_color' => $primaryColor,
                        'font_size_px' => 12,
                        'header_align' => 'start',
                        'show_borders' => false,
                    ],
                    'blocks' => [
                        ['id' => 'blk-header', 'type' => 'company_header', 'visible' => true, 'props' => ['show_logo' => true, 'show_vat' => true, 'show_cr' => true]],
                        ['id' => 'blk-doc-meta', 'type' => 'document_meta', 'visible' => true, 'props' => ['show_hijri' => false, 'show_due_date' => true]],
                        ['id' => 'blk-customer', 'type' => 'customer_info', 'visible' => true, 'props' => ['show_vat' => true, 'show_phone' => true]],
                        ['id' => 'blk-lines', 'type' => 'items_table', 'visible' => true, 'props' => ['columns' => ['description', 'quantity', 'unit_price', 'tax_rate', 'total']]],
                        ['id' => 'blk-totals', 'type' => 'totals_and_qr', 'visible' => true, 'props' => ['show_qr' => false, 'show_paid_balance' => false]],
                        ['id' => 'blk-stamp', 'type' => 'stamp_and_signature', 'visible' => true, 'props' => ['show_stamp' => true, 'show_signature' => true]],
                        ['id' => 'blk-footer', 'type' => 'footer_notes', 'visible' => true, 'props' => ['text_ar' => 'عرض السعر صالح حتى تاريخ الانتهاء الموضح أعلاه.', 'text_en' => 'This quotation is valid until the expiry date shown above.']],
                    ],
                ],
            ],
            [
                'document_type' => PrintTemplate::DOC_THERMAL_80MM,
                'code' => 'SYS-POS-80MM-STD',
                'name_ar' => 'إيصال كاشير حراري قياسي (80mm)',
                'name_en' => 'Standard Thermal Receipt (80mm)',
                'preset_key' => 'thermal_standard',
                'paper_size' => '80mm',
                'orientation' => 'portrait',
                'language_mode' => 'bilingual',
                'schema_json' => [
                    'theme' => [
                        'primary_color' => '#111827',
                        'font_size_px' => 11,
                        'header_align' => 'center',
                        'show_borders' => true,
                    ],
                    'blocks' => [
                        ['id' => 'blk-header', 'type' => 'company_header', 'visible' => true, 'props' => ['show_logo' => true, 'show_vat' => true, 'show_cr' => false]],
                        ['id' => 'blk-doc-meta', 'type' => 'document_meta', 'visible' => true, 'props' => ['show_table' => true]],
                        ['id' => 'blk-lines', 'type' => 'items_table', 'visible' => true, 'props' => ['columns' => ['description', 'quantity', 'total']]],
                        ['id' => 'blk-totals-qr', 'type' => 'totals_and_qr', 'visible' => true, 'props' => ['show_qr' => true, 'qr_size' => 144, 'show_payments' => true]],
                        ['id' => 'blk-footer', 'type' => 'footer_notes', 'visible' => true, 'props' => ['text_ar' => 'شكراً لزيارتكم — نرحب بكم دائماً', 'text_en' => 'Thank you for visiting us!']],
                    ],
                ],
            ],
            [
                'document_type' => PrintTemplate::DOC_REPORT_A4,
                'code' => 'SYS-RPT-A4-EXEC',
                'name_ar' => 'تقرير مالي تنفيذي (A4)',
                'name_en' => 'Executive Financial Report (A4)',
                'preset_key' => 'executive_compact',
                'paper_size' => 'A4',
                'orientation' => 'portrait',
                'language_mode' => 'bilingual',
                'schema_json' => [
                    'theme' => [
                        'primary_color' => $primaryColor,
                        'font_size_px' => 11,
                        'header_align' => 'start',
                        'show_borders' => true,
                    ],
                    'blocks' => [
                        ['id' => 'blk-header', 'type' => 'company_header', 'visible' => true, 'props' => ['show_logo' => true, 'show_vat' => true, 'show_cr' => true]],
                        ['id' => 'blk-report-body', 'type' => 'report_tables', 'visible' => true, 'props' => ['show_kpis' => true]],
                        ['id' => 'blk-stamp', 'type' => 'stamp_and_signature', 'visible' => true, 'props' => ['show_stamp' => true, 'show_signature' => true]],
                        ['id' => 'blk-footer', 'type' => 'footer_notes', 'visible' => true, 'props' => ['text_ar' => 'تقرير محاسبي مستخرج آلياً من دفتر الأستاذ العام.', 'text_en' => 'Financial statement generated automatically from General Ledger.']],
                    ],
                ],
            ],
        ];
    }
}
