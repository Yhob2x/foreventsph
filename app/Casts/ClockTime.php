<?php

namespace App\Casts;

use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;

/**
 * A TIME column as "14:30". Stored with seconds, as MySQL gives it back, so an unchanged time is never a change.
 *
 * @implements CastsAttributes<string, string>
 */
class ClockTime implements CastsAttributes
{
    public function get(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        return $value === null ? null : substr($value, 0, 5);
    }

    public function set(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        return $value === null ? null : substr($value, 0, 5).':00';
    }
}
