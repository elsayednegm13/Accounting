<?php

namespace App\Http\Controllers\Api\V1\SuperAdmin;

use App\Core\Http\ApiResponse;
use App\Core\Tenancy\Rules\ValidTenantSlug;
use App\Http\Controllers\Controller;
use App\Models\ContactLead;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Services\Platform\ContactLeadService;
use App\Support\ApiPaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class ContactLeadController extends Controller
{
    public function __construct(
        private readonly ContactLeadService $leadService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = ContactLead::query()
            ->with([
                'interestedPlan:id,code,name_ar,name_en,price_monthly,currency',
                'assignedAdmin:id,name,email',
                'convertedTenant:id,name,slug',
                'convertedInvoice:id,invoice_number,total,currency,status',
            ])
            ->orderByDesc('created_at');

        if ($type = trim((string) $request->query('inquiry_type', ''))) {
            $query->where('inquiry_type', $type);
        }
        if ($status = trim((string) $request->query('status', ''))) {
            $query->where('status', $status);
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(static function ($q) use ($search): void {
                $q->where('lead_number', 'ILIKE', "%{$search}%")
                    ->orWhere('name', 'ILIKE', "%{$search}%")
                    ->orWhere('email', 'ILIKE', "%{$search}%")
                    ->orWhere('company_name', 'ILIKE', "%{$search}%")
                    ->orWhere('subject', 'ILIKE', "%{$search}%");
            });
        }

        $paged = ApiPaginator::paginate($query, $request);

        return ApiResponse::success([
            'leads' => $paged['items'],
            'meta' => $paged['meta'],
        ], 'Contact leads fetched.');
    }

    public function update(Request $request, ContactLead $lead): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['sometimes', 'string', Rule::in(ContactLead::VALID_STATUSES)],
            'assigned_to' => ['nullable', 'uuid', 'exists:super_admins,id'],
            'internal_notes' => ['nullable', 'string', 'max:4000'],
        ]);

        $lead->fill($validated)->save();

        return ApiResponse::success([
            'lead' => $lead->fresh(['interestedPlan:id,code,name_ar,name_en', 'assignedAdmin:id,name,email', 'convertedTenant:id,name,slug', 'convertedInvoice:id,invoice_number,total,currency,status']),
        ], 'Lead updated successfully.');
    }

    public function reply(Request $request, ContactLead $lead): JsonResponse
    {
        $validated = $request->validate([
            'subject' => ['required', 'string', 'max:220'],
            'body' => ['required', 'string', 'min:3', 'max:5000'],
            'status' => ['nullable', 'string', Rule::in(ContactLead::VALID_STATUSES)],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updated = $this->leadService->replyToLead(
            $lead,
            $admin,
            $validated['subject'],
            $validated['body'],
            $validated['status'] ?? null,
            $request
        );

        return ApiResponse::success(['lead' => $updated], 'Reply queued and sent to lead.');
    }

    public function convertToInvoice(Request $request, ContactLead $lead): JsonResponse
    {
        $validated = $request->validate([
            'tenant_id' => ['nullable', 'uuid', 'exists:tenants,id'],
            'plan_id' => ['required', 'uuid', 'exists:plans,id'],
            'billing_cycle' => ['nullable', 'string', Rule::in(PlatformSubscription::VALID_CYCLES)],
            'custom_price' => ['nullable', 'numeric', 'min:0'],
            'company_name' => ['nullable', 'string', 'max:180'],
            'slug' => ['required_without:tenant_id', 'nullable', 'string', 'max:63', new ValidTenantSlug, 'unique:tenants,slug'],
            'admin_name' => ['nullable', 'string', 'max:150'],
            'admin_email' => ['nullable', 'string', 'email', 'max:255'],
            'admin_password' => ['nullable', 'string', Password::min(8)],
            'recipient_email' => ['nullable', 'string', 'email', 'max:255'],
            'notes_ar' => ['nullable', 'string', 'max:2000'],
            'notes_en' => ['nullable', 'string', 'max:2000'],
            'send_email' => ['nullable', 'boolean'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $result = $this->leadService->convertToInvoice($lead, $admin, $validated, $request);

        return ApiResponse::success($result, 'Lead converted to subscription invoice successfully.', 201);
    }

    public function showFormConfig(): JsonResponse
    {
        return ApiResponse::success([
            'config' => $this->leadService->getContactFormConfig(),
        ], 'Contact form configuration fetched.');
    }

    public function updateFormConfig(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'show_company_field' => ['sometimes', 'boolean'],
            'show_phone_field' => ['sometimes', 'boolean'],
            'show_branches_field' => ['sometimes', 'boolean'],
            'show_employees_field' => ['sometimes', 'boolean'],
            'show_plan_selector' => ['sometimes', 'boolean'],
            'notification_email' => ['required', 'string', 'email', 'max:255'],
            'auto_reply_ar' => ['required', 'string', 'max:2000'],
            'auto_reply_en' => ['required', 'string', 'max:2000'],
        ]);

        /** @var SuperAdmin $admin */
        $admin = $request->user('super_admin');

        $updated = $this->leadService->updateContactFormConfig($validated, $admin, $request);

        return ApiResponse::success(['config' => $updated], 'Contact form configuration updated.');
    }
}
