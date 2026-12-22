<?php

namespace App\Http\Controllers\Api\Auth;

use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Auth\LoginRequest;
use App\Http\Resources\MeResource;
use App\Models\User;
use App\Services\Auth\AdminTwoFactor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class SessionController extends Controller
{
    /**
     * Session login for the SPA (Sanctum stateful). Throttled by the `login` limiter (5/min per email + IP).
     */
    public function store(LoginRequest $request, AdminTwoFactor $twoFactor): JsonResponse
    {
        $guard = Auth::guard('web');

        if (! $guard->attempt($request->only('email', 'password'), $request->boolean('remember'))) {
            throw ValidationException::withMessages(['email' => 'These credentials do not match our records.']);
        }

        /** @var User $user */
        $user = $guard->user();

        // Suppliers sign in with Google only (ADR-0004).
        if ($user->hasRole('supplier')) {
            $guard->logout();
            throw ValidationException::withMessages(['email' => 'Suppliers sign in with Google.']);
        }

        if ($user->status !== UserStatus::Active) {
            $guard->logout();
            throw ApiException::accountSuspended();
        }

        // Admins with two-factor on finish signing in at /auth/two-factor-challenge.
        if ($twoFactor->enabled($user)) {
            $guard->logout();
            $request->session()->regenerate();
            $request->session()->put(TwoFactorChallengeController::SESSION_KEY, [
                'user_id' => $user->id, 'remember' => $request->boolean('remember'), 'at' => now()->getTimestamp(),
            ]);

            return response()->json(['data' => ['two_factor_required' => true]]);
        }

        $request->session()->regenerate();
        $user->forceFill(['last_login_at' => now()])->save();

        return MeResource::make($user->load(['roles', 'suppliers']))->response()->setStatusCode(200);
    }

    public function destroy(Request $request): Response
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }
}
