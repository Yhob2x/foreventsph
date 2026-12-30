<?php

namespace App\Models;

use App\Enums\PriceUnit;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable(['supplier_category_id', 'name', 'description', 'price_from', 'price_to', 'price_unit', 'specs', 'is_active', 'sort_order'])]
class SupplierService extends Model
{
    use HasPublicUlid, SoftDeletes;

    protected function casts(): array
    {
        return [
            'price_from' => 'decimal:2',
            'price_to' => 'decimal:2',
            'price_unit' => PriceUnit::class,
            'specs' => 'array',
            'is_active' => 'boolean',
            'removed_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<SupplierCategory, $this> */
    public function category(): BelongsTo
    {
        return $this->belongsTo(SupplierCategory::class, 'supplier_category_id');
    }

    /** Albums illustrating this catalog line (§5.4 service photo). @return HasMany<PortfolioAlbum, $this> */
    public function albums(): HasMany
    {
        return $this->hasMany(PortfolioAlbum::class, 'supplier_service_id');
    }
}
