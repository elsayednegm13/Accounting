<?php

namespace App\Services\Platform;

use App\Core\Audit\AuditLogger;
use App\Models\PlatformSetting;
use App\Models\SuperAdmin;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PlatformCmsMediaService
{
    public const ALLOWED_SLOTS = [
        'logo_light',
        'logo_dark',
        'favicon',
        'og_image',
        'hero_image',
        'sector_retail',
        'sector_pharmacy',
        'sector_fnb',
        'sector_services',
    ];

    /**
     * Branding slots stored in `branding.meta`.
     *
     * @var array<string, string>
     */
    public const BRANDING_SLOT_META_MAP = [
        'logo_light' => 'logo_light_url',
        'logo_dark' => 'logo_dark_url',
        'favicon' => 'favicon_url',
    ];

    public const MAX_IMAGE_BYTES = 5_242_880; // 5 MB

    public const MAX_FAVICON_BYTES = 1_048_576; // 1 MB

    /**
     * Allowed real MIME types for standard image slots (strictly NO SVG to prevent Stored XSS).
     *
     * @var array<string, string>
     */
    private const IMAGE_MIME_EXTENSIONS = [
        'image/png' => 'png',
        'image/jpeg' => 'jpg',
        'image/webp' => 'webp',
    ];

    /**
     * Allowed real MIME types for favicon slot (strictly NO SVG).
     *
     * @var array<string, string>
     */
    private const FAVICON_MIME_EXTENSIONS = [
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/x-icon' => 'ico',
        'image/vnd.microsoft.icon' => 'ico',
    ];

    /**
     * Canonical Content-Type header by validated extension when serving publicly.
     *
     * @var array<string, string>
     */
    private const EXTENSION_MIME_MAP = [
        'png' => 'image/png',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'webp' => 'image/webp',
        'ico' => 'image/x-icon',
    ];

    public function __construct(
        private readonly PlatformCacheService $cacheService,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Validate and store an uploaded CMS media file, update platform_settings, and purge public cache.
     *
     * @return array{slot: string, url: string, filename: string, mime_type: string, size_bytes: int}
     */
    public function upload(string $slot, UploadedFile $file, SuperAdmin $admin, Request $request): array
    {
        $this->assertValidSlot($slot);

        $isFavicon = $slot === 'favicon';
        $maxBytes = $isFavicon ? self::MAX_FAVICON_BYTES : self::MAX_IMAGE_BYTES;
        $size = (int) ($file->getSize() ?: 0);

        if ($size <= 0 || $size > $maxBytes) {
            $maxMb = $isFavicon ? '1MB' : '5MB';
            throw ValidationException::withMessages([
                'file' => ["File size must be between 1 byte and {$maxMb}."],
            ]);
        }

        $realPath = $file->getRealPath();
        if (! is_string($realPath) || $realPath === '' || ! is_file($realPath)) {
            throw ValidationException::withMessages([
                'file' => ['Uploaded file could not be inspected safely.'],
            ]);
        }

        // Defense-in-depth: block SVG, HTML, XML, or PHP payloads even if renamed to .png
        $head = (string) file_get_contents($realPath, false, null, 0, 512);
        if (preg_match('/<\s*(svg|\?xml|\?php|!doctype|html|script)/i', $head) === 1) {
            throw ValidationException::withMessages([
                'file' => ['SVG, HTML, XML, and script files are not allowed for security reasons.'],
            ]);
        }

        $clientExt = strtolower((string) $file->getClientOriginalExtension());
        if (in_array($clientExt, ['svg', 'svgz', 'html', 'htm', 'php', 'phtml', 'js', 'xml'], true)) {
            throw ValidationException::withMessages([
                'file' => ['SVG and executable file extensions are not permitted.'],
            ]);
        }

        $detectedMime = $this->detectRealMime($realPath);
        $allowedMap = $isFavicon ? self::FAVICON_MIME_EXTENSIONS : self::IMAGE_MIME_EXTENSIONS;

        if (! isset($allowedMap[$detectedMime])) {
            throw ValidationException::withMessages([
                'file' => [
                    $isFavicon
                        ? 'Favicon must be a valid PNG, WebP, or ICO file (SVG is not allowed).'
                        : 'Image must be a valid PNG, JPEG, or WebP file (SVG is not allowed).',
                ],
            ]);
        }

        $extension = $allowedMap[$detectedMime];

        // Verify valid raster header for PNG/JPEG/WebP, or valid ICO header for ICO
        if (in_array($extension, ['png', 'jpg', 'webp'], true)) {
            $imageInfo = @getimagesize($realPath);
            if ($imageInfo === false) {
                throw ValidationException::withMessages([
                    'file' => ['The uploaded file is not a valid raster image.'],
                ]);
            }
        } elseif ($extension === 'ico') {
            $isIcoMagic = strlen($head) >= 4 && substr($head, 0, 4) === "\x00\x00\x01\x00";
            if (! $isIcoMagic) {
                throw ValidationException::withMessages([
                    'file' => ['The uploaded favicon is not a valid ICO icon file.'],
                ]);
            }
        }

        $uuid = (string) Str::uuid7();
        $filename = "{$slot}-{$uuid}.{$extension}";
        $directory = "cms-media/{$slot}";
        $storagePath = "{$directory}/{$filename}";

        $disk = Storage::disk('public');
        $disk->putFileAs($directory, $file, $filename);

        // Remove any previous file(s) in this slot directory (keep only newly uploaded file)
        $this->deletePreviousSlotFiles($slot, $storagePath);

        $publicUrl = $this->buildPublicMediaUrl($filename);
        $this->persistSlotValue($slot, $publicUrl, $storagePath, $admin);

        $this->cacheService->forgetPublicSite();

        $this->auditLogger->record(
            event: 'platform.cms.media.uploaded',
            actor: $admin,
            newValues: [
                'slot' => $slot,
                'filename' => $filename,
                'mime_type' => $detectedMime,
                'size_bytes' => $size,
            ],
            request: $request,
            tenantId: null,
        );

        return [
            'slot' => $slot,
            'url' => $publicUrl,
            'filename' => $filename,
            'mime_type' => $detectedMime,
            'size_bytes' => $size,
        ];
    }

    /**
     * Delete uploaded media for a slot and restore default (null).
     */
    public function delete(string $slot, SuperAdmin $admin, Request $request): void
    {
        $this->assertValidSlot($slot);

        $this->deletePreviousSlotFiles($slot, null);
        $this->persistSlotValue($slot, null, null, $admin);

        $this->cacheService->forgetPublicSite();

        $this->auditLogger->record(
            event: 'platform.cms.media.deleted',
            actor: $admin,
            newValues: ['slot' => $slot],
            request: $request,
            tenantId: null,
        );
    }

    /**
     * Safely resolve a public media filename from disk (strictly immune to Path Traversal).
     *
     * @return array{absolute_path: string, mime_type: string}|null
     */
    public function resolveSafePublicFile(string $filename): ?array
    {
        $safe = basename($filename);
        if ($safe !== $filename || str_contains($filename, '..') || str_contains($filename, '/') || str_contains($filename, '\\')) {
            return null;
        }

        $slotsPattern = implode('|', self::ALLOWED_SLOTS);
        if (preg_match("/^({$slotsPattern})-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|jpeg|webp|ico)$/i", $safe, $matches) !== 1) {
            return null;
        }

        $slot = strtolower($matches[1]);
        $ext = strtolower($matches[2]);
        $relativePath = "cms-media/{$slot}/{$safe}";

        $disk = Storage::disk('public');
        if (! $disk->exists($relativePath)) {
            return null;
        }

        $absolutePath = $disk->path($relativePath);
        if (! is_file($absolutePath)) {
            return null;
        }

        return [
            'absolute_path' => $absolutePath,
            'mime_type' => self::EXTENSION_MIME_MAP[$ext] ?? 'application/octet-stream',
        ];
    }

    public function buildPublicMediaUrl(string $filename): string
    {
        $base = rtrim((string) config('app.url', 'http://localhost'), '/');

        return "{$base}/api/v1/public/cms-media/{$filename}";
    }

    private function assertValidSlot(string $slot): void
    {
        if (! in_array($slot, self::ALLOWED_SLOTS, true)) {
            throw ValidationException::withMessages([
                'slot' => ['Invalid CMS media slot.'],
            ]);
        }
    }

    private function detectRealMime(string $realPath): string
    {
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $detected = $finfo->file($realPath);

        return is_string($detected) ? strtolower(trim($detected)) : 'application/octet-stream';
    }

    private function deletePreviousSlotFiles(string $slot, ?string $keepPath): void
    {
        $disk = Storage::disk('public');
        $directory = "cms-media/{$slot}";

        if (! $disk->exists($directory)) {
            return;
        }

        foreach ($disk->files($directory) as $existingFile) {
            if ($keepPath !== null && $existingFile === $keepPath) {
                continue;
            }
            $disk->delete($existingFile);
        }
    }

    private function persistSlotValue(string $slot, ?string $publicUrl, ?string $storagePath, SuperAdmin $admin): void
    {
        $defaults = PlatformCacheService::defaultPlatformSettings();

        // Always keep internal storage_paths record inside `cms_media.meta`
        $mediaDefaults = $defaults['cms_media'];
        /** @var PlatformSetting|null $mediaRow */
        $mediaRow = PlatformSetting::query()->where('key', 'cms_media')->first();
        $mediaMeta = array_merge($mediaDefaults['meta'], is_array($mediaRow?->meta) ? $mediaRow->meta : []);
        $storagePaths = is_array($mediaMeta['storage_paths'] ?? null) ? $mediaMeta['storage_paths'] : [];

        if ($storagePath === null) {
            unset($storagePaths[$slot]);
        } else {
            $storagePaths[$slot] = $storagePath;
        }
        $mediaMeta['storage_paths'] = $storagePaths;

        if (isset(self::BRANDING_SLOT_META_MAP[$slot])) {
            $brandingDefaults = $defaults['branding'];
            /** @var PlatformSetting|null $brandingRow */
            $brandingRow = PlatformSetting::query()->where('key', 'branding')->first();
            $brandingMeta = array_merge($brandingDefaults['meta'], is_array($brandingRow?->meta) ? $brandingRow->meta : []);

            $metaKey = self::BRANDING_SLOT_META_MAP[$slot];
            $brandingMeta[$metaKey] = $publicUrl;

            // Keep legacy `logo_url` synchronized with `logo_light_url` for backward compatibility
            if ($slot === 'logo_light') {
                $brandingMeta['logo_url'] = $publicUrl;
            }

            PlatformSetting::query()->updateOrCreate(
                ['key' => 'branding'],
                [
                    'group' => 'branding',
                    'value_ar' => ! empty($brandingRow?->value_ar) ? $brandingRow->value_ar : $brandingDefaults['ar'],
                    'value_en' => ! empty($brandingRow?->value_en) ? $brandingRow->value_en : $brandingDefaults['en'],
                    'meta' => $brandingMeta,
                    'updated_by' => $admin->id,
                ]
            );
        } else {
            $mediaMeta[$slot] = $publicUrl;
        }

        PlatformSetting::query()->updateOrCreate(
            ['key' => 'cms_media'],
            [
                'group' => 'cms_media',
                'value_ar' => ! empty($mediaRow?->value_ar) ? $mediaRow->value_ar : $mediaDefaults['ar'],
                'value_en' => ! empty($mediaRow?->value_en) ? $mediaRow->value_en : $mediaDefaults['en'],
                'meta' => $mediaMeta,
                'updated_by' => $admin->id,
            ]
        );
    }
}
