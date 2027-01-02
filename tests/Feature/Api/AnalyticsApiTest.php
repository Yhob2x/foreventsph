<?php

namespace Tests\Feature\Api;

use App\Enums\EventRequestStatus;
use App\Enums\InquiryOutcome;
use App\Enums\InquiryStatus;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Models\ConsentText;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\SearchLog;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\User;
use App\Services\Analytics\ResponseRate;
use App\Support\LocalDate;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Tests\Concerns\MatchingFixtures;
use Tests\TestCase;

/** WP-3.5 (M25, M33, §7.4, §20): views_30d, Most viewed, response rate, dashboard lead stats, KPI report, search_logs. */
class AnalyticsApiTest extends TestCase
{
    use MatchingFixtures, RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        $this->admin = $this->user('admin', 'admin@example.test');
    }

    /** Stat dates are Manila calendar dates everywhere (WP-3.6): counters, nightly job, dashboard and KPI report. */
    private function views(Supplier $supplier, int $views, int $daysAgo = 0, string $timezone = 'Asia/Manila'): void
    {
        DB::table('supplier_daily_stats')->insert([
            'supplier_id' => $supplier->id, 'stat_date' => Carbon::now($timezone)->subDays($daysAgo)->toDateString(),
            'profile_views' => $views, 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    /** From a signed-in customer, unless customer_user_id says otherwise; $replyAt adds a supplier message in the thread. */
    private function inquiry(Supplier $supplier, InquiryStatus $status = InquiryStatus::New, array $attributes = [], ?Carbon $replyAt = null): SupplierInquiry
    {
        $consent = ConsentText::firstOrCreate(['consent_key' => 'direct_inquiry', 'version' => '9.9'], [
            'body' => 'I agree.', 'body_sha256' => hash('sha256', 'I agree.'), 'effective_at' => now(),
        ]);
        $inquiry = (new SupplierInquiry)->forceFill(array_merge([
            'supplier_id' => $supplier->id, 'customer_user_id' => $this->customer->id, 'contact_name' => 'Secret Inquirer', 'contact_email' => 'inquirer-secret@example.test',
            'message' => 'Hello', 'status' => $status, 'consent_text_id' => $consent->id, 'consent_given_at' => now(),
            'responded_at' => in_array($status, [InquiryStatus::Responded], true) ? now() : null,
        ], $attributes));
        $inquiry->save();
        if ($replyAt !== null) {
            DB::table('inquiry_messages')->insert(['ulid' => strtolower((string) Str::ulid()), 'supplier_inquiry_id' => $inquiry->id,
                'sender_role' => 'supplier', 'body' => 'We are free that day.', 'created_at' => $replyAt, 'updated_at' => $replyAt]);
        }

        return $inquiry;
    }

    private function proposal(LeadDistribution $lead, array $attributes = []): void
    {
        DB::table('supplier_proposals')->insert($attributes + [
            'ulid' => strtolower((string) Str::ulid()), 'supplier_id' => $lead->supplier_id, 'lead_distribution_id' => $lead->id,
            'event_request_id' => $lead->event_request_id, 'title' => 'Offer', 'valid_until' => now()->addWeek()->toDateString(),
            'status' => 'sent', 'sent_at' => now(), 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    private function refresh(): void
    {
        $this->artisan('suppliers:refresh-views')->assertSuccessful();
    }

    public function test_refresh_sums_profile_views_over_the_trailing_30_days_only(): void
    {
        $supplier = $this->supplier('Viewed Studio');
        $this->views($supplier, 4);
        $this->views($supplier, 3, 29);
        $this->views($supplier, 50, 30);
        $updatedAt = $supplier->fresh()->updated_at;

        $this->travel(1)->minute();
        $this->refresh();

        $fresh = $supplier->fresh();
        $this->assertSame(7, (int) $fresh->views_30d);
        $this->assertEquals($updatedAt, $fresh->updated_at);
        $this->assertSame(['suppliers:refresh-views'], collect(app(Schedule::class)->events())
            ->map(fn ($event) => str_contains($event->command, 'suppliers:refresh-views') ? 'suppliers:refresh-views' : null)->filter()->values()->all());
    }

    public function test_most_viewed_sort_orders_by_views_then_id_and_default_is_unchanged(): void
    {
        $low = $this->supplier('Low Views', ['completeness_score' => 90]);
        $high = $this->supplier('High Views', ['completeness_score' => 10]);
        $tie = $this->supplier('Tie Views', ['completeness_score' => 10]);
        $this->views($low, 5);
        $this->views($high, 10);
        $this->views($tie, 10);
        $this->refresh();

        $this->getJson('/api/v1/suppliers?sort=most_viewed')->assertOk()
            ->assertJsonPath('data.0.name', 'High Views')->assertJsonPath('data.1.name', 'Tie Views')->assertJsonPath('data.2.name', 'Low Views');
        $this->getJson('/api/v1/suppliers')->assertOk()->assertJsonPath('data.0.name', 'Low Views');
        $this->getJson('/api/v1/categories/photography/suppliers?sort=most_viewed')->assertOk()->assertJsonPath('data.0.name', 'High Views');
        $this->getJson('/api/v1/suppliers?sort=popular')->assertUnprocessable();
        // Ranking fields stay private.
        $this->assertArrayNotHasKey('views_30d', $this->getJson('/api/v1/suppliers')->json('data.0'));
        $this->assertArrayNotHasKey('response_rate', $this->getJson('/api/v1/suppliers/'.$low->slug)->json('data'));
    }

    public function test_response_rate_formula_and_minimum_sample(): void
    {
        $supplier = $this->supplier('Rate Studio');
        $this->inquiry($supplier, InquiryStatus::Viewed, replyAt: now());
        $this->inquiry($supplier, InquiryStatus::Closed, replyAt: now()); // closed after replying
        $this->inquiry($supplier, InquiryStatus::Closed); // closed without replying
        $this->inquiry($supplier, InquiryStatus::New, ['is_spam_flagged' => true], now()); // spam: not in the sample
        $this->inquiry($supplier, InquiryStatus::Responded, ['outcome' => InquiryOutcome::Spam], now());
        $this->inquiry($supplier, InquiryStatus::Responded, ['created_at' => now()->subDays(91)], now()); // outside 90 days

        $this->refresh();
        $fresh = $supplier->fresh();
        $this->assertNull($fresh->response_rate, 'below the minimum sample of 5');
        $this->assertSame(3, (int) $fresh->response_sample);

        $this->submit();
        $this->submit(['event_date' => now()->addMonths(3)->toDateString()]);
        $leads = LeadDistribution::where('supplier_id', $supplier->id)->orderBy('id')->get();
        $this->assertCount(2, $leads);
        $this->proposal($leads[0], ['status' => 'withdrawn', 'withdrawn_at' => now()]); // sent once: counts as a response

        $this->refresh();
        $fresh = $supplier->fresh();
        $this->assertSame(5, (int) $fresh->response_sample);
        $this->assertEqualsWithDelta(0.6, (float) $fresh->response_rate, 0.0001);
    }

    /** Integrity audit O-03: only what foreventsPh can see counts, and only where a reply in Messages was possible. */
    public function test_marking_responded_never_counts_and_inquiries_without_a_thread_are_left_out(): void
    {
        $supplier = $this->supplier('Rate Studio');
        $rate = fn (): ?array => ResponseRate::bySupplier(now()->subDays(ResponseRate::WINDOW_DAYS))[$supplier->id] ?? null;

        // Guests cannot be answered in Messages, whatever the supplier marked.
        $this->inquiry($supplier, InquiryStatus::New, ['customer_user_id' => null]);
        $this->inquiry($supplier, InquiryStatus::Responded, ['customer_user_id' => null, 'contact_email' => null]);
        $this->assertNull($rate());

        // The button alone: received, not answered.
        $this->inquiry($supplier, InquiryStatus::Responded);
        $this->assertSame(['sample' => 1, 'responded' => 0], $rate());

        $answered = $this->inquiry($supplier, InquiryStatus::Viewed, replyAt: now());
        $this->assertSame(['sample' => 2, 'responded' => 1], $rate());

        // The customer's account is closed or suspended: unanswered inquiries can no longer be answered; the answered one stays.
        foreach ([UserStatus::Deactivated, UserStatus::Suspended] as $status) {
            $this->customer->forceFill(['status' => $status])->save();
            $this->assertSame(['sample' => 1, 'responded' => 1], $rate(), $status->value);
        }
        $answered->forceFill(['customer_user_id' => null])->save(); // purged after 30 days
        $this->assertSame(['sample' => 1, 'responded' => 1], $rate());
    }

    public function test_leads_from_requests_marked_spam_are_left_out_of_the_response_rate(): void
    {
        $supplier = $this->supplier('Rate Studio');
        $spam = $this->submit();
        $this->submit(['event_date' => now()->addMonths(3)->toDateString()]);
        $this->assertSame(2, LeadDistribution::where('supplier_id', $supplier->id)->count());
        $spam->forceFill(['status' => EventRequestStatus::RejectedSpam])->save();

        $rates = ResponseRate::bySupplier(now()->subDays(ResponseRate::WINDOW_DAYS));
        $this->assertSame(['sample' => 1, 'responded' => 0], $rates[$supplier->id]);
    }

    public function test_leads_the_customer_cancelled_before_a_proposal_are_left_out_of_the_response_rate(): void
    {
        $supplier = $this->supplier('Rate Studio');
        $owner = $this->member($supplier, 'rate@example.test');
        $rate = fn () => ResponseRate::bySupplier(now()->subDays(ResponseRate::WINDOW_DAYS))[$supplier->id] ?? null;
        $cancel = fn (EventRequest $request) => $this->actingAs($this->customer)->postJson("/api/v1/me/event-requests/{$request->ulid}/cancel")->assertOk();

        $cancel($this->submit());
        $this->assertNull($rate());

        $answered = $this->submit();
        $url = "/api/v1/supplier/businesses/{$supplier->ulid}/leads/".LeadDistribution::where('event_request_id', $answered->id)->sole()->ulid.'/proposal';
        $this->actingAs($owner)->putJson($url, ['title' => 'Coverage', 'valid_until' => now()->addWeek()->toDateString(), 'items' => [['description' => 'Photos', 'quantity' => 1, 'unit_price' => 1000]]])->assertOk();
        $this->postJson("{$url}/send")->assertOk();
        $cancel($answered);
        $this->assertSame(['sample' => 1, 'responded' => 1], $rate(), 'the answer still counts for the supplier');
    }

    public function test_relevance_uses_response_rate_only_once_the_sample_is_met(): void
    {
        // Not active in the last 30 days; suppliers active within them take turns (BR-091, WP-9.8).
        $quiet = $this->supplier('Quiet Studio', ['last_activity_at' => now()->subDays(40)]);
        $this->supplier('Active Studio', ['last_activity_at' => now()]);

        $this->getJson('/api/v1/suppliers')->assertJsonPath('data.0.name', 'Active Studio');

        // Below the minimum the nightly job stores no rate: order unchanged.
        foreach (range(1, 4) as $i) {
            $this->inquiry($quiet, InquiryStatus::Viewed, replyAt: now());
        }
        $this->refresh();
        $this->getJson('/api/v1/suppliers')->assertJsonPath('data.0.name', 'Active Studio');

        $this->inquiry($quiet, InquiryStatus::Viewed, replyAt: now());
        $this->refresh();
        $this->assertSame(1.0, (float) $quiet->fresh()->response_rate);
        $this->getJson('/api/v1/suppliers')->assertJsonPath('data.0.name', 'Quiet Studio');
    }

    /** WP-3.6: "no data" ranks as a neutral 0.5 (provisional default, owner to confirm 2026-12-23). */
    public function test_no_response_data_ranks_as_neutral_between_low_and_high_measured_rates(): void
    {
        $same = ['last_activity_at' => now()->startOfDay()];
        $this->supplier('A No Data', $same);
        $this->supplier('B Zero Rate', $same + ['response_rate' => 0, 'response_sample' => 10]);
        $this->supplier('C High Rate', $same + ['response_rate' => 0.9, 'response_sample' => 10]);
        $this->supplier('D Complete Zero', $same + ['completeness_score' => 90, 'response_rate' => 0, 'response_sample' => 10]);

        $names = collect($this->getJson('/api/v1/suppliers')->assertOk()->json('data'))->pluck('name')->all();

        // Completeness still comes first; then 90% > no data > 0%.
        $this->assertSame(['D Complete Zero', 'C High Rate', 'A No Data', 'B Zero Rate'], $names);
    }

    /** WP-3.6: 17:00 UTC on 31 December is already 1 January in Manila for every stat date and period. */
    public function test_stat_dates_and_periods_use_manila_calendar_days(): void
    {
        $supplier = $this->supplier('Edge Studio');
        $owner = $this->member($supplier, 'edge-owner@example.test');
        $newYear = Carbon::create(now()->year + 1, 1, 1, 0, 0, 0, LocalDate::TIMEZONE); // forward only: consent text
        $this->travelTo($newYear->copy()->utc()->addHour()); // 17:00 UTC on 31 December
        $this->assertSame($newYear->copy()->subDay()->toDateString(), now()->toDateString(), 'app clock is still in December');

        $this->withHeaders(['User-Agent' => 'Mozilla/5.0'])->postJson("/api/v1/suppliers/{$supplier->slug}/views")->assertNoContent();
        $this->getJson('/api/v1/suppliers?q=edge')->assertOk();
        $this->inquiry($supplier);

        $this->assertSame($newYear->toDateString(), DB::table('supplier_daily_stats')->value('stat_date'));
        $this->assertSame($newYear->toDateString(), substr((string) SearchLog::sole()->searched_on, 0, 10));

        $this->refresh();
        $this->assertSame(1, (int) $supplier->fresh()->views_30d);
        $this->actingAs($owner)->getJson("/api/v1/supplier/businesses/{$supplier->ulid}/stats")->assertOk()
            ->assertJsonPath('data.current.profile_views', 1)->assertJsonPath('data.current.inquiries.total', 1);

        $kpi = $this->actingAs($this->admin)->getJson('/api/v1/admin/kpis')->assertOk()->json('data');
        $this->assertSame($newYear->toDateString(), $kpi['to']);
        $this->assertSame($newYear->copy()->subDays(29)->toDateString(), $kpi['from']);
        $this->assertSame([['month' => $newYear->format('Y-m'), 'inquiries' => 1, 'event_requests' => 0]], $kpi['demand']['by_month']);
        $this->assertEquals(1.0, $kpi['demand']['profile_to_inquiry']['value']);
        $this->assertSame(1, $kpi['discovery']['searches']);
    }

    public function test_dashboard_shows_lead_stats_and_gated_response_rate_to_its_own_members_only(): void
    {
        $supplier = $this->supplier('Lead Studio');
        $owner = $this->member($supplier, 'owner@example.test');
        $this->submit();
        $this->submit(['event_date' => now()->addMonths(3)->toDateString()]);
        [$first, $second] = LeadDistribution::where('supplier_id', $supplier->id)->orderBy('id')->get()->all();
        $first->forceFill(['status' => 'viewed', 'viewed_at' => now()])->save();
        $second->forceFill(['status' => 'declined', 'viewed_at' => now(), 'declined_at' => now(), 'decline_reason' => 'not_available'])->save();
        $this->proposal($first, ['status' => 'accepted', 'accepted_at' => now()]);
        DB::table('lead_distributions')->where('id', $first->id)->update([
            'contact_shared_at' => now(), 'contact_shared_via' => 'proposal_accept', 'contact_shared_by_user_id' => $this->customer->id,
            'contact_share_consent_text_id' => ConsentText::where('consent_key', 'proposal.share_contact_with_supplier')->value('id'),
        ]);
        // A lead from 40 days ago counts in the previous period.
        DB::table('lead_distributions')->insert([
            'ulid' => strtolower((string) Str::ulid()), 'event_request_id' => $first->event_request_id, 'supplier_id' => $this->supplier('Other')->id,
            'supplier_category_id' => $first->supplier_category_id, 'status' => 'delivered', 'category_rank' => 2, 'distributed_at' => now()->subDays(40),
            'created_at' => now(), 'updated_at' => now(),
        ]);

        $url = "/api/v1/supplier/businesses/{$supplier->ulid}/stats";
        $response = $this->actingAs($owner)->getJson($url)->assertOk();
        $response->assertJsonPath('data.current.leads', [
            'received' => 2, 'viewed' => 2, 'declined' => 1, 'proposals_sent' => 1, 'proposals_accepted' => 1, 'contact_shares' => 1,
        ]);
        // Free (basic) plans keep the previous-period comparison.
        $this->assertNotNull($response->json('data.previous'));
        $response->assertJsonPath('data.response_rate', null);
        $this->assertStringNotContainsString('bea-secret@example.test', $response->getContent());

        DB::table('suppliers')->where('id', $supplier->id)->update(['response_rate' => 0.8, 'response_sample' => 10]);
        $this->actingAs($owner)->getJson($url)->assertJsonPath('data.response_rate', ['rate' => 0.8, 'sample' => 10, 'days' => 90]);

        $stranger = $this->user('supplier', 'stranger@example.test');
        $this->actingAs($stranger)->getJson($url)->assertNotFound(); // other businesses are not revealed
    }

    public function test_kpi_report_says_not_enough_data_when_nothing_is_recorded(): void
    {
        $data = $this->actingAs($this->admin)->getJson('/api/v1/admin/kpis')->assertOk()->json('data');

        $this->assertSame(30, $data['days']);
        $this->assertSame(0, $data['supply']['published']);
        $this->assertNull($data['supply']['verified_share']['value']);
        $this->assertNull($data['supply']['median_completeness']['value']);
        $this->assertNull($data['supply']['median_days_to_publication']['value']);
        foreach (['response_rate', 'median_first_response_hours', 'proposal_acceptance', 'spam_rate', 'profile_to_inquiry', 'matched_suppliers_per_request'] as $key) {
            $this->assertNull($data['demand'][$key]['value'], $key);
        }
        $this->assertSame([], $data['discovery']['top_terms']);
        $this->assertSame([], $data['discovery']['most_viewed_suppliers']);
    }

    public function test_kpi_report_counts_businesses_waiting_for_a_facebook_link(): void
    {
        $make = fn (SupplierStatus $status, ?string $link) => Supplier::factory()->create(['status' => $status, 'facebook_url' => $link]);
        $make(SupplierStatus::Draft, null);
        $make(SupplierStatus::Rejected, null);
        $make(SupplierStatus::Draft, 'https://www.facebook.com/sample.page');
        $make(SupplierStatus::Unpublished, null);
        $make(SupplierStatus::Draft, null)->delete();

        $this->actingAs($this->admin)->getJson('/api/v1/admin/kpis')->assertOk()
            ->assertJsonPath('data.supply.without_facebook_page', ['count' => 2, 'not_submitted' => 3]);
    }

    public function test_kpi_report_calculates_from_recorded_data(): void
    {
        $verified = $this->supplier('Verified Studio', ['created_at' => now()->subDays(4), 'published_at' => now()->subDay(), 'completeness_score' => 80]);
        $this->supplier('Unverified Studio', ['verification_status' => 'not_submitted', 'created_at' => now()->subDays(2), 'published_at' => now()->subDay(), 'completeness_score' => 40]);
        $this->views($verified, 12);
        $this->inquiry($verified, InquiryStatus::Responded, ['created_at' => now()->subHours(2), 'responded_at' => now()->subHour(), 'outcome' => InquiryOutcome::Booked], now());
        $this->inquiry($verified);
        $this->inquiry($verified, InquiryStatus::Responded, ['responded_at' => now()->addDay()]); // marked only: no reply, no response time
        $this->inquiry($verified, InquiryStatus::New, ['is_spam_flagged' => true]);
        $request = $this->submit(); // one matched request (the verified supplier only: unverified are not matched)
        $this->assertSame(1, LeadDistribution::where('event_request_id', $request->id)->count());
        $this->getJson('/api/v1/suppliers?q=Wedding+Photos')->assertOk();
        $this->getJson('/api/v1/suppliers?q=wedding photos&category=photography')->assertOk();

        $data = $this->actingAs($this->admin)->getJson('/api/v1/admin/kpis?days=90')->assertOk()->json('data');

        $this->assertSame(90, $data['days']);
        $this->assertSame(2, $data['supply']['published']);
        $this->assertSame(['category' => 'Photography', 'area' => null, 'suppliers' => 2], $data['supply']['by_category_area'][0]);
        $this->assertEquals(0.5, $data['supply']['verified_share']['value']);
        $this->assertEquals(60, $data['supply']['median_completeness']['value']);
        $this->assertEquals(2, $data['supply']['median_days_to_publication']['value']); // 3 and 1 days

        $demand = $data['demand'];
        $this->assertSame(3, $demand['inquiries']);
        $this->assertSame(1, $demand['event_requests']);
        $this->assertSame([['month' => LocalDate::now()->format('Y-m'), 'inquiries' => 3, 'event_requests' => 1]], $demand['by_month']);
        $this->assertEquals(1.0, $demand['matched_suppliers_per_request']['value']);
        // 1 inquiry answered in Messages of 3 + 0 of 1 lead = 1/4: below the minimum sample of 5.
        $this->assertNull($demand['response_rate']['value']);
        $this->assertSame(4, $demand['response_rate']['denominator']);
        $this->assertEquals(2.0, $demand['median_first_response_hours']['value']);
        $this->assertNull($demand['proposal_acceptance']['value']);
        $this->assertSame(1, $demand['self_reported_bookings']);
        $this->assertEquals(0.2, $demand['spam_rate']['value']); // 1 spam of 4 inquiries + 1 request
        $this->assertEquals(0.25, $demand['profile_to_inquiry']['value']); // 3 inquiries / 12 views

        $discovery = $data['discovery'];
        $this->assertSame(2, $discovery['searches']);
        $this->assertSame([['label' => 'wedding photos', 'searches' => 2]], $discovery['top_terms']);
        $this->assertSame([['label' => 'Photography', 'searches' => 1]], $discovery['top_categories']);
        $this->assertSame([['name' => 'Verified Studio', 'slug' => $verified->slug, 'views' => 12]], $discovery['most_viewed_suppliers']);

        $json = json_encode($data);
        foreach (['bea-secret@example.test', 'Bea Secret', 'Secret Inquirer', 'inquirer-secret@example.test', 'SECRET-REQUEST-NOTES'] as $secret) {
            $this->assertStringNotContainsString($secret, $json);
        }
    }

    public function test_kpi_report_is_admin_only(): void
    {
        $this->getJson('/api/v1/admin/kpis')->assertUnauthorized();
        $this->actingAs($this->customer)->getJson('/api/v1/admin/kpis')->assertForbidden();
        $this->actingAs($this->user('supplier', 'kpi-supplier@example.test'))->getJson('/api/v1/admin/kpis')->assertForbidden();
        $this->actingAs($this->admin)->getJson('/api/v1/admin/kpis?days=7')->assertUnprocessable();
        $this->actingAs($this->admin)->getJson('/api/v1/admin/kpis?days=30')->assertOk();
    }

    public function test_search_logs_record_first_pages_of_searches_only(): void
    {
        $this->supplier('Log Studio');

        $this->getJson('/api/v1/suppliers')->assertOk();
        $this->getJson('/api/v1/portfolio')->assertOk();
        $this->getJson('/api/v1/portfolio?categories=photography')->assertOk(); // "For you" is not a search
        $this->assertSame(0, SearchLog::count());

        $this->getJson('/api/v1/suppliers?q=%20Garden%20PARTY%20&location=kabankalan-city&event=birthday')->assertOk();
        $log = SearchLog::sole();
        $this->assertSame('garden party', $log->term);
        $this->assertSame('suppliers', $log->view);
        $this->assertSame($this->town->id, $log->location_id);
        $this->assertNotNull($log->event_type_id);
        $this->assertSame(0, $log->result_count);

        $this->getJson('/api/v1/suppliers?category=photography&page=2')->assertOk();
        $this->getJson('/api/v1/portfolio?category=photography&cursor=abc')->assertStatus(200);
        $this->getJson('/api/v1/portfolio?category=photography&exclude_supplier=someone')->assertOk();
        $this->getJson('/api/v1/portfolio?category=photography&curated=1')->assertOk();
        $this->assertSame(1, SearchLog::count());

        $this->getJson('/api/v1/suppliers?category=photography')->assertOk();
        $this->assertSame(1, SearchLog::latest('id')->first()->result_count);
        $this->getJson('/api/v1/portfolio?category=photography')->assertOk();
        $this->assertSame('work', SearchLog::latest('id')->first()->view);

        $this->getJson('/api/v1/suppliers?q=call+09175550123')->assertOk();
        $this->assertSame('call [contact removed]', SearchLog::latest('id')->first()->term);

        $date = now()->addMonth()->toDateString();
        $this->getJson("/api/v1/suppliers?date={$date}")->assertOk();
        $this->assertSame(['date' => $date], SearchLog::latest('id')->first()->filters);

        // Nothing here says who searched: `token` names the search (WP-9.8).
        $this->assertEqualsCanonicalizing(['id', 'token', 'term', 'normalized_term', 'corrected_term', 'matched_category_id', 'category_id', 'location_id', 'event_type_id',
            'filters', 'view', 'result_count', 'duration_ms', 'profile_clicks', 'inquiries', 'searched_on', 'created_at'], Schema::getColumnListing('search_logs'));
    }

    public function test_search_logs_are_pruned_after_90_days(): void
    {
        DB::table('search_logs')->insert([
            ['term' => 'old', 'view' => 'work', 'result_count' => 1, 'searched_on' => now()->subDays(91)->toDateString(), 'created_at' => now()],
            ['term' => 'recent', 'view' => 'work', 'result_count' => 1, 'searched_on' => now()->subDays(89)->toDateString(), 'created_at' => now()],
        ]);

        $this->artisan('model:prune', ['--model' => [SearchLog::class]])->assertSuccessful();

        $this->assertSame(['recent'], SearchLog::pluck('term')->all());
    }

    public function test_kpi_page_is_admin_only(): void
    {
        $this->get('/admin/kpis')->assertRedirect();
        $this->actingAs($this->customer)->get('/admin/kpis')->assertRedirect();
        $this->assertTrue(EventRequest::query()->doesntExist());
    }
}
