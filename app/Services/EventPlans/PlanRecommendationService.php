<?php

namespace App\Services\EventPlans;

use App\Enums\EventPlanSupplierStatus;
use App\Enums\VerificationStatus;
use App\Models\EventPlan;
use App\Models\FeaturedPlacement;
use App\Models\PlatformSetting;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Services\Billing\FeaturedPlacementService;
use App\Services\EventRequests\LeadMatchingService;
use App\Services\Suppliers\SupplierRecognition;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Suppliers that fit a plan (WP-6.1, ADR-0008). Only for the planner: search, lead matching and rankings keep their
 * own order. Must match: public, offers the service, serves the event's town, not already in the plan, not run by
 * someone in the plan. The rest is a weighted score of recorded facts; views, likes, copies and paid plans are left
 * out, so attention or money cannot buy a place. Paid places come back separately with their label.
 */
class PlanRecommendationService
{
    public const WEIGHTS_KEY = 'planner_recommendation_weights';

    /** Points out of 100, editable by admins (platform_settings). */
    public const WEIGHTS = ['category' => 25, 'location' => 25, 'quality' => 20, 'portfolio' => 15, 'response' => 10, 'preferences' => 5];

    /** With no answers recorded yet, a supplier counts as average (owner decision, BR-275). */
    private const UNKNOWN = 0.5;

    // shortcut: scores at most this many suppliers of one service in PHP; move the score into SQL when a service nears it.
    private const MAX_CANDIDATES = 500;

    public function __construct(private readonly FeaturedPlacementService $featured, private readonly SupplierRecognition $recognition) {}

    /** @return array<string, int> */
    public static function weights(): array
    {
        $stored = PlatformSetting::valueOf(self::WEIGHTS_KEY);

        return is_array($stored) && array_diff_key(self::WEIGHTS, $stored) === [] ? array_map('intval', array_intersect_key($stored, self::WEIGHTS)) : self::WEIGHTS;
    }

    /**
     * @return array{suggestions: Collection<int, array{supplier_id: int, score: int, reasons: list<string>}>, more: bool, sponsored: Collection<int, array{supplier_id: int, label: string}>}
     */
    public function forCategory(EventPlan $plan, SupplierCategory $category, User $viewer, int $limit, int $offset = 0): array
    {
        $plan->loadMissing(['location', 'eventType', 'planSuppliers', 'members']);
        $taken = $plan->planSuppliers->pluck('supplier_id');
        $people = $plan->members->pluck('user_id')->filter()->push($plan->owner_user_id);
        $location = $plan->location;
        $planned = $this->plannedFor($plan, $category);

        $eligible = fn (Builder $q) => $q->publiclyEligible()->whereNotIn('suppliers.id', $taken)
            ->whereDoesntHave('members', fn (Builder $m) => $m->whereIn('users.id', $people))
            ->matchingDiscovery(array_filter(['category' => $category->slug, 'location' => $location?->slug]));

        $query = Supplier::query()->tap($eligible)
            ->with(['categories' => fn ($q) => $q->whereKey($category->id)])
            ->withExists([
                'eventTypes as declares_event' => fn ($q) => $q->whereKey($plan->event_type_id),
                'portfolioAlbums as shows_event' => fn ($q) => $q->where('event_type_id', $plan->event_type_id)->where('visibility', 'visible')
                    ->whereHas('items', fn ($i) => $i->publicWork()),
                'favoritedBy as is_saved' => fn ($q) => $q->whereKey($viewer->id),
            ]);
        $candidates = $query->orderBy('suppliers.id')->limit(self::MAX_CANDIDATES)->get();
        $affordable = $planned === null ? collect() : Supplier::query()->whereKey($candidates->modelKeys())->whereNotNull('min_package_price')
            ->withinBudget($planned, $plan->guest_count, $category->id)->pluck('id')->flip();

        $weights = self::weights();
        $ranked = $candidates->map(fn (Supplier $supplier) => $this->score($supplier, $plan, $category, $weights, $affordable->has($supplier->id)))
            // Equal scores: an order that differs per plan, so no supplier is always first.
            ->sortBy([['score', 'desc'], fn (array $a, array $b) => crc32($plan->ulid.$a['ulid']) <=> crc32($plan->ulid.$b['ulid'])])->values();

        $sponsored = $offset > 0 ? collect() : $this->featured->live($category, $location, withWeeks: false) // weeks are sold for searches only (BR-376)
            ->filter(fn (FeaturedPlacement $p) => $candidates->contains('id', $p->supplier_id))
            ->map(fn (FeaturedPlacement $p) => ['supplier_id' => $p->supplier_id, 'label' => $p->label->value])->values();

        return [
            'suggestions' => $ranked->slice($offset, $limit)->map(fn (array $row) => ['supplier_id' => $row['id'], 'score' => (int) round($row['score']), 'reasons' => $row['reasons']])->values(),
            'more' => $ranked->count() > $offset + $limit,
            'sponsored' => $sponsored,
        ];
    }

