<?php

namespace App\Models;

use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Models\Concerns\HasPublicUlid;
use App\Support\Discovery\SearchWords;
use Database\Factories\SupplierFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;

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
    /** An active package serves N guests (bindings: N, N). Category architecture §6. */
    public const GUESTS_MATCH_SQL = 'EXISTS (SELECT 1 FROM supplier_packages gp WHERE gp.supplier_id = suppliers.id AND gp.is_active = 1 AND gp.deleted_at IS NULL'
        .' AND (gp.max_guests >= ? OR (gp.max_guests IS NULL AND gp.min_guests <= ?)))';

    /** Any active package states a guest count. */
    public const GUESTS_DATA_SQL = '(EXISTS (SELECT 1 FROM supplier_packages gd WHERE gd.supplier_id = suppliers.id AND gd.is_active = 1 AND gd.deleted_at IS NULL'
        .' AND (gd.min_guests IS NOT NULL OR gd.max_guests IS NOT NULL)))';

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
    /**
     * Discovery filters shared by the supplier list and the portfolio feed (WP-2.2b):
     * category, location (a province includes its towns), event, verified, max_price, q, and since WP-2.12
     * `attributes` (resolved by AttributeFilter) and `guests`; since WP-2.13 `album_attributes` (album tags).
     * WHERE conditions only; ranking stays with the caller.
     */
    public function scopeMatchingDiscovery(Builder $query, array $filters): void
    {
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

        if (isset($filters['max_price'])) {
            $max = $filters['max_price'];
            $query->where(fn (Builder $q) => $q->whereNull('min_package_price')->orWhere('min_package_price', '<=', $max));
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
            $query->whereRaw('('.self::GUESTS_MATCH_SQL.' OR NOT '.self::GUESTS_DATA_SQL.')', [$guests, $guests]);
        }

        $term = trim((string) ($filters['q'] ?? ''));
        if ($term !== '') {
            $named = SupplierCategory::idsNamedIn($term);
            $details = CategoryAttributeOption::idsNamedIn($term);
            // "birthday" or "Kabankalan" alone means who serves it. With a category in the search ("birthday
            // photographer") the category decides, or every supplier serving birthdays would match.
            $served = $named === [] && $details === [];
            $events = $served ? SearchWords::eventTypeIds($term) : [];
            $places = $served ? SearchWords::locationIds($term) : [];
            $serves = fn (Builder $s) => $s
                ->when($events !== [], fn (Builder $n) => $n->whereHas('eventTypes', fn (Builder $e) => $e->whereIn('event_types.id', $events)))
                ->when($places !== [], fn (Builder $n) => $n->whereHas('serviceAreas', fn (Builder $l) => $l->whereIn('locations.id', $places)));
            $inNamed = fn (Builder $q) => $q
                ->when($events !== [] || $places !== [], fn (Builder $n) => $n->orWhere($serves))
                ->when($named !== [], fn (Builder $n) => $n->orWhereHas('categories', fn (Builder $c) => $c->whereIn('supplier_categories.id', $named)))
                ->when($details !== [], fn (Builder $n) => $n->orWhereHas('attributeValues', fn (Builder $v) => $v->whereIn('category_attribute_option_id', $details)));
            if (DB::connection()->getDriverName() === 'mysql' && mb_strlen($term) >= 3) {
                $query->where(function (Builder $q) use ($term, $inNamed) {
                    $inNamed($q->whereRaw('MATCH(suppliers.name, suppliers.tagline, suppliers.description) AGAINST (? IN NATURAL LANGUAGE MODE)', [$term]))
                        ->orWhere('suppliers.name', 'like', $term.'%')
                        ->orWhereHas('services', fn (Builder $s) => $s->where('is_active', true)
                            ->whereRaw('MATCH(supplier_services.name, supplier_services.description) AGAINST (? IN NATURAL LANGUAGE MODE)', [$term]));
                });
            } else {
                $like = '%'.$term.'%';
                $query->where(fn (Builder $q) => $inNamed($q->where('suppliers.name', 'like', $like)
                    ->orWhere('suppliers.tagline', 'like', $like)
                    ->orWhere('suppliers.description', 'like', $like)
                    ->orWhereHas('services', fn (Builder $s) => $s->where('is_active', true)->where('name', 'like', $like))));
            }
        }
    }

    public function scopeWithPublicCard(Builder $query): void
    {
        $query->with([
            'baseLocation' => fn ($q) => $q->where('locations.is_active', true)->with('parent'),
            'categories' => fn ($q) => $q->where('supplier_categories.is_active', true)->orderBy('supplier_category_assignments.sort_order'),
            'serviceAreas' => fn ($q) => $q->where('locations.is_active', true)->orderBy('locations.name')->with('parent'),
            'logo', 'cover',
            'previewPhotos' => fn ($q) => $q->limit(4),
            'attributeValues' => self::publicAttributeValues(...),
        ])->withMax(['packages as guest_capacity' => fn ($q) => $q->where('is_active', true)], 'max_guests')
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
    public function previewPhotos(): HasMany
    {
        // Newest four public photos for the supplier card strip (WP-2.3); limited per supplier when eager loaded.
        return $this->hasMany(PortfolioItem::class)->publicWork()->where('item_type', 'image')->with('mediaAsset')->orderByDesc('id');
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

    /** @return HasMany<SupplierSlugRedirect, $this> */
    public function slugRedirects(): HasMany
    {
        return $this->hasMany(SupplierSlugRedirect::class);
    }
}
