<?php

namespace App\Models;

use App\Enums\SearchTermKind;
use App\Support\Discovery\SearchDictionary;
use App\Support\Discovery\SearchText;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/** One entry of the search dictionary (WP-9.8), managed under Admin → Search words. */
#[Fillable(['kind', 'phrase', 'means', 'is_active'])]
class SearchTerm extends Model
{
    protected static function booted(): void
    {
        static::saving(fn (self $term) => $term->phrase_key = SearchText::key($term->phrase));
        static::saved(fn () => SearchDictionary::forget());
        static::deleted(fn () => SearchDictionary::forget());
    }

    protected function casts(): array
    {
        return ['kind' => SearchTermKind::class, 'is_active' => 'boolean'];
    }
}
