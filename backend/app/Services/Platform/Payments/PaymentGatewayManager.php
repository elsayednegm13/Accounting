<?php

namespace App\Services\Platform\Payments;

use App\Core\Audit\AuditLogger;
use App\Models\PaymentGateway;
use App\Models\SuperAdmin;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class PaymentGatewayManager
{
    /** @var array<string, PaymentGatewayDriverInterface> */
    private array $drivers;

    public function __construct(
        private readonly AuditLogger $auditLogger,
    ) {
        $this->drivers = [
            PaymentGateway::CODE_MOYASAR => new MoyasarDriver,
            PaymentGateway::CODE_TAP => new TapDriver,
            PaymentGateway::CODE_STRIPE => new StripeDriver,
            PaymentGateway::CODE_PAYTABS => new PayTabsDriver,
            PaymentGateway::CODE_BANK_TRANSFER => new BankTransferDriver,
            PaymentGateway::CODE_SANDBOX => new SandboxDriver,
        ];
    }

    public function driver(string $code): PaymentGatewayDriverInterface
    {
        if (! isset($this->drivers[$code])) {
            throw new InvalidArgumentException("Unsupported payment gateway driver [{$code}].");
        }

        return $this->drivers[$code];
    }

    /**
     * Ensure all 6 canonical payment gateways exist idempotently.
     */
    public function ensureSeededGateways(): void
    {
        $definitions = [
            [
                'code' => PaymentGateway::CODE_SANDBOX,
                'name_ar' => 'الدفع التجريبي الفوري',
                'name_en' => 'Instant Test Checkout',
                'description_ar' => 'محاكاة فورية لإتمام الدفع وتأسيس الشركة للاختبار والعرض التوضيحي.',
                'description_en' => 'Instant simulated payment for testing and product demonstrations.',
                'is_enabled' => true,
                'is_default' => true,
                'mode' => PaymentGateway::MODE_SANDBOX,
                'supported_currencies' => ['SAR', 'AED', 'KWD', 'BHD', 'QAR', 'OMR', 'USD'],
                'public_config' => ['label_ar' => 'تأكيد فوري بدون خصم فعلي', 'label_en' => 'Instant approval with no real charge'],
                'sort_order' => 1,
            ],
            [
                'code' => PaymentGateway::CODE_BANK_TRANSFER,
                'name_ar' => 'التحويل البنكي المباشر',
                'name_en' => 'Direct Bank Transfer',
                'description_ar' => 'تحويل مباشر إلى الحساب البنكي للمنصة مع إرفاق إيصال التحويل للمراجعة والاعتماد.',
                'description_en' => 'Direct bank transfer to our corporate account with receipt upload for approval.',
                'is_enabled' => true,
                'is_default' => false,
                'mode' => PaymentGateway::MODE_LIVE,
                'supported_currencies' => ['SAR', 'AED', 'USD'],
                'public_config' => [
                    'bank_name_ar' => 'مصرف الراجحي',
                    'bank_name_en' => 'Al Rajhi Bank',
                    'account_name_ar' => 'منصة المحاسبة السحابية',
                    'account_name_en' => 'Accounting Cloud Platform',
                    'iban' => 'SA0380000000608010167519',
                    'account_number' => '608010167519',
                    'swift' => 'RJHISARI',
                ],
                'sort_order' => 2,
            ],
            [
                'code' => PaymentGateway::CODE_MOYASAR,
                'name_ar' => 'مُيسّر (مدى / Apple Pay / البطاقات)',
                'name_en' => 'Moyasar (Mada / Apple Pay / Cards)',
                'description_ar' => 'بوابة الدفع السعودية الرائدة لقبول بطاقات مدى وApple Pay وفيزا وماستركارد.',
                'description_en' => 'Leading Saudi payment gateway for Mada, Apple Pay, Visa, and Mastercard.',
                'is_enabled' => false,
                'is_default' => false,
                'mode' => PaymentGateway::MODE_SANDBOX,
                'supported_currencies' => ['SAR'],
                'public_config' => ['publishable_key' => ''],
                'sort_order' => 3,
            ],
            [
                'code' => PaymentGateway::CODE_TAP,
                'name_ar' => 'تاب للمدفوعات (Tap Payments)',
                'name_en' => 'Tap Payments',
                'description_ar' => 'حلول دفع خليجية موحدة تدعم مدى وكي نت وبنفت والبطاقات العالمية.',
                'description_en' => 'Unified GCC payments supporting Mada, KNET, Benefit, and global cards.',
                'is_enabled' => false,
                'is_default' => false,
                'mode' => PaymentGateway::MODE_SANDBOX,
                'supported_currencies' => ['SAR', 'AED', 'KWD', 'BHD', 'QAR', 'OMR'],
                'public_config' => ['publishable_key' => ''],
                'sort_order' => 4,
            ],
            [
                'code' => PaymentGateway::CODE_STRIPE,
                'name_ar' => 'سترايب (Stripe)',
                'name_en' => 'Stripe',
                'description_ar' => 'قبول المدفوعات والاشتراكات العالمية ببطاقات الائتمان وApple Pay.',
                'description_en' => 'Global card payments and recurring subscription billing.',
                'is_enabled' => false,
                'is_default' => false,
                'mode' => PaymentGateway::MODE_SANDBOX,
                'supported_currencies' => ['SAR', 'AED', 'USD'],
                'public_config' => ['publishable_key' => ''],
                'sort_order' => 5,
            ],
            [
                'code' => PaymentGateway::CODE_PAYTABS,
                'name_ar' => 'باي تابس (PayTabs)',
                'name_en' => 'PayTabs',
                'description_ar' => 'بوابة دفع إقليمية معتمدة للشركات في السعودية والشرق الأوسط.',
                'description_en' => 'Regional payment processor for Saudi Arabia and MENA merchants.',
                'is_enabled' => false,
                'is_default' => false,
                'mode' => PaymentGateway::MODE_SANDBOX,
                'supported_currencies' => ['SAR', 'AED', 'BHD', 'OMR', 'USD'],
                'public_config' => ['profile_id' => ''],
                'sort_order' => 6,
            ],
        ];

        foreach ($definitions as $def) {
            PaymentGateway::query()->firstOrCreate(
                ['code' => $def['code']],
                $def
            );
        }
    }

    /**
     * Return all gateways for Super Admin management (secrets are strictly masked).
     *
     * @return list<array<string, mixed>>
     */
    public function listForAdmin(): array
    {
        $this->ensureSeededGateways();

        return PaymentGateway::query()
            ->orderBy('sort_order')
            ->get()
            ->map(fn (PaymentGateway $gw): array => $this->toAdminArray($gw))
            ->values()
            ->all();
    }

    /**
     * Return ONLY enabled gateways and sanitized public_config for public checkout.
     *
     * @return list<array<string, mixed>>
     */
    public function listPublicOptions(): array
    {
        $this->ensureSeededGateways();

        return PaymentGateway::query()
            ->where('is_enabled', true)
            ->orderByDesc('is_default')
            ->orderBy('sort_order')
            ->get()
            ->map(function (PaymentGateway $gw): array {
                $safePublicConfig = $this->sanitizePublicConfig($gw->public_config ?? []);

                return [
                    'code' => $gw->code,
                    'name_ar' => $gw->name_ar,
                    'name_en' => $gw->name_en,
                    'description_ar' => $gw->description_ar,
                    'description_en' => $gw->description_en,
                    'is_default' => (bool) $gw->is_default,
                    'mode' => $gw->mode,
                    'supported_currencies' => $gw->supported_currencies ?? ['SAR'],
                    'public_config' => $safePublicConfig,
                ];
            })
            ->values()
            ->all();
    }

    /**
     * Update a gateway configuration and encrypt its secret credentials.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function updateGateway(string $code, array $data, SuperAdmin $actor, ?Request $request = null): array
    {
        $this->ensureSeededGateways();

        /** @var PaymentGateway $gateway */
        $gateway = DB::connection('pgsql')->transaction(function () use ($code, $data, $actor, $request): PaymentGateway {
            /** @var PaymentGateway $gw */
            $gw = PaymentGateway::query()->where('code', $code)->firstOrFail();

            if (! empty($data['is_default'])) {
                PaymentGateway::query()->where('id', '!=', $gw->id)->update(['is_default' => false]);
            }

            $existingCreds = $gw->decryptedCredentials();
            $mergedCreds = $existingCreds;

            if (is_array($data['credentials'] ?? null)) {
                foreach ($data['credentials'] as $k => $v) {
                    if (is_string($k) && $v !== null && trim((string) $v) !== '') {
                        $mergedCreds[$k] = trim((string) $v);
                    }
                }
            }

            foreach (['secret_key', 'webhook_secret', 'server_key', 'client_key'] as $directSecret) {
                if (array_key_exists($directSecret, $data) && $data[$directSecret] !== null && trim((string) $data[$directSecret]) !== '') {
                    $mergedCreds[$directSecret] = trim((string) $data[$directSecret]);
                }
            }

            $publicConfig = is_array($gw->public_config) ? $gw->public_config : [];
            if (is_array($data['public_config'] ?? null)) {
                $publicConfig = array_merge($publicConfig, $this->sanitizePublicConfig($data['public_config']));
            }

            $gw->fill([
                'name_ar' => isset($data['name_ar']) ? trim((string) $data['name_ar']) : $gw->name_ar,
                'name_en' => isset($data['name_en']) ? trim((string) $data['name_en']) : $gw->name_en,
                'description_ar' => array_key_exists('description_ar', $data) ? $data['description_ar'] : $gw->description_ar,
                'description_en' => array_key_exists('description_en', $data) ? $data['description_en'] : $gw->description_en,
                'is_enabled' => array_key_exists('is_enabled', $data) ? (bool) $data['is_enabled'] : $gw->is_enabled,
                'is_default' => array_key_exists('is_default', $data) ? (bool) $data['is_default'] : $gw->is_default,
                'mode' => isset($data['mode']) ? (string) $data['mode'] : $gw->mode,
                'supported_currencies' => is_array($data['supported_currencies'] ?? null)
                    ? array_values($data['supported_currencies'])
                    : $gw->supported_currencies,
                'public_config' => $publicConfig,
                'updated_by' => $actor->id,
            ]);

            $gw->setEncryptedCredentials($mergedCreds);
            $gw->save();

            $this->auditLogger->record(
                event: 'platform.payment_gateway.updated',
                actor: $actor,
                auditable: $gw,
                newValues: [
                    'code' => $gw->code,
                    'is_enabled' => $gw->is_enabled,
                    'is_default' => $gw->is_default,
                    'mode' => $gw->mode,
                    'has_secret_key' => ! empty($mergedCreds['secret_key']) || ! empty($mergedCreds['server_key']),
                    'has_webhook_secret' => ! empty($mergedCreds['webhook_secret']),
                ],
                request: $request,
                tenantId: null,
            );

            return $gw->fresh() ?? $gw;
        });

        return $this->toAdminArray($gateway);
    }

    /**
     * @return array<string, mixed>
     */
    public function toAdminArray(PaymentGateway $gw): array
    {
        $creds = $gw->decryptedCredentials();
        $secretKey = (string) ($creds['secret_key'] ?? $creds['server_key'] ?? '');
        $webhookSecret = (string) ($creds['webhook_secret'] ?? '');

        return [
            'id' => $gw->id,
            'code' => $gw->code,
            'name_ar' => $gw->name_ar,
            'name_en' => $gw->name_en,
            'description_ar' => $gw->description_ar,
            'description_en' => $gw->description_en,
            'is_enabled' => (bool) $gw->is_enabled,
            'is_default' => (bool) $gw->is_default,
            'mode' => $gw->mode,
            'supported_currencies' => $gw->supported_currencies ?? ['SAR'],
            'public_config' => $this->sanitizePublicConfig($gw->public_config ?? []),
            'has_secret_key' => $secretKey !== '',
            'secret_key_preview' => $secretKey !== '' ? $this->maskSecret($secretKey) : null,
            'has_webhook_secret' => $webhookSecret !== '',
            'webhook_secret_preview' => $webhookSecret !== '' ? $this->maskSecret($webhookSecret) : null,
            'sort_order' => $gw->sort_order,
            'updated_at' => $gw->updated_at?->toIso8601String(),
        ];
    }

    /**
     * Strip any secret-looking keys if mistakenly passed inside public_config.
     *
     * @param  array<string, mixed>  $config
     * @return array<string, mixed>
     */
    private function sanitizePublicConfig(array $config): array
    {
        $blocked = ['secret_key', 'webhook_secret', 'server_key', 'api_secret', 'password', 'private_key'];
        $clean = [];
        foreach ($config as $key => $value) {
            if (! is_string($key)) {
                continue;
            }
            if (in_array(strtolower($key), $blocked, true)) {
                continue;
            }
            $clean[$key] = $value;
        }

        return $clean;
    }

    private function maskSecret(string $secret): string
    {
        $len = strlen($secret);
        if ($len <= 8) {
            return str_repeat('*', max(4, $len));
        }

        return substr($secret, 0, 4).'****'.substr($secret, -4);
    }
}
