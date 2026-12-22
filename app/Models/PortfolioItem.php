<?php

namespace App\Models;

use App\Enums\MediaProcessingStatus;
use App\Enums\ModerationStatus;
use App\Enums\PortfolioItemType;
use App\Enums\PortfolioItemVisibility;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Showcased work: a processed image or an allowlisted video link (no video uploads).
 * The photo limit is enforced by the portfolio service under a supplier row lock (invariant I-03).
 */
#[Fillable(['portfolio_album_id', 'caption', 'alt_text', 'sort_order', 'visibility'])]
class PortfolioItem extends Model
{
    use HasPublicUlid, SoftDeletes;

    protected function casts(): array
    {
        return [
            'item_type' => PortfolioItemType::class,
            'visibility' => PortfolioItemVisibility::class,
            'moderation_status' => ModerationStatus::class,
            'rights_attested_at' => 'datetime',
            'appreciations_count' => 'integer',
            'views_count' => 'integer',
        ];
    }

    /**
     * Photos anyone may see: visible, approved, processed into public variants, from a publicly
     * eligible supplier. The feed, appreciations and view counting share this rule (WP-2.3).
     */
    public function scopePubliclyVisible(Builder $query): void
    {
        $query->publicWork()->whereHas('supplier', fn (Builder $q) => $q->publiclyEligible());
    }

    /** The photo itself is public (visible, approved, public variants); the supplier is checked elsewhere. */
    public function scopePublicWork(Builder $query): void
    {
        $query->where('visibility', 'visible')
            ->where('moderation_status', 'approved')
            ->whereHas('mediaAsset', fn (Builder $q) => $q->where('processing_status', MediaProcessingStatus::Ready)->where('visibility', 'public'));
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<PortfolioAlbum, $this> */
    public function album(): BelongsTo
    {
        return $this->belongsTo(PortfolioAlbum::class, 'portfolio_album_id');
    }

    /** @return BelongsTo<MediaAsset, $this> */
    public function mediaAsset(): BelongsTo
    {
        return $this->belongsTo(MediaAsset::class);
    }
}
