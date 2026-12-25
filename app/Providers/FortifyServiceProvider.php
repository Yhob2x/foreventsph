<?php

namespace App\Providers;

use App\Actions\Fortify\ResetUserPassword;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Http\Requests\Auth\TwoFactorLoginRequest;
use App\Http\Resources\MeResource;
use App\Models\AuditLog;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use App\Support\Auth\KnownAdminDevice;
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
use Laravel\Fortify\Events\TwoFactorAuthenticationFailed;
use Laravel\Fortify\Fortify;
use Laravel\Fortify\Http\Requests\TwoFactorLoginRequest as FortifyTwoFactorLoginRequest;

/**
 * Laravel Fortify (ADR-0007). Admins sign in with a password, super admins also with a code from their phone (BR-313);
 * suppliers and customers use Google (ADR-0004, ADR-0006). Responses keep the JSON the pages already read.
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
                app(AuditLogger::class)->record('admin.signed_in', $user, $user);
                KnownAdminDevice::remember($user);

                return MeResource::make($user->load(['roles', 'suppliers']))->response();
            }
        };
        $this->app->instance(LoginResponse::class, $signedIn);
        $this->app->instance(TwoFactorLoginResponse::class, $signedIn);

        $this->app->bind(FailedTwoFactorLoginResponse::class, fn () => new class implements FailedTwoFactorLoginResponse
        {
            public function toResponse($request)
            {
                throw ValidationException::withMessages(['code' => 'That code is not right. Enter the code your app shows now, or a recovery code you have not used.']);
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
        // Short and in lower case, because people type them from paper.
        Fortify::generateRecoveryCodesUsing(fn () => Str::lower(Str::random(5).'-'.Str::random(5)));

        Event::listen(fn (TwoFactorAuthenticationChallenged $event) => session()->put(TwoFactorLoginRequest::STARTED_AT, now()->getTimestamp()));
        // The password was right, so a wrong code is worth seeing in the audit log.
        Event::listen(fn (TwoFactorAuthenticationFailed $event) => app(AuditLogger::class)->record('admin.two_factor.failed', null, $event->user));
        Event::listen(fn (RecoveryCodeReplaced $event) => app(AuditLogger::class)->record('admin.two_factor.recovery_code_used', $event->user, $event->user));

        Fortify::authenticateUsing(function (Request $request): ?User {
            $email = $request->string('email')->trim()->lower()->toString();
            $user = User::where('email', $email)->first();
            // The database ignores accents when it compares; the typed email must match exactly.
            if ($user === null || mb_strtolower($user->email) !== $email || ! Hash::check($request->string('password')->toString(), (string) $user->password)) {
                if ($user?->isAdmin()) {
                    self::recordFailure($user);
                }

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

    /** A wrong password for an admin (SECURITY_GUIDELINES §3.12). The `login` limiter keeps it to 10 rows in 15 minutes, and 10 more for each known browser. */
    private static function recordFailure(User $admin): void
    {
        $audit = app(AuditLogger::class);
        $audit->record('admin.sign_in_failed', null, $admin);
        $recent = fn (string $action) => AuditLog::query()->where('action', $action)->where('auditable_type', $admin->getMorphClass())
            ->where('auditable_id', $admin->id)->where('created_at', '>', now()->subMinutes(15));
        if ($recent('admin.sign_in_failed')->count() >= 10 && ! $recent('admin.sign_in_failed_10_times')->exists()) {
            $audit->record('admin.sign_in_failed_10_times', null, $admin);
        }
    }
}
