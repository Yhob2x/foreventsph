<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Services\Auth\AdminTwoFactor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/** Set up two-factor sign-in for the signed-in admin. Turning it off is only possible through `app:reset-admin-two-factor`. */
class TwoFactorController extends Controller
{
    public function store(Request $request, AdminTwoFactor $twoFactor): JsonResponse
    {
        if ($twoFactor->enabled($request->user())) {
            throw ValidationException::withMessages(['code' => 'Two-factor sign-in is already on for this account.']);
        }

        return response()->json(['data' => $twoFactor->begin($request->user())]);
    }

    public function confirm(Request $request, AdminTwoFactor $twoFactor): JsonResponse
    {
        $data = $request->validate(['code' => ['required', 'string', 'max:32']]);
        $codes = $twoFactor->confirm($request->user(), $data['code']);

        if ($codes === null) {
            throw ValidationException::withMessages(['code' => 'That code is not valid. Enter the 6-digit code your authenticator app shows now.']);
        }

        return response()->json(['data' => ['recovery_codes' => $codes]]);
    }
}
