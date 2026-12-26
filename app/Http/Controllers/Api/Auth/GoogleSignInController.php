<?php

namespace App\Http\Controllers\Api\Auth;

use App\Actions\Auth\RegisterCustomer;
use App\Actions\Auth\RegisterSupplier;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Auth\GoogleSignInRequest;
use App\Http\Resources\MeResource;
use App\Models\User;
use App\Services\Moderation\ModerationActionService;
use App\Support\Auth\GoogleIdToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\ValidationException;

/**
 * Suppliers (ADR-0004) and customers (ADR-0006) sign in and sign up with Google only.
 * Admins use password sign-in. One account may hold both the customer and supplier roles.
 */
class GoogleSignInController extends Controller
{
    public function __invoke(
        GoogleSignInRequest $request,
        GoogleIdToken $tokens,
        RegisterSupplier $registerSupplier,
        RegisterCustomer $registerCustomer,
    ): JsonResponse {
        // Without the site's own address in the request there is no session to sign in to; stop before an account is made.
        if (! $request->hasSession()) {
            throw new ApiException(403, 'SESSION_REQUIRED', 'Sign in from the foreventsPh website.');
        }

        $google = $tokens->verify($request->string('credential')->toString());
        if ($google === null) {
            throw new ApiException(401, 'GOOGLE_TOKEN_INVALID', 'Google sign-in failed. Please try again.');
        }

        $user = User::where('google_id', $google['sub'])->first()
            ?? User::where('email', $google['email'])->first();
        $created = false;

        if ($user !== null) {
            // The database ignores accents when it compares; only the exact address proves who owns the account.
            if ($user->google_id !== $google['sub'] && mb_strtolower($user->email) !== $google['email']) {
                throw ValidationException::withMessages(['credential' => 'Another account has an email address that is almost the same. Contact foreventsPh support.']);
            }
            if ($user->hasAnyRole(['admin', 'super_admin'])) {
                // Admin accounts never sign in through Google.
                throw ValidationException::withMessages(['credential' => 'Use the admin sign-in page for this account.']);
            }
            if ($user->status === UserStatus::Deactivated) {
                throw new ApiException(403, 'ACCOUNT_DELETED', 'This account was deleted. Contact foreventsPh support if you think this is a mistake.');
            }
            if ($user->status !== UserStatus::Active) {
                throw $this->suspended($user, $google['sub']);
            }
            if ($user->google_id === null) {
                // Google has verified that this person owns the email address.
                $user->forceFill(['google_id' => $google['sub'], 'email_verified_at' => $user->email_verified_at ?? now()])->save();
            } elseif ($user->google_id !== $google['sub']) {
                throw ValidationException::withMessages(['credential' => 'This email is linked to a different Google account.']);
            }
        }

        $registration = [
            'name' => $google['name'],
            'email' => $google['email'],
            'google_id' => $google['sub'],
        ];

        if ($request->input('account_type') === 'customer') {
            if ($user === null) {
                if (! $request->boolean('accept_terms')) {
                    throw new ApiException(422, 'REGISTRATION_REQUIRED', 'Accept the Terms and Privacy Policy to create your account.', [
                        'name' => $google['name'],
                        'email' => $google['email'],
                    ]);
                }
                $user = $registerCustomer->handle($registration);
                $created = true;
            } elseif (! $user->hasRole('customer')) {
                $user->assignRole('customer');
            }
        } elseif ($user === null || ! $user->hasRole('supplier')) {
            if (! $request->filled('business_name') || ! $request->boolean('accept_terms')) {
                throw new ApiException(422, 'REGISTRATION_REQUIRED', 'Tell us your business name to create your supplier account.', [
                    'name' => $google['name'],
                    'email' => $google['email'],
                ]);
            }
            $created = $user === null;
            $user = $registerSupplier->handle([...$registration, 'business_name' => $request->string('business_name')->toString()], $user);
        }

        Auth::guard('web')->login($user, true);
        $request->session()->regenerate();
        $user->forceFill(['last_login_at' => now()])->save();

        return MeResource::make($user->load(['roles', 'suppliers']))->response()->setStatusCode($created ? 201 : 200);
    }

    /** Google just confirmed who this is, so they may read why, and ask for a review without a session (BR-317). */
    private function suspended(User $user, string $googleId): ApiException
    {
        $decision = in_array($user->google_id, [null, $googleId], true) ? app(ModerationActionService::class)->forAccount($user) : null;

        return $decision === null ? ApiException::accountSuspended() : ApiException::accountSuspended('You can read why below.', [
            'decision' => ModerationActionService::present($decision),
            'review_url' => URL::temporarySignedRoute('api.v1.account-reviews.store', now()->addHour(), ['action' => $decision->ulid], absolute: false),
        ]);
    }
}
