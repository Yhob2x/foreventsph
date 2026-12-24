<?php

namespace App\Http\Middleware;

use App\Support\VisitorAddress;
use Illuminate\Routing\Middleware\ThrottleRequests;

/** Laravel's `throttle:60,1`, with guests counted by VisitorAddress instead of the full IP address. */
class ThrottleVisitors extends ThrottleRequests
{
    protected function resolveRequestSignature($request)
    {
        return $request->user()
            ? parent::resolveRequestSignature($request)
            : sha1($request->route()?->getDomain().'|'.VisitorAddress::of($request));
    }
}
