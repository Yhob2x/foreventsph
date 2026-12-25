<?php

namespace App\Services\Billing;

use App\Enums\FeaturedLabel;
use App\Models\FeaturedPlacement;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Entitlements\EntitlementService;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Featured placements (WP-4.4, P4-7): labeled, shown above organic results, never inside them, and never a
 * change to organic order (§2.2). Only published businesses whose plan has `featured.eligible` appear.
 * Why a place was given or ended is in audit_logs, and the business is told of both (BR-256).
 */
class FeaturedPlacementService
{
    public function __construct(private readonly AuditLogger $audit, private readonly EntitlementService $entitlements) {}

    /** @param  ?string  $paymentReference  null when the place is given without a payment */
    public function create(Supplier $supplier, ?SupplierCategory $category, ?Location $location, CarbonInterface $starts, CarbonInterface $ends, FeaturedLabel $label, User $admin, string $reason, ?string $paymentReference): FeaturedPlacement
    {
        return DB::transaction(function () use ($supplier, $category, $location, $starts, $ends, $label, $admin, $reason, $paymentReference) {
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
            // Only places that run at the same moment share the slots: two that follow each other use one.
            $most = $overlapping->map(fn (FeaturedPlacement $p) => $p->starts_at->max($starts))->push($starts)
                ->max(fn (CarbonInterface $at) => $overlapping->filter(fn (FeaturedPlacement $p) => $p->starts_at <= $at && $p->ends_at > $at)->count());
            if ($most >= FeaturedPlacement::MAX) {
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
                'payment_reference' => $paymentReference,
                'created_by_user_id' => $admin->id,
            ]);
            $this->audit->record('featured.created', $admin, $placement, $reason, [
                'supplier' => $locked->slug, 'category' => $category?->slug, 'location' => $location?->slug,
                'starts_at' => $starts->toIso8601String(), 'ends_at' => $ends->toIso8601String(), 'label' => $label->value,
                'without_payment' => $paymentReference === null,
            ]);
            InAppNotice::toSupplier($locked, 'featured.scheduled', 'You have a featured place',
                "{$locked->name} is shown above the normal results {$this->describe($placement)}, labeled {$label->value}. It needs a public profile and a plan with featured placement for all of that time. Your place in the normal results does not change.", 'plan');

            return $placement;
        }, 3); // Two admins booking the same free window can deadlock on the overlap check: the loser tries again.
    }

    /** @param  bool  $tell  false when the business itself is going away */
    public function end(FeaturedPlacement $placement, User $admin, string $reason, bool $tell = true): FeaturedPlacement
    {
        return DB::transaction(function () use ($placement, $admin, $reason, $tell) {
            $placement = FeaturedPlacement::query()->whereKey($placement->getKey())->lockForUpdate()->firstOrFail();
            $now = now()->startOfSecond(); // the columns hold whole seconds
            if ($placement->ends_at <= $now) {
                return $placement;
            }
            $started = $placement->starts_at < $now;
            $place = $this->describe($placement); // before the window changes
            // Not started yet: the window moves to the past second, so it shows nothing, frees its place and stays valid.
            $placement->forceFill(['starts_at' => $started ? $placement->starts_at : $now->copy()->subSecond(), 'ends_at' => $now])->save();
            $this->audit->record('featured.ended', $admin, $placement, $reason);
            if ($tell && ! $placement->supplier->trashed()) {
                InAppNotice::toSupplier($placement->supplier, 'featured.ended', $started ? 'Your featured place ended early' : 'Your scheduled featured place was cancelled',
                    "The place {$place} no longer shows. Reason: {$reason}", 'plan');
            }

            return $placement;
        });
    }

    /** Where and when a place shows, as its business reads it. The same scope as live(). */
    private function describe(FeaturedPlacement $placement): string
    {
        $scope = implode(' in ', array_filter([$placement->category?->name, $placement->location?->name]));
        [$from, $to] = array_map(fn (CarbonInterface $at) => $at->copy()->setTimezone(LocalDate::TIMEZONE)->format('F j, Y g:i A'), [$placement->starts_at, $placement->ends_at]);

        return 'in searches '.($scope === '' ? 'your business matches' : "for {$scope}").", from {$from} to {$to} (Philippine time)";
    }

    /**
     * Live placements for a search: scoped to the filters (no category filter = only placements without a category;
     * same for place). Places sold for exactly this search come first, so general ones never push them out.
     * Businesses that stopped being public or eligible are skipped.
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
            ->orderByRaw('(case when supplier_category_id is null then 0 else 1 end) + (case when location_id is null then 0 else 1 end) desc')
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
