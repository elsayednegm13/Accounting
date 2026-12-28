<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class TenantFile extends Model
{
    use BelongsToTenant, HasUuids, SoftDeletes;

    public const CATEGORIES = ['logo', 'avatar', 'chat', 'chatter', 'document'];

    protected $table = 'tenant_files';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'uploaded_by',
        'disk',
        'path',
        'original_name',
        'mime_type',
        'size_bytes',
        'category',
        'sha256',
    ];

    protected $hidden = [
        'disk',
    ];

    protected $attributes = [
        'disk' => 'local_private',
    ];

    protected function casts(): array
    {
        return [
            'size_bytes' => 'integer',
        ];
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
