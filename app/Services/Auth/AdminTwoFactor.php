<?php

namespace App\Services\Auth;

use App\Models\User;

/**
 * Admin two-factor sign-in was removed (owner decision 2026-12-22); only the admin-role check is left.
 * shortcut: the class name is stale; it stays because the uncommitted SupplierActivityController
 * calls isAdmin(). Move isAdmin() to User and delete this class once that work is committed.
 */
final class AdminTwoFactor
{
    public static function isAdmin(User $user): bool
    {
        return $user->hasAnyRole(['admin', 'super_admin']);
    }
}
