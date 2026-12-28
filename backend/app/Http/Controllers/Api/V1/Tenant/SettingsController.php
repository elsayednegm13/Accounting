<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\TenantFile;
use App\Models\User;
use App\Services\TenantHub\TenantFileService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class SettingsController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantFileService $fileService,
        private readonly AuditLogger $auditLogger,
    ) {}

    public function show(): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $branding = is_array($tenant->branding) ? $tenant->branding : [];

        $logoUrl = null;
        if (! empty($branding['logo_file_id'])) {
            $logoFile = TenantFile::query()->find($branding['logo_file_id']);
            if ($logoFile !== null) {
                $logoUrl = $this->fileService->generateSignedDownloadUrl($tenant, $logoFile);
            }
        }

        return ApiResponse::success([
            'tenant' => [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'slug' => $tenant->slug,
                'locale' => $tenant->locale,
                'currency' => $tenant->currency,
                'timezone' => $tenant->timezone,
                'settings' => $tenant->settings ?? [],
                'branding' => array_merge($branding, ['logo_url' => $logoUrl]),
            ],
        ], 'Tenant settings fetched.');
    }

    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:180'],
            'locale' => ['sometimes', 'string', Rule::in(['ar', 'en'])],
            'currency' => ['sometimes', 'string', Rule::in(['SAR', 'AED', 'KWD', 'BHD', 'QAR', 'OMR', 'USD'])],
            'timezone' => ['sometimes', 'string', 'max:64'],
            'settings' => ['sometimes', 'array'],
            'settings.name_ar' => ['nullable', 'string', 'max:180'],
            'settings.name_en' => ['nullable', 'string', 'max:180'],
            'settings.vat_number' => ['nullable', 'string', 'regex:/^\d{15}$/'],
            'settings.cr_number' => ['nullable', 'string', 'max:40'],
            'settings.national_address' => ['nullable', 'array'],
            'settings.hijri_enabled' => ['nullable', 'boolean'],
            'settings.vat_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'settings.allow_negative_stock' => ['nullable', 'boolean'],
            'settings.default_expiry_alert_days' => ['nullable', 'integer', 'min:1', 'max:365'],
            'branding' => ['sometimes', 'array'],
            'branding.primary_color' => ['nullable', 'string', 'regex:/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/'],
            'branding.accent_color' => ['nullable', 'string', 'regex:/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/'],
            'branding.radius' => ['nullable', 'string', 'max:20'],
            'branding.logo_file_id' => ['nullable', 'uuid'],
        ]);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        // Verify logo_file_id belongs to current tenant and is an allowed image MIME
        if (! empty($validated['branding']['logo_file_id'])) {
            $logoFile = TenantFile::query()->whereKey($validated['branding']['logo_file_id'])->first();
            if ($logoFile === null) {
                return ApiResponse::error('Logo file not found in this company.', 422);
            }
            if (! in_array($logoFile->mime_type, ['image/png', 'image/jpeg', 'image/webp'], true)) {
                return ApiResponse::error('Logo file must be a PNG, JPEG, or WebP image.', 422);
            }
        }

        $oldValues = $tenant->only(['name', 'locale', 'currency', 'timezone', 'settings', 'branding']);

        $updateData = [];
        foreach (['name', 'locale', 'currency', 'timezone'] as $field) {
            if (array_key_exists($field, $validated)) {
                $updateData[$field] = $validated[$field];
            }
        }

        if (isset($validated['settings'])) {
            $updateData['settings'] = array_merge($tenant->settings ?? [], $validated['settings']);
        }

        if (isset($validated['branding'])) {
            $updateData['branding'] = array_merge($tenant->branding ?? [], $validated['branding']);
        }

        $tenant->update($updateData);
        $fresh = $tenant->fresh();

        $this->auditLogger->record(
            event: 'tenant.settings.updated',
            actor: $user,
            auditable: $fresh,
            oldValues: $oldValues,
            newValues: $fresh->only(['name', 'locale', 'currency', 'timezone', 'settings', 'branding']),
            request: $request,
            tenantId: $tenant->id,
        );

        $branding = is_array($fresh->branding) ? $fresh->branding : [];
        $logoUrl = null;
        if (! empty($branding['logo_file_id'])) {
            $logoFile = TenantFile::query()->find($branding['logo_file_id']);
            if ($logoFile !== null) {
                $logoUrl = $this->fileService->generateSignedDownloadUrl($fresh, $logoFile);
            }
        }

        return ApiResponse::success([
            'tenant' => [
                'id' => $fresh->id,
                'name' => $fresh->name,
                'slug' => $fresh->slug,
                'locale' => $fresh->locale,
                'currency' => $fresh->currency,
                'timezone' => $fresh->timezone,
                'settings' => $fresh->settings ?? [],
                'branding' => array_merge($branding, ['logo_url' => $logoUrl]),
            ],
        ], 'Tenant settings updated successfully.');
    }
}
