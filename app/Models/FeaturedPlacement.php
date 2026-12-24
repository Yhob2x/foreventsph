<?php

namespace App\Models;

use App\Enums\FeaturedLabel;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A labeled paid placement window (WP-4.4, P4-7). Shown apart from organic results, never mixed in. Rows are history. */
class FeaturedPlacement extends Model
{
    use HasPublicUlid;

    public const SLOT = 'search_top';

    /** Most placements shown, and most allowed at once for one category and place. */
    public const MAX = 3;

    protected function casts(): array
    {
        return [
            'label' => FeaturedLabel::class,
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
        ];
    }

    public function scopeLiveAt(Builder $query, \DateTimeInterface $at): void
    {
        $query->where('starts_at', '<=', $at)->where('ends_at', '>', $at);
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class)->withTrashed(); // The admin list still names a deleted business.
    }

    /** @return BelongsTo<SupplierCategory, $this> */
    public function category(): BelongsTo
    {
        return $this->belongsTo(SupplierCategory::class, 'supplier_category_id');
    }

    /** @return BelongsTo<Location, $this> */
    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }
}
