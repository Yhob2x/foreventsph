<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * Under MySQL's default isolation, counts in a transaction can come from before its row locks were granted, so two
 * runs at once could both pass a limit. Call this right before a transaction that counts after locking.
 */
final class FreshReads
{
    public static function forNextTransaction(): void
    {
        if (DB::transactionLevel() === 0 && in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
            DB::statement('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
        }
    }
}
