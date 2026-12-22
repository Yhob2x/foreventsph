<?php

namespace App\Actions\Taxonomy;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * Builds a unique, lowercase slug for a taxonomy table from a name (adds -2, -3 … when taken).
 */
final class UniqueSlug
{
    /**
     * @param  class-string<Model>  $model
     */
    public static function for(string $model, string $name, int $maxLength = 120): string
    {
        $base = Str::limit(Str::slug($name), $maxLength - 4, '') ?: 'item';
        $slug = $base;
        $suffix = 2;

        while ($model::query()->where('slug', $slug)->exists()) {
            $slug = $base.'-'.$suffix++;
        }

        return $slug;
    }
}
