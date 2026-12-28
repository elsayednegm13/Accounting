<?php

namespace App\Http\Controllers\Api\V1\Tenant;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Broadcast;

class BroadcastingAuthController extends Controller
{
    public function __invoke(Request $request): mixed
    {
        $tenantUser = $request->user('tenant');
        $request->setUserResolver(static fn () => $tenantUser);

        return Broadcast::auth($request);
    }
}
