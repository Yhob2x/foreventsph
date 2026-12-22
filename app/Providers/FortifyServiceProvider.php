<?php

namespace App\Providers;

use App\Actions\Fortify\ResetUserPassword;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Http\Requests\Auth\TwoFactorLoginRequest;
use App\Http\Resources\MeResource;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Contracts\FailedPasswordResetLinkRequestResponse;
use Laravel\Fortify\Contracts\FailedPasswordResetResponse;
use Laravel\Fortify\Contracts\FailedTwoFactorLoginResponse;
use Laravel\Fortify\Contracts\LoginResponse;
use Laravel\Fortify\Contracts\PasswordResetResponse;
use Laravel\Fortify\Contracts\SuccessfulPasswordResetLinkRequestResponse;
use Laravel\Fortify\Contracts\TwoFactorLoginResponse;
use Laravel\Fortify\Events\RecoveryCodeReplaced;
use Laravel\Fortify\Events\TwoFactorAuthenticationChallenged;
use Laravel\Fortify\Fortify;
use Laravel\Fortify\Http\Requests\TwoFactorLoginRequest as FortifyTwoFactorLoginRequest;

/**
 * Laravel Fortify (ADR-0007). Admins sign in with a password and two-factor code; suppliers and
 * customers use Google (ADR-0004, ADR-0006). Responses keep the JSON the pages already read.
 */
class FortifyServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // routes/web.php lists the Fortify routes the app uses, with its own rate limits.
        Fortify::ignoreRoutes();

        $this->app->bind(FortifyTwoFactorLoginRequest::class, TwoFactorLoginRequest::class);

        $signedIn = new class implements LoginResponse, TwoFactorLoginResponse
        {
            public function toResponse($request): JsonResponse
            {
                $user = $request->user();
                $user->forceFill(['last_login_at' => now()])->save();

                return MeResource::make($user->load(['roles', 'suppliers']))->response();
            }
        };
        $this->app->instance(LoginResponse::class, $signedIn);
        $this->app->instance(TwoFactorLoginResponse::class, $signedIn);

        $this->app->instance(FailedTwoFactorLoginResponse::class, new class implements FailedTwoFactorLoginResponse
        {
            public function toResponse($request)
            {
                throw ValidationException::withMessages(['code' => 'That code is not valid. Try the latest code from your authenticator app.']);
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
        Fortify::generateRecoveryCodesUsing(fn () => Str::lower(Str::random(5).'-'.Str::random(5)));

        Fortify::authenticateUsing(function (Request $request): ?User {
            $user = User::where('email', $request->string('email')->lower()->toString())->first();
            if ($user === null || ! Hash::check($request->string('password')->toString(), (string) $user->password)) {
                return null;
            }
            // Suppliers sign in with Google only (ADR-0004).
            if ($user->hasRole('supplier')) {
                throw ValidationException::withMessages(['email' => 'Suppliers sign in with Google.']);
            }
            if ($user->status !== UserStatus::Active) {
                throw ApiException::accountSuspended();
            }

            return $user;
        });

        // The two-factor step must follow a recent password step (TwoFactorLoginRequest).
        Event::listen(TwoFactorAuthenticationChallenged::class, fn () => session()->put(TwoFactorLoginRequest::STARTED_AT, now()->getTimestamp()));

        Event::listen(RecoveryCodeReplaced::class, fn (RecoveryCodeReplaced $event) => app(AuditLogger::class)->record('admin.two_factor.recovery_code_used', $event->user, $event->user));
    }
}
