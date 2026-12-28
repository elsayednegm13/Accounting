<?php

namespace App\Http\Controllers\Api\V1\Tenant\Excel;

use App\Core\Http\ApiResponse;
use App\Core\Rbac\TenantPermissions;
use App\Core\Tenancy\TenantContext;
use App\Http\Controllers\Controller;
use App\Models\ExcelImportJob;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Excel\ExcelExportService;
use App\Services\Excel\ExcelImportService;
use App\Services\Excel\ExcelTemplateService;
use App\Services\Tenancy\BranchScopeService;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class ExcelController extends Controller
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly TenantRbacService $rbacService,
        private readonly BranchScopeService $branchScope,
        private readonly ExcelTemplateService $templateService,
        private readonly ExcelImportService $importService,
        private readonly ExcelExportService $exportService,
    ) {}

    public function downloadTemplate(Request $request, string $dataset): Response|JsonResponse
    {
        if (! in_array($dataset, ExcelTemplateService::DATASETS, true)) {
            return ApiResponse::error("Unsupported template dataset [{$dataset}].", 422);
        }

        $locale = $request->query('locale') === 'en' ? 'en' : 'ar';
        $binary = $this->templateService->generateTemplate($dataset, $locale);

        return response($binary, 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => "attachment; filename=\"template_{$dataset}.xlsx\"",
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function previewImport(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'dataset' => ['required', 'string', Rule::in(ExcelImportJob::DATASETS)],
            'file' => ['required', 'file', 'max:10240', 'mimes:xlsx,xls,csv,txt'],
        ]);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        if ($denied = $this->assertImportDatasetPermission($tenant, $user, $validated['dataset'])) {
            return $denied;
        }

        $job = $this->importService->preview(
            dataset: $validated['dataset'],
            uploadedFile: $request->file('file'),
            actor: $user,
        );

        return ApiResponse::success($job, 'Excel dry-run preview completed.', 201);
    }

    public function listImportJobs(): JsonResponse
    {
        $jobs = ExcelImportJob::query()
            ->with('creator:id,name')
            ->orderByDesc('created_at')
            ->limit(50)
            ->get();

        return ApiResponse::success($jobs, 'Excel import jobs fetched.');
    }

    public function showImportJob(ExcelImportJob $excelImportJob): JsonResponse
    {
        $excelImportJob->load('creator:id,name');

        return ApiResponse::success($excelImportJob, 'Excel import job details fetched.');
    }

    public function commitImport(Request $request, ExcelImportJob $excelImportJob): JsonResponse
    {
        $validated = $request->validate([
            'skip_errors' => ['nullable', 'boolean'],
            'async' => ['nullable', 'boolean'],
        ]);

        /** @var Tenant $tenant */
        $tenant = $this->tenantContext->tenant();
        /** @var User $user */
        $user = $request->user('tenant');

        if ($denied = $this->assertImportDatasetPermission($tenant, $user, $excelImportJob->dataset)) {
            return $denied;
        }

        $result = $this->importService->commit(
            job: $excelImportJob,
            skipErrors: (bool) ($validated['skip_errors'] ?? false),
            actor: $user,
            async: (bool) ($validated['async'] ?? false),
            request: $request,
        );

        return ApiResponse::success(
            $result,
            $result['queued'] ? 'Excel import queued for background processing.' : 'Excel import committed successfully.',
            $result['queued'] ? 202 : 200
        );
    }

    public function exportDataset(Request $request, string $dataset): Response|JsonResponse
    {
        if (! in_array($dataset, ExcelExportService::DATASETS, true)) {
            return ApiResponse::error("Unsupported export dataset [{$dataset}].", 422);
        }

        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'from_date' => ['nullable', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'date_format:Y-m-d'],
            'as_of_date' => ['nullable', 'date_format:Y-m-d'],
            'branch_id' => ['nullable', 'string'],
            'locale' => ['nullable', 'string', Rule::in(['ar', 'en'])],
        ]);

        $scope = $this->branchScope->resolveReportBranchFilter($actor, $validated['branch_id'] ?? null);
        $validated['branch_id'] = $scope['branch_id'];
        $validated['allowed_branch_ids'] = $scope['allowed_branch_ids'];

        $locale = $validated['locale'] ?? 'ar';
        $binary = $this->exportService->export($dataset, $validated, $locale);

        return response($binary, 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => "attachment; filename=\"{$dataset}_export.xlsx\"",
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function assertImportDatasetPermission(Tenant $tenant, User $user, string $dataset): ?JsonResponse
    {
        $required = match ($dataset) {
            'items' => TenantPermissions::OPERATIONS_ITEMS_MANAGE,
            'contacts' => TenantPermissions::OPERATIONS_CONTACTS_MANAGE,
            'accounts' => TenantPermissions::ACCOUNTING_COA_MANAGE,
            default => null,
        };

        if ($required !== null && ! $this->rbacService->userHasPermission($tenant, $user, $required)) {
            return ApiResponse::error(
                "Missing required permission [{$required}] to import dataset [{$dataset}].",
                403
            );
        }

        return null;
    }
}
