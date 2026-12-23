<?php

namespace App\Models;

use App\Enums\CategoryPresentation;
use App\Support\Discovery\SearchWords;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Admin-managed taxonomy. Rows are deactivated, never deleted (references RESTRICT).
 */
#[Fillable(['name', 'slug', 'description', 'icon_key', 'presentation', 'is_active', 'sort_order'])]
class SupplierCategory extends Model
{
    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'presentation' => CategoryPresentation::class];
    }

    /** @param Builder<SupplierCategory> $query */
    public function scopeActive(Builder $query): void
    {
        $query->where('is_active', true)->orderBy('sort_order');
    }

    /** @return BelongsToMany<Supplier, $this> */
    public function suppliers(): BelongsToMany
    {
        return $this->belongsToMany(Supplier::class, 'supplier_category_assignments');
    }

    /** @return HasMany<CategoryAttribute, $this> */
    public function categoryAttributes(): HasMany
    {
        return $this->hasMany(CategoryAttribute::class)->orderBy('sort_order')->orderBy('id');
    }

    /**
     * Active categories a search names in the customer's own words: "photographer" is Photography and
     * "caterers" is Catering. Compares word stems; "event" is in most searches, so it names nothing.
     *
     * @return list<int>
     */
    public static function idsNamedIn(string $search): array
    {
        $wanted = self::stems(SearchWords::expand($search));
        if ($wanted === []) {
            return [];
        }

        return self::query()->where('is_active', true)->get(['id', 'name'])
            ->filter(function (self $category) use ($wanted): bool {
                foreach (self::stems($category->name) as $stem) {
                    foreach ($wanted as $word) {
                        // A longer start is enough: "photo", "video".
                        if ($stem === $word || (strlen($word) >= 5 && str_starts_with($stem, $word))) {
                            return true;
                        }
                    }
                }

                return false;
            })->pluck('id')->all();
    }

    /** @return list<string> */
    private static function stems(string $text): array
    {
        $words = preg_split('/[^\p{L}\p{N}]+/u', str_replace('-', '', mb_strtolower($text)), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $stems = [];
        foreach ($words as $word) {
            $word = (string) preg_replace('/s$/', '', $word);
            if (strlen($word) < 4 || $word === 'event') {
                continue;
            }
            // Drop one ending, but never leave fewer than 4 letters.
            $stems[] = (string) preg_replace('/(?<=.{4})(ment|ing|ist|ion|er|or|al|y|e)$/u', '', $word);
        }

        return array_values(array_unique($stems));
    }

    /** Guests filter (§6): menu and venue presentations, and coordinators. */
    public function offersGuestFilter(): bool
    {
        return in_array($this->presentation, [CategoryPresentation::Menu, CategoryPresentation::Venue], true)
            || $this->slug === 'event-coordinators';
    }
}
