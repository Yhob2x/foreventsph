<?php

namespace App\Http\Middleware;

use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Models\User;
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
 *
 * Signing out gives the account a new remember token. Sessions that began with the old one end here, so signing out on
 * one device ends the sign-in on all of them. A new password does the same for an admin, and so does turning the second
 * sign-in step on or off.
 *
 * A super admin without that step reaches only the page that sets it up (BR-313). It is checked here because every admin
 * page and endpoint passes here.
 */
class EnsureUserIsActive
{
    private const ADMIN_IDLE_MINUTES = 30;

    private const ADMIN_ACTIVE_AT = 'admin_active_at';

    private const SIGN_IN = 'sign_in_';

    /** Also called at sign-in (AppServiceProvider): the session keeps its data then, and old values would end the new sign-in at once. */
    public static function markActive(Request $request, User $user): void
    {
        $request->session()->put([self::ADMIN_ACTIVE_AT => now()->getTimestamp(), self::SIGN_IN.$user->id => self::signIn($user)]);
    }

    private static function signIn(User $user): string
    {
        // The column itself: getRememberToken() is null for admins, which would hide a sign-out or suspension.
        $stored = $user->getAttributes();

        return hash('sha256', ($stored['remember_token'] ?? '').$user->getAuthPassword().($stored['two_factor_confirmed_at'] ?? ''));
    }

    private static function sessionEnded(Request $request, User $user): bool
    {
        $now = now()->getTimestamp();
        $session = $request->session();

        return $session->get(self::SIGN_IN.$user->id, self::signIn($user)) !== self::signIn($user)
            || ($user->isAdmin() && $now - $session->get(self::ADMIN_ACTIVE_AT, $now) >= self::ADMIN_IDLE_MINUTES * 60);
    }

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $ended = $user !== null && $request->hasSession() && self::sessionEnded($request, $user);

        if ($user !== null && ($ended || $user->status !== UserStatus::Active)) {
            // This session only: logout() would change the remember token again and end a newer sign-in elsewhere.
            Auth::guard('web')->logoutCurrentDevice();
            if ($request->hasSession()) {
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }

            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return redirect()->to($request->fullUrl());
            }

            if ($user->status === UserStatus::Active) {
                throw new AuthenticationException;
            }

            // Google sign-in shows the reason; admins sign in with a password, and older suspensions have no reason to show.
            throw ! $user->isAdmin() && app(ModerationActionService::class)->forAccount($user) !== null
                ? ApiException::accountSuspended('Sign in again to read why.')
                : ApiException::accountSuspended();
        }

        if ($user !== null && $request->hasSession()) {
            self::markActive($request, $user);
        }

        if ($request->is('admin', 'admin/*', 'api/v1/admin/*') && ! $request->is('admin/two-factor', 'api/v1/admin/two-factor', 'api/v1/admin/two-factor/confirm')
            && $user?->mustSetUpTwoFactor()) {
            if ($request->is('api/*')) {
                throw new ApiException(403, 'TWO_FACTOR_SETUP_REQUIRED', 'Set up the second sign-in step first. Open the admin area to start.');
            }

            return redirect('/admin/two-factor');
        }

        return $next($request);
    }
}
