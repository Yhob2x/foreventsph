<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use App\Services\Auth\AdminTwoFactor;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Blocks admin features until the admin has set up two-factor sign-in (when required). */
class EnsureAdminTwoFactor
{
    public function __construct(private readonly AdminTwoFactor $twoFactor) {}

    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user() !== null && $this->twoFactor->setupRequired($request->user())) {
            throw new ApiException(403, 'TWO_FACTOR_SETUP_REQUIRED', 'Set up two-factor sign-in before using admin features.');
        }

        return $next($request);
    }
}
