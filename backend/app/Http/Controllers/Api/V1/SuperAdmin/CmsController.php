<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\PlatformSetting;
use App\Models\SuperAdmin;
use App\Services\Platform\PlatformCacheService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CmsController extends Controller
{
    public function __construct(
        private readonly PlatformCacheService $cacheService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function index(): JsonResponse
    {
        $settings = PlatformSetting::query()->orderBy('key')->get()->keyBy('key');

        return ApiResponse::success([
            'settings' => $settings,
            'public_preview' => $this->cacheService->getPublicSitePayload(),
        ], 'Platform CMS settings fetched.');
    }

    public function update(Request $request): JsonResponse
    {
        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        if ($request->has('settings') && is_array($request->input('settings'))) {
            $validated = $request->validate([
                'settings' => ['required', 'array', 'min:1'],
                'settings.*.key' => ['required', 'string', 'max:100'],
                'settings.*.group' => ['required', 'string', Rule::in(PlatformSetting::GROUPS)],
                'settings.*.value_ar' => ['nullable', 'array'],
                'settings.*.value_en' => ['nullable', 'array'],
                'settings.*.meta' => ['nullable', 'array'],
            ]);

            $items = $validated['settings'];
        } else {
            $validated = $request->validate([
                'key' => ['required', 'string', 'max:100'],
                'group' => ['required', 'string', Rule::in(PlatformSetting::GROUPS)],
                'value_ar' => ['nullable', 'array'],
                'value_en' => ['nullable', 'array'],
                'meta' => ['nullable', 'array'],
            ]);

            $items = [$validated];
        }

        $defaults = PlatformCacheService::defaultPlatformSettings();
        $updatedKeys = [];

        foreach ($items as $item) {
            $key = (string) $item['key'];
            /** @var PlatformSetting|null $existing */
            $existing = PlatformSetting::query()->where('key', $key)->first();
            $default = $defaults[$key] ?? ['ar' => [], 'en' => [], 'meta' => []];

            $incomingAr = is_array($item['value_ar'] ?? null) ? $item['value_ar'] : [];
            $incomingEn = is_array($item['value_en'] ?? null) ? $item['value_en'] : [];
            $hasMeta = array_key_exists('meta', $item) && is_array($item['meta']);
            $incomingMeta = $hasMeta ? $item['meta'] : [];

            $existingAr = is_array($existing?->value_ar) && $existing->value_ar !== []
                ? $existing->value_ar
                : $default['ar'];
            $existingEn = is_array($existing?->value_en) && $existing->value_en !== []
                ? $existing->value_en
                : $default['en'];
            $existingMeta = is_array($existing?->meta) && $existing->meta !== []
                ? array_merge($default['meta'], $existing->meta)
                : $default['meta'];

            // Non-destructive merge for branding & cms_hero & cms_layout & cms_media (P1-10 fix)
            if ($key === 'branding') {
                $finalAr = array_merge($existingAr, $incomingAr);
                $finalEn = array_merge($existingEn, $incomingEn);
                $finalMeta = array_merge($existingMeta, $incomingMeta);

                if (array_key_exists('logo_light_url', $incomingMeta) && ! array_key_exists('logo_url', $incomingMeta)) {
                    $finalMeta['logo_url'] = $finalMeta['logo_light_url'];
                } elseif (array_key_exists('logo_url', $incomingMeta) && ! array_key_exists('logo_light_url', $incomingMeta)) {
                    $finalMeta['logo_light_url'] = $finalMeta['logo_url'];
                }
            } elseif ($key === 'cms_hero') {
                $finalAr = array_merge($existingAr, $incomingAr);
                $finalEn = array_merge($existingEn, $incomingEn);
                $finalMeta = array_merge($existingMeta, $incomingMeta);
            } elseif ($key === 'cms_layout') {
                $finalAr = $incomingAr !== [] ? array_merge($existingAr, $incomingAr) : $existingAr;
                $finalEn = $incomingEn !== [] ? array_merge($existingEn, $incomingEn) : $existingEn;
                $defaultVis = is_array($default['meta']['visibility'] ?? null) ? $default['meta']['visibility'] : [];
                $existingVis = is_array($existingMeta['visibility'] ?? null) ? $existingMeta['visibility'] : [];
                $incomingVis = is_array($incomingMeta['visibility'] ?? null) ? $incomingMeta['visibility'] : [];
                $mergedVis = [];
                foreach (array_merge($defaultVis, $existingVis, $incomingVis) as $secKey => $val) {
                    $mergedVis[(string) $secKey] = (bool) $val;
                }
                $finalMeta = array_merge($existingMeta, $incomingMeta, ['visibility' => $mergedVis]);
            } elseif ($key === 'seo' || $key === 'cms_seo') {
                $finalAr = array_merge($existingAr, $incomingAr);
                $finalEn = array_merge($existingEn, $incomingEn);
                $finalMeta = array_merge($existingMeta, $incomingMeta);
                if (array_key_exists('robots_index', $finalMeta)) {
                    $finalMeta['robots_index'] = (bool) $finalMeta['robots_index'];
                }
            } elseif ($key === 'cms_media') {
                $finalAr = $incomingAr !== [] ? array_merge($existingAr, $incomingAr) : $existingAr;
                $finalEn = $incomingEn !== [] ? array_merge($existingEn, $incomingEn) : $existingEn;
                $finalMeta = array_merge($existingMeta, $incomingMeta);
                if (isset($existingMeta['storage_paths']) && ! array_key_exists('storage_paths', $incomingMeta)) {
                    $finalMeta['storage_paths'] = $existingMeta['storage_paths'];
                }
            } else {
                $finalAr = $incomingAr;
                $finalEn = $incomingEn;
                $finalMeta = $hasMeta ? array_merge($existingMeta, $incomingMeta) : $existingMeta;
            }

            PlatformSetting::query()->updateOrCreate(
                ['key' => $key],
                [
                    'group' => $item['group'],
                    'value_ar' => $finalAr,
                    'value_en' => $finalEn,
                    'meta' => $finalMeta,
                    'updated_by' => $admin->id,
                ]
            );
            $updatedKeys[] = $key;
        }

        $this->cacheService->forgetPublicSite();

        $this->auditLogger->record(
            event: 'platform.cms.updated',
            actor: $admin,
            newValues: ['keys' => $updatedKeys],
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success([
            'updated_keys' => $updatedKeys,
            'settings' => PlatformSetting::query()->orderBy('key')->get()->keyBy('key'),
            'public_preview' => $this->cacheService->buildPublicSitePayload(),
        ], 'Platform CMS & branding updated successfully.');
    }
}
