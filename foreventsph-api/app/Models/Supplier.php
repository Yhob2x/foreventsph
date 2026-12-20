<?php

namespace App\Models;

use App\Enums\MediaProcessingStatus;
use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Models\Concerns\HasPublicUlid;
use Database\Factories\SupplierFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A supplier business. Status, verification, scores and denormalized ranking fields are
 * changed only by domain services, never by mass assignment.
 */
#[Fillable([
    'name', 'tagline', 'description', 'base_location_id', 'address_line', 'show_address',
    'public_email', 'public_phone', 'facebook_url', 'instagram_url', 'tiktok_url', 'website_url',
    'years_in_business',
])]
class Supplier extends Model
{
    /** @use HasFactory<SupplierFactory> */
    use HasFactory, HasPublicUlid, SoftDeletes;

    protected function casts(): array
    {
        return [
            'show_address' => 'boolean',
            'status' => SupplierStatus::class,
            'verification_status' => VerificationStatus::class,
            'submitted_at' => 'datetime',
            'published_at' => 'datetime',
            'suspended_at' => 'datetime',
            'verified_at' => 'datetime',
            'min_package_price' => 'decimal:2',
            'last_activity_at' => 'datetime',
        ];
    }

    /**
     * Invariant I-01 (MASTER_BLUEPRINT §7.2): every public query, sitemap and ranking starts here.
     * Published, not soft-deleted, with at least one active category and one service area.
     *
     * @param  Builder<Supplier>  $query
     */
    public function scopePubliclyEligible(Builder $query): void
    {
        $query->where('status', SupplierStatus::Published)
            ->whereNotNull('facebook_url') // Messenger inquiry channel (owner decision 2026-12-20)
            ->whereHas('categories', fn (Builder $q) => $q->where('supplier_categories.is_active', true))
            ->whereHas('serviceAreas', fn (Builder $q) => $q->where('locations.is_active', true));
    }

    /** Relations and counts a public supplier card needs (discovery lists, saved suppliers). */
    public function scopeWithPublicCard(Builder $query): void
    {
        $query->with([
            'baseLocation' => fn ($q) => $q->where('locations.is_active', true)->with('parent'),
            'categories' => fn ($q) => $q->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order'),
            'serviceAreas' => fn ($q) => $q->where('locations.is_active', true)->orderBy('locations.name')->with('parent'),
            'logo', 'cover',
        ])->withCount(['portfolioItems as public_portfolio_count' => fn ($q) => $q
            ->where('visibility', 'visible')->where('moderation_status', 'approved')
            ->whereHas('mediaAsset', fn ($media) => $media->where('processing_status', MediaProcessingStatus::Ready)->where('visibility', 'public'))]);
    }

    /** @return BelongsTo<Location, $this> */
    public function baseLocation(): BelongsTo
    {
        return $this->belongsTo(Location::class, 'base_location_id');
    }

    /** @return BelongsTo<MediaAsset, $this> */
    public function logo(): BelongsTo
    {
        return $this->belongsTo(MediaAsset::class, 'logo_media_asset_id');
    }

    /** @return BelongsTo<MediaAsset, $this> */
    public function cover(): BelongsTo
    {
        return $this->belongsTo(MediaAsset::class, 'cover_media_asset_id');
    }

    /** @return BelongsToMany<User, $this> */
    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'supplier_users')
            ->using(SupplierUser::class)
            ->withPivot(['id', 'role', 'invited_by_user_id', 'accepted_at'])
            ->withTimestamps();
    }

    /** @return BelongsToMany<SupplierCategory, $this> */
    public function categories(): BelongsToMany
    {
        return $this->belongsToMany(SupplierCategory::class, 'supplier_category_assignments')
            ->withPivot(['is_primary', 'sort_order'])
            ->withTimestamps();
    }

    /** @return BelongsToMany<EventType, $this> */
    public function eventTypes(): BelongsToMany
    {
        return $this->belongsToMany(EventType::class, 'supplier_event_types')->withTimestamps();
    }

    /** @return BelongsToMany<Location, $this> */
    public function serviceAreas(): BelongsToMany
    {
        return $this->belongsToMany(Location::class, 'supplier_service_areas')->withTimestamps();
    }

    /** @return HasMany<SupplierService, $this> */
    public function services(): HasMany
    {
        return $this->hasMany(SupplierService::class);
    }

    /** @return HasMany<SupplierPackage, $this> */
    public function packages(): HasMany
    {
        return $this->hasMany(SupplierPackage::class);
    }

    /** @return HasMany<PortfolioAlbum, $this> */
    public function portfolioAlbums(): HasMany
    {
        return $this->hasMany(PortfolioAlbum::class);
    }

    /** @return HasMany<PortfolioItem, $this> */
    public function portfolioItems(): HasMany
    {
        return $this->hasMany(PortfolioItem::class);
    }

    /** @return HasMany<MediaAsset, $this> */
    public function mediaAssets(): HasMany
    {
        return $this->hasMany(MediaAsset::class);
    }

    /** @return HasMany<SupplierVerification, $this> */
    public function verifications(): HasMany
    {
        return $this->hasMany(SupplierVerification::class);
    }

    /** @return HasMany<SupplierInquiry, $this> */
    public function inquiries(): HasMany
    {
        return $this->hasMany(SupplierInquiry::class);
    }

    /** @return HasMany<SupplierSlugRedirect, $this> */
    public function slugRedirects(): HasMany
    {
        return $this->hasMany(SupplierSlugRedirect::class);
    }
}
