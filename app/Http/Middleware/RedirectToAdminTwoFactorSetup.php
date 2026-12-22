<?php

namespace App\Http\Middleware;

use App\Services\Auth\AdminTwoFactor;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** MASTER_BLUEPRINT §13: admin pages stay locked until two-factor sign-in is set up (the API enforces it too). */
class RedirectToAdminTwoFactorSetup
{
    public function __construct(private readonly AdminTwoFactor $twoFactor) {}

    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user() !== null && $this->twoFactor->setupRequired($request->user()) && ! $request->is('admin/two-factor')) {
            return redirect('/admin/two-factor');
        }

        return $next($request);
    }
}
