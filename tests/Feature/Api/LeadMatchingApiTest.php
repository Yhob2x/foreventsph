<?php

namespace Tests\Feature\Api;

use App\Enums\EventRequestStatus;
use App\Enums\LeadDistributionStatus;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\LeadMatch;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionLimit;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Services\Entitlements\EntitlementService;
use App\Services\EventRequests\LeadMatchingService;
use App\Support\LocalDate;
use Database\Seeders\PlatformSettingSeeder;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\Concerns\MatchingFixtures;
use Tests\TestCase;

/** WP-3.1: matching correctness, caps, fairness, idempotency, notifications and privacy (§8.3–§8.5, BR-150..BR-159). */
class LeadMatchingApiTest extends TestCase
{
    use MatchingFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
    }

    public function test_submit_matches_each_requested_category_and_opens_the_request(): void
    {
        $this->supplier('Photo One');
        $this->supplier('Photo Two');
        $this->supplier('Cater One', categories: ['catering']);

        $request = $this->submit(['categories' => ['catering', 'photography']]);

        $this->assertEqualsCanonicalizing(['Cater One', 'Photo One', 'Photo Two'], $this->recipients($request));
        $request->refresh();
        $this->assertSame(EventRequestStatus::Open, $request->status);
        $this->assertNotNull($request->matched_at);
        $this->actingAs($this->customer)->getJson("/api/v1/me/event-requests/{$request->ulid}")->assertOk()
            ->assertJsonPath('data.status', 'open')->assertJsonPath('data.suppliers_found', 3)->assertJsonPath('data.unmatched_categories', []);
        $this->assertSame(['event_request.submitted', 'event_request.matched'], AuditLog::orderBy('id')->pluck('action')->all());
    }

    public function test_every_eligibility_criterion_excludes_on_its_own(): void
    {
        $this->supplier('Eligible');
        $this->supplier('Wrong Category', categories: ['catering']);
        $this->supplier('Other Town', areas: [$this->otherTown->id]);
        $this->supplier('Draft', ['status' => SupplierStatus::Draft]);
        $this->supplier('Suspended', ['status' => SupplierStatus::Suspended, 'suspended_at' => now()]);
        $this->supplier('No Facebook link', ['facebook_url' => null]);
        $this->supplier('Unverified', ['verification_status' => 'not_submitted']);
        $this->supplier('Too Expensive', ['min_package_price' => 36001]); // budget 30000 × 1.2 = 36000
        $this->package($this->supplier('Too Small'), ['max_guests' => 50]);
        $this->supplier('Soft Deleted')->delete();
        $inactive = $this->supplier('Inactive Category');
        SupplierCategory::where('slug', 'photography')->first()->replicate(['slug'])->forceFill(['slug' => 'photo-old', 'name' => 'Old', 'is_active' => false])->save();
        $inactive->categories()->sync([SupplierCategory::where('slug', 'photo-old')->value('id') => ['is_primary' => true, 'sort_order' => 0]]);

        $this->assertSame(['Eligible'], $this->recipients($this->submit()));

        // Unverified suppliers match only when the admin turns the verified rule off (§8.3.5, configurable).
        $this->setting('matching_require_verified', false);
        $this->assertEqualsCanonicalizing(['Eligible', 'Unverified'], $this->recipients($this->submit()));
    }

    public function test_a_business_whose_members_are_all_suspended_gets_no_leads_until_one_can_answer(): void
    {
        $business = $this->supplier('Nobody Home');
        $owner = $this->member($business, 'nobody@example.test');
        $owner->forceFill(['status' => UserStatus::Suspended])->save();
        $request = $this->submit();
        $this->assertSame([], $this->recipients($request));
        $this->assertSame('nobody_to_answer', DB::table('lead_matches')->where('event_request_id', $request->id)->value('exclusion_reason'));

        $editor = User::factory()->create();
        $business->members()->attach($editor->id, ['role' => SupplierMemberRole::Editor->value, 'accepted_at' => now()]);
        $this->assertSame(['Nobody Home'], $this->recipients($this->submit()));
    }

    public function test_budget_and_guest_data_are_kept_when_missing_but_ranked_after_matches(): void
    {
        $this->setting(LeadMatchingService::PER_CATEGORY_KEY, 3);
        $this->supplier('No Price', ['completeness_score' => 90]);
        $this->supplier('Priced', ['min_package_price' => 36000, 'completeness_score' => 10]);
        $this->package($this->supplier('Fits Guests', ['completeness_score' => 5]), ['max_guests' => 150]);

        $this->assertSame(['Fits Guests', 'Priced', 'No Price'], $this->recipients($this->submit()));
        // Without a budget, price data no longer ranks anyone ahead.
        $this->assertSame(['Fits Guests', 'No Price', 'Priced'], $this->recipients($this->submit(['budget_total' => null])));
    }

    public function test_province_wide_coverage_matches_and_ranks_level_with_exact_town_coverage(): void
    {
        // Listing towns one by one needs a paid service-area limit, so it must not rank ahead (paid plans never change order).
        $this->setting(LeadMatchingService::PER_CATEGORY_KEY, 3);
        $this->supplier('Whole Province', ['completeness_score' => 90], areas: [$this->province->id]);
        $this->supplier('Exact Town', ['completeness_score' => 10]);
        $this->supplier('Neighbour Only', areas: [$this->otherTown->id]);

        $this->assertSame(['Whole Province', 'Exact Town'], $this->recipients($this->submit()));
    }

    public function test_relevance_order_follows_completeness_then_recent_activity(): void
    {
        $this->setting(LeadMatchingService::PER_CATEGORY_KEY, 3);
        $this->supplier('Low', ['completeness_score' => 10, 'last_activity_at' => now()]);
        $this->supplier('High Old', ['completeness_score' => 100, 'last_activity_at' => now()->subDays(31)]);
        $this->supplier('High Recent', ['completeness_score' => 80, 'last_activity_at' => now()->subDays(29)]);
        $this->supplier('Almost', ['completeness_score' => 79, 'last_activity_at' => now()]);

        $this->assertSame(['High Recent', 'High Old', 'Almost'], $this->recipients($this->submit()));
    }

    public function test_a_better_profile_or_a_later_update_does_not_beat_fewer_recent_leads(): void
    {
        $this->setting(LeadMatchingService::PER_CATEGORY_KEY, 1);
        $this->supplier('Perfect Today', ['completeness_score' => 100, 'last_activity_at' => now()]);
        $this->supplier('Good Last Week', ['completeness_score' => 82, 'last_activity_at' => now()->subWeek()]);

        $winners = [...$this->recipients($this->submit()), ...$this->recipients($this->submit())];
        $this->assertEqualsCanonicalizing(['Perfect Today', 'Good Last Week'], $winners);
    }

    public function test_entitlement_off_excludes_and_the_customer_is_told_honestly(): void
    {
        $this->supplier('Photo One');
        SubscriptionLimit::whereRelation('feature', 'feature_key', 'leads.matching')->update(['value' => 'false']);

        $request = $this->submit(['categories' => ['photography', 'catering']]);

        $this->assertSame([], $this->recipients($request));
        $request->refresh();
        $this->assertSame(EventRequestStatus::Submitted, $request->status); // stays in the admins' Submitted list (BR-158)
        $this->assertNotNull($request->matched_at);
        $notice = $this->customer->notifications()->sole()->data;
        $this->assertSame('event_request.no_match', $notice['type']);
        $this->assertSame("We couldn't find a matching supplier for Catering and Photography yet. Our team can see your request and may follow up.", $notice['body']);
        $this->actingAs($this->customer)->getJson("/api/v1/me/event-requests/{$request->ulid}")
            ->assertJsonPath('data.suppliers_found', 0)->assertJsonPath('data.unmatched_categories', ['Catering', 'Photography']);

        // Re-running a no-match request does not repeat the notice.
        app(LeadMatchingService::class)->match($request);
        $this->assertSame(1, $this->customer->notifications()->count());
    }

    public function test_paid_plans_never_change_the_order_only_the_leads_matching_gate(): void
    {
        $this->setting(LeadMatchingService::PER_CATEGORY_KEY, 1);
        $this->supplier('Better Profile', ['completeness_score' => 90]);
        $paying = $this->supplier('Paying Supplier', ['completeness_score' => 10]);
        $pro = SubscriptionPlan::firstOrCreate(['code' => 'pro'], ['name' => 'Pro', 'price_monthly' => 399, 'is_default' => false, 'is_active' => true, 'is_public' => true, 'sort_order' => 30]);
        $limit = SubscriptionLimit::updateOrCreate(['subscription_plan_id' => $pro->id, 'subscription_feature_id' => SubscriptionFeature::where('feature_key', 'leads.matching')->value('id')], ['value' => 'true']);
        $this->app->scoped(EntitlementService::class, fn () => new class($paying->id, $pro) extends EntitlementService
        {
            public function __construct(private int $payingId, private SubscriptionPlan $pro) {}

            public function planFor(Supplier $supplier): SubscriptionPlan
            {
                return $supplier->id === $this->payingId ? $this->pro : parent::planFor($supplier);
            }
        });

        $this->assertSame(['Better Profile'], $this->recipients($this->submit()));

        $limit->update(['value' => 'false']);
        app(EntitlementService::class)->flush();
        $this->setting(LeadMatchingService::PER_CATEGORY_KEY, 5);
        $this->assertSame(['Better Profile'], $this->recipients($this->submit()));
    }

    public function test_at_most_n_suppliers_per_category_and_setting_changes_take_effect(): void
    {
        foreach (range(1, 7) as $n) {
            $this->supplier("Photo {$n}", ['completeness_score' => 10 * $n]);
        }
        $request = $this->submit();
        $this->assertSame(['Photo 7', 'Photo 6', 'Photo 5', 'Photo 4', 'Photo 3'], $this->recipients($request));

        $admin = $this->user('super_admin', 'root@example.test');
        $this->actingAs($admin)->putJson('/api/v1/admin/matching-settings', ['suppliers_per_category' => 6, 'monthly_lead_cap' => 20])->assertOk()
            ->assertJsonPath('data.suppliers_per_category', 6);
        $this->postJson("/api/v1/admin/event-requests/{$request->ulid}/match")->assertOk()->assertJsonPath('meta.new_leads', 1)->assertJsonCount(6, 'data.leads');
        $this->assertSame(['Photo 7', 'Photo 6', 'Photo 5', 'Photo 4', 'Photo 3', 'Photo 2'], $this->recipients($request));
    }

    /** O-08, BR-160: several businesses of one owner do not fill several of the N places for the same service. */
    public function test_businesses_of_one_owner_share_one_place_per_request_and_service(): void
    {
        $this->setting(LeadMatchingService::PER_CATEGORY_KEY, 3);
        $first = $this->supplier('Brand A', ['completeness_score' => 80]);
        $owner = $this->member($first, 'owner@example.test');
        foreach (['Brand B' => 70, 'Brand C' => 60] as $name => $score) {
            $this->ownedBy($owner, $this->supplier($name, ['completeness_score' => $score]));
        }
        $this->supplier('Rival', ['completeness_score' => 50]);

        $request = $this->submit();
        $this->assertSame(['Brand A', 'Rival'], $this->recipients($request));
        $this->assertSame(2, LeadMatch::where('event_request_id', $request->id)->where('exclusion_reason', 'same_owner')->count());

        // A free place on a later run does not go to the owner's next business, even when the first one is gone.
        $this->assertSame(0, app(LeadMatchingService::class)->match($request));
        $first->categories()->detach();
        $first->delete();
        $this->assertSame(0, app(LeadMatchingService::class)->match($request->fresh()));
        // The next request goes to another business of the same owner.
        $this->assertSame(['Brand B', 'Rival'], $this->recipients($this->submit()));
    }

    public function test_one_owner_with_different_services_gets_a_lead_for_each_but_copies_do_not(): void
    {
        $studio = $this->supplier('Studio');
        $owner = $this->member($studio, 'owner@example.test');
        $this->ownedBy($owner, $this->supplier('Kitchen', categories: ['catering']));
        $this->assertEqualsCanonicalizing(['Studio', 'Kitchen'], $this->recipients($this->submit(['categories' => ['photography', 'catering']])));

        // Two businesses that both offer both services get what one business would get: one lead (§8.3.6).
        Supplier::query()->each(fn (Supplier $s) => $s->categories()->syncWithoutDetaching(
            SupplierCategory::whereIn('slug', ['photography', 'catering'])->pluck('id')->mapWithKeys(fn ($id) => [$id => ['is_primary' => false, 'sort_order' => 1]])->all()));
        $this->assertCount(1, $this->recipients($this->submit(['categories' => ['photography', 'catering']])));
    }

    /** One person may help several businesses; only ownership makes them the same supplier. */
    public function test_a_shared_editor_does_not_cost_a_business_its_lead(): void
    {
        $helper = $this->member($this->supplier('Own Studio'), 'helper@example.test');
        $this->ownedBy($helper, $this->supplier('Other Studio'), SupplierMemberRole::Editor);

        $this->assertEqualsCanonicalizing(['Own Studio', 'Other Studio'], $this->recipients($this->submit()));
    }

    /** At its monthly cap a business does not take the place, so the owner's next one can. */
    public function test_a_capped_business_leaves_the_place_to_the_owners_next_one(): void
    {
        $this->setting(LeadMatchingService::MONTHLY_CAP_KEY, 1);
        $owner = $this->member($this->supplier('Brand A', ['completeness_score' => 80]), 'owner@example.test');
        $this->ownedBy($owner, $this->supplier('Brand B', ['completeness_score' => 70]));

        $this->assertSame(['Brand A'], $this->recipients($this->submit()));
        $this->assertSame(['Brand B'], $this->recipients($this->submit()));
        $this->assertSame([], $this->recipients($this->submit()));
    }

    private function ownedBy(User $user, Supplier $supplier, SupplierMemberRole $role = SupplierMemberRole::Owner): void
    {
        $supplier->members()->attach($user->id, ['role' => $role->value, 'accepted_at' => now()]);
    }

    public function test_monthly_cap_holds_across_categories_and_requests_and_resets_next_month(): void
    {
        $this->travelTo(now()->addMonth()->startOfMonth()->addDays(9)); // forward only: the consent text starts today
        $this->setting(LeadMatchingService::MONTHLY_CAP_KEY, 2);
        $this->supplier('Both', categories: ['photography', 'catering']);

        // One request = one lead, even when the supplier offers two of the requested services (§8.3.6).
        $first = $this->submit(['categories' => ['photography', 'catering']]);
        $this->assertSame(1, LeadDistribution::where('event_request_id', $first->id)->count());
        $this->assertSame(['Both'], $this->recipients($this->submit()));
        $third = $this->submit(['categories' => ['catering']]);
        $this->assertSame([], $this->recipients($third));

        $this->travelTo(now()->addMonth()->startOfMonth()->addDay());
        $this->artisan('event-requests:match', ['ulid' => $third->ulid])->assertSuccessful();
        $this->assertSame(['Both'], $this->recipients($third));
        $this->assertSame(EventRequestStatus::Open, $third->fresh()->status);
    }

    public function test_leads_from_requests_marked_spam_do_not_use_up_the_monthly_cap(): void
    {
        $this->setting(LeadMatchingService::MONTHLY_CAP_KEY, 1);
        $this->supplier('Capped');
        $spam = $this->submit();
        $this->assertSame(['Capped'], $this->recipients($spam));
        $spam->forceFill(['status' => EventRequestStatus::RejectedSpam])->save();

        $this->assertSame(['Capped'], $this->recipients($this->submit()));
    }

    public function test_leads_of_cancelled_requests_free_the_monthly_cap_unless_a_proposal_was_sent(): void
    {
        $this->setting(LeadMatchingService::MONTHLY_CAP_KEY, 1);
        $owner = $this->member($this->supplier('Capped'), 'capped@example.test');
        $cancel = fn (EventRequest $request) => $this->actingAs($this->customer)->postJson("/api/v1/me/event-requests/{$request->ulid}/cancel")->assertOk();

        $cancel($this->submit());
        $answered = $this->submit();
        $this->assertSame(['Capped'], $this->recipients($answered), 'a cancelled request uses up nothing');

        $lead = LeadDistribution::where('event_request_id', $answered->id)->sole();
        $url = "/api/v1/supplier/businesses/{$lead->supplier->ulid}/leads/{$lead->ulid}/proposal";
        $this->actingAs($owner)->putJson($url, ['title' => 'Coverage', 'valid_until' => now()->addWeek()->toDateString(), 'items' => [['description' => 'Photos', 'quantity' => 1, 'unit_price' => 1000]]])->assertOk();
        $this->postJson("{$url}/send")->assertOk();
        $cancel($answered);
        $this->assertSame([], $this->recipients($this->submit()), 'a request the supplier answered was a real lead');
    }

    public function test_a_customer_never_gets_their_own_request_as_a_lead(): void
    {
        $this->setting(LeadMatchingService::PER_CATEGORY_KEY, 3);
        $own = $this->supplier('Own Studio');
        $own->members()->attach($this->customer->id, ['role' => 'owner', 'accepted_at' => now()]);
        $this->supplier('Other Studio');

        $this->assertSame(['Other Studio'], $this->recipients($this->submit()));
    }

    public function test_ties_go_to_the_fewest_leads_in_the_last_7_days_then_a_stable_hash(): void
    {
        $this->setting(LeadMatchingService::PER_CATEGORY_KEY, 1);
        $a = $this->supplier('Twin A');
        $b = $this->supplier('Twin B');

        $first = $this->submit();
        $expected = crc32($first->ulid.$a->ulid) <= crc32($first->ulid.$b->ulid) ? 'Twin A' : 'Twin B';
        $this->assertSame([$expected], $this->recipients($first));

        // The twin that just got a lead has more in the last 7 days, so the next tie goes to the other one.
        $other = $expected === 'Twin A' ? 'Twin B' : 'Twin A';
        $this->assertSame([$other], $this->recipients($this->submit()));

        // Leads older than 7 days no longer count.
        $this->travel(8)->days();
        $third = $this->submit();
        $winner = crc32($third->ulid.$a->ulid) <= crc32($third->ulid.$b->ulid) ? 'Twin A' : 'Twin B';
        $this->assertSame([$winner], $this->recipients($third));
    }

    /** WP-3.6 and O-02 fairness: 20 requests, 8 suppliers with good but different profiles, 5 per category → 100 leads spread within ±1 (12 or 13 each). */
    public function test_ties_spread_leads_evenly_over_many_requests(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class); // 20 submissions in one test
        $suppliers = collect(range(1, 8))->map(fn (int $n) => $this->supplier("Good {$n}", ['completeness_score' => 80 + 2 * $n, 'last_activity_at' => now()->subDays($n)]));

        foreach (range(1, 20) as $i) {
            if ($i % 5 === 1) { // a customer can send 5 a day
                $this->customer = $this->user('customer', "customer{$i}@example.test");
            }
            $this->assertCount(5, $this->recipients($this->submit()));
        }

        $counts = $suppliers->map(fn (Supplier $s) => LeadDistribution::where('supplier_id', $s->id)->count());
        $this->assertSame(100, $counts->sum());
        $this->assertLessThanOrEqual(1, $counts->max() - $counts->min(), 'leads per supplier: '.$counts->join(', '));
    }

    /** WP-3.6: the monthly cap counts Philippine calendar months (16:00 UTC on 31 December is midnight in Manila). */
    public function test_monthly_cap_resets_at_the_manila_month_change_not_utc(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->setting(LeadMatchingService::MONTHLY_CAP_KEY, 1);
        $this->supplier('Capped');
        $newYear = Carbon::create(now()->addDay()->year + 1, 1, 1, 0, 0, 0, LocalDate::TIMEZONE)->utc(); // forward only: consent text; addDay: also when run on 31 December

        $this->travelTo($newYear->copy()->subHours(8)); // 16:00 on 31 December in Manila
        $this->assertSame(['Capped'], $this->recipients($this->submit()));
        $this->travelTo($newYear->copy()->subMinute()); // 23:59 on 31 December in Manila: same month, capped
        $this->assertSame([], $this->recipients($this->submit()));
        $this->travelTo($newYear->copy()->addMinute()); // 00:01 on 1 January in Manila, still 31 December in UTC
        $this->assertSame(['Capped'], $this->recipients($this->submit()));
    }

    public function test_rerunning_never_duplicates_or_exceeds_and_the_unique_key_backs_it(): void
    {
        foreach (range(1, 6) as $n) {
            $this->supplier("Photo {$n}");
        }
        $request = $this->submit();
        $leads = LeadDistribution::where('event_request_id', $request->id)->pluck('supplier_id')->all();

        $this->assertSame(0, app(LeadMatchingService::class)->match($request));
        $this->artisan('event-requests:match')->expectsOutputToContain('0 new lead(s)')->assertSuccessful();
        $this->artisan('event-requests:match', ['ulid' => $request->ulid])->assertSuccessful();
        $this->assertSame($leads, LeadDistribution::where('event_request_id', $request->id)->pluck('supplier_id')->all());
        $this->assertCount(5, $leads);

        $this->expectException(UniqueConstraintViolationException::class);
        $duplicate = LeadDistribution::where('event_request_id', $request->id)->first()->replicate(['ulid']);
        $duplicate->save();
    }

    public function test_running_again_replaces_suppliers_that_declined_and_never_asks_them_again(): void
    {
        foreach (range(1, 7) as $n) {
            $this->supplier("Photo {$n}");
        }
        $request = $this->submit();
        $first = LeadDistribution::where('event_request_id', $request->id)->get();
        $this->assertCount(5, $first);
        $first->take(3)->each(fn (LeadDistribution $lead) => $lead->forceFill(['status' => LeadDistributionStatus::Declined, 'declined_at' => now()])->save());

        $this->assertSame(2, app(LeadMatchingService::class)->match($request)); // only two others exist
        $this->assertSame(0, app(LeadMatchingService::class)->match($request));
        $leads = LeadDistribution::where('event_request_id', $request->id)->pluck('supplier_id');
        $this->assertCount(7, $leads->unique());
        $this->assertCount(7, $leads);
    }

    /** O-12: only requests whose matching did not finish; one that ran and found nobody gets no late leads. */
    public function test_the_hourly_run_finishes_stuck_requests_only(): void
    {
        $first = $this->submit();
        $request = function (EventRequestStatus $status, bool $ran = false, array $more = []) use ($first): EventRequest {
            $request = $first->fresh()->replicate(['ulid']); // copies: one customer may have only a few open requests
            $request->save();
            $request->categories()->attach($first->categories()->pluck('supplier_categories.id'));
            $request->forceFill(['status' => $status, 'matched_at' => $ran ? now() : null] + $more)->save();

            return $request;
        };
        $stuck = $request(EventRequestStatus::Matching);
        $stuckAgain = $request(EventRequestStatus::Matching, ran: true); // an admin's second run failed
        $neverRan = $request(EventRequestStatus::Submitted);
        $noMatch = $request(EventRequestStatus::Submitted, ran: true);
        $past = $request(EventRequestStatus::Matching, more: ['event_date' => LocalDate::now()->subDay()->toDateString()]);
        $cancelled = $request(EventRequestStatus::Cancelled);
        $this->supplier('Photo One');

        // Still inside the time the queued job needs.
        $this->artisan('event-requests:match', ['--stuck' => true])->expectsOutputToContain('Matched 0 event request(s)')->assertSuccessful();

        $this->travel(16)->minutes();
        $fresh = $request(EventRequestStatus::Matching); // its job may still be running
        $this->artisan('event-requests:match', ['--stuck' => true])->expectsOutputToContain('Matched 3 event request(s); 3 new lead(s)')->assertSuccessful();
        foreach ([$stuck, $stuckAgain, $neverRan] as $done) {
            $this->assertSame(['Photo One'], $this->recipients($done));
            $this->assertSame(EventRequestStatus::Open, $done->fresh()->status);
        }
        foreach ([$noMatch, $past, $cancelled, $fresh] as $untouched) {
            $this->assertSame([], $this->recipients($untouched));
            $this->assertSame($untouched->status, $untouched->fresh()->status);
        }
        $this->artisan('event-requests:match', ['--stuck' => true])->expectsOutputToContain('Matched 0 event request(s)')->assertSuccessful();

        $event = collect(app(Schedule::class)->events())->sole(fn ($event) => str_contains($event->command ?? '', 'event-requests:match'));
        $this->assertStringContainsString('--stuck', $event->command);
        $this->assertSame('0 * * * *', $event->expression);
    }

    public function test_one_failing_request_does_not_keep_the_others_stuck(): void
    {
        [$bad, $good] = [$this->submit(), $this->submit()];
        EventRequest::query()->update(['status' => EventRequestStatus::Matching, 'matched_at' => null, 'updated_at' => now()->subHour()]);
        $this->supplier('Photo One');
        LeadDistribution::creating(function (LeadDistribution $lead) use ($bad): void {
            if ($lead->event_request_id === $bad->id) {
                throw new RuntimeException('Broken on purpose');
            }
        });

        $this->artisan('event-requests:match', ['--stuck' => true])
            ->expectsOutputToContain("Event request {$bad->ulid} could not be matched")
            ->expectsOutputToContain('Matched 1 event request(s); 1 new lead(s)')->assertFailed();
        $this->assertSame(EventRequestStatus::Matching, $bad->fresh()->status); // tried again next hour
        $this->assertSame(['Photo One'], $this->recipients($good));
    }

    /** Consent is a NOT NULL column (WP-2.5), so a request without consent cannot exist; the service checks it anyway. */
    public function test_matching_skips_requests_that_are_no_longer_live(): void
    {
        $this->supplier('Photo One');
        SubscriptionLimit::whereRelation('feature', 'feature_key', 'leads.matching')->update(['value' => 'false']);
        $cancelled = $this->submit();
        $this->actingAs($this->customer)->postJson("/api/v1/me/event-requests/{$cancelled->ulid}/cancel")->assertOk();
        SubscriptionLimit::whereRelation('feature', 'feature_key', 'leads.matching')->update(['value' => 'true']);
        app(EntitlementService::class)->flush();

        $this->artisan('event-requests:match', ['ulid' => $cancelled->ulid])->assertFailed();
        $this->assertSame(0, app(LeadMatchingService::class)->match($cancelled->fresh()));
        $this->assertSame(0, LeadDistribution::count());
        $this->assertSame(EventRequestStatus::Cancelled, $cancelled->fresh()->status);

        $admin = $this->user('admin', 'admin@example.test');
        $this->actingAs($admin)->postJson("/api/v1/admin/event-requests/{$cancelled->ulid}/match")->assertStatus(409);
    }

    public function test_notifications_reach_matched_members_and_the_customer_without_contact_data(): void
    {
        $matched = $this->supplier('Matched Studio');
        $owner = $this->member($matched, 'owner@example.test');
        $outsider = $this->member($this->supplier('Wrong Category', categories: ['catering']), 'outsider@example.test');

        $request = $this->submit(['categories' => ['photography', 'venues']]);

        $notice = $owner->notifications()->sole()->data;
        $lead = LeadDistribution::query()->where('supplier_id', $matched->id)->sole();
        $this->assertSame([
            'type' => 'lead.new', 'title' => 'New event request lead',
            'body' => 'New event request lead for Photography in City of Kabankalan.',
            'link' => "/supplier/leads?business={$matched->ulid}&lead={$lead->ulid}",
        ], $notice);
        $this->assertSame(0, $outsider->notifications()->count());

        $customerNotice = $this->customer->notifications()->sole()->data;
        $this->assertSame('event_request.matched', $customerNotice['type']);
        $this->assertSame("We shared your event details with 1 matching supplier. They see your event details, not your name, phone or email. We couldn't find a matching supplier for Venues yet. Our team can see your request and may follow up.", $customerNotice['body']);

        $all = DB::table('notifications')->pluck('data')->join(' ');
        foreach (['bea-secret@example.test', 'Bea Secret', 'SECRET-REQUEST-NOTES', '30000', $request->ulid] as $secret) {
            $this->assertStringNotContainsString($secret, $all);
        }
        $this->assertStringNotContainsString('Matched Studio', $customerNotice['body']);

        // The notice link opens that lead in the inbox tab (WP-3.2).
        $this->actingAs($owner)->get($notice['link'])->assertRedirect("/supplier/{$matched->slug}/leads?business={$matched->ulid}&lead={$lead->ulid}");
    }

    public function test_admin_detail_lists_leads_and_run_again_is_audited_and_admin_only(): void
    {
        $this->supplier('Photo One');
        $request = $this->submit();
        $admin = $this->user('admin', 'admin@example.test');

        $this->actingAs($admin)->getJson("/api/v1/admin/event-requests/{$request->ulid}")->assertOk()
            ->assertJsonPath('data.leads.0.supplier.name', 'Photo One')->assertJsonPath('data.leads.0.category', 'Photography')
            ->assertJsonPath('data.leads.0.status', 'delivered');
        $this->postJson("/api/v1/admin/event-requests/{$request->ulid}/match")->assertOk()->assertJsonPath('meta.new_leads', 0);
        $audit = AuditLog::where('action', 'event_request.match_requested')->sole();
        $this->assertSame($admin->id, $audit->actor_user_id);
        $this->assertEquals(['status' => ['before' => 'open', 'after' => 'open'], 'leads' => ['before' => 1, 'after' => 1]], AuditLog::where('action', 'event_request.matched')->latest('id')->first()->changes);

        foreach ([$this->customer, $this->user('supplier', 'sup@example.test')] as $user) {
            $this->actingAs($user)->postJson("/api/v1/admin/event-requests/{$request->ulid}/match")->assertForbidden();
        }
    }

    public function test_admin_sees_which_requested_services_have_no_supplier_yet(): void
    {
        $this->supplier('Photo One');
        $request = $this->submit(['categories' => ['catering', 'photography']]);
        $this->assertSame(EventRequestStatus::Open, $request->fresh()->status);

        $this->actingAs($this->user('admin', 'admin@example.test'))->getJson('/api/v1/admin/event-requests?status=open')->assertOk()
            ->assertJsonPath('data.0.unmatched_categories', ['Catering']);
        $this->getJson("/api/v1/admin/event-requests/{$request->ulid}")->assertOk()->assertJsonPath('data.unmatched_categories', ['Catering']);

        $this->supplier('Cater One', categories: ['catering']);
        $this->postJson("/api/v1/admin/event-requests/{$request->ulid}/match")->assertOk()->assertJsonPath('data.unmatched_categories', []);
    }

    public function test_matching_settings_need_settings_manage_validate_and_audit(): void
    {
        $url = '/api/v1/admin/matching-settings';
        $this->actingAs($this->user('admin', 'admin@example.test'))->getJson($url)->assertForbidden();
        $this->actingAs($this->customer)->getJson($url)->assertForbidden();

        $root = $this->user('super_admin', 'root@example.test');
        $this->actingAs($root)->getJson($url)->assertOk()->assertJsonPath('data', ['suppliers_per_category' => 5, 'monthly_lead_cap' => 20]);
        foreach ([['suppliers_per_category' => 0, 'monthly_lead_cap' => 20], ['suppliers_per_category' => 51, 'monthly_lead_cap' => 20], ['suppliers_per_category' => 5, 'monthly_lead_cap' => 501], ['suppliers_per_category' => 5.5, 'monthly_lead_cap' => 20], ['suppliers_per_category' => 5]] as $bad) {
            $this->putJson($url, $bad)->assertUnprocessable();
        }
        $this->putJson($url, ['suppliers_per_category' => 3, 'monthly_lead_cap' => 40])->assertOk()->assertJsonPath('data', ['suppliers_per_category' => 3, 'monthly_lead_cap' => 40]);
        $this->assertSame(['suppliers_per_category' => 3, 'monthly_lead_cap' => 40], LeadMatchingService::limits());
        $audit = AuditLog::where('action', 'platform_setting.matching_updated')->sole();
        $this->assertEquals(['suppliers_per_category' => ['before' => 5, 'after' => 3], 'monthly_lead_cap' => ['before' => 20, 'after' => 40]], $audit->changes);

        // Reseeding never overwrites the admin's values.
        $this->seed(PlatformSettingSeeder::class);
        $this->assertSame(['suppliers_per_category' => 3, 'monthly_lead_cap' => 40], LeadMatchingService::limits());
    }

    public function test_customer_endpoints_never_reveal_which_suppliers_got_the_lead(): void
    {
        $matched = $this->supplier('Hidden Recipient Studio');
        $request = $this->submit();
        $lead = LeadDistribution::sole();

        $this->actingAs($this->customer);
        foreach (['/api/v1/me/event-requests', "/api/v1/me/event-requests/{$request->ulid}", '/api/v1/me/export', '/api/v1/me/notifications'] as $url) {
            $json = $this->getJson($url)->assertOk()->getContent();
            foreach (['Hidden Recipient Studio', $matched->slug, $matched->ulid, $lead->ulid, 'lead_distributions', '"supplier_id"'] as $secret) {
                $this->assertStringNotContainsString($secret, $json, "{$url} leaks {$secret}");
            }
        }
    }
}
