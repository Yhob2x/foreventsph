<?php

namespace App\Models;

use App\Enums\AlbumVisibility;
use App\Enums\CollaboratorStatus;
use App\Enums\PackagePriceType;
use App\Enums\PriceUnit;
use App\Enums\VerificationStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([
    'supplier_category_id', 'supplier_service_id', 'full_event_type_id', 'portfolio_album_id', 'name', 'description', 'price_type', 'price_from',
    'price_to', 'price_unit', 'min_guests', 'max_guests', 'inclusions', 'details', 'specs', 'is_active', 'sort_order',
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
            'price_unit' => PriceUnit::class,
            'details' => 'array',
            'inclusions' => 'array',
            'specs' => 'array',
            'is_active' => 'boolean',
            'removed_at' => 'datetime',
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

    /** Details with something in them; blank answers are not kept. */
    public function setDetailsAttribute(?array $details): void
    {
        $filled = array_filter($details ?? [], fn ($value) => filled($value));
        $this->attributes['details'] = $filled === [] ? null : json_encode($filled, JSON_UNESCAPED_UNICODE);
    }

    /** What the supplier said this price is for: "per hour", or their own words. Null without a price or an answer. */
    public function priceBasis(): ?string
    {
        if ($this->price_type === PackagePriceType::OnRequest) {
            return null;
        }

        return $this->price_unit === null ? ($this->details['price_basis'] ?? null) : str_replace('_', ' ', $this->price_unit->value);
    }

    /** One amount for the whole event, so it can stand in a budget as it is. */
    public function hasTotalPrice(): bool
    {
        return in_array($this->priceBasis(), [null, 'per event'], true);
    }

    /** @return array<string, mixed> The optional details for customers; the price basis stands next to the price. */
    public function publicDetails(): array
    {
        return [
            'exclusions' => $this->details['exclusions'] ?? [],
            ...collect(['extra_charges', 'duration', 'turnaround', 'areas', 'terms'])->mapWithKeys(fn (string $key) => [$key => $this->details[$key] ?? null])->all(),
        ];
    }

    /** Not a whole event with a supplier who has not answered yet: customers see it only after everybody did (BR-380). */
    public function scopeTeamAnswered(Builder $query): void
    {
        $query->where(fn (Builder $q) => $q->whereNull('full_event_type_id')
            ->orWhereDoesntHave('album', fn (Builder $a) => $a->whereHas('collaborators', fn (Builder $c) => $c->where('status', CollaboratorStatus::Pending))));
    }

    /** Suppliers of a whole event package who were asked and did not answer. */
    public function unansweredCount(): int
    {
        return $this->full_event_type_id === null ? 0 : (int) $this->album?->collaborators()->where('status', CollaboratorStatus::Pending)->count();
    }

    /** What the Full packages page shows. Keep in step with missingForFullPackages(). */
    public function scopeListedFullEvent(Builder $query): void
    {
        $query->where('is_active', true)->teamAnswered()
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
            'an answer from every supplier you asked' => $this->unansweredCount() > 0,
            'a visible album with a photo' => $this->album?->visibility !== AlbumVisibility::Visible || ! $this->album->publicPhotos()->exists(),
        ]));
    }
}
