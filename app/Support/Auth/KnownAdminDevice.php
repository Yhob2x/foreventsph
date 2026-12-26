<?php

namespace App\Support\Auth;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Str;

/**
 * Remembers the browsers an admin has signed in from, so that wrong passwords sent from elsewhere cannot lock that admin
 * out (the `login` limiter). It never signs anyone in: the password is still needed, and each known browser has its own
 * limit. The cookie is encrypted, and a new password makes it worthless. One browser remembers its last admin only.
 */
final class KnownAdminDevice
{
    public const COOKIE = 'admin_device';

    private const DAYS = 90;

    /** Str::random never makes a hyphen, so no other device starts like this. */
    private const BY_RESET = 'reset-';

    /** `$byReset`: known from the mailbox only. That opens the password step, but gives no new tries for the code step. */
    public static function remember(User $admin, bool $byReset = false): void
    {
        Cookie::queue(self::COOKIE, implode('|', [$admin->id, ($byReset ? self::BY_RESET : '').Str::random(40), self::passwordMark($admin)]), self::DAYS * 24 * 60);
    }

    /** The key of this browser when it is known for the admin with this email, else null. */
    public static function keyFor(Request $request, string $email, bool $afterCode = false): ?string
    {
        $cookie = $request->cookie(self::COOKIE);
        $parts = is_string($cookie) ? explode('|', $cookie) : [];
        if (count($parts) !== 3) {
            return null;
        }
        [$id, $device, $mark] = $parts;
        if ($afterCode && str_starts_with($device, self::BY_RESET)) {
            return null;
        }
        $admin = User::find($id);

        return $admin?->isAdmin() && mb_strtolower($admin->email) === mb_strtolower($email) && hash_equals(self::passwordMark($admin), $mark)
            ? $device : null;
    }

    private static function passwordMark(User $admin): string
    {
        return Auth::guard('web')->hashPasswordForCookie((string) $admin->getAuthPassword());
    }
}
