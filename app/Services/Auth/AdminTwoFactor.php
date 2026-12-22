<?php

namespace App\Services\Auth;

use App\Models\User;
use App\Support\Audit\AuditLogger;
use Illuminate\Support\Str;
use PragmaRX\Google2FA\Google2FA;

/**
 * TOTP two-factor sign-in for admin accounts (MASTER_BLUEPRINT §13).
 * The secret and recovery codes are stored with Laravel's `encrypted` cast.
 */
final class AdminTwoFactor
{
    private const RECOVERY_CODES = 8;

    public function __construct(private readonly Google2FA $google2fa, private readonly AuditLogger $audit) {}

    public static function isAdmin(User $user): bool
    {
        return $user->hasAnyRole(['admin', 'super_admin']);
    }

    public function enabled(User $user): bool
    {
        // Raw stored values: a freshly created user has no two-factor attributes loaded (strict mode).
        return $user->getRawOriginal('two_factor_confirmed_at') !== null && $user->getRawOriginal('two_factor_secret') !== null;
    }

    /** Admins must set it up before using admin features when the setting is on (production default). */
    public function setupRequired(User $user): bool
    {
        return (bool) config('auth.admin_two_factor_required') && self::isAdmin($user) && ! $this->enabled($user);
    }

    /** @return array{secret: string, otpauth_url: string} */
    public function begin(User $user): array
    {
        $secret = $this->google2fa->generateSecretKey(32);
        $user->forceFill(['two_factor_secret' => $secret, 'two_factor_recovery_codes' => null, 'two_factor_confirmed_at' => null])->save();

        return ['secret' => $secret, 'otpauth_url' => $this->google2fa->getQRCodeUrl('foreventsPh', $user->email, $secret)];
    }

    /** @return list<string>|null recovery codes, shown once; null when the code is wrong */
    public function confirm(User $user, string $code): ?array
    {
        if ($user->getRawOriginal('two_factor_secret') === null || $user->getRawOriginal('two_factor_confirmed_at') !== null || ! $this->validTotp($user, $code)) {
            return null;
        }

        $codes = array_map(fn () => Str::lower(Str::random(5).'-'.Str::random(5)), range(1, self::RECOVERY_CODES));
        $user->forceFill(['two_factor_recovery_codes' => json_encode($codes), 'two_factor_confirmed_at' => now()])->save();
        $this->audit->record('admin.two_factor.enabled', $user, $user);

        return $codes;
    }

    /** A 6-digit authenticator code, or a one-time recovery code (which is then used up). */
    public function verify(User $user, string $code): bool
    {
        if (! $this->enabled($user)) {
            return false;
        }
        if ($this->validTotp($user, $code)) {
            return true;
        }

        $codes = json_decode((string) $user->two_factor_recovery_codes, true) ?: [];
        $index = array_search(Str::lower(trim($code)), $codes, true);
        if ($index === false) {
            return false;
        }

        array_splice($codes, $index, 1);
        $user->forceFill(['two_factor_recovery_codes' => json_encode($codes)])->save();
        $this->audit->record('admin.two_factor.recovery_code_used', $user, $user, changes: ['remaining' => count($codes)]);

        return true;
    }

    public function reset(User $user): void
    {
        $user->forceFill(['two_factor_secret' => null, 'two_factor_recovery_codes' => null, 'two_factor_confirmed_at' => null])->save();
        $this->audit->record('admin.two_factor.reset', null, $user, actorRole: 'system');
    }

    private function validTotp(User $user, string $code): bool
    {
        $code = preg_replace('/\s+/', '', $code) ?? '';

        // shortcut: a code can be reused within its 30-90 s window; store the last used timestep if replay becomes a concern.
        return preg_match('/^\d{6}$/', $code) === 1 && $this->google2fa->verifyKey((string) $user->two_factor_secret, $code, 1);
    }
}
