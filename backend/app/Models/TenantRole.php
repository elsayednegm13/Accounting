<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class TenantRole extends Model
{
    use BelongsToTenant, HasUuids;

    protected $table = 'tenant_roles';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'code',
        'name_ar',
        'name_en',
        'permissions',
        'is_system',
    ];

    protected $attributes = [
        'permissions' => '[]',
        'is_system' => false,
    ];

    protected function casts(): array
    {
        return [
            'permissions' => 'array',
            'is_system' => 'boolean',
        ];
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'tenant_role_user', 'role_id', 'user_id')
            ->withPivot(['id', 'tenant_id'])
            ->withTimestamps();
    }
}
