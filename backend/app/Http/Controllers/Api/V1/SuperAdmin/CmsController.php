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

        $updatedKeys = [];
        foreach ($items as $item) {
            PlatformSetting::query()->updateOrCreate(
                ['key' => $item['key']],
                [
                    'group' => $item['group'],
                    'value_ar' => $item['value_ar'] ?? [],
                    'value_en' => $item['value_en'] ?? [],
                    'meta' => $item['meta'] ?? [],
                    'updated_by' => $admin->id,
                ]
            );
            $updatedKeys[] = $item['key'];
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
        ], 'Platform CMS & branding updated successfully.');
    }
}
