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
