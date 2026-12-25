<?php

namespace App\Models;

use App\Enums\AlbumLayout;
use App\Enums\AlbumVisibility;
use App\Enums\CollaboratorStatus;
use App\Enums\PortfolioItemType;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable(['title', 'description', 'event_type_id', 'location_id', 'supplier_category_id', 'supplier_service_id', 'event_month', 'layout', 'visibility', 'sort_order'])]
class PortfolioAlbum extends Model
{
    use HasPublicUlid, SoftDeletes;

    /** Same as the column defaults, so a new album reads them before it is refreshed. */
    protected $attributes = ['layout' => 'gallery', 'visibility' => 'visible', 'sort_order' => 0];

    protected function casts(): array
    {
        return [
            'event_month' => 'date',
            'visibility' => AlbumVisibility::class,
            'layout' => AlbumLayout::class,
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

    /** Photos anyone may see, in order; the supplier is checked by the caller. @return HasMany<PortfolioItem, $this> */
    public function publicPhotos(): HasMany
    {
        return $this->items()->publicWork()->where('item_type', PortfolioItemType::Image)->orderBy('sort_order')->orderBy('id');
    }

    /** @return BelongsTo<EventType, $this> */
    public function eventType(): BelongsTo
    {
        return $this->belongsTo(EventType::class);
    }

    /** @return BelongsTo<Location, $this> */
    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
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

    /** @return BelongsTo<PortfolioItem, $this> */
    public function coverItem(): BelongsTo
    {
        return $this->belongsTo(PortfolioItem::class, 'cover_portfolio_item_id');
    }

    /**
     * Album tags (WP-2.13, §5.3): chosen options of album-scope attributes, written only by
     * PortfolioAlbumService. @return BelongsToMany<CategoryAttributeOption, $this>
     */
    public function tagOptions(): BelongsToMany
    {
        return $this->belongsToMany(CategoryAttributeOption::class, 'portfolio_album_attribute_values')
            ->withPivot('category_attribute_id')->withTimestamps();
    }

    /** Credited suppliers in every state (WP-2.17). @return HasMany<PortfolioAlbumCollaborator, $this> */
    public function collaborators(): HasMany
    {
        return $this->hasMany(PortfolioAlbumCollaborator::class);
    }

    /**
     * Credits the public may see: accepted, supplier publicly eligible, in invitation order.
     *
     * @return HasMany<PortfolioAlbumCollaborator, $this>
     */
    public function publicCollaborators(): HasMany
    {
        return $this->collaborators()->where('status', CollaboratorStatus::Accepted)
            ->whereHas('supplier', fn ($q) => $q->publiclyEligible())
            ->with(['supplier.logo', 'category'])->orderBy('id');
    }
}
