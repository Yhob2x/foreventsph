<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** One choice of a single/multi attribute. Deactivated, never deleted, once a supplier uses it (§5.1). */
#[Fillable(['key', 'label', 'sort_order', 'is_active'])]
class CategoryAttributeOption extends Model
{
    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    /**
     * Active supplier details a search names word for word: "DJ", "emcee", "lechon" (WP-2.12 details).
     *
     * @return list<int>
     */
    public static function idsNamedIn(string $search): array
    {
        $wanted = self::words($search);
        if ($wanted === []) {
            return [];
        }

        return self::query()->where('is_active', true)
            ->whereHas('attribute', fn ($q) => $q->where('is_active', true)->where('scope', 'supplier'))
            ->get(['id', 'label'])
            ->filter(fn (self $option): bool => array_intersect($wanted, self::words($option->label)) !== [])
            ->pluck('id')->all();
    }

    /** Whole words without a plural s; numbers and words that say nothing about a supplier are left out. @return list<string> */
    private static function words(string $text): array
    {
        $words = preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower($text), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $words = array_map(fn (string $word): string => mb_strlen($word) > 3 ? (string) preg_replace('/s$/', '', $word) : $word, $words);

        return array_values(array_filter(array_diff(array_unique($words), ['a', 'and', 'or', 'for', 'in', 'the', 'with', 'event', 'guest', 'party', 'wedding', 'room', 'service', 'supplier',
            'an', 'at', 'by', 'day', 'from', 'full', 'my', 'near', 'of', 'on', 'over', 'per', 'to', 'up']), fn (string $word): bool => ! ctype_digit($word)));
    }

    /** @return BelongsTo<CategoryAttribute, $this> */
    public function attribute(): BelongsTo
    {
        return $this->belongsTo(CategoryAttribute::class, 'category_attribute_id');
    }

    /** Supplier values using this row (admin "in use" counts). @return HasMany<SupplierAttributeValue, $this> */
    public function values(): HasMany
    {
        return $this->hasMany(SupplierAttributeValue::class);
    }

    /** Albums tagged with this option (WP-2.13; admin "in use" counts). @return BelongsToMany<PortfolioAlbum, $this> */
    public function albums(): BelongsToMany
    {
        return $this->belongsToMany(PortfolioAlbum::class, 'portfolio_album_attribute_values');
    }
}
