<?php

namespace Tests\Feature\Api;

use App\Enums\EventRequestStatus;
use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Models\AuditLog;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\Location;
use App\Models\PlatformSetting;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionLimit;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Services\Entitlements\EntitlementService;
use App\Services\EventRequests\LeadMatchingService;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\EventTypeSeeder;
use Database\Seeders\PlatformSettingSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** WP-3.1: matching correctness, caps, fairness, idempotency, notifications and privacy (§8.3–§8.5, BR-150..BR-159). */
class LeadMatchingApiTest extends TestCase
{
    use RefreshDatabase;

    private User $customer;

    private Location $town;

    private Location $province;

    private Location $otherTown;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class, SupplierCategorySeeder::class, ConsentTextSeeder::class, EventTypeSeeder::class, PlatformSettingSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $this->province = Location::create(['name' => 'Negros Occidental', 'slug' => 'negros-occidental', 'type' => LocationType::Province, 'is_active' => true, 'psgc_code' => '9910000001']);
        $this->town = Location::create(['name' => 'City of Kabankalan', 'slug' => 'kabankalan-city', 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '9910000002', 'parent_id' => $this->province->id, 'province_id' => $this->province->id]);
        $this->otherTown = Location::create(['name' => 'Himamaylan', 'slug' => 'himamaylan', 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '9910000003', 'parent_id' => $this->province->id, 'province_id' => $this->province->id]);
        $this->customer = $this->user('customer', 'bea-secret@example.test', 'Bea Secret');
    }

    private function user(string $role, string $email, string $name = 'Test User'): User
    {
        $user = User::factory()->create(['email' => $email, 'name' => $name]);
        $user->assignRole($role);

        return $user->fresh();
    }

    /** A matchable supplier by default: published, verified, Facebook Page, photography, serves Kabankalan. */
    private function supplier(string $name, array $attributes = [], array $categories = ['photography'], ?array $areas = null): Supplier
    {
        $supplier = Supplier::factory()->published()->create($attributes + ['name' => $name, 'verification_status' => 'verified', 'completeness_score' => 50]);
        foreach ($categories as $i => $slug) {
            $supplier->categories()->attach(SupplierCategory::where('slug', $slug)->value('id'), ['is_primary' => $i === 0, 'sort_order' => $i]);
        }
        $supplier->serviceAreas()->attach($areas ?? [$this->town->id]);

        return $supplier;
    }

    private function member(Supplier $supplier, string $email): User
    {
        $owner = $this->user('supplier', $email);
        $supplier->members()->attach($owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);

        return $owner;
    }

    private function submit(array $overrides = []): EventRequest
    {
        $id = $this->actingAs($this->customer)->postJson('/api/v1/me/event-requests', array_merge([
            'categories' => ['photography'],
            'event_type' => 'birthday',
            'event_date' => now()->addMonths(2)->toDateString(),
            'location' => 'kabankalan-city',
            'guest_count' => 100,
            'budget_total' => 30000,
            'notes' => 'SECRET-REQUEST-NOTES',
            'consent' => true,
        ], $overrides))->assertCreated()->json('data.id');

        return EventRequest::where('ulid', $id)->sole();
    }

    /** @return list<string> supplier names that received the request */
    private function recipients(EventRequest $request): array
    {
        return LeadDistribution::where('event_request_id', $request->id)->orderBy('id')->get()->map(fn ($lead) => Supplier::find($lead->supplier_id)->name)->all();
    }

    private function setting(string $key, mixed $value): void
    {
        PlatformSetting::where('setting_key', $key)->update(['value' => json_encode($value)]);
    }

    private function package(Supplier $supplier, array $attributes): void
    {
        DB::table('supplier_packages')->insert(['ulid' => strtolower((string) str()->ulid()), 'supplier_id' => $supplier->id, 'name' => 'Package', 'is_active' => true, 'created_at' => now(), 'updated_at' => now()] + $attributes);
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
        $this->supplier('No Facebook Page', ['facebook_url' => null]);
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

    public function test_province_wide_coverage_matches_and_ranks_after_exact_town_coverage(): void
    {
        $this->setting(LeadMatchingService::PER_CATEGORY_KEY, 3);
        $this->supplier('Whole Province', ['completeness_score' => 90], areas: [$this->province->id]);
        $this->supplier('Exact Town', ['completeness_score' => 10]);
        $this->supplier('Neighbour Only', areas: [$this->otherTown->id]);

        $this->assertSame(['Exact Town', 'Whole Province'], $this->recipients($this->submit()));
    }

    public function test_relevance_order_follows_completeness_then_recent_activity(): void
    {
        $this->setting(LeadMatchingService::PER_CATEGORY_KEY, 3);
        $this->supplier('Low', ['completeness_score' => 10, 'last_activity_at' => now()]);
        $this->supplier('High Old', ['completeness_score' => 80, 'last_activity_at' => now()->subMonth()]);
        $this->supplier('High Recent', ['completeness_score' => 80, 'last_activity_at' => now()]);

        $this->assertSame(['High Recent', 'High Old', 'Low'], $this->recipients($this->submit()));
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
        $premium = SubscriptionPlan::create(['code' => 'premium', 'name' => 'Premium', 'price_monthly' => 399, 'is_default' => false, 'is_active' => true, 'is_public' => true, 'sort_order' => 30]);
        $limit = SubscriptionLimit::create(['subscription_plan_id' => $premium->id, 'subscription_feature_id' => SubscriptionFeature::where('feature_key', 'leads.matching')->value('id'), 'value' => 'true']);
        $this->app->scoped(EntitlementService::class, fn () => new class($paying->id, $premium) extends EntitlementService
        {
            public function __construct(private int $payingId, private SubscriptionPlan $premium) {}

            public function planFor(Supplier $supplier): SubscriptionPlan
            {
                return $supplier->id === $this->payingId ? $this->premium : parent::planFor($supplier);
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
        $this->assertSame([
            'type' => 'lead.new', 'title' => 'New event request lead',
            'body' => 'New event request lead for Photography in City of Kabankalan.',
            'link' => "/supplier/leads?business={$matched->ulid}",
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

        // The notice link opens the supplier area (the lead inbox arrives in WP-3.2).
        $this->actingAs($owner)->get($notice['link'])->assertRedirect("/supplier/{$matched->slug}/dashboard?business={$matched->ulid}");
    }

    public function test_admin_detail_lists_leads_and_run_again_is_audited_and_admin_only(): void
    {
        $this->supplier('Photo One');
        $request = $this->submit();
        $admin = $this->user('admin', 'admin@example.test');

        $this->actingAs($admin)->getJson("/api/v1/admin/event-requests/{$request->ulid}")->assertOk()
            ->assertJsonPath('data.leads.0.supplier.name', 'Photo One')->assertJsonPath('data.leads.0.category', 'Photography')
            ->assertJsonPath('data.leads.0.status', 'sent');
        $this->postJson("/api/v1/admin/event-requests/{$request->ulid}/match")->assertOk()->assertJsonPath('meta.new_leads', 0);
        $audit = AuditLog::where('action', 'event_request.match_requested')->sole();
        $this->assertSame($admin->id, $audit->actor_user_id);
        $this->assertSame(['status' => ['before' => 'open', 'after' => 'open'], 'leads' => ['before' => 1, 'after' => 1]], AuditLog::where('action', 'event_request.matched')->latest('id')->first()->changes);

        foreach ([$this->customer, $this->user('supplier', 'sup@example.test')] as $user) {
            $this->actingAs($user)->postJson("/api/v1/admin/event-requests/{$request->ulid}/match")->assertForbidden();
        }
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
        $this->assertSame(['suppliers_per_category' => ['before' => 5, 'after' => 3], 'monthly_lead_cap' => ['before' => 20, 'after' => 40]], $audit->changes);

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
