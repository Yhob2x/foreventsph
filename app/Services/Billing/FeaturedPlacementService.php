<?php

namespace App\Services\Billing;

use App\Enums\FeaturedLabel;
use App\Models\FeaturedPlacement;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Services\Entitlements\EntitlementService;
use App\Support\Audit\AuditLogger;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Featured placements (WP-4.4, P4-7): labeled, shown above organic results, never inside them, and never a
 * change to organic order (§2.2). Only published businesses whose plan has `featured.eligible` appear.
 */
class FeaturedPlacementService
{
    public function __construct(private readonly AuditLogger $audit, private readonly EntitlementService $entitlements) {}

    public function create(Supplier $supplier, ?SupplierCategory $category, ?Location $location, CarbonInterface $starts, CarbonInterface $ends, FeaturedLabel $label, User $admin): FeaturedPlacement
    {
        return DB::transaction(function () use ($supplier, $category, $location, $starts, $ends, $label, $admin) {
            // One lock row for every scheduling decision, so two admins cannot both take the last place.
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            if (! Supplier::query()->whereKey($locked->id)->publiclyEligible()->exists()) {
                throw ValidationException::withMessages(['supplier' => 'Only a published business can be featured.']);
            }
            if (! $this->entitlements->allows($locked, 'featured.eligible')) {
                throw ValidationException::withMessages(['supplier' => 'This business\'s plan does not include featured placement.']);
            }
            if ($category !== null && ! $locked->categories()->whereKey($category->id)->exists()) {
                throw ValidationException::withMessages(['category' => 'The business is not in this category.']);
            }
            $overlapping = FeaturedPlacement::query()->where('slot', FeaturedPlacement::SLOT)
                ->where('supplier_category_id', $category?->id)->where('location_id', $location?->id)
                ->where('starts_at', '<', $ends)->where('ends_at', '>', $starts)->lockForUpdate()->get();
            if ($overlapping->contains('supplier_id', $locked->id)) {
                throw ValidationException::withMessages(['starts_at' => 'This business is already featured here at that time.']);
            }
            if ($overlapping->count() >= FeaturedPlacement::MAX) {
                throw ValidationException::withMessages(['starts_at' => 'All '.FeaturedPlacement::MAX.' featured places here are taken at that time.']);
            }
            $placement = FeaturedPlacement::query()->forceCreate([
                'supplier_id' => $locked->id,
                'slot' => FeaturedPlacement::SLOT,
                'supplier_category_id' => $category?->id,
                'location_id' => $location?->id,
                'starts_at' => $starts,
                'ends_at' => $ends,
                'label' => $label,
                'created_by_user_id' => $admin->id,
            ]);
            $this->audit->record('featured.created', $admin, $placement, changes: [
                'supplier' => $locked->slug, 'category' => $category?->slug, 'location' => $location?->slug,
                'starts_at' => $starts->toIso8601String(), 'ends_at' => $ends->toIso8601String(), 'label' => $label->value,
            ]);

            return $placement;
        });
    }

    public function end(FeaturedPlacement $placement, User $admin): FeaturedPlacement
    {
        return DB::transaction(function () use ($placement, $admin) {
            $placement = FeaturedPlacement::query()->whereKey($placement->getKey())->lockForUpdate()->firstOrFail();
            $now = now()->startOfSecond(); // the columns hold whole seconds
            if ($placement->ends_at <= $now) {
                return $placement;
            }
            // Not started yet: the window moves to the past second, so it shows nothing, frees its place and stays valid.
            $placement->forceFill(['starts_at' => $placement->starts_at >= $now ? $now->copy()->subSecond() : $placement->starts_at, 'ends_at' => $now])->save();
            $this->audit->record('featured.ended', $admin, $placement);

            return $placement;
        });
    }

    /**
     * Live placements for a search: scoped to the filters (no category filter = only placements without a category;
     * same for place). Businesses that stopped being public or eligible are skipped.
     *
     * @return Collection<int, FeaturedPlacement>
     */
    public function live(?SupplierCategory $category, ?Location $location): Collection
    {
        $placements = FeaturedPlacement::query()->where('slot', FeaturedPlacement::SLOT)->liveAt(now())
            ->where(fn ($q) => $q->whereNull('supplier_category_id')->when($category, fn ($q) => $q->orWhere('supplier_category_id', $category->id)))
            ->where(fn ($q) => $q->whereNull('location_id')->when($location, fn ($q) => $q->orWhere('location_id', $location->id)))
            // The business itself must match the search: a global placement never shows a photographer on a catering
            // search, or a supplier in a town it does not serve.
            ->whereHas('supplier', fn ($q) => $q->publiclyEligible()
                ->matchingDiscovery(array_filter(['category' => $category?->slug, 'location' => $location?->slug])))->with('supplier')
            ->orderBy('starts_at')->orderBy('id')->get()
            ->unique('supplier_id');
        $this->entitlements->preload($placements->pluck('supplier_id')->all());

        return $placements->filter(fn (FeaturedPlacement $p) => $this->entitlements->allows($p->supplier, 'featured.eligible'))
            ->take(FeaturedPlacement::MAX)->values();
    }

    /**
     * The placements that pass the rules of live() for their own category and place, whatever their dates.
     * One lookup per category and place, not per placement.
     *
     * @param  Collection<int, FeaturedPlacement>  $placements  with supplier, category and location loaded
     * @return array<int, int> placement ids
     */
    public function showable(Collection $placements): array
    {
        $this->entitlements->preload($placements->pluck('supplier_id')->unique()->all());

        return $placements->groupBy(fn (FeaturedPlacement $p) => "{$p->supplier_category_id}|{$p->location_id}")->flatMap(function (Collection $group) {
            $scope = array_filter(['category' => $group->first()->category?->slug, 'location' => $group->first()->location?->slug]);
            $public = Supplier::query()->whereKey($group->pluck('supplier_id'))->publiclyEligible()->matchingDiscovery($scope)->pluck('id');

            return $group->filter(fn (FeaturedPlacement $p) => $public->contains($p->supplier_id) && $this->entitlements->allows($p->supplier, 'featured.eligible'))->pluck('id');
        })->all();
    }
}
