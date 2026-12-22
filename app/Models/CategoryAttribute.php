<?php

namespace App\Models;

use App\Enums\CategoryAttributeScope;
use App\Enums\CategoryAttributeValueType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * An admin-defined detail of a category (WP-2.12, §5.1), e.g. Cuisine for Catering. `key` and
 * `value_type` are fixed after creation because stored values and filter links depend on them.
 */
#[Fillable(['key', 'label', 'scope', 'value_type', 'unit', 'is_filterable', 'sort_order', 'is_active'])]
class CategoryAttribute extends Model
{
    /** Filter panel stays short (§6). */
    public const MAX_FILTERABLE = 3;

    protected function casts(): array
    {
        return [
            'scope' => CategoryAttributeScope::class,
            'value_type' => CategoryAttributeValueType::class,
            'is_filterable' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    /** @return BelongsTo<SupplierCategory, $this> */
    public function category(): BelongsTo
    {
        return $this->belongsTo(SupplierCategory::class, 'supplier_category_id');
    }

    /** @return HasMany<CategoryAttributeOption, $this> */
    public function options(): HasMany
    {
        return $this->hasMany(CategoryAttributeOption::class)->orderBy('sort_order')->orderBy('id');
    }

    /** Supplier values using this row (admin "in use" counts). @return HasMany<SupplierAttributeValue, $this> */
    public function values(): HasMany
    {
        return $this->hasMany(SupplierAttributeValue::class);
    }

    /** Albums tagged with this attribute (WP-2.13; admin "in use" counts). @return BelongsToMany<PortfolioAlbum, $this> */
    public function albums(): BelongsToMany
    {
        return $this->belongsToMany(PortfolioAlbum::class, 'portfolio_album_attribute_values');
    }
}
