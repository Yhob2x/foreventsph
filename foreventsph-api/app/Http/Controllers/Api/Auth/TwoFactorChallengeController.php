<?php

namespace App\Http\Controllers\Api\Auth;

use App\Http\Controllers\Controller;
use App\Http\Resources\MeResource;
use App\Models\User;
use App\Services\Auth\AdminTwoFactor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

/** Second sign-in step for admins with two-factor on: the password step left a pending user in the session. */
class TwoFactorChallengeController extends Controller
{
    public const SESSION_KEY = 'two_factor.pending';

    private const TTL_SECONDS = 300;

    public function __invoke(Request $request, AdminTwoFactor $twoFactor): JsonResponse
    {
        $data = $request->validate(['code' => ['required', 'string', 'max:32']]);
        $pending = $request->session()->get(self::SESSION_KEY);

        if (! is_array($pending) || ($pending['at'] ?? 0) < now()->getTimestamp() - self::TTL_SECONDS) {
            $request->session()->forget(self::SESSION_KEY);
            throw ValidationException::withMessages(['code' => 'Your sign-in expired. Enter your email and password again.']);
        }

        $user = User::find($pending['user_id'] ?? null);
        if ($user === null || ! $twoFactor->verify($user, $data['code'])) {
            throw ValidationException::withMessages(['code' => 'That code is not valid. Try the latest code from your authenticator app.']);
        }

        $request->session()->forget(self::SESSION_KEY);
        Auth::guard('web')->login($user, (bool) ($pending['remember'] ?? false));
        $request->session()->regenerate();
        $user->forceFill(['last_login_at' => now()])->save();

        return MeResource::make($user->load(['roles', 'suppliers']))->response();
    }
}
