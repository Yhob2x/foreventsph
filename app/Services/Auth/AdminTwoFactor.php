<?php

namespace App\Services\Auth;

use App\Models\User;
use App\Support\Audit\AuditLogger;

/**
 * Two-factor sign-in rules for admin accounts (MASTER_BLUEPRINT §13). Codes, secrets and the
 * sign-in challenge are Laravel Fortify's (ADR-0007); this decides who must have it.
 */
final class AdminTwoFactor
{
    public function __construct(private readonly AuditLogger $audit) {}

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

    public function reset(User $user): void
    {
        $user->forceFill(['two_factor_secret' => null, 'two_factor_recovery_codes' => null, 'two_factor_confirmed_at' => null])->save();
        $this->audit->record('admin.two_factor.reset', null, $user, actorRole: 'system');
    }
}
