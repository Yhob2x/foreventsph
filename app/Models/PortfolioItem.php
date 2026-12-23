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
 * The photo limit is enforced by the portfolio service under a supplier row lock (invariant I-03);
 * only visible and hidden-by-plan photos count toward it. Photos in a service-linked album use the
 * separate catalog cap, and a before/after pair counts as one photo (scopeWithCapPool).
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
            'curated_at' => 'datetime',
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

    /**
     * The item itself is public: visible and approved, and either a photo with public variants or a
     * video link (no media asset, WP-2.10). The supplier is checked elsewhere. The feed stays photo-only.
     */
    public function scopePublicWork(Builder $query): void
    {
        $query->where('visibility', 'visible')
            ->where('moderation_status', 'approved')
            ->where(fn (Builder $q) => $q
                ->where(fn (Builder $image) => $image->where('item_type', PortfolioItemType::Image)
                    ->whereHas('mediaAsset', fn (Builder $m) => $m->where('processing_status', MediaProcessingStatus::Ready)->where('visibility', 'public')))
                ->orWhere(fn (Builder $video) => $video->where('item_type', PortfolioItemType::VideoLink)->whereNotNull('external_video_url')));
    }

    /**
     * Photos that use the plan's photo cap: visible and hidden-by-plan. Photos the supplier hid
     * themselves do not count (owner decision 2026-12-22, WP-2.3a).
     */
    public function scopeCountsTowardPhotoCap(Builder $query): void
    {
        $query->whereIn($query->qualifyColumn('visibility'), [PortfolioItemVisibility::Visible, PortfolioItemVisibility::HiddenByPlan]);
    }

    /**
     * Adds what the photo caps need (audit R11): `cap_catalog` is 1 when the item's album is linked to a
     * live service (a catalog item photo, own cap), and `cap_layout`/`cap_album_id` let a before/after
     * pair in a `pairs` album count as one photo. Stored data is never changed for this.
     */
    public function scopeWithCapPool(Builder $query): void
    {
        $query->leftJoin('portfolio_albums as cap_albums', fn ($join) => $join
            ->on('cap_albums.id', '=', 'portfolio_items.portfolio_album_id')->whereNull('cap_albums.deleted_at'))
            ->leftJoin('supplier_services as cap_services', fn ($join) => $join
                ->on('cap_services.id', '=', 'cap_albums.supplier_service_id')->whereNull('cap_services.deleted_at'))
            ->select('portfolio_items.id', 'portfolio_items.visibility', 'cap_albums.id as cap_album_id', 'cap_albums.layout as cap_layout')
            ->selectRaw('case when cap_services.id is null then 0 else 1 end as cap_catalog');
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
