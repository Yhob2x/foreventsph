<?php

namespace App\Http\Requests\Auth;

use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Models\User;
use Laravel\Fortify\Http\Requests\TwoFactorLoginRequest as FortifyTwoFactorLoginRequest;

/**
 * Fortify's code step with the app's rules: one `code` field takes the 6-digit code or a recovery code, the password
 * step before it counts for five minutes, and an account suspended in between stays out.
 */
class TwoFactorLoginRequest extends FortifyTwoFactorLoginRequest
{
    public const STARTED_AT = 'login.at';

    private const TTL_SECONDS = 300;

    protected function prepareForValidation(): void
    {
        $input = $this->input('code');
        $code = is_string($input) ? preg_replace('/\s+/', '', $input) : '';
        $isAppCode = preg_match('/^\d{6}$/D', $code) === 1;
        $this->merge(['code' => $isAppCode ? $code : null, 'recovery_code' => $isAppCode ? null : mb_strtolower($code)]);
    }

    public function challengedUser()
    {
        $user = User::find($this->session()->get('login.id'));
        // Without the second step any more: the operator reset it a moment ago, so the password is enough again.
        if ($this->session()->get(self::STARTED_AT, 0) <= now()->getTimestamp() - self::TTL_SECONDS || ! $user?->hasEnabledTwoFactorAuthentication()) {
            $this->session()->forget(['login.id', 'login.remember', self::STARTED_AT]);
            throw new ApiException(409, 'SIGN_IN_EXPIRED', 'Your sign-in expired. Enter your email and password again.');
        }

        if ($user->status !== UserStatus::Active) {
            throw ApiException::accountSuspended('Ask a super admin.');
        }

        return $this->challengedUser = $user;
    }
}
