<?php

namespace App\Http\Controllers\Api\Auth;

use App\Actions\Auth\RegisterSupplier;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Auth\GoogleSignInRequest;
use App\Http\Resources\MeResource;
use App\Models\User;
use App\Support\Auth\GoogleIdToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

/**
 * Suppliers sign in and sign up with Google only (ADR-0004). Admins use password sign-in.
 */
class GoogleSignInController extends Controller
{
    public function __invoke(GoogleSignInRequest $request, GoogleIdToken $tokens, RegisterSupplier $register): JsonResponse
    {
        $google = $tokens->verify($request->string('credential')->toString());
        if ($google === null) {
            throw new ApiException(401, 'GOOGLE_TOKEN_INVALID', 'Google sign-in failed. Please try again.');
        }

        $user = User::where('google_id', $google['sub'])->first()
            ?? User::where('email', $google['email'])->first();
        $created = false;

        if ($user === null) {
            if (! $request->filled('business_name') || ! $request->boolean('accept_terms')) {
                throw new ApiException(422, 'REGISTRATION_REQUIRED', 'Tell us your business name to create your supplier account.', [
                    'name' => $google['name'],
                    'email' => $google['email'],
                ]);
            }

            $user = $register->handle([
                'name' => $google['name'],
                'email' => $google['email'],
                'google_id' => $google['sub'],
                'business_name' => $request->string('business_name')->toString(),
            ]);
            $created = true;
        } elseif (! $user->hasRole('supplier')) {
            // Admin accounts never sign in through Google.
            throw ValidationException::withMessages(['credential' => 'Use the admin sign-in page for this account.']);
        } elseif ($user->google_id === null) {
            // Google has verified that this person owns the email address.
            $user->forceFill(['google_id' => $google['sub'], 'email_verified_at' => $user->email_verified_at ?? now()])->save();
        } elseif ($user->google_id !== $google['sub']) {
            throw ValidationException::withMessages(['credential' => 'This email is linked to a different Google account.']);
        }

        if ($user->status !== UserStatus::Active) {
            throw ApiException::accountSuspended();
        }

        Auth::guard('web')->login($user, true);
        $request->session()->regenerate();
        $user->forceFill(['last_login_at' => now()])->save();

        return MeResource::make($user->load(['roles', 'suppliers']))->response()->setStatusCode($created ? 201 : 200);
    }
}
