<?php

namespace App\Services\EventRequests;

use App\Enums\EventRequestStatus;
use App\Enums\LeadDistributionStatus;
use App\Enums\LeadMatchReason;
use App\Enums\SupplierMemberRole;
use App\Enums\VerificationStatus;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\LeadMatch;
use App\Models\PlatformSetting;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Entitlements\EntitlementService;
use App\Services\Suppliers\SupplierRecognition;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Matching engine (WP-3.1, MASTER_BLUEPRINT §8.3/§8.4, BR-150..BR-159). For each requested category it
 * picks up to N eligible suppliers (platform setting, OD-15), ranks them by §7.4 relevance, breaks ties by
 * fewest leads in the last 7 days, and stores one `lead_distributions` row per recipient. Businesses of one
 * owner share one place per category (BR-160). Since WP-3.2 it also
 * upserts one `lead_matches` row per supplier considered (offers the category) with its rank inputs and the
 * first criterion it failed, in the same transaction (BR-156).
 *
 * Idempotent: the request row is locked, suppliers already holding the request are skipped, the unique
 * (request, supplier) key backs that up, and candidate supplier rows are locked so the monthly cap holds
 * across concurrent requests. The subscription plan never changes the order; it only gates `leads.matching`.
 * Notifications and audit entries carry no customer contact or event details beyond category and town.
 */
class LeadMatchingService
{
    public const PER_CATEGORY_KEY = 'lead_max_suppliers_per_category';

    public const MONTHLY_CAP_KEY = 'lead_monthly_cap_per_supplier';

    /** From this completeness score on, profiles count as equally good (O-02, BR-155). */
    public const GOOD_PROFILE = 80;

    /** OD-15 (owner, 2026-12-23); used only when the seeder has not run. */
    public const DEFAULTS = [self::PER_CATEGORY_KEY => 5, self::MONTHLY_CAP_KEY => 20];

    public function __construct(private readonly AuditLogger $audit, private readonly EntitlementService $entitlements, private readonly SupplierRecognition $recognition) {}

