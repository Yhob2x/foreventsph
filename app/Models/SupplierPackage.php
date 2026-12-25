<?php

namespace App\Models;

use App\Enums\AlbumVisibility;
use App\Enums\PackagePriceType;
use App\Enums\VerificationStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([
    'supplier_category_id', 'supplier_service_id', 'full_event_type_id', 'portfolio_album_id', 'name', 'description', 'price_type', 'price_from',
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

    /** The event a full event package covers (WP-8.2); null for a normal package. @return BelongsTo<EventType, $this> */
    public function fullEventType(): BelongsTo
    {
        return $this->belongsTo(EventType::class, 'full_event_type_id');
    }

    /** Photos and credited suppliers of a full event package. @return BelongsTo<PortfolioAlbum, $this> */
    public function album(): BelongsTo
    {
        return $this->belongsTo(PortfolioAlbum::class, 'portfolio_album_id');
    }

    /** What the Full packages page shows. Keep in step with missingForFullPackages(). */
    public function scopeListedFullEvent(Builder $query): void
    {
        $query->where('is_active', true)
            ->whereHas('fullEventType', fn (Builder $q) => $q->where('is_active', true))
            ->whereHas('supplier', fn (Builder $q) => $q->publiclyEligible()->where('verification_status', VerificationStatus::Verified))
            ->whereHas('album', fn (Builder $q) => $q->where('visibility', AlbumVisibility::Visible)->whereHas('publicPhotos'));
    }

    /** Why a full event package is not on the Full packages page; empty when it is, or when it is a normal package. @return list<string> */
    public function missingForFullPackages(): array
    {
        if ($this->full_event_type_id === null || self::query()->listedFullEvent()->whereKey($this->id)->exists()) {
            return [];
        }

        return array_keys(array_filter([
            'a published profile' => ! Supplier::query()->publiclyEligible()->whereKey($this->supplier_id)->exists(),
            'the Verified badge' => $this->supplier->verification_status !== VerificationStatus::Verified,
            'an active package' => ! $this->is_active,
            'an open event type' => ! $this->fullEventType?->is_active,
            'a visible album with a photo' => $this->album?->visibility !== AlbumVisibility::Visible || ! $this->album->publicPhotos()->exists(),
        ]));
    }
}
