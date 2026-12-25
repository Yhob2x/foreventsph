<?php

namespace App\Services\Discovery;

use App\Models\Location;
use App\Models\PlatformSetting;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use Illuminate\Support\Collection;

/** One service in one town, /locations/{town}/{category} (WP-5.2). Search engines get a page only with enough real businesses (US-M31-01). */
final class LandingPages
{
    public const MIN_KEY = 'landing_min_businesses';

    public static function minimum(): int
    {
        return max(1, (int) PlatformSetting::valueOf(self::MIN_KEY, 3));
    }

    /** Public businesses serving the place, by the rule of the supplier list (a province covers its towns, and the other way round). */
    public static function businesses(Location $location): int
    {
        return Supplier::query()->publiclyEligible()->matchingDiscovery(['location' => $location->slug])->count();
    }

    /** The active services with at least one public business in this place, most businesses first. @return Collection<int, array{slug: string, name: string, businesses: int}> */
    public static function services(Location $location): Collection
    {
        $here = Supplier::query()->publiclyEligible()->matchingDiscovery(['location' => $location->slug])->select('suppliers.id');

        return SupplierCategory::query()->where('is_active', true)
            ->withCount(['suppliers as businesses' => fn ($q) => $q->whereIn('suppliers.id', $here)])
            ->orderBy('name')->get()->where('businesses', '>', 0)->sortByDesc('businesses')->values()
            ->map(fn (SupplierCategory $category) => ['slug' => $category->slug, 'name' => $category->name, 'businesses' => (int) $category->businesses]);
    }
}
