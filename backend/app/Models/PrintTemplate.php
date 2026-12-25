<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class PrintTemplate extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    public const DOC_INVOICE_A4 = 'invoice_a4';

    public const DOC_QUOTE_A4 = 'quote_a4';

    public const DOC_THERMAL_80MM = 'thermal_receipt_80mm';

    public const DOC_REPORT_A4 = 'financial_report_a4';

    public const DOCUMENT_TYPES = [
        self::DOC_INVOICE_A4,
        self::DOC_QUOTE_A4,
        self::DOC_THERMAL_80MM,
        self::DOC_REPORT_A4,
    ];

    public const PRESET_KEYS = [
        'classic_zatca',
        'modern_minimal',
        'executive_compact',
        'thermal_standard',
    ];

    public const PAPER_SIZES = ['A4', '80mm', '58mm'];

    public const ORIENTATIONS = ['portrait', 'landscape'];

    public const LANGUAGE_MODES = ['bilingual', 'ar', 'en'];

    protected $table = 'print_templates';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'document_type',
        'code',
        'name_ar',
        'name_en',
        'preset_key',
        'paper_size',
        'orientation',
        'language_mode',
        'is_default',
        'is_system',
        'schema_json',
        'stamp_file_id',
        'signature_file_id',
        'created_by',
        'updated_by',
    ];

    protected $attributes = [
        'preset_key' => 'classic_zatca',
        'paper_size' => 'A4',
        'orientation' => 'portrait',
        'language_mode' => 'bilingual',
        'is_default' => false,
        'is_system' => false,
        'schema_json' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'is_default' => 'boolean',
            'is_system' => 'boolean',
            'schema_json' => 'array',
        ];
    }

    public function stampFile(): BelongsTo
    {
        return $this->belongsTo(TenantFile::class, 'stamp_file_id');
    }

    public function signatureFile(): BelongsTo
    {
        return $this->belongsTo(TenantFile::class, 'signature_file_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
