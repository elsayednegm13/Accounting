<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\PlatformSetting;
use App\Models\SuperAdmin;
use App\Services\Platform\PlatformCacheService;
use App\Services\Platform\PlatformCmsMediaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class CmsMediaController extends Controller
{
    public function __construct(
        private readonly PlatformCmsMediaService $mediaService,
        private readonly PlatformCacheService $cacheService,
    ) {}

    public function store(Request $request): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $validated = $request->validate([
            'slot' => ['required', 'string', Rule::in(PlatformCmsMediaService::ALLOWED_SLOTS)],
            'file' => ['required', 'file'],
        ]);

        $result = $this->mediaService->upload(
            slot: (string) $validated['slot'],
            file: $request->file('file'),
            admin: $admin,
            request: $request,
        );

        return ApiResponse::success([
            'media' => $result,
            'settings' => PlatformSetting::query()->orderBy('key')->get()->keyBy('key'),
            'public_preview' => $this->cacheService->buildPublicSitePayload(),
        ], 'CMS media uploaded successfully.', 201);
    }

    public function destroy(Request $request, string $slot): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $this->mediaService->delete($slot, $admin, $request);

        return ApiResponse::success([
            'slot' => $slot,
            'url' => null,
            'settings' => PlatformSetting::query()->orderBy('key')->get()->keyBy('key'),
            'public_preview' => $this->cacheService->buildPublicSitePayload(),
        ], 'CMS media removed and restored to default.');
    }

    public function servePublic(string $filename): BinaryFileResponse|JsonResponse
    {
        $resolved = $this->mediaService->resolveSafePublicFile($filename);
        if ($resolved === null) {
            return ApiResponse::error('Media file not found.', 404);
        }

        return response()->file($resolved['absolute_path'], [
            'Content-Type' => $resolved['mime_type'],
            'Cache-Control' => 'public, max-age=31536000, immutable',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
