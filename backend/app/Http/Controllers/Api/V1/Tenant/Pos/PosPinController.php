<?php

namespace App\Http\Controllers\Api\V1\Tenant\Pos;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Pos\PosPinService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PosPinController extends Controller
{
    public function __construct(
        private readonly PosPinService $pinService,
    ) {}

    public function set(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user('tenant');

        $validated = $request->validate([
            'pin' => ['required', 'string', 'regex:/^\d{4,6}$/'],
            'user_id' => ['nullable', 'uuid'],
        ]);

        $targetUser = ! empty($validated['user_id'])
            ? User::query()->findOrFail($validated['user_id'])
            : $actor;

        $this->pinService->setPin($targetUser, $validated['pin'], $actor, $request);

        return ApiResponse::success([
            'user_id' => $targetUser->id,
            'has_pin' => true,
        ], 'Manager PIN updated securely.');
    }

    public function verify(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'pin' => ['required', 'string', 'regex:/^\d{4,6}$/'],
        ]);

        $manager = $this->pinService->verifyManagerPin($validated['pin']);
        if ($manager === null) {
            return ApiResponse::error(
                'الرقم السري للمشرف غير صحيح أو غير مخوّل | Invalid or unauthorized Manager PIN.',
                403
            );
        }

        return ApiResponse::success([
            'authorized' => true,
            'manager' => [
                'id' => $manager->id,
                'name' => $manager->name,
                'email' => $manager->email,
            ],
        ], 'Manager PIN verified.');
    }
}
