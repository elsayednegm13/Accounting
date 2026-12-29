<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PlatformSetting extends Model
{
    use HasUuids;

    public const GROUPS = [
        'branding',
        'cms_hero',
        'cms_features',
        'cms_modules',
        'cms_faq',
        'cms_footer',
        'cms_seo',
        'seo',
        'contact_form',
        'billing',
        'cms_layout',
        'cms_sectors',
        'cms_media',
    ];

    protected $table = 'platform_settings';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'key',
        'group',
        'value_ar',
        'value_en',
        'meta',
        'updated_by',
    ];

    protected $attributes = [
        'value_ar' => '{}',
        'value_en' => '{}',
        'meta' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'value_ar' => 'array',
            'value_en' => 'array',
            'meta' => 'array',
        ];
    }

    public function updatedByAdmin(): BelongsTo
    {
        return $this->belongsTo(SuperAdmin::class, 'updated_by');
    }
}
