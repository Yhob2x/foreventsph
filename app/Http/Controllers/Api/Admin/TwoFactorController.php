<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Services\Auth\AdminTwoFactor;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Actions\ConfirmTwoFactorAuthentication;
use Laravel\Fortify\Actions\EnableTwoFactorAuthentication;
use Laravel\Fortify\Fortify;

/**
 * Set up two-factor sign-in for the signed-in admin with Fortify's actions. Turning it off is only
 * possible through `app:reset-admin-two-factor`, and an enabled secret is never shown or replaced.
 */
class TwoFactorController extends Controller
{
    public function store(Request $request, AdminTwoFactor $twoFactor, EnableTwoFactorAuthentication $enable): JsonResponse
    {
        $user = $request->user();
        if ($twoFactor->enabled($user)) {
            throw ValidationException::withMessages(['code' => 'Two-factor sign-in is already on for this account.']);
        }

        $enable($user, force: true);

        return response()->json(['data' => [
            'secret' => Fortify::currentEncrypter()->decrypt($user->two_factor_secret),
            'otpauth_url' => $user->twoFactorQrCodeUrl(),
        ]]);
    }

    public function confirm(Request $request, AdminTwoFactor $twoFactor, ConfirmTwoFactorAuthentication $confirm, AuditLogger $audit): JsonResponse
    {
        $data = $request->validate(['code' => ['required', 'string', 'max:32']]);
        $user = $request->user();
        $invalid = ValidationException::withMessages(['code' => 'That code is not valid. Enter the 6-digit code your authenticator app shows now.']);

        if ($twoFactor->enabled($user)) {
            throw $invalid;
        }
        try {
            $confirm($user, preg_replace('/\s+/', '', $data['code']) ?? '');
        } catch (ValidationException) {
            throw $invalid;
        }

        $audit->record('admin.two_factor.enabled', $user, $user);

        return response()->json(['data' => ['recovery_codes' => $user->recoveryCodes()]]);
    }
}
