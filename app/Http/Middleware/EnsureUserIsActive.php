<?php

namespace App\Http\Middleware;

use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Services\Moderation\ModerationActionService;
use Closure;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Suspended or deactivated users keep their roles but fail every authenticated request
 * (USER_ROLES_PERMISSIONS §1.4). Their session is ended. A page request then starts again as a guest,
 * so the page's own guard sends the visitor to the right sign-in page.
 *
 * An admin's session also ends after 30 minutes without a request (BR-313). Admin pages do not poll, so an open tab
 * does not keep it alive.
 */
class EnsureUserIsActive
{
    private const ADMIN_IDLE_MINUTES = 30;

    private const ADMIN_ACTIVE_AT = 'admin_active_at';

    /** Also called at sign-in: the session keeps its data then, so an old time would end the new sign-in at once. */
    public static function markAdminActive(Request $request): void
    {
        $request->session()->put(self::ADMIN_ACTIVE_AT, now()->getTimestamp());
    }

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $idle = $user !== null && $request->hasSession() && $user->isAdmin()
            && now()->getTimestamp() - $request->session()->get(self::ADMIN_ACTIVE_AT, now()->getTimestamp()) >= self::ADMIN_IDLE_MINUTES * 60;

        if ($user !== null && ($idle || $user->status !== UserStatus::Active)) {
            Auth::guard('web')->logout();
            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }

            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return redirect()->to($request->fullUrl());
            }

            if ($idle) {
                throw new AuthenticationException;
            }

            // Google sign-in shows the reason; admins sign in with a password, and older suspensions have no reason to show.
            throw ! $user->isAdmin() && app(ModerationActionService::class)->forAccount($user) !== null
                ? ApiException::accountSuspended('Sign in again to read why.')
                : ApiException::accountSuspended();
        }

        if ($request->hasSession() && $user?->isAdmin()) {
            self::markAdminActive($request);
        }

        return $next($request);
    }
}
