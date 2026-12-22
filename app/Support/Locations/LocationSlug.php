<?php

namespace App\Support\Locations;

use Illuminate\Support\Str;

final class LocationSlug
{
    /**
     * Friendly, stable slug: "City of Kabankalan" → "kabankalan-city", "Negros Occidental" → "negros-occidental".
     */
    public static function for(string $name, string $type): string
    {
        if ($type === 'city' && preg_match('/^City of (.+)$/i', $name, $m)) {
            return Str::slug($m[1].' city');
        }

        return Str::slug($name);
    }
}
