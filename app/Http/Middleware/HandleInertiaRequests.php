<?php

namespace App\Http\Middleware;

use Inertia\Middleware;

/**
 * Inertia root (ADR-0007). Pages load the signed-in user from GET /api/v1/me (hybrid loading),
 * so no user data is shared as props.
 */
class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';
}
