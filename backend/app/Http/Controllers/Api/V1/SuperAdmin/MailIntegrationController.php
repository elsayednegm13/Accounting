<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\EmailDeliveryLog;
use App\Models\PlatformMailConfig;
use App\Models\SuperAdmin;
use App\Services\Platform\PlatformMailService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class MailIntegrationController extends Controller
{
    public function __construct(
        private readonly PlatformMailService $mailService,
    ) {}

    public function show(): JsonResponse
    {
        $config = $this->mailService->getConfig();

        return ApiResponse::success([
            'config' => $this->mailService->toSafeArray($config),
        ], 'Mail integration configuration fetched.');
    }

    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'driver' => ['required', 'string', Rule::in(PlatformMailConfig::VALID_DRIVERS)],
            'is_active' => ['sometimes', 'boolean'],
            'from_name' => ['required', 'string', 'max:120'],
            'from_email' => ['required', 'string', 'email', 'max:255'],
            'reply_to_email' => ['nullable', 'string', 'email', 'max:255'],
            'domain_name' => ['nullable', 'string', 'max:255'],
            'domain_verified' => ['sometimes', 'boolean'],
            'resend_api_key' => ['nullable', 'string', 'max:500'],
            'smtp_host' => ['nullable', 'string', 'max:255'],
            'smtp_port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'smtp_username' => ['nullable', 'string', 'max:255'],
            'smtp_password' => ['nullable', 'string', 'max:500'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updated = $this->mailService->updateConfig($validated, $admin, $request);

        return ApiResponse::success([
            'config' => $this->mailService->toSafeArray($updated),
        ], 'Mail integration configuration updated.');
    }

    public function test(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'to_email' => ['required', 'string', 'email', 'max:255'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $result = $this->mailService->sendTestEmail($validated['to_email'], $admin, $request);

        return ApiResponse::success($result, 'Test email processed.');
    }

    public function logs(Request $request): JsonResponse
    {
        $query = EmailDeliveryLog::query()
            ->with('tenant:id,name,slug')
            ->orderByDesc('created_at');

        if ($status = trim((string) $request->query('status', ''))) {
            $query->where('status', $status);
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(static function ($q) use ($search): void {
                $q->where('recipient_email', 'ILIKE', "%{$search}%")
                    ->orWhere('subject', 'ILIKE', "%{$search}%");
            });
        }

        return ApiResponse::success([
            'logs' => $query->limit(100)->get(),
        ], 'Email delivery logs fetched.');
    }
}
