<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Page guard for the supplier and admin areas: people without the role go to that area's sign-in page,
 * which sends them back afterwards. Data endpoints keep their own role and policy checks.
 *
 * Usage: `role.page:supplier,/supplier/login`, `role.page:admin|super_admin,/admin/login`.
 */
class RedirectUnlessRole
{
    public function handle(Request $request, Closure $next, string $roles, string $signInPath): Response
    {
        if (! $request->user()?->hasAnyRole(explode('|', $roles))) {
            return redirect($signInPath.'?'.http_build_query(['redirect' => $request->getRequestUri()]));
        }

        return $next($request);
    }
}
