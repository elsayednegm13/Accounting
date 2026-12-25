<?php

namespace App\Http\Controllers\Api\V1\PublicSite;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\SupportTicket;
use App\Services\Platform\SupportTicketService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ContactController extends Controller
{
    public function __construct(
        private readonly SupportTicketService $ticketService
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

        return ApiResponse::success(
            ['ticket' => $ticket],
            'Support request received successfully.',
            201
        );
    }
}
