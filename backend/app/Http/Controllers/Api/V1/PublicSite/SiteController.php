<?php

namespace App\Http\Controllers\Api\V1\PublicSite;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Services\Platform\PlatformCacheService;
use Illuminate\Http\JsonResponse;

class SiteController extends Controller
{
    public function __construct(
        private readonly PlatformCacheService $cacheService
    ) {}

    public function show(): JsonResponse
    {
        return ApiResponse::success(
            $this->cacheService->getPublicSitePayload(),
            'Public site payload fetched.'
        );
    }

    public function branding(): JsonResponse
    {
        return ApiResponse::success(
            $this->cacheService->getPublicBrandingPayload(),
            'Public platform branding fetched.'
        );
    }
}
