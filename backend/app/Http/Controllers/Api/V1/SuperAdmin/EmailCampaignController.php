<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Audit\AuditLogger;
use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Jobs\CampaignDispatchJob;
use App\Models\EmailCampaign;
use App\Models\SuperAdmin;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class EmailCampaignController extends Controller
{
    public function __construct(
        private readonly AuditLogger $auditLogger
    ) {}

    public function index(): JsonResponse
    {
        $campaigns = EmailCampaign::query()
            ->with(['plan:id,code,name_ar,name_en', 'creator:id,name,email'])
            ->latest('created_at')
            ->get();

        return ApiResponse::success(['campaigns' => $campaigns], 'Email campaigns fetched.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:180'],
            'subject_ar' => ['required', 'string', 'max:200'],
            'subject_en' => ['required', 'string', 'max:200'],
            'body_ar' => ['required', 'string', 'min:5'],
            'body_en' => ['required', 'string', 'min:5'],
            'audience' => ['required', 'string', Rule::in(EmailCampaign::AUDIENCES)],
            'plan_id' => ['nullable', 'required_if:audience,plan', 'uuid', 'exists:plans,id'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $campaign = EmailCampaign::query()->create([
            'title' => trim($validated['title']),
            'subject_ar' => trim($validated['subject_ar']),
            'subject_en' => trim($validated['subject_en']),
            'body_ar' => trim($validated['body_ar']),
            'body_en' => trim($validated['body_en']),
            'audience' => $validated['audience'],
            'plan_id' => $validated['audience'] === 'plan' ? ($validated['plan_id'] ?? null) : null,
            'status' => EmailCampaign::STATUS_DRAFT,
            'created_by' => $admin->id,
        ]);

        $this->auditLogger->record(
            event: 'platform.campaign.created',
            actor: $admin,
            auditable: $campaign,
            newValues: ['title' => $campaign->title, 'audience' => $campaign->audience],
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success(
            ['campaign' => $campaign->load('plan:id,code,name_ar,name_en')],
            'Email campaign created as draft.',
            201
        );
    }

    public function show(EmailCampaign $campaign): JsonResponse
    {
        return ApiResponse::success([
            'campaign' => $campaign->load(['plan:id,code,name_ar,name_en', 'creator:id,name,email']),
        ], 'Email campaign fetched.');
    }

    public function send(Request $request, EmailCampaign $campaign): JsonResponse
    {
        if (in_array($campaign->status, [EmailCampaign::STATUS_QUEUED, EmailCampaign::STATUS_SENDING, EmailCampaign::STATUS_SENT], true)) {
            return ApiResponse::error('Campaign has already been queued or sent.', 422);
        }

        $campaign->forceFill(['status' => EmailCampaign::STATUS_QUEUED])->save();

        CampaignDispatchJob::dispatch($campaign->id);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $this->auditLogger->record(
            event: 'platform.campaign.dispatched',
            actor: $admin,
            auditable: $campaign,
            newValues: ['status' => $campaign->status, 'audience' => $campaign->audience],
            request: $request,
            tenantId: null,
        );

        return ApiResponse::success(
            ['campaign' => $campaign->fresh()],
            'Email campaign queued for dispatch.',
            202
        );
    }
}