    /**
     * Services the plan still needs someone for: named by an open task or a budget line, with no supplier in the running.
     * A supplier still marked "Suggested" (as in a copied plan) is not yet anybody's choice.
     *
     * @return Collection<int, SupplierCategory>
     */
    public function openCategories(EventPlan $plan): Collection
    {
        $plan->loadMissing(['tasks', 'budgetItems', 'planSuppliers']);
        $covered = $plan->planSuppliers->reject(fn ($row) => in_array($row->status, [EventPlanSupplierStatus::Suggested, ...EventPlanSupplierStatus::CLOSED], true))->pluck('supplier_category_id');
        $needed = $plan->tasks->whereNull('completed_at')->pluck('supplier_category_id')
            ->concat($plan->tasks->isEmpty() ? $plan->budgetItems->pluck('supplier_category_id') : [])->filter()->unique()->diff($covered);

        return SupplierCategory::query()->active()->whereKey($needed)->get()->sortBy(fn (SupplierCategory $c) => $needed->values()->search($c->id))->values();
    }

    /**
     * @param  array<string, int>  $weights
     * @return array{id: int, ulid: string, score: float, reasons: list<string>}
     */
    private function score(Supplier $supplier, EventPlan $plan, SupplierCategory $category, array $weights, bool $affordable): array
    {
        $primary = (bool) $supplier->categories->first()?->pivot->is_primary;
        $based = $plan->location_id !== null && $supplier->base_location_id === $plan->location_id;
        $verified = $supplier->verification_status === VerificationStatus::Verified;
        // From this score on, profiles count as equally good, as in lead matching (BR-155).
        $complete = min((int) $supplier->completeness_score, LeadMatchingService::GOOD_PROFILE) / LeadMatchingService::GOOD_PROFILE;
        $response = $supplier->response_rate === null ? null : (float) $supplier->response_rate;

        $parts = [
            'category' => $primary ? 1.0 : 0.8,
            // Serving the town by itself or by its province counts the same: how many towns a business lists depends on its plan.
            'location' => $plan->location_id === null ? self::UNKNOWN : ($based ? 1.0 : 0.7),
            'quality' => 0.4 * $complete + 0.4 * (int) $verified + 0.2 * (int) $this->recognition->isActive($supplier),
            'portfolio' => 0.6 * (int) $supplier->shows_event + 0.4 * (int) $supplier->declares_event,
            'response' => $response ?? self::UNKNOWN,
            'preferences' => 0.5 * (int) $supplier->is_saved + 0.5 * (int) $affordable,
        ];
        $score = array_sum(array_map(fn (string $key) => $weights[$key] * $parts[$key], array_keys($parts)));

        $town = $plan->location?->name;
        $event = mb_strtolower($plan->eventType->name);
        $reasons = array_keys(array_filter([
            "Based in {$town}" => $based,
            "Serves {$town}" => $plan->location_id !== null && ! $based,
            "{$category->name} is their main service" => $primary,
            "Shows {$event} work" => (bool) $supplier->shows_event,
            "Takes {$event} events" => $supplier->declares_event && ! $supplier->shows_event,
            'Verified business' => $verified,
            'You saved this supplier' => (bool) $supplier->is_saved,
            'Has a price within what you planned' => $affordable,
            'Usually answers inquiries' => $response !== null && $response >= 0.8,
        ]));

        return ['id' => $supplier->id, 'ulid' => $supplier->ulid, 'score' => $score, 'reasons' => $reasons];
    }

    /** What the plan sets aside for this service, or null when no amount is planned. */
    private function plannedFor(EventPlan $plan, SupplierCategory $category): ?string
    {
        $amounts = $plan->loadMissing('budgetItems')->budgetItems->where('supplier_category_id', $category->id)->pluck('planned_amount')->filter();

        return $amounts->isEmpty() ? null : $amounts->reduce(fn (string $sum, string $amount) => bcadd($sum, $amount, 2), '0');
    }
}
