<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Crypt;

class PaymentGateway extends Model
{
    use HasUuids;

    public const CODE_MOYASAR = 'moyasar';

    public const CODE_TAP = 'tap';

    public const CODE_STRIPE = 'stripe';

    public const CODE_PAYTABS = 'paytabs';

    public const CODE_BANK_TRANSFER = 'bank_transfer';

    public const CODE_SANDBOX = 'sandbox';

    public const VALID_CODES = [
        self::CODE_MOYASAR,
        self::CODE_TAP,
        self::CODE_STRIPE,
        self::CODE_PAYTABS,
        self::CODE_BANK_TRANSFER,
        self::CODE_SANDBOX,
    ];

    public const MODE_SANDBOX = 'sandbox';

    public const MODE_LIVE = 'live';

    public const VALID_MODES = [
        self::MODE_SANDBOX,
        self::MODE_LIVE,
    ];

    protected $table = 'payment_gateways';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'code',
        'name_ar',
        'name_en',
        'description_ar',
        'description_en',
        'is_enabled',
        'is_default',
        'mode',
        'supported_currencies',
        'public_config',
        'credentials_encrypted',
        'sort_order',
        'updated_by',
    ];

    protected $hidden = [
        'credentials_encrypted',
    ];

    protected $attributes = [
        'is_enabled' => false,
        'is_default' => false,
        'mode' => self::MODE_SANDBOX,
        'supported_currencies' => '["SAR"]',
        'public_config' => '{}',
        'sort_order' => 0,
    ];

    protected function casts(): array
    {
        return [
            'is_enabled' => 'boolean',
            'is_default' => 'boolean',
            'supported_currencies' => 'array',
            'public_config' => 'array',
            'sort_order' => 'integer',
        ];
    }

    public function updatedByAdmin(): BelongsTo
    {
        return $this->belongsTo(SuperAdmin::class, 'updated_by');
    }

    /**
     * Decrypt credentials JSON safely (never exposed directly in JSON responses).
     *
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
     * Encrypt and store secret credentials JSON.
     *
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
