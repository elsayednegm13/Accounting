<?php

namespace App\Models;

use App\Core\Tenancy\Traits\BelongsToTenant;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable implements MustVerifyEmail
{
    use BelongsToTenant, HasApiTokens, HasFactory, HasUuids, Notifiable, SoftDeletes;

    public const BRANCH_ACCESS_ALL = 'all';

    public const BRANCH_ACCESS_ASSIGNED = 'assigned';

    public const VALID_BRANCH_ACCESS_MODES = [
        self::BRANCH_ACCESS_ALL,
        self::BRANCH_ACCESS_ASSIGNED,
    ];

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'name',
        'email',
        'password',
        'is_active',
        'locale',
        'theme_preference',
        'default_branch_id',
        'branch_access_mode',
        'phone',
        'job_title',
        'avatar_file_id',
    ];

    protected $attributes = [
        'branch_access_mode' => self::BRANCH_ACCESS_ALL,
    ];

    protected $hidden = [
        'password',
        'pos_pin_hash',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'is_active' => 'boolean',
            'password' => 'hashed',
        ];
    }

    public function defaultBranch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'default_branch_id');
    }

    public function assignedBranches(): BelongsToMany
    {
        return $this->belongsToMany(Branch::class, 'user_branches', 'user_id', 'branch_id')
            ->withPivot(['id', 'tenant_id'])
            ->withTimestamps();
    }

    public function avatarFile(): BelongsTo
    {
        return $this->belongsTo(TenantFile::class, 'avatar_file_id');
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(TenantRole::class, 'tenant_role_user', 'user_id', 'role_id')
            ->withPivot(['id', 'tenant_id'])
            ->withTimestamps();
    }
}