    /** Runs matching for one request; returns how many new leads were sent. Safe to run again at any time. */
    public function match(EventRequest $request, ?User $actor = null): int
    {
        // §8.2 submitted → matching, committed on its own so a stuck run stays visible to admins.
        DB::transaction(function () use ($request): void {
            $locked = EventRequest::query()->whereKey($request->getKey())->lockForUpdate()->first();
            if ($locked?->status === EventRequestStatus::Submitted && $locked->consent_given_at !== null) {
                $locked->forceFill(['status' => EventRequestStatus::Matching])->save();
            }
        });

        // Under MySQL's default isolation the lead counts would come from before the supplier locks were
        // granted, so two runs at once could pass the monthly cap. Applies to the next transaction only.
        if (DB::transactionLevel() === 0 && in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
            DB::statement('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
        }

        return DB::transaction(fn () => $this->distribute($request, $actor));
    }

    /** @return array{suppliers_per_category: int, monthly_lead_cap: int} */
    public static function limits(): array
    {
        return [
            'suppliers_per_category' => (int) PlatformSetting::valueOf(self::PER_CATEGORY_KEY, self::DEFAULTS[self::PER_CATEGORY_KEY]),
            'monthly_lead_cap' => (int) PlatformSetting::valueOf(self::MONTHLY_CAP_KEY, self::DEFAULTS[self::MONTHLY_CAP_KEY]),
        ];
    }

    private function distribute(EventRequest $request, ?User $actor): int
    {
        $locked = EventRequest::query()->whereKey($request->getKey())->lockForUpdate()
            ->with(['location', 'categories'])->first();
        // BR-159: never for a request without consent or one that is no longer live.
        if ($locked === null || ! $locked->status->isLive() || $locked->consent_given_at === null) {
            return 0;
        }

        $limits = self::limits();
        $existing = $locked->leadDistributions()->get();
        $holding = $existing->pluck('supplier_id')->flip()->all();
        $perCategory = $existing->countBy('supplier_category_id')->all();
        // Whoever declined frees the place for another supplier, and is never asked again.
        $declined = $existing->where('status', LeadDistributionStatus::Declined)->countBy('supplier_category_id')->all();

        $evaluated = $locked->categories->mapWithKeys(fn (SupplierCategory $category) => [$category->id => $this->candidates($locked, $category)]);
        $ids = $evaluated->flatMap(fn (array $pair) => $pair[0]->pluck('id'))->unique()->values();
        // Lock in id order so concurrent runs for different requests cannot exceed a supplier's monthly cap.
        Supplier::query()->whereIn('id', $ids)->orderBy('id')->lockForUpdate()->pluck('id');
        $thisMonth = $this->leadCounts($ids, LocalDate::now()->startOfMonth()->utc());
        $lastWeek = $this->leadCounts($ids, now()->subDays(7));

        // BR-160: businesses of one owner share one place. Whoever holds this request takes the place in the category
        // of its lead and in every other category it offers, so copies get what a single business would get.
        $people = $ids->merge($existing->pluck('supplier_id'))->unique();
        $owners = DB::table('supplier_users')->whereIn('supplier_id', $people)->where('role', SupplierMemberRole::Owner->value)
            ->get(['supplier_id', 'user_id'])->groupBy('supplier_id');
        $offers = DB::table('supplier_category_assignments')->whereIn('supplier_id', $people)
            ->get(['supplier_id', 'supplier_category_id'])->groupBy('supplier_id');
        $taken = [];
        $take = function (int $supplierId, int $categoryId) use (&$taken, $owners, $offers): void {
            foreach ($offers->get($supplierId, collect())->pluck('supplier_category_id')->push($categoryId) as $category) {
                foreach ($owners->get($supplierId, []) as $owner) {
                    $taken[$category][$owner->user_id] = true;
                }
            }
        };
        $existing->each(fn (LeadDistribution $lead) => $take($lead->supplier_id, $lead->supplier_category_id));

        $leadFor = $existing->keyBy(fn (LeadDistribution $lead) => $lead->supplier_category_id.':'.$lead->supplier_id);
        $new = collect();
        $matches = [];
        $row = function (int $categoryId, int $supplierId, ?LeadMatchReason $reason, ?int $rank = null, ?array $criteria = null, ?int $leadId = null) use (&$matches, $locked): void {
            $matches[] = [
                'event_request_id' => $locked->id, 'supplier_category_id' => $categoryId, 'supplier_id' => $supplierId,
                'lead_distribution_id' => $leadId, 'is_selected' => $leadId !== null, 'rank_position' => $rank,
                'exclusion_reason' => $reason?->value, 'criteria' => $criteria === null ? null : json_encode($criteria),
                'matched_at' => now(), 'created_at' => now(), 'updated_at' => now(),
            ];
        };
        foreach ($locked->categories as $category) {
            [$eligible, $excluded] = $evaluated[$category->id];
            foreach ($excluded as $supplierId => $reason) {
                // A supplier that already holds this category's lead stays recorded as selected.
                $held = $leadFor->get($category->id.':'.$supplierId);
                $row($category->id, $supplierId, $held ? null : $reason, leadId: $held?->id);
            }
            $slots = $limits['suppliers_per_category'] - ($perCategory[$category->id] ?? 0) + ($declined[$category->id] ?? 0);
            foreach ($this->rank($eligible, $lastWeek, $locked) as $position => $supplier) {
                $criteria = $this->criteria($supplier, $locked) + ['leads_last_7_days' => $lastWeek[$supplier->id] ?? 0];
                if ($held = $leadFor->get($category->id.':'.$supplier->id)) {
                    $row($category->id, $supplier->id, null, $position + 1, $criteria, $held->id);

                    continue;
                }
                // §8.3.6: not already holding this request, and within the monthly cap; then one per owner, N per category.
                $reason = match (true) {
                    isset($holding[$supplier->id]) => LeadMatchReason::AlreadyHolding,
                    ($thisMonth[$supplier->id] ?? 0) >= $limits['monthly_lead_cap'] => LeadMatchReason::LeadCap,
                    $owners->get($supplier->id, collect())->contains(fn ($owner) => isset($taken[$category->id][$owner->user_id])) => LeadMatchReason::SameOwner,
                    $slots <= 0 => LeadMatchReason::CapReached,
                    default => null,
                };
                if ($reason !== null) {
                    $row($category->id, $supplier->id, $reason, $position + 1, $criteria);

                    continue;
                }
                $lead = new LeadDistribution;
                $lead->forceFill([
                    'event_request_id' => $locked->id,
                    'supplier_id' => $supplier->id,
                    'supplier_category_id' => $category->id,
                    'status' => LeadDistributionStatus::Delivered,
                    'category_rank' => ($perCategory[$category->id] ?? 0) + 1,
                    'distributed_at' => now(),
                ])->save();
                $row($category->id, $supplier->id, null, $position + 1, $criteria, $lead->id);
                $holding[$supplier->id] = true;
                $take($supplier->id, $category->id);
                $thisMonth[$supplier->id] = ($thisMonth[$supplier->id] ?? 0) + 1;
                $perCategory[$category->id] = ($perCategory[$category->id] ?? 0) + 1;
                $slots--;
                $new->push([$supplier, $category, $lead]);
            }
        }
        foreach (array_chunk($matches, 500) as $chunk) {
            LeadMatch::query()->upsert($chunk, ['event_request_id', 'supplier_category_id', 'supplier_id'],
                ['lead_distribution_id', 'is_selected', 'rank_position', 'exclusion_reason', 'criteria', 'matched_at', 'updated_at']);
        }

        $total = $existing->count() + $new->count();
        $firstRun = $locked->matched_at === null;
        $before = $locked->status;
        $after = $total > 0 ? EventRequestStatus::Open : ($before === EventRequestStatus::Matching ? EventRequestStatus::Submitted : $before);
        $locked->forceFill(['status' => $after, 'matched_at' => now()])->save();
        $this->audit->record('event_request.matched', $actor, $locked, changes: [
            'status' => ['before' => $before->value, 'after' => $after->value],
            'leads' => ['before' => $existing->count(), 'after' => $total],
        ]);

        foreach ($new as [$supplier, $category, $lead]) {
            InAppNotice::toSupplier($supplier, 'lead.new', 'New event request lead',
                "New event request lead for {$category->name} in {$locked->location->name}.", 'leads', ['lead' => $lead->ulid]);
        }
        $this->notifyCustomer($locked, $total, $new->count(), $firstRun, $perCategory);

        return $new->count();
    }

    /**
     * §8.3 filters, in order, over every supplier offering the category: serves the location (the town, or its
     * whole province, §7.3); no availability data exists yet (`supplier_unavailable_dates` is not built), so
     * everyone is "unknown"; budget-compatible when both sides have prices; guests mirror discovery (a supplier
     * whose packages state guest numbers must fit; one without guest data stays in, ranked lower); published
     * and not suspended; verified (setting); `leads.matching` entitlement. Each excluded supplier keeps the
     * first criterion it failed (BR-156).
     *
     * @return array{0: Collection<int, Supplier>, 1: array<int, LeadMatchReason>} eligible suppliers, excluded id => reason
     */
    private function candidates(EventRequest $request, SupplierCategory $category): array
    {
        $town = $request->location;
        $areas = array_values(array_filter([$town->id, $town->parent_id ?? $town->province_id]));
        $tolerance = (float) PlatformSetting::valueOf('lead_budget_tolerance', 1.2);
        $maxPrice = $request->budget_total === null ? null : (float) $request->budget_total * $tolerance;
        $guests = (int) $request->guest_count;
        $verifiedOnly = (bool) PlatformSetting::valueOf('matching_require_verified', true);

        // A requester's own businesses never get their request (self-leads would inflate stats and use up slots).
        $offering = fn () => Supplier::query()
            ->whereHas('categories', fn (Builder $q) => $q->whereKey($category->id)->where('supplier_categories.is_active', true))
            ->when($request->customer_user_id, fn (Builder $q, $userId) => $q->whereDoesntHave('members', fn (Builder $m) => $m->whereKey($userId)));
        $steps = [
            LeadMatchReason::Location->value => fn (Builder $q) => $q->whereHas('serviceAreas', fn (Builder $a) => $a->whereIn('locations.id', $areas)->where('locations.is_active', true)),
            LeadMatchReason::Budget->value => fn (Builder $q) => $q->when($maxPrice !== null, fn (Builder $b) => $b->withinBudget($maxPrice, $guests, $category->id)),
            LeadMatchReason::Guests->value => fn (Builder $q) => $q->whereRaw('('.Supplier::guestsMatchSql($category->id).' OR NOT '.Supplier::guestsDataSql($category->id).')', [$guests, $guests]),
            LeadMatchReason::NotPublished->value => fn (Builder $q) => $q->publiclyEligible(),
            LeadMatchReason::NotVerified->value => fn (Builder $q) => $q->when($verifiedOnly, fn (Builder $v) => $v->where('verification_status', VerificationStatus::Verified)),
        ];

        $remaining = $offering()->pluck('suppliers.id');
        $excluded = [];
        foreach ($steps as $reason => $apply) {
            $passed = $remaining->isEmpty() ? collect() : $apply($offering()->whereIn('suppliers.id', $remaining))->pluck('suppliers.id');
            foreach ($remaining->diff($passed) as $id) {
                $excluded[$id] = LeadMatchReason::from($reason);
            }
            $remaining = $passed;
        }

        $eligible = $remaining->isEmpty() ? collect() : Supplier::query()->whereIn('suppliers.id', $remaining)
            ->select('suppliers.*')
            ->selectRaw('CASE WHEN '.Supplier::guestsMatchSql($category->id).' THEN 1 ELSE 0 END AS fits_guests', [$guests, $guests])
            ->withExists([
                // A price in this category; the budget step above already left out the ones that cost too much.
                'packages as priced' => fn (Builder $q) => $q->where('is_active', true)->where('price_type', '!=', 'on_request')->whereNotNull('price_from')
                    ->where(fn (Builder $c) => $c->whereNull('supplier_category_id')->orWhere('supplier_category_id', $category->id)),
            ])
            ->get();
        $this->entitlements->preload($eligible->pluck('id')->all());
        [$allowed, $blocked] = $eligible->partition(fn (Supplier $supplier) => $this->entitlements->allows($supplier, 'leads.matching'));
        foreach ($blocked as $supplier) {
            $excluded[$supplier->id] = LeadMatchReason::Entitlement;
        }

        return [$allowed->values(), $excluded];
    }

    /** §7.4 rank inputs as they were at matching time, the `lead_matches.criteria` snapshot; rank() groups them. @return array<string, int|string> */
    private function criteria(Supplier $s, EventRequest $request): array
    {
        return [
            'fits_guests' => (int) $s->fits_guests,
            'priced_within_budget' => $request->budget_total !== null && $s->priced ? 1 : 0,
            'completeness' => (int) $s->completeness_score,
            'verified' => $s->verification_status === VerificationStatus::Verified ? 1 : 0,
            'last_activity' => $s->last_activity_at?->toDateString() ?? '',
        ];
    }

    /**
     * §7.4 relevance (no keyword): guests fit, then priced within budget before unpriced (§7.3), completeness
     * (GOOD_PROFILE and up are equal), verified, active in the last 30 days (O-02: a point or a day more must not
     * send every lead to the same few). Exact town vs province-wide coverage is not ranked: listing towns
     * one by one needs a paid service-area limit, and paid plans never change order (blueprint §7.4 [R]). Ties: fewest
     * leads in the last 7 days (§8.4), then a stable per-request hash so the same input gives the same order.
     *
     * @param  Collection<int, Supplier>  $candidates
     * @param  array<int, int>  $lastWeek
     * @return list<Supplier>
     */
    private function rank(Collection $candidates, array $lastWeek, EventRequest $request): array
    {
        // Ascending, so what should come first is negated.
        return $candidates->sortBy(function (Supplier $s) use ($request, $lastWeek): array {
            $criteria = $this->criteria($s, $request);

            return [
                -$criteria['fits_guests'],
                -$criteria['priced_within_budget'],
                -min($criteria['completeness'], self::GOOD_PROFILE),
                -$criteria['verified'],
                $this->recognition->isActive($s) ? 0 : 1,
                $lastWeek[$s->id] ?? 0,
                crc32($request->ulid.$s->ulid),
            ];
        })->values()->all();
    }

    /** @return array<int, int> leads per supplier id since the given time */
    private function leadCounts(Collection $ids, \DateTimeInterface $since): array
    {
        // Leads from requests an admin marked spam, or that the customer cancelled before this supplier answered, do not
        // use up the cap: sending and cancelling requests must not shut a rival out.
        return LeadDistribution::query()->whereIn('supplier_id', $ids)->where('distributed_at', '>=', $since)
            ->whereNotIn('event_request_id', EventRequest::query()->select('id')->where('status', EventRequestStatus::RejectedSpam))
            ->where(fn ($lead) => $lead->whereNotNull('declined_at')
                ->orWhereExists(fn ($proposal) => $proposal->selectRaw('1')->from('supplier_proposals')
                    ->whereColumn('supplier_proposals.lead_distribution_id', 'lead_distributions.id')->whereNotNull('sent_at'))
                ->orWhereNotIn('event_request_id', EventRequest::query()->select('id')->where('status', EventRequestStatus::Cancelled)))
            ->groupBy('supplier_id')->selectRaw('supplier_id, COUNT(*) AS leads')->pluck('leads', 'supplier_id')
            ->map(fn ($count) => (int) $count)->all();
    }

    /** BR-158 / FUNCTIONAL_REQUIREMENTS §5.2: real counts only, honest wording for categories without a match. */
    private function notifyCustomer(EventRequest $request, int $total, int $new, bool $firstRun, array $perCategory): void
    {
        $unmatched = $request->categories->filter(fn (SupplierCategory $c) => ($perCategory[$c->id] ?? 0) === 0)->pluck('name')->join(', ', ' and ');
        $noMatch = $unmatched === '' ? '' : "We couldn't find a matching supplier for {$unmatched} yet. Our team can see your request and may follow up.";
        $customer = User::find($request->customer_user_id);

        if ($new > 0) {
            $suppliers = $total === 1 ? '1 matching supplier' : "{$total} matching suppliers";
            InAppNotice::toUser($customer, 'event_request.matched', 'Suppliers found for your event request',
                trim("We shared your event details with {$suppliers}. They see your event details, not your name, phone or email. {$noMatch}"), '/account/event-requests');
        } elseif ($total === 0 && $firstRun) {
            InAppNotice::toUser($customer, 'event_request.no_match', 'No matching suppliers yet', $noMatch, '/account/event-requests');
        }
    }
}
