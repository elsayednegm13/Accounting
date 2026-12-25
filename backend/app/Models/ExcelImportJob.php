<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExcelImportJob extends Model
{
    use BelongsToTenant, HasUuids;

    public const DATASETS = ['accounts', 'items', 'contacts'];

    public const STATUS_PREVIEWED = 'previewed';

    public const STATUS_QUEUED = 'queued';

    public const STATUS_PROCESSING = 'processing';

    public const STATUS_COMPLETED = 'completed';

    public const STATUS_FAILED = 'failed';

    protected $table = 'excel_import_jobs';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'created_by',
        'dataset',
        'file_id',
        'original_filename',
        'status',
        'total_rows',
        'valid_rows',
        'error_rows',
        'imported_rows',
        'skipped_rows',
        'validation_summary',
        'row_errors',
        'staging_rows',
        'started_at',
        'completed_at',
        'error_message',
    ];

    protected $hidden = [
        'staging_rows',
    ];

    protected $attributes = [
        'status' => self::STATUS_PREVIEWED,
        'total_rows' => 0,
        'valid_rows' => 0,
        'error_rows' => 0,
        'imported_rows' => 0,
        'skipped_rows' => 0,
        'validation_summary' => '{}',
        'row_errors' => '[]',
        'staging_rows' => '[]',
    ];

    protected function casts(): array
    {
        return [
            'total_rows' => 'integer',
            'valid_rows' => 'integer',
            'error_rows' => 'integer',
            'imported_rows' => 'integer',
            'skipped_rows' => 'integer',
            'validation_summary' => 'array',
            'row_errors' => 'array',
            'staging_rows' => 'array',
            'started_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function file(): BelongsTo
    {
        return $this->belongsTo(TenantFile::class, 'file_id');
    }
}
