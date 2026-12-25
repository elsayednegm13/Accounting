<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\TenantFile;
use App\Models\User;
use App\Services\TenantHub\TenantFileService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class FileController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantFileService $fileService,
    ) {}

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'file' => ['required', 'file', 'max:10240'],
            'category' => ['nullable', 'string', Rule::in(TenantFile::CATEGORIES)],
        ]);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        $record = $this->fileService->upload(
            tenant: $tenant,
            user: $user,
            uploadedFile: $request->file('file'),
            category: $validated['category'] ?? 'document',
            request: $request,
        );

        return ApiResponse::success([
            'file' => array_merge($record->toArray(), [
                'signed_url' => $this->fileService->generateSignedDownloadUrl($tenant, $record),
            ]),
        ], 'File uploaded securely.', 201);
    }

    public function signedUrl(TenantFile $file): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        return ApiResponse::success([
            'file_id' => $file->id,
            'signed_url' => $this->fileService->generateSignedDownloadUrl($tenant, $file),
            'expires_in_seconds' => 600,
        ], 'Signed download URL generated.');
    }

    public function download(Request $request, TenantFile $file): StreamedResponse|JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();

        $signedTenantId = (string) $request->query('tenant_id', '');
        if ($signedTenantId !== $tenant->id || $file->tenant_id !== $tenant->id) {
            return ApiResponse::error('Cross-tenant file download is forbidden.', 403);
        }

        $disk = Storage::disk($file->disk ?: 'local_private');
        if (! $disk->exists($file->path)) {
            return ApiResponse::error('File binary not found.', 404);
        }

        return $disk->response($file->path, $file->original_name, [
            'Content-Type' => $file->mime_type,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=300',
        ]);
    }

    public function destroy(Request $request, TenantFile $file): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        $this->fileService->delete($tenant, $user, $file, $request);

        return ApiResponse::success(null, 'File deleted.');
    }
}
