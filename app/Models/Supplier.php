<?php

namespace App\Models;

use App\Enums\AvailabilityStatus;
use App\Enums\CollaboratorStatus;
use App\Enums\PackagePriceType;
use App\Enums\PortfolioItemType;
use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Models\Concerns\HasPublicUlid;
use App\Support\Discovery\SearchQuery;
use Database\Factories\SupplierFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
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
    /**
     * An active package serves N guests (bindings: N, N). Category architecture §6. With a category, only its
     * packages and those without a category count: a photographer's catering package says nothing about photos.
     */
    public static function guestsMatchSql(?int $categoryId = null): string
    {
        return 'EXISTS (SELECT 1 FROM supplier_packages gp WHERE gp.supplier_id = suppliers.id AND gp.is_active = 1 AND gp.deleted_at IS NULL'
        .' AND (gp.max_guests >= ? OR (gp.max_guests IS NULL AND gp.min_guests <= ?))'.self::packageOf('gp', $categoryId).')';
    }

    /** Any active package (of the category) states a guest count. */
    public static function guestsDataSql(?int $categoryId = null): string
    {
        return '(EXISTS (SELECT 1 FROM supplier_packages gd WHERE gd.supplier_id = suppliers.id AND gd.is_active = 1 AND gd.deleted_at IS NULL'
        .' AND (gd.min_guests IS NOT NULL OR gd.max_guests IS NOT NULL)'.self::packageOf('gd', $categoryId).'))';
    }

    private static function packageOf(string $alias, ?int $categoryId): string
    {
        return $categoryId === null ? '' : " AND ({$alias}.supplier_category_id IS NULL OR {$alias}.supplier_category_id = {$categoryId})";
    }

    /**
     * No prices, or at least one active package within the amounts. A per-head price counts for all guests when
     * their number is known: ₱450 per head for 200 guests is ₱90,000, not ₱450. Without that number its total is
     * unknown, so it is not left out for being below the minimum.
     */
    public function scopeWithinBudget(Builder $query, float|string|null $max, ?int $guests = null, ?int $categoryId = null, float|string|null $min = null): void
    {
        $perHead = "COALESCE(bp.price_unit, bs.price_unit) = 'per_head'";
        $total = "bp.price_from * (CASE WHEN {$perHead} THEN CAST(? AS DECIMAL(10,0)) ELSE 1 END)";
        $priced = fn ($q) => $q->selectRaw('1')->from('supplier_packages as bp')
            ->leftJoin('supplier_services as bs', 'bs.id', '=', 'bp.supplier_service_id')
            ->whereColumn('bp.supplier_id', 'suppliers.id')->where('bp.is_active', true)->whereNull('bp.deleted_at')
            ->where('bp.price_type', '!=', 'on_request')->whereNotNull('bp.price_from')
            ->when($categoryId !== null, fn ($c) => $c->where(fn ($w) => $w->whereNull('bp.supplier_category_id')->orWhere('bp.supplier_category_id', $categoryId)));
        $query->where(fn (Builder $q) => $q->whereNotExists($priced)
            ->orWhereExists(fn ($p) => $priced($p)
                ->when($max !== null, fn ($m) => $m->whereRaw("{$total} <= CAST(? AS DECIMAL(14,2))", [$guests ?? 1, $max]))
                ->when($min !== null, fn ($m) => $m->whereRaw(($guests === null ? "({$perHead} OR " : '(')."{$total} >= CAST(? AS DECIMAL(14,2)))", [$guests ?? 1, $min]))));
    }

    /**
     * Price sorts (BR-084). A price per person is not comparable with one for the whole event: with a guest number it is
     * multiplied, without one those suppliers come after the others. Suppliers without prices are last.
     *
     * @param  Builder<Supplier>  $query
     */
    public function scopeOrderByPackagePrice(Builder $query, ?int $guests, bool $cheapestFirst): void
    {
        $perHead = "COALESCE(op.price_unit, os.price_unit) = 'per_head'";
        $price = $guests === null ? "CASE WHEN {$perHead} THEN NULL ELSE op.price_from END" : "op.price_from * (CASE WHEN {$perHead} THEN {$guests} ELSE 1 END)";
        $lowest = "(SELECT MIN({$price}) FROM supplier_packages op LEFT JOIN supplier_services os ON os.id = op.supplier_service_id"
            ." WHERE op.supplier_id = suppliers.id AND op.is_active = 1 AND op.deleted_at IS NULL AND op.price_type != 'on_request' AND op.price_from IS NOT NULL)";
        $direction = $cheapestFirst ? 'ASC' : 'DESC';
        $query->orderByRaw("CASE WHEN min_package_price IS NULL THEN 2 WHEN {$lowest} IS NULL THEN 1 ELSE 0 END")
            ->orderByRaw("COALESCE({$lowest}, min_package_price) {$direction}")->orderBy('name')->orderBy('suppliers.id');
    }

    /** The largest guest number among active packages of the main category (profile highlight). */
    public static function mainCategoryPackages(Builder $query): void
    {
        $query->where('is_active', true)->where(fn (Builder $q) => $q->whereNull('supplier_packages.supplier_category_id')
            ->orWhereExists(fn ($a) => $a->selectRaw('1')->from('supplier_category_assignments as pa')
                ->whereColumn('pa.supplier_id', 'supplier_packages.supplier_id')->whereColumn('pa.supplier_category_id', 'supplier_packages.supplier_category_id')
                ->where('pa.is_primary', true)));
    }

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
            'revoked_badges' => 'array',
            'suspended_at' => 'datetime',
            'paused_at' => 'datetime',
            'purged_at' => 'datetime',
            'events_per_day' => 'integer',
            'verified_at' => 'datetime',
            'min_package_price' => 'decimal:2',
            'last_activity_at' => 'datetime',
            'rankings_excluded_at' => 'datetime',
            'promo_consent_at' => 'datetime',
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
        // Not left to the global scope: some relations to a supplier include deleted ones.
        $query->whereNull('suppliers.deleted_at')
            ->where('status', SupplierStatus::Published)
            ->whereNotNull('facebook_url') // Messenger inquiry channel (owner decision 2026-12-20)
            ->whereHas('categories', fn (Builder $q) => $q->where('supplier_categories.is_active', true))
            ->whereHas('serviceAreas', fn (Builder $q) => $q->where('locations.is_active', true));
    }

    /** May be named and shown in foreventsPh's own social media posts (WP-9.19): public now, and its owner agreed. */
    public function scopePromotable(Builder $query): void
    {
        $query->publiclyEligible()->whereNotNull('suppliers.promo_consent_at');
    }

    /** While suspended, members keep reading inquiries and leads, but not who the customers are or how to reach them. */
    public function hidesCustomerContact(): bool
    {
        return $this->status === SupplierStatus::Suspended;
    }

    /** What a published business lacks to be visible: the conditions of scopePubliclyEligible. @return list<string> */
    public function missingForVisibility(): array
    {
        if ($this->status !== SupplierStatus::Published) {
            return [];
        }

        return array_keys(array_filter([
            'an active category' => ! $this->categories->contains('is_active', true),
            'an active service area' => ! $this->serviceAreas->contains('is_active', true),
            'a Facebook link' => $this->facebook_url === null,
        ]));
    }

    /** Relations and counts a public supplier card needs (discovery lists, saved suppliers). */
    /**
     * Discovery filters shared by the supplier list and the portfolio feed (WP-2.2b):
     * category, location (a province includes its towns), event, verified, min_price, max_price, q, and since WP-2.12
     * `attributes` (resolved by AttributeFilter) and `guests`; since WP-2.13 `album_attributes` (album tags); since
     * WP-9.8 `packages`, and `search` (`q` already resolved by SearchQuery) or `exact` for the words as typed.
     * WHERE conditions only; ranking stays with the caller.
     */
    public function scopeMatchingDiscovery(Builder $query, array $filters): void
    {
        $categoryId = empty($filters['category']) ? null : SupplierCategory::query()->where('slug', $filters['category'])->value('id');
        if (! empty($filters['category'])) {
            $query->whereHas('categories', fn (Builder $q) => $q
                ->where('supplier_categories.slug', $filters['category'])->where('supplier_categories.is_active', true));
        }

        if (! empty($filters['location'])) {
            $location = Location::query()->active()->where('slug', $filters['location'])->first();
            if ($location === null) {
                $query->whereRaw('1 = 0');
            } else {
                $ids = [$location->id];
                if ($location->type->value === 'province') {
                    $ids = array_merge($ids, $location->children()->active()->pluck('id')->all());
                } else {
                    // Serving a whole province covers every town in it (BR-041), as lead matching already does.
                    $ids = array_merge($ids, array_filter([$location->parent_id, $location->province_id]));
                }
                $query->whereHas('serviceAreas', fn (Builder $q) => $q
                    ->whereIn('locations.id', $ids)->where('locations.is_active', true));
            }
        }

        if (! empty($filters['event'])) {
            $query->whereHas('eventTypes', fn (Builder $q) => $q
                ->where('event_types.slug', $filters['event'])->where('event_types.is_active', true));
        }

        if (isset($filters['verified'])) {
            if ($filters['verified']) {
                $query->where('verification_status', 'verified');
            } else {
                $query->where('verification_status', '!=', 'verified');
            }
        }

        if (isset($filters['date'])) {
            // `availability` (WP-9.50): one status, or `all` to see unavailable businesses too. Without it, those are left out.
            match ($filters['availability'] ?? null) {
                'all' => null,
                'available', 'limited' => $query->whereHas('availabilityDates', fn (Builder $q) => $q
                    ->where('availability_date', $filters['date'])->where('status', $filters['availability'])),
                default => $query->notMarkedUnavailable($filters['date']),
            };
        }

        if (isset($filters['min_price']) || isset($filters['max_price'])) {
            $query->withinBudget($filters['max_price'] ?? null, isset($filters['guests']) ? (int) $filters['guests'] : null, $categoryId, $filters['min_price'] ?? null);
        }

        // Category details (WP-2.12, §6): options within one attribute OR, across attributes AND. Narrow only.
        foreach ($filters['attributes'] ?? [] as $attributeId => $optionIds) {
            $query->whereExists(fn ($q) => $q->selectRaw('1')->from('supplier_attribute_values')
                ->whereColumn('supplier_attribute_values.supplier_id', 'suppliers.id')
                ->where('supplier_attribute_values.category_attribute_id', $attributeId)
                ->when($optionIds === null,
                    fn ($v) => $v->where('supplier_attribute_values.bool_value', true),
                    fn ($v) => $v->whereIn('supplier_attribute_values.category_attribute_option_id', $optionIds)));
        }

        // Album tags (WP-2.13) on the supplier list: a visible album carrying the tag. Narrow only.
        foreach ($filters['album_attributes'] ?? [] as $optionIds) {
            $query->whereExists(fn ($q) => $q->selectRaw('1')->from('portfolio_album_attribute_values')
                ->join('portfolio_albums', 'portfolio_albums.id', '=', 'portfolio_album_attribute_values.portfolio_album_id')
                ->whereColumn('portfolio_albums.supplier_id', 'suppliers.id')
                ->where('portfolio_albums.visibility', 'visible')->whereNull('portfolio_albums.deleted_at')
                ->whereIn('portfolio_album_attribute_values.category_attribute_option_id', $optionIds));
        }

        // Guests (§6): suppliers with a matching package, plus those without guest data (sorted after matches by the caller).
        if (isset($filters['guests'])) {
            $guests = (int) $filters['guests'];
            $query->whereRaw('('.self::guestsMatchSql($categoryId).' OR NOT '.self::guestsDataSql($categoryId).')', [$guests, $guests]);
        }

        if (! empty($filters['packages'])) {
            $query->whereHas('packages', fn (Builder $q) => $q->where('is_active', true));
        }

        $search = $filters['search'] ?? null;
        if ($search === null && trim((string) ($filters['q'] ?? '')) !== '') {
            $search = SearchQuery::resolve($filters['q'], (bool) ($filters['exact'] ?? false));
        }
        $search?->apply($query);
    }

    public function scopeWithPublicCard(Builder $query): void
    {
        $query->with([
            'baseLocation' => fn ($q) => $q->where('locations.is_active', true)->with('parent'),
            'categories' => fn ($q) => $q->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order'),
            'serviceAreas' => fn ($q) => $q->where('locations.is_active', true)->orderBy('locations.name')->with('parent'),
            'logo', 'cover',
            'previewPhotos' => fn ($q) => $q->limit(4),
            'cheapestPackage' => fn ($q) => $q->limit(1)->with('service'),
            'attributeValues' => self::publicAttributeValues(...),
        ])->withMax(['packages as guest_capacity' => self::mainCategoryPackages(...)], 'max_guests')
            ->withCount(['portfolioItems as public_portfolio_count' => fn ($q) => $q->publicWork(), 'favoritedBy as saves_count'])
            ->withSum(['portfolioItems as public_appreciations' => fn ($q) => $q->publicWork()], 'appreciations_count')
            ->withSum(['portfolioItems as public_views' => fn ($q) => $q->publicWork()], 'views_count');
    }

    /** Category details shown publicly (WP-2.12): active supplier-scope attributes; SupplierDetails drops the rest. */
    public static function publicAttributeValues($query): void
    {
        $query->whereHas('attribute', fn ($a) => $a->where('is_active', true)->where('scope', 'supplier'))->with(['attribute', 'option']);
    }

    /** Public counts for one supplier's profile; same numbers as scopeWithPublicCard (WP-2.3). */
    public function loadPublicCounts(): static
    {
        return $this->loadCount(['favoritedBy as saves_count'])
            ->loadSum(['portfolioItems as public_appreciations' => fn ($q) => $q->publicWork()], 'appreciations_count')
            ->loadSum(['portfolioItems as public_views' => fn ($q) => $q->publicWork()], 'views_count');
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

    /** The places that count: search, matching, rankings and the public profile. @return BelongsToMany<Location, $this> */
    public function serviceAreas(): BelongsToMany
    {
        return $this->allServiceAreas()->wherePivot('hidden_by_plan', false);
    }

    /** Also the saved places over the plan's limit (BR-062), for the supplier's own editor. @return BelongsToMany<Location, $this> */
    public function allServiceAreas(): BelongsToMany
    {
        return $this->belongsToMany(Location::class, 'supplier_service_areas')->withPivot('id', 'hidden_by_plan')->withTimestamps();
    }

    /**
     * After the plan or the list changes (BR-062): the first $max places count and the rest are hidden, not deleted.
     * Open places come first, then the base town, then the order they were added. Call under the supplier row lock.
     */
    public function applyServiceAreaCap(?int $max): void
    {
        $ids = $this->allServiceAreas()->orderByPivot('id')->get()
            ->sortBy(fn (Location $place) => [! $place->is_active, $place->id !== $this->base_location_id])->pluck('id');
        $keep = $ids->take($max ?? $ids->count());
        foreach ([[$keep, false], [$ids->diff($keep), true]] as [$places, $hidden]) {
            $this->allServiceAreas()->newPivotQuery()->whereIn('location_id', $places)->where('hidden_by_plan', ! $hidden)->update(['hidden_by_plan' => $hidden]);
        }
        $this->unsetRelation('serviceAreas')->unsetRelation('allServiceAreas');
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

    /** The package `min_package_price` comes from, so a card can say what the price is for. @return HasOne<SupplierPackage, $this> */
    public function cheapestPackage(): HasOne
    {
        return $this->hasOne(SupplierPackage::class)->where('is_active', true)->where('price_type', '!=', PackagePriceType::OnRequest)
            ->whereNotNull('price_from')->orderBy('price_from')->orderBy('id');
    }

    /** The business's own calendar (BR-097). No row says nothing about a date. @return HasMany<SupplierAvailabilityDate, $this> */
    public function availabilityDates(): HasMany
    {
        return $this->hasMany(SupplierAvailabilityDate::class);
    }

    /** Leaves out businesses that marked this date as taken. */
    public function scopeNotMarkedUnavailable(Builder $query, string $date): void
    {
        $query->whereDoesntHave('availabilityDates', fn (Builder $q) => $q->where('availability_date', $date)->where('status', AvailabilityStatus::Unavailable));
    }

    /** Available first, then limited, not set and unavailable (BR-097): only when a customer asks about a date. */
    public function scopeOrderByAvailability(Builder $query, string $date): void
    {
        $query->orderByRaw("CASE (SELECT status FROM supplier_availability_dates ad WHERE ad.supplier_id = suppliers.id AND ad.availability_date = ?)
            WHEN 'available' THEN 0 WHEN 'limited' THEN 1 WHEN 'unavailable' THEN 3 ELSE 2 END", [$date]);
    }

    /** What the business said about one date, for its card; null is "not set". In the same query, and never the notes. */
    public function scopeWithAvailabilityOn(Builder $query, ?string $date): void
    {
        if ($date !== null) {
            $query->withAggregate(['availabilityDates as availability_status' => fn (Builder $q) => $q->where('availability_date', $date)], 'status');
        }
    }

    /** @return HasMany<PortfolioAlbum, $this> */
    public function portfolioAlbums(): HasMany
    {
        return $this->hasMany(PortfolioAlbum::class);
    }

    /**
     * Other suppliers' albums that credit this one, as the public may see them (WP-2.17): accepted, the album
     * visible with public work, its owner publicly eligible. Newest credit first.
     *
     * @return HasMany<PortfolioAlbumCollaborator, $this>
     */
    public function publicCollaborations(): HasMany
    {
        return $this->hasMany(PortfolioAlbumCollaborator::class)->where('status', CollaboratorStatus::Accepted)
            ->whereHas('album', fn (Builder $album) => $album->where('visibility', 'visible')
                ->whereHas('supplier', fn (Builder $owner) => $owner->publiclyEligible())
                ->whereHas('items', fn (Builder $item) => $item->publicWork()))
            ->with(['category', 'album.supplier', 'album.coverItem.mediaAsset',
                'album.items' => fn ($item) => $item->publicWork()->orderBy('sort_order')->orderBy('id')->with('mediaAsset')])
            ->latest('id');
    }

    /**
     * Supplier card strip: one photo per visible album, its cover or else its first photo, in the order of the
     * profile; then photos outside albums, newest first. Limited per supplier when eager loaded.
     *
     * @return HasMany<PortfolioItem, $this>
     */
    public function previewPhotos(): HasMany
    {
        $album = fn () => PortfolioAlbum::query()->where('visibility', 'visible')->whereColumn('portfolio_albums.id', 'portfolio_items.portfolio_album_id');
        // Same table inside itself, so the inner one needs its own name.
        $thumbnail = (new PortfolioItem)->setTable('album_photos')->newQuery()->from('portfolio_items', 'album_photos')
            ->publicWork()->where('item_type', PortfolioItemType::Image)
            ->whereColumn('album_photos.portfolio_album_id', 'portfolio_items.portfolio_album_id')
            ->orderByRaw('CASE WHEN album_photos.id = (SELECT cover_portfolio_item_id FROM portfolio_albums WHERE portfolio_albums.id = album_photos.portfolio_album_id) THEN 0 ELSE 1 END')
            ->orderBy('album_photos.sort_order')->orderBy('album_photos.id')->limit(1)->select('album_photos.id');

        return $this->hasMany(PortfolioItem::class)->publicWork()->where('item_type', PortfolioItemType::Image)->with('mediaAsset')
            ->where(fn (Builder $q) => $q->whereNotExists($album())->orWhere('portfolio_items.id', '=', $thumbnail))
            ->orderByDesc($album()->selectRaw('1')) // albums first
            ->orderBy($album()->select('sort_order'))->orderBy($album()->select('id'))->orderByDesc('id');
    }

    /** Users who saved this supplier (M16). Only the total is ever exposed publicly (WP-2.3). @return BelongsToMany<User, $this> */
    public function favoritedBy(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'favorites');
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

    /** Supplier-declared category details (WP-2.12). @return HasMany<SupplierAttributeValue, $this> */
    public function attributeValues(): HasMany
    {
        return $this->hasMany(SupplierAttributeValue::class);
    }

    /** @return HasMany<SupplierInquiry, $this> */
    public function inquiries(): HasMany
    {
        return $this->hasMany(SupplierInquiry::class);
    }

    /** @return HasMany<SupplierSubscription, $this> */
    public function subscriptions(): HasMany
    {
        return $this->hasMany(SupplierSubscription::class);
    }

    /** @return HasMany<SavedReply, $this> */
    public function savedReplies(): HasMany
    {
        return $this->hasMany(SavedReply::class);
    }

    /** @return HasMany<SupplierQuotation, $this> */
    public function quotations(): HasMany
    {
        return $this->hasMany(SupplierQuotation::class);
    }

    /** Saved Promo Studio designs (WP-2.15). @return HasMany<PromoDesign, $this> */
    public function promoDesigns(): HasMany
    {
        return $this->hasMany(PromoDesign::class);
    }

    /** @return HasMany<SupplierSlugRedirect, $this> */
    public function slugRedirects(): HasMany
    {
        return $this->hasMany(SupplierSlugRedirect::class);
    }
}
