<?php

namespace App\Models;

use App\Enums\PackagePriceType;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([
    'supplier_category_id', 'supplier_service_id', 'name', 'description', 'price_type', 'price_from',
    'price_to', 'min_guests', 'max_guests', 'inclusions', 'specs', 'is_active', 'sort_order',
])]
class SupplierPackage extends Model
{
    use HasPublicUlid, SoftDeletes;

    protected function casts(): array
    {
        return [
            'price_type' => PackagePriceType::class,
            'price_from' => 'decimal:2',
            'price_to' => 'decimal:2',
            'inclusions' => 'array',
            'specs' => 'array',
            'is_active' => 'boolean',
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

    /** @return BelongsTo<SupplierService, $this> */
    public function service(): BelongsTo
    {
        return $this->belongsTo(SupplierService::class, 'supplier_service_id');
    }
}
