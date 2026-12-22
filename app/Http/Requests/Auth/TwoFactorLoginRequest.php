<?php

namespace App\Http\Requests\Auth;

use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Http\Requests\TwoFactorLoginRequest as FortifyTwoFactorLoginRequest;

/**
 * Fortify's two-factor challenge with the app's rules: one `code` field takes either the 6-digit
 * authenticator code or a recovery code, and the password step expires after five minutes.
 */
class TwoFactorLoginRequest extends FortifyTwoFactorLoginRequest
{
    public const STARTED_AT = 'login.at';

    private const TTL_SECONDS = 300;

    protected function prepareForValidation(): void
    {
        $code = preg_replace('/\s+/', '', (string) $this->input('code')) ?? '';

        if ($code !== '' && preg_match('/^\d{6}$/', $code) !== 1) {
            $this->merge(['code' => null, 'recovery_code' => mb_strtolower($code)]);
        }
    }

    public function challengedUser()
    {
        $startedAt = (int) $this->session()->get(self::STARTED_AT, 0);

        if (! $this->session()->has('login.id') || $startedAt < now()->getTimestamp() - self::TTL_SECONDS) {
            $this->session()->forget(['login.id', 'login.remember', self::STARTED_AT]);
            throw ValidationException::withMessages(['code' => 'Your sign-in expired. Enter your email and password again.']);
        }

        return parent::challengedUser();
    }
}
