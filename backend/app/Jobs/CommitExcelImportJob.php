<?php

namespace App\Jobs;

use App\Core\Tenancy\Middleware\TenantJobMiddleware;
use App\Models\ExcelImportJob;
use App\Models\User;
use App\Services\Excel\ExcelImportService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class CommitExcelImportJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 2;

    public int $timeout = 180;

    public function __construct(
        public string $tenantId,
        public string $importJobId,
        public ?string $actorUserId = null,
    ) {}

    /**
     * @return list<object>
     */
    public function middleware(): array
    {
        return [new TenantJobMiddleware($this->tenantId)];
    }

    public function handle(ExcelImportService $importService): void
    {
        $job = ExcelImportJob::query()->find($this->importJobId);
        if ($job === null || $job->status === ExcelImportJob::STATUS_COMPLETED) {
            return;
        }

        $actor = $this->actorUserId ? User::query()->find($this->actorUserId) : null;
        $importService->executeCommit($job, $actor);
    }
}
