<?php

namespace App\Models;

use App\Enums\LocationType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * PSGC-coded place hierarchy. Seed data covers Negros only (MASTER_BLUEPRINT §1.3).
 */
#[Fillable(['parent_id', 'province_id', 'psgc_code', 'type', 'name', 'slug', 'psgc_release', 'is_active', 'sort_order'])]
class Location extends Model
{
    protected function casts(): array
    {
        return [
            'type' => LocationType::class,
            'is_active' => 'boolean',
        ];
    }

    /** @return BelongsTo<Location, $this> */
    public function parent(): BelongsTo
    {
        return $this->belongsTo(Location::class, 'parent_id');
    }

    /** @return BelongsTo<Location, $this> */
    public function province(): BelongsTo
    {
        return $this->belongsTo(Location::class, 'province_id');
    }

    /** @return HasMany<Location, $this> */
    public function children(): HasMany
    {
        return $this->hasMany(Location::class, 'parent_id');
    }

    /** @param Builder<Location> $query */
    public function scopeActive(Builder $query): void
    {
        $query->where('is_active', true);
    }

    public function isTown(): bool
    {
        return in_array($this->type, [LocationType::City, LocationType::Municipality], true);
    }

    /** Where foreventsPh is open, for public texts: the town while there is only one, then Negros (WP-5.5). Pages without other data still open when the database does not answer. */
    public static function marketName(): string
    {
        $towns = rescue(fn () => static::query()->active()->whereIn('type', [LocationType::City, LocationType::Municipality])->limit(2)->pluck('name')->all(), []);

        return count($towns) === 1 ? $towns[0] : 'Negros';
    }

    /** Suppliers that serve this place within their plan's limit (BR-062). @return BelongsToMany<Supplier, $this> */
    public function suppliers(): BelongsToMany
    {
        return $this->belongsToMany(Supplier::class, 'supplier_service_areas')->wherePivot('hidden_by_plan', false);
    }

    /** Public suppliers with one active place: hiding this one takes them offline (Supplier::scopePubliclyEligible). @return BelongsToMany<Supplier, $this> */
    public function suppliersOnlyHere(): BelongsToMany
    {
        return $this->suppliers()->publiclyEligible()
            ->whereHas('serviceAreas', fn (Builder $q) => $q->where('locations.is_active', true), '=', 1)
            // An open place hidden by the plan takes the free spot (App\Jobs\ApplyServiceAreaCaps).
            ->whereDoesntHave('allServiceAreas', fn (Builder $q) => $q->where('locations.is_active', true)->where('supplier_service_areas.hidden_by_plan', true));
    }
}
