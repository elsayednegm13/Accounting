<?php

namespace App\Http\Controllers\Api\V1\PublicSite;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\ContactLead;
use App\Models\SupportTicket;
use App\Services\Platform\ContactLeadService;
use App\Services\Platform\SupportTicketService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ContactController extends Controller
{
    public function __construct(
        private readonly SupportTicketService $ticketService,
        private readonly ContactLeadService $leadService,
    ) {}

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'requester_name' => ['required', 'string', 'max:150'],
            'requester_email' => ['required', 'string', 'email', 'max:190'],
            'requester_phone' => ['nullable', 'string', 'max:40'],
            'requester_company' => ['nullable', 'string', 'max:190'],
            'department' => ['required', 'string', Rule::in(SupportTicket::DEPARTMENTS)],
            'priority' => ['nullable', 'string', Rule::in(SupportTicket::PRIORITIES)],
            'subject' => ['required', 'string', 'max:200'],
            'message' => ['required', 'string', 'min:5', 'max:5000'],
        ]);

        $ticket = $this->ticketService->createWebsiteTicket($validated);
        $this->leadService->createFromWebsiteContact($ticket, $validated);

        return ApiResponse::success(
            ['ticket' => $ticket],
            'Support request received successfully.',
            201
        );
    }

    public function storeQuoteRequest(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'inquiry_type' => ['nullable', 'string', Rule::in(ContactLead::VALID_TYPES)],
            'name' => ['required', 'string', 'max:180'],
            'email' => ['required', 'string', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'company_name' => ['nullable', 'string', 'max:190'],
            'employees_count' => ['nullable', 'string', 'max:40'],
            'branches_count' => ['nullable', 'integer', 'min:1', 'max:10000'],
            'interested_plan_id' => ['nullable', 'uuid', 'exists:plans,id'],
            'subject' => ['nullable', 'string', 'max:220'],
            'message' => ['required', 'string', 'min:5', 'max:5000'],
        ]);

        $lead = $this->leadService->createQuoteRequest($validated);

        return ApiResponse::success(
            ['lead' => $lead],
            'Quote request submitted successfully.',
            201
        );
    }
}
