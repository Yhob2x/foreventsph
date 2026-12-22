<?php

namespace App\Support\Money;

/** Exact comparison for validated DECIMAL strings without converting money to floats. */
final class MoneyAmount
{
    public static function compare(string $left, string $right): int
    {
        $left = self::minorUnits($left);
        $right = self::minorUnits($right);

        if (strlen($left) !== strlen($right)) {
            return strlen($left) <=> strlen($right);
        }

        return strcmp($left, $right) <=> 0;
    }

    private static function minorUnits(string $amount): string
    {
        [$whole, $fraction] = array_pad(explode('.', $amount, 2), 2, '');
        $digits = ltrim($whole.str_pad($fraction, 2, '0'), '0');

        return $digits === '' ? '0' : $digits;
    }
}
