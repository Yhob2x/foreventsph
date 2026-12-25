<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Middleware\EnsureUserIsActive;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Actions\ConfirmTwoFactorAuthentication;
use Laravel\Fortify\Actions\EnableTwoFactorAuthentication;
use Laravel\Fortify\Fortify;

/**
 * A super admin sets up the second sign-in step (BR-313). Once it is on, its key is never shown or replaced here; only
 * `app:reset-admin-two-factor` on the server turns it off.
 */
class TwoFactorController extends Controller
{
    /** A new key each time, so a key somebody else has seen is never the one that gets confirmed. */
    public function store(Request $request, EnableTwoFactorAuthentication $enable): JsonResponse
    {
        $user = $this->userWithoutIt($request);
        $enable($user, force: true);

        return response()->json(['data' => [
            'secret' => Fortify::currentEncrypter()->decrypt($user->two_factor_secret),
            'qr_svg' => $user->twoFactorQrCodeSvg(),
        ]]);
    }

    public function confirm(Request $request, ConfirmTwoFactorAuthentication $confirm, AuditLogger $audit): JsonResponse
    {
        $data = $request->validate(['code' => ['required', 'string', 'max:32']]);
        $user = $this->userWithoutIt($request);

        try {
            $confirm($user, preg_replace('/\s+/', '', $data['code']));
        } catch (ValidationException) {
            throw ValidationException::withMessages(['code' => 'That code is not right. Enter the 6-digit code your app shows now.']);
        }
        $audit->record('admin.two_factor.enabled', $user, $user);
        // The other sessions of this account gave a password only, so they end; this one goes on.
        EnsureUserIsActive::markActive($request, $user);

        return response()->json(['data' => ['recovery_codes' => $user->recoveryCodes()]]);
    }

    private function userWithoutIt(Request $request): User
    {
        $user = $request->user();
        if ($user->hasEnabledTwoFactorAuthentication()) {
            throw ValidationException::withMessages(['code' => 'The second sign-in step is already on for this account.']);
        }

        return $user;
    }
}
