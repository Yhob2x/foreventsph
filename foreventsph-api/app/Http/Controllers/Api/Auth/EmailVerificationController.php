<?php

namespace App\Http\Controllers\Api\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Auth\Events\Verified;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class EmailVerificationController extends Controller
{
    /**
     * Signed link from the verification email (relayed by the SPA). The signature and the email
     * hash prove ownership of the address, so no session is required.
     */
    public function verify(string $user, string $hash): JsonResponse
    {
        $account = User::where('ulid', $user)->firstOrFail();

        if (! hash_equals(sha1($account->getEmailForVerification()), $hash)) {
            abort(403);
        }

        if ($account->hasVerifiedEmail()) {
            return response()->json(['message' => 'Your email address is already verified.', 'already_verified' => true]);
        }

        $account->markEmailAsVerified();
        event(new Verified($account));

        return response()->json(['message' => 'Your email address is verified.', 'already_verified' => false]);
    }

    public function resend(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if ($user->hasVerifiedEmail()) {
            return response()->json(['message' => 'Your email address is already verified.']);
        }

        $user->sendEmailVerificationNotification();

        return response()->json(['message' => 'We sent a new verification link to your email address.'], 202);
    }
}
