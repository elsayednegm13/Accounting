<?php

namespace App\Services\Platform;

use App\Core\Audit\AuditLogger;
use App\Mail\PlatformTestMail;
use App\Models\EmailDeliveryLog;
use App\Models\PlatformMailConfig;
use App\Models\SuperAdmin;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Mail;
use Throwable;

class PlatformMailService
{
    public function __construct(
        private readonly AuditLogger $auditLogger,
    ) {}

    public function getConfig(): PlatformMailConfig
    {
        /** @var PlatformMailConfig|null $config */
        $config = PlatformMailConfig::query()->first();
        if ($config !== null) {
            return $config;
        }

        return PlatformMailConfig::query()->create([
            'driver' => PlatformMailConfig::DRIVER_RESEND,
            'is_active' => false,
            'from_name' => (string) config('mail.from.name', PlatformCacheService::DEFAULT_BRAND_NAME_EN),
            'from_email' => (string) config('mail.from.address', 'noreply@store-accura.com'),
            'reply_to_email' => PlatformCacheService::DEFAULT_SUPPORT_EMAIL,
            'domain_name' => (string) config('tenancy.base_domain', 'store-accura.com'),
            'domain_verified' => false,
        ]);
    }

    /**
     * Mask secret credentials so raw API keys or SMTP passwords are never returned by API.
     *
     * @return array<string, mixed>
     */
    public function toSafeArray(PlatformMailConfig $config): array
    {
        $creds = $config->decryptedCredentials();
        $apiKey = isset($creds['resend_api_key']) && is_string($creds['resend_api_key'])
            ? $creds['resend_api_key']
            : '';
        $smtpPassword = isset($creds['smtp_password']) && is_string($creds['smtp_password'])
            ? $creds['smtp_password']
            : '';

        return [
            'id' => $config->id,
            'driver' => $config->driver,
            'is_active' => (bool) $config->is_active,
            'from_name' => $config->from_name,
            'from_email' => $config->from_email,
            'reply_to_email' => $config->reply_to_email,
            'domain_name' => $config->domain_name,
            'domain_verified' => (bool) $config->domain_verified,
            'has_api_key' => $apiKey !== '',
            'api_key_preview' => $apiKey !== '' ? $this->maskSecret($apiKey) : null,
            'smtp_host' => $creds['smtp_host'] ?? null,
            'smtp_port' => $creds['smtp_port'] ?? null,
            'smtp_username' => $creds['smtp_username'] ?? null,
            'has_smtp_password' => $smtpPassword !== '',
            'last_tested_at' => $config->last_tested_at?->toIso8601String(),
            'last_test_status' => $config->last_test_status,
            'last_test_message' => $config->last_test_message,
            'updated_at' => $config->updated_at?->toIso8601String(),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function updateConfig(array $data, SuperAdmin $actor, ?Request $request = null): PlatformMailConfig
    {
        $config = $this->getConfig();
        $existingCreds = $config->decryptedCredentials();

        $newCreds = $existingCreds;
        if (array_key_exists('resend_api_key', $data) && is_string($data['resend_api_key']) && trim($data['resend_api_key']) !== '') {
            $newCreds['resend_api_key'] = trim($data['resend_api_key']);
        }
        foreach (['smtp_host', 'smtp_port', 'smtp_username', 'smtp_password'] as $field) {
            if (array_key_exists($field, $data) && $data[$field] !== null && trim((string) $data[$field]) !== '') {
                $newCreds[$field] = trim((string) $data[$field]);
            }
        }

        $config->fill([
            'driver' => (string) ($data['driver'] ?? $config->driver),
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : $config->is_active,
            'from_name' => trim((string) ($data['from_name'] ?? $config->from_name)),
            'from_email' => strtolower(trim((string) ($data['from_email'] ?? $config->from_email))),
            'reply_to_email' => array_key_exists('reply_to_email', $data)
                ? (trim((string) $data['reply_to_email']) !== '' ? strtolower(trim((string) $data['reply_to_email'])) : null)
                : $config->reply_to_email,
            'domain_name' => array_key_exists('domain_name', $data)
                ? (trim((string) $data['domain_name']) !== '' ? strtolower(trim((string) $data['domain_name'])) : null)
                : $config->domain_name,
            'domain_verified' => array_key_exists('domain_verified', $data)
                ? (bool) $data['domain_verified']
                : $config->domain_verified,
            'updated_by' => $actor->id,
        ]);

        $config->setEncryptedCredentials($newCreds);
        $config->save();

        $this->auditLogger->record(
            event: 'platform.mail_config.updated',
            actor: $actor,
            auditable: $config,
            newValues: [
                'driver' => $config->driver,
                'is_active' => $config->is_active,
                'from_email' => $config->from_email,
                'domain_name' => $config->domain_name,
                'has_api_key' => ! empty($newCreds['resend_api_key']),
            ],
            request: $request,
            tenantId: null,
        );

        return $config->fresh() ?? $config;
    }

    /**
     * Dynamically apply persisted mail config outside automated testing so Mail::fake() stays intact.
     */
    public function applyRuntimeConfig(): string
    {
        $config = PlatformMailConfig::query()->first();
        $effectiveDriver = $config?->is_active
            ? $config->driver
            : (string) config('mail.default', 'smtp');

        if ($config === null || ! $config->is_active || app()->environment('testing')) {
            return $effectiveDriver;
        }

        $creds = $config->decryptedCredentials();
        Config::set('mail.from.name', $config->from_name);
        Config::set('mail.from.address', $config->from_email);

        if ($config->driver === PlatformMailConfig::DRIVER_RESEND && ! empty($creds['resend_api_key'])) {
            $apiKey = (string) $creds['resend_api_key'];
            Config::set('services.resend.key', $apiKey);
            Config::set('resend.api_key', $apiKey);
            Config::set('mail.default', 'resend');
            app()->forgetInstance('resend');
            app()->forgetInstance(\Resend\Client::class);
            app()->forgetInstance(\Resend\Contracts\Client::class);
            Mail::purge('resend');
        } elseif ($config->driver === PlatformMailConfig::DRIVER_SMTP) {
            if (! empty($creds['smtp_host'])) {
                Config::set('mail.mailers.smtp.host', (string) $creds['smtp_host']);
            }
            if (! empty($creds['smtp_port'])) {
                Config::set('mail.mailers.smtp.port', (int) $creds['smtp_port']);
            }
            if (! empty($creds['smtp_username'])) {
                Config::set('mail.mailers.smtp.username', (string) $creds['smtp_username']);
            }
            if (! empty($creds['smtp_password'])) {
                Config::set('mail.mailers.smtp.password', (string) $creds['smtp_password']);
            }
            Config::set('mail.default', 'smtp');
            Mail::purge('smtp');
        } elseif ($config->driver === PlatformMailConfig::DRIVER_LOG) {
            Config::set('mail.default', 'log');
            Mail::purge('log');
        }

        return $config->driver;
    }

    /**
     * Record an outgoing platform email entry in email_delivery_logs.
     *
     * @param  array<string, mixed>  $meta
     */
    public function logDelivery(
        string $recipientEmail,
        string $subject,
        string $templateKey,
        string $status = EmailDeliveryLog::STATUS_QUEUED,
        ?string $tenantId = null,
        ?string $provider = null,
        ?string $providerMessageId = null,
        ?string $errorMessage = null,
        array $meta = []
    ): EmailDeliveryLog {
        $resolvedProvider = $provider ?? $this->applyRuntimeConfig();

        return EmailDeliveryLog::query()->create([
            'tenant_id' => $tenantId,
            'recipient_email' => strtolower(trim($recipientEmail)),
            'subject' => mb_substr($subject, 0, 255),
            'template_key' => $templateKey,
            'provider' => $resolvedProvider,
            'status' => $status,
            'provider_message_id' => $providerMessageId,
            'error_message' => $errorMessage,
            'meta' => $meta,
            'sent_at' => $status === EmailDeliveryLog::STATUS_SENT ? now() : null,
        ]);
    }

    /**
     * Send an immediate test email to verify Resend/SMTP settings and log the result.
     *
     * @return array{config: array<string, mixed>, log: EmailDeliveryLog}
     */
    public function sendTestEmail(string $toEmail, SuperAdmin $actor, ?Request $request = null): array
    {
        $config = $this->getConfig();
        $provider = $this->applyRuntimeConfig();
        $testedAt = now();

        $mailable = new PlatformTestMail(
            senderName: $config->from_name ?: 'Accounting Platform',
            driver: $provider,
            testedAtIso: $testedAt->toIso8601String(),
        );

        try {
            Mail::to(strtolower(trim($toEmail)))->send($mailable);

            $config->forceFill([
                'last_tested_at' => $testedAt,
                'last_test_status' => 'success',
                'last_test_message' => "Test email delivered via {$provider} to {$toEmail}.",
                'updated_by' => $actor->id,
            ])->save();

            $log = $this->logDelivery(
                recipientEmail: $toEmail,
                subject: $mailable->envelope()->subject ?? 'Platform Email Test',
                templateKey: 'platform_test',
                status: EmailDeliveryLog::STATUS_SENT,
                provider: $provider,
                meta: ['tested_by' => $actor->id],
            );
        } catch (Throwable $e) {
            $config->forceFill([
                'last_tested_at' => $testedAt,
                'last_test_status' => 'failed',
                'last_test_message' => mb_substr($e->getMessage(), 0, 500),
                'updated_by' => $actor->id,
            ])->save();

            $log = $this->logDelivery(
                recipientEmail: $toEmail,
                subject: $mailable->envelope()->subject ?? 'Platform Email Test',
                templateKey: 'platform_test',
                status: EmailDeliveryLog::STATUS_FAILED,
                provider: $provider,
                errorMessage: mb_substr($e->getMessage(), 0, 500),
                meta: ['tested_by' => $actor->id],
            );
        }

        $this->auditLogger->record(
            event: 'platform.mail_config.tested',
            actor: $actor,
            auditable: $config,
            newValues: [
                'to_email' => strtolower(trim($toEmail)),
                'provider' => $provider,
                'status' => $config->last_test_status,
            ],
            request: $request,
            tenantId: null,
        );

        return [
            'config' => $this->toSafeArray($config->fresh() ?? $config),
            'log' => $log,
        ];
    }

    private function maskSecret(string $secret): string
    {
        $len = strlen($secret);
        if ($len <= 8) {
            return str_repeat('*', max(4, $len));
        }

        return substr($secret, 0, 3).'****'.substr($secret, -4);
    }
}
