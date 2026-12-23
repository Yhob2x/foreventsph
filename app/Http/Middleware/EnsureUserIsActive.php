<?php

namespace App\Http\Middleware;

use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Suspended or deactivated users keep their roles but fail every authenticated request
 * (USER_ROLES_PERMISSIONS §1.4). Their session is ended. A page request then starts again as a guest,
 * so the page's own guard sends the visitor to the right sign-in page.
 */
class EnsureUserIsActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user !== null && $user->status !== UserStatus::Active) {
            Auth::guard('web')->logout();
            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }

            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return redirect()->to($request->fullUrl());
            }

            throw ApiException::accountSuspended();
        }

        return $next($request);
    }
}
