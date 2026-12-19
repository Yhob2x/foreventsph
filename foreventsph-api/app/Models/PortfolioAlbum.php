<?php

namespace App\Models;

use App\Enums\AlbumVisibility;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable(['title', 'description', 'event_type_id', 'location_id', 'event_month', 'visibility', 'sort_order'])]
class PortfolioAlbum extends Model
{
    use HasPublicUlid, SoftDeletes;

    protected function casts(): array
    {
        return [
            'event_month' => 'date',
            'visibility' => AlbumVisibility::class,
        ];
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return HasMany<PortfolioItem, $this> */
    public function items(): HasMany
    {
        return $this->hasMany(PortfolioItem::class);
    }

    /** @return BelongsTo<PortfolioItem, $this> */
    public function coverItem(): BelongsTo
    {
        return $this->belongsTo(PortfolioItem::class, 'cover_portfolio_item_id');
    }
}
