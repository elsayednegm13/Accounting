<?php

namespace App\Services\TenantHub;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Models\Tenant;
use App\Models\TenantFile;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;

class TenantFileService
{
    public const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

    /**
     * Strict whitelist of safe MIME types -> allowed extensions.
     *
     * @var array<string, list<string>>
     */
    public const ALLOWED_MIMES = [
        'image/png' => ['png'],
        'image/jpeg' => ['jpg', 'jpeg'],
        'image/webp' => ['webp'],
        'application/pdf' => ['pdf'],
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' => ['xlsx'],
        'application/vnd.ms-excel' => ['xls'],
        'text/csv' => ['csv'],
        'application/csv' => ['csv'],
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document' => ['docx'],
        'text/plain' => ['txt', 'csv'],
    ];

    /**
     * Explicitly blocked dangerous extensions even if spoofed as text/plain.
     *
     * @var list<string>
     */
    public const BLOCKED_EXTENSIONS = [
        'php', 'phtml', 'phar', 'exe', 'bat', 'cmd', 'sh', 'ps1', 'js', 'mjs', 'cjs', 'html', 'htm', 'svg', 'dll', 'com',
    ];

    public function __construct(
        private readonly TenantQuotaService $quotaService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function upload(
        Tenant $tenant,
        User $user,
        UploadedFile $uploadedFile,
        string $category = 'document',
        ?Request $request = null
    ): TenantFile {
        if (! in_array($category, TenantFile::CATEGORIES, true)) {
            throw new HttpResponseException(ApiResponse::error('Invalid file category.', 422));
        }

        $originalName = $uploadedFile->getClientOriginalName();
        $clientExt = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));

        if ($clientExt !== '' && in_array($clientExt, self::BLOCKED_EXTENSIONS, true)) {
            throw new HttpResponseException(ApiResponse::error(
                'This file type is blocked for security reasons.',
                422,
                ['file' => ['Blocked file extension.']]
            ));
        }

        $sizeBytes = (int) $uploadedFile->getSize();
        if ($sizeBytes <= 0 || $sizeBytes > self::MAX_FILE_SIZE_BYTES) {
            throw new HttpResponseException(ApiResponse::error(
                'File size must be between 1 byte and 10 MB.',
                422,
                ['file' => ['File exceeds maximum allowed size of 10 MB.']]
            ));
        }

        // Inspect real MIME type via finfo / magic bytes rather than trusting client header
        $detectedMime = $uploadedFile->getMimeType() ?: 'application/octet-stream';
        if (! array_key_exists($detectedMime, self::ALLOWED_MIMES)) {
            throw new HttpResponseException(ApiResponse::error(
                "Unsupported or unsafe MIME type [{$detectedMime}].",
                422,
                ['file' => ["MIME type {$detectedMime} is not allowed."]]
            ));
        }

        $this->quotaService->assertCanStoreBytes($tenant, $sizeBytes);

        $safeExt = $clientExt !== '' && in_array($clientExt, self::ALLOWED_MIMES[$detectedMime], true)
            ? $clientExt
            : self::ALLOWED_MIMES[$detectedMime][0];

        $fileUuid = Str::uuid7()->toString();
        $directory = sprintf('tenants/%s/%s/%s/%s', $tenant->id, $category, now()->format('Y'), now()->format('m'));
        $fileName = "{$fileUuid}.{$safeExt}";
        $relativePath = "{$directory}/{$fileName}";

        $rawContents = file_get_contents($uploadedFile->getRealPath());
        $sha256 = is_string($rawContents) ? hash('sha256', $rawContents) : null;

        Storage::disk('local_private')->put($relativePath, $rawContents ?: '');

        /** @var TenantFile $record */
        $record = TenantFile::query()->create([
            'uploaded_by' => $user->id,
            'disk' => 'local_private',
            'path' => $relativePath,
            'original_name' => Str::limit($originalName, 240, ''),
            'mime_type' => $detectedMime,
            'size_bytes' => $sizeBytes,
            'category' => $category,
            'sha256' => $sha256,
        ]);

        $this->auditLogger->record(
            event: 'tenant.file.uploaded',
            actor: $user,
            auditable: $record,
            newValues: [
                'original_name' => $record->original_name,
                'mime_type' => $record->mime_type,
                'size_bytes' => $record->size_bytes,
                'category' => $record->category,
            ],
            request: $request,
            tenantId: $tenant->id,
        );

        return $record;
    }

    public function generateSignedDownloadUrl(Tenant $tenant, TenantFile $file, int $ttlMinutes = 10): string
    {
        return URL::temporarySignedRoute(
            'api.v1.tenant.files.download',
            now()->addMinutes($ttlMinutes),
            [
                'file' => $file->id,
                'tenant_id' => $tenant->id,
            ]
        );
    }

    public function delete(Tenant $tenant, User $user, TenantFile $file, ?Request $request = null): void
    {
        $disk = Storage::disk($file->disk ?: 'local_private');
        if ($disk->exists($file->path)) {
            $disk->delete($file->path);
        }

        $oldValues = $file->only(['id', 'original_name', 'path', 'size_bytes']);
        $file->delete();

        $this->auditLogger->record(
            event: 'tenant.file.deleted',
            actor: $user,
            auditable: $file,
            oldValues: $oldValues,
            request: $request,
            tenantId: $tenant->id,
        );
    }
}
