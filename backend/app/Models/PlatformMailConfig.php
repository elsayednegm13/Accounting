<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Crypt;

class PlatformMailConfig extends Model
{
    use HasUuids;

    public const DRIVER_RESEND = 'resend';

    public const DRIVER_SMTP = 'smtp';

    public const DRIVER_LOG = 'log';

    public const VALID_DRIVERS = [
        self::DRIVER_RESEND,
        self::DRIVER_SMTP,
        self::DRIVER_LOG,
    ];

    protected $table = 'platform_mail_configs';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'driver',
        'is_active',
        'from_name',
        'from_email',
        'reply_to_email',
        'domain_name',
        'domain_verified',
        'credentials_encrypted',
        'last_tested_at',
        'last_test_status',
        'last_test_message',
        'updated_by',
    ];

    protected $hidden = [
        'credentials_encrypted',
    ];

    protected $attributes = [
        'driver' => self::DRIVER_RESEND,
        'is_active' => false,
        'domain_verified' => false,
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'domain_verified' => 'boolean',
            'last_tested_at' => 'datetime',
        ];
    }

    public function updatedByAdmin(): BelongsTo
    {
        return $this->belongsTo(SuperAdmin::class, 'updated_by');
    }

    /**
     * @return array<string, mixed>
     */
    public function decryptedCredentials(): array
    {
        if (empty($this->credentials_encrypted)) {
            return [];
        }

        try {
            $json = Crypt::decryptString($this->credentials_encrypted);
            $decoded = json_decode($json, true);

            return is_array($decoded) ? $decoded : [];
        } catch (\Throwable) {
            return [];
        }
    }

    /**
     * @param  array<string, mixed>  $credentials
     */
    public function setEncryptedCredentials(array $credentials): void
    {
        $filtered = array_filter(
            $credentials,
            static fn ($v): bool => $v !== null && $v !== ''
        );

        $this->credentials_encrypted = $filtered === []
            ? null
            : Crypt::encryptString(json_encode($filtered, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}');
    }
}
