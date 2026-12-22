<?php

namespace App\Support;

use Illuminate\Support\Carbon;

/**
 * Calendar dates are Philippine dates (MASTER_BLUEPRINT: "Dates in Asia/Manila"), while timestamps are stored
 * in the app timezone (UTC). Stat dates, search-log dates, KPI and dashboard periods and the monthly lead cap
 * all take their day or month from here (WP-3.6).
 */
final class LocalDate
{
    public const TIMEZONE = 'Asia/Manila';

    /** Now on the Manila clock. Use ->toDateString() for date columns and ->utc() before comparing timestamp columns. */
    public static function now(): Carbon
    {
        return Carbon::now(self::TIMEZONE);
    }

    /** Today's Manila calendar date, Y-m-d. */
    public static function today(): string
    {
        return self::now()->toDateString();
    }
}
