<?php

namespace App\Providers;

use App\Actions\Fortify\ResetUserPassword;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Http\Middleware\EnsureUserIsActive;
use App\Http\Resources\MeResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Contracts\FailedPasswordResetLinkRequestResponse;
use Laravel\Fortify\Contracts\FailedPasswordResetResponse;
use Laravel\Fortify\Contracts\LoginResponse;
use Laravel\Fortify\Contracts\PasswordResetResponse;
use Laravel\Fortify\Contracts\SuccessfulPasswordResetLinkRequestResponse;
use Laravel\Fortify\Fortify;

/**
 * Laravel Fortify (ADR-0007). Admins sign in with a password; suppliers and customers use
 * Google (ADR-0004, ADR-0006). Responses keep the JSON the pages already read.
 */
class FortifyServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // routes/web.php lists the Fortify routes the app uses, with its own rate limits.
        Fortify::ignoreRoutes();

        $this->app->instance(LoginResponse::class, new class implements LoginResponse
        {
            public function toResponse($request): JsonResponse
            {
                $user = $request->user();
                EnsureUserIsActive::markAdminActive($request);
                $user->forceFill(['last_login_at' => now()])->save();

                return MeResource::make($user->load(['roles', 'suppliers']))->response();
            }
        });

        // Same answer whether or not the email has an account (no account enumeration).
        $linkSent = fn () => new class implements FailedPasswordResetLinkRequestResponse, SuccessfulPasswordResetLinkRequestResponse
        {
            public function toResponse($request): JsonResponse
            {
                return response()->json(['message' => 'If an account exists for that email, we sent a link to reset the password.'], 202);
            }
        };
        $this->app->bind(SuccessfulPasswordResetLinkRequestResponse::class, $linkSent);
        $this->app->bind(FailedPasswordResetLinkRequestResponse::class, $linkSent);

        $this->app->bind(PasswordResetResponse::class, fn () => new class implements PasswordResetResponse
        {
            public function toResponse($request): JsonResponse
            {
                return response()->json(['message' => 'Your password was reset. You can now sign in.']);
            }
        });
        $this->app->bind(FailedPasswordResetResponse::class, fn () => new class implements FailedPasswordResetResponse
        {
            public function toResponse($request)
            {
                throw ValidationException::withMessages(['email' => 'This password reset link is invalid or has expired. Request a new one.']);
            }
        });
    }

    public function boot(): void
    {
        Fortify::resetUserPasswordsUsing(ResetUserPassword::class);

        Fortify::authenticateUsing(function (Request $request): ?User {
            $email = $request->string('email')->trim()->lower()->toString();
            $user = User::where('email', $email)->first();
            // The database ignores accents when it compares; the typed email must match exactly.
            if ($user === null || mb_strtolower($user->email) !== $email || ! Hash::check($request->string('password')->toString(), (string) $user->password)) {
                return null;
            }
            // Suppliers sign in with Google only (ADR-0004).
            if ($user->hasRole('supplier')) {
                throw ValidationException::withMessages(['email' => 'Suppliers sign in with Google.']);
            }
            // Customers too (ADR-0006), even if they set a password through a reset link.
            if (! $user->isAdmin()) {
                throw ValidationException::withMessages(['email' => 'This account signs in with Google.']);
            }
            if ($user->status !== UserStatus::Active) {
                throw ApiException::accountSuspended('Ask a super admin.');
            }

            // Fortify reads `remember` after this: an admin sign-in ends with its session.
            $request->merge(['remember' => false]);

            return $user;
        });
    }
}
