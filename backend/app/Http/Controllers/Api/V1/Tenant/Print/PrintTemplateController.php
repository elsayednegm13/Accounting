<?php

namespace App\Http\Controllers\Api\V1\Tenant\Print;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\PrintTemplate;
use App\Models\Tenant;
use App\Models\TenantFile;
use App\Models\User;
use App\Services\Print\PrintTemplatePresetService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PrintTemplateController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly PrintTemplatePresetService $presetService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        $this->presetService->ensureDefaultsForCurrentTenant($tenant);

        $validated = $request->validate([
            'document_type' => ['nullable', 'string', Rule::in(PrintTemplate::DOCUMENT_TYPES)],
        ]);

        $query = PrintTemplate::query()
            ->orderBy('document_type')
            ->orderByDesc('is_default')
            ->orderBy('name_ar');

        if (! empty($validated['document_type'])) {
            $query->where('document_type', $validated['document_type']);
        }

        return ApiResponse::success([
            'templates' => $query->get(),
            'presets' => $this->presetService->defaultDefinitions(
                (string) (data_get($tenant->branding, 'primary_color') ?: '#0F766E')
            ),
        ], 'Print templates fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        $validated = $request->validate([
            'document_type' => ['required', 'string', Rule::in(PrintTemplate::DOCUMENT_TYPES)],
            'code' => ['nullable', 'string', 'max:64'],
            'name_ar' => ['required', 'string', 'max:150'],
            'name_en' => ['required', 'string', 'max:150'],
            'preset_key' => ['nullable', 'string', Rule::in(PrintTemplate::PRESET_KEYS)],
            'paper_size' => ['nullable', 'string', Rule::in(PrintTemplate::PAPER_SIZES)],
            'orientation' => ['nullable', 'string', Rule::in(PrintTemplate::ORIENTATIONS)],
            'language_mode' => ['nullable', 'string', Rule::in(PrintTemplate::LANGUAGE_MODES)],
            'is_default' => ['nullable', 'boolean'],
            'schema_json' => ['required', 'array'],
            'stamp_file_id' => ['nullable', 'uuid'],
            'signature_file_id' => ['nullable', 'uuid'],
        ]);

        if ($err = $this->validateImageFile($validated['stamp_file_id'] ?? null, 'stamp')) {
            return $err;
        }
        if ($err = $this->validateImageFile($validated['signature_file_id'] ?? null, 'signature')) {
            return $err;
        }

        $code = trim((string) ($validated['code'] ?? ''));
        if ($code === '') {
            $code = 'TPL-'.strtoupper(Str::random(8));
        }

        if (PrintTemplate::query()->withTrashed()->where('code', $code)->exists()) {
            return ApiResponse::error("Print template code [{$code}] is already in use.", 422);
        }

        $template = DB::connection('pgsql')->transaction(function () use ($validated, $code, $user): PrintTemplate {
            $isDefault = (bool) ($validated['is_default'] ?? false);

            if ($isDefault) {
                PrintTemplate::query()
                    ->where('document_type', $validated['document_type'])
                    ->where('is_default', true)
                    ->update(['is_default' => false]);
            }

            return PrintTemplate::query()->create([
                'document_type' => $validated['document_type'],
                'code' => $code,
                'name_ar' => $validated['name_ar'],
                'name_en' => $validated['name_en'],
                'preset_key' => $validated['preset_key'] ?? 'classic_zatca',
                'paper_size' => $validated['paper_size'] ?? ($validated['document_type'] === PrintTemplate::DOC_THERMAL_80MM ? '80mm' : 'A4'),
                'orientation' => $validated['orientation'] ?? 'portrait',
                'language_mode' => $validated['language_mode'] ?? 'bilingual',
                'is_default' => $isDefault,
                'is_system' => false,
                'schema_json' => $validated['schema_json'],
                'stamp_file_id' => $validated['stamp_file_id'] ?? null,
                'signature_file_id' => $validated['signature_file_id'] ?? null,
                'created_by' => $user->id,
                'updated_by' => $user->id,
            ]);
        });

        AuditLog::query()->create([
            'tenant_id' => $tenant->id,
            'actor_type' => 'tenant_user',
            'actor_id' => $user->id,
            'event' => 'print_template.created',
            'auditable_type' => PrintTemplate::class,
            'auditable_id' => $template->id,
            'new_values' => ['code' => $template->code, 'document_type' => $template->document_type],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'created_at' => now(),
        ]);

        return ApiResponse::success($template, 'Print template created.', 201);
    }

    public function show(PrintTemplate $printTemplate): JsonResponse
    {
        return ApiResponse::success($printTemplate, 'Print template details fetched.');
    }

    public function update(Request $request, PrintTemplate $printTemplate): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        $validated = $request->validate([
            'name_ar' => ['sometimes', 'string', 'max:150'],
            'name_en' => ['sometimes', 'string', 'max:150'],
            'preset_key' => ['sometimes', 'string', Rule::in(PrintTemplate::PRESET_KEYS)],
            'paper_size' => ['sometimes', 'string', Rule::in(PrintTemplate::PAPER_SIZES)],
            'orientation' => ['sometimes', 'string', Rule::in(PrintTemplate::ORIENTATIONS)],
            'language_mode' => ['sometimes', 'string', Rule::in(PrintTemplate::LANGUAGE_MODES)],
            'is_default' => ['sometimes', 'boolean'],
            'schema_json' => ['sometimes', 'array'],
            'stamp_file_id' => ['nullable', 'uuid'],
            'signature_file_id' => ['nullable', 'uuid'],
        ]);

        if ($err = $this->validateImageFile($validated['stamp_file_id'] ?? null, 'stamp')) {
            return $err;
        }
        if ($err = $this->validateImageFile($validated['signature_file_id'] ?? null, 'signature')) {
            return $err;
        }

        $oldSummary = ['name_ar' => $printTemplate->name_ar, 'language_mode' => $printTemplate->language_mode];

        DB::connection('pgsql')->transaction(function () use ($printTemplate, $validated, $user): void {
            if (($validated['is_default'] ?? false) === true && ! $printTemplate->is_default) {
                PrintTemplate::query()
                    ->where('document_type', $printTemplate->document_type)
                    ->where('id', '!=', $printTemplate->id)
                    ->where('is_default', true)
                    ->update(['is_default' => false]);
            }

            $printTemplate->fill($validated);
            $printTemplate->updated_by = $user->id;
            $printTemplate->save();
        });

        AuditLog::query()->create([
            'tenant_id' => $tenant->id,
            'actor_type' => 'tenant_user',
            'actor_id' => $user->id,
            'event' => 'print_template.updated',
            'auditable_type' => PrintTemplate::class,
            'auditable_id' => $printTemplate->id,
            'old_values' => $oldSummary,
            'new_values' => ['name_ar' => $printTemplate->name_ar, 'language_mode' => $printTemplate->language_mode],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'created_at' => now(),
        ]);

        return ApiResponse::success($printTemplate->fresh(), 'Print template updated.');
    }

    public function setDefault(Request $request, PrintTemplate $printTemplate): JsonResponse
    {
        /** @var User $user */
        $user = $request->user('tenant');

        DB::connection('pgsql')->transaction(function () use ($printTemplate, $user): void {
            PrintTemplate::query()
                ->where('document_type', $printTemplate->document_type)
                ->where('id', '!=', $printTemplate->id)
                ->where('is_default', true)
                ->update(['is_default' => false]);

            $printTemplate->update([
                'is_default' => true,
                'updated_by' => $user->id,
            ]);
        });

        return ApiResponse::success($printTemplate->fresh(), 'Default print template updated.');
    }

    public function duplicate(Request $request, PrintTemplate $printTemplate): JsonResponse
    {
        /** @var User $user */
        $user = $request->user('tenant');

        $copy = PrintTemplate::query()->create([
            'document_type' => $printTemplate->document_type,
            'code' => 'COPY-'.strtoupper(Str::random(8)),
            'name_ar' => $printTemplate->name_ar.' (نسخة)',
            'name_en' => $printTemplate->name_en.' (Copy)',
            'preset_key' => $printTemplate->preset_key,
            'paper_size' => $printTemplate->paper_size,
            'orientation' => $printTemplate->orientation,
            'language_mode' => $printTemplate->language_mode,
            'is_default' => false,
            'is_system' => false,
            'schema_json' => $printTemplate->schema_json,
            'stamp_file_id' => $printTemplate->stamp_file_id,
            'signature_file_id' => $printTemplate->signature_file_id,
            'created_by' => $user->id,
            'updated_by' => $user->id,
        ]);

        return ApiResponse::success($copy, 'Print template duplicated.', 201);
    }

    public function destroy(PrintTemplate $printTemplate): JsonResponse
    {
        if ($printTemplate->is_system) {
            return ApiResponse::error('System print templates cannot be deleted; you can customize or duplicate them.', 422);
        }

        if ($printTemplate->is_default) {
            return ApiResponse::error('Cannot delete the active default print template. Set another template as default first.', 422);
        }

        $printTemplate->delete();

        return ApiResponse::success(null, 'Print template deleted.');
    }

    private function validateImageFile(?string $fileId, string $label): ?JsonResponse
    {
        if (empty($fileId)) {
            return null;
        }

        $file = TenantFile::query()->whereKey($fileId)->first();
        if ($file === null) {
            return ApiResponse::error("Selected {$label} file does not belong to this tenant.", 422);
        }

        if (! in_array($file->mime_type, ['image/png', 'image/jpeg', 'image/webp'], true)) {
            return ApiResponse::error("Selected {$label} file must be a PNG, JPEG, or WebP image.", 422);
        }

        return null;
    }
}
