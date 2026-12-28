<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Core\Http\ApiResponse;
use App\Core\Rbac\TenantPermissions;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\ChatChannelMember;
use App\Models\ChatMessage;
use App\Models\Tenant;
use App\Models\TenantFile;
use App\Models\User;
use App\Services\TenantHub\TenantFileService;
use App\Services\TenantHub\TenantRbacService;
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
        private readonly TenantRbacService $rbacService,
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

    public function signedUrl(Request $request, TenantFile $file): JsonResponse
    {
        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        if (! $this->canAccessFile($tenant, $user, $file, false)) {
            return ApiResponse::error('You are not authorized to access this private file.', 403);
        }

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

        $safeFilename = $this->sanitizeDownloadFilename($file->original_name ?: basename($file->path));
        $disposition = $file->mime_type === 'application/pdf' ? 'attachment' : 'inline';

        return $disk->response($file->path, $safeFilename, [
            'Content-Type' => $file->mime_type,
            'Content-Disposition' => sprintf('%s; filename="%s"', $disposition, $safeFilename),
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

        if (! $this->canAccessFile($tenant, $user, $file, true)) {
            return ApiResponse::error('You are not authorized to delete this private file.', 403);
        }

        $this->fileService->delete($tenant, $user, $file, $request);

        return ApiResponse::success(null, 'File deleted.');
    }

    private function canAccessFile(Tenant $tenant, User $user, TenantFile $file, bool $isDelete): bool
    {
        if ($file->uploaded_by === $user->id || $user->roles()->where('code', 'owner')->exists()) {
            return true;
        }

        if ($isDelete) {
            return $this->rbacService->userHasPermission($tenant, $user, TenantPermissions::FILES_DELETE);
        }

        return match ($file->category) {
            'logo', 'avatar' => true,
            'chat' => $this->rbacService->userHasPermission($tenant, $user, TenantPermissions::CHAT_ACCESS)
                && ChatMessage::query()
                    ->where('attachment_file_id', $file->id)
                    ->whereIn('channel_id', ChatChannelMember::query()->where('user_id', $user->id)->select('channel_id'))
                    ->exists(),
            'chatter' => $this->userHasAnyPermission($tenant, $user, [
                TenantPermissions::ACCOUNTING_VIEW,
                TenantPermissions::OPERATIONS_INVOICES_VIEW,
                TenantPermissions::OPERATIONS_EXPENSES_VIEW,
                TenantPermissions::OPERATIONS_QUOTES_VIEW,
                TenantPermissions::OPERATIONS_CONTACTS_VIEW,
                TenantPermissions::PURCHASING_VIEW,
                TenantPermissions::INVENTORY_VIEW,
                TenantPermissions::TICKETS_VIEW,
            ]),
            default => $this->userHasAnyPermission($tenant, $user, [
                TenantPermissions::COMPANY_SETTINGS_VIEW,
                TenantPermissions::ACCOUNTING_VIEW,
                TenantPermissions::OPERATIONS_INVOICES_VIEW,
                TenantPermissions::OPERATIONS_EXPENSES_VIEW,
                TenantPermissions::PURCHASING_VIEW,
                TenantPermissions::PRINT_TEMPLATES_VIEW,
                TenantPermissions::FILES_DELETE,
            ]),
        };
    }

    /**
     * @param  list<string>  $permissions
     */
    private function userHasAnyPermission(Tenant $tenant, User $user, array $permissions): bool
    {
        $held = $this->rbacService->getUserPermissions($tenant, $user);

        return array_intersect($permissions, $held) !== [];
    }

    private function sanitizeDownloadFilename(string $raw): string
    {
        $clean = preg_replace('/[\r\n"\\\\\/<>|:*?\x00-\x1F]/', '_', basename($raw)) ?: 'download';
        $clean = trim($clean, " .\t");

        return $clean !== '' ? mb_substr($clean, 0, 180) : 'download';
    }
}
