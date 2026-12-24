<?php

namespace App\Models;

use App\Enums\CategoryPresentation;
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

    /** Public suppliers with one active category: hiding this one takes them offline (Supplier::scopePubliclyEligible). @return BelongsToMany<Supplier, $this> */
    public function suppliersOnlyHere(): BelongsToMany
    {
        return $this->suppliers()->publiclyEligible()
            ->whereHas('categories', fn (Builder $q) => $q->where('supplier_categories.is_active', true), '=', 1);
    }

    /** @return HasMany<CategoryAttribute, $this> */
    public function categoryAttributes(): HasMany
    {
        return $this->hasMany(CategoryAttribute::class)->orderBy('sort_order')->orderBy('id');
    }

    /** Guests filter (§6): menu and venue presentations, and coordinators. */
    public function offersGuestFilter(): bool
    {
        return in_array($this->presentation, [CategoryPresentation::Menu, CategoryPresentation::Venue], true)
            || $this->slug === 'event-coordinators';
    }
}
