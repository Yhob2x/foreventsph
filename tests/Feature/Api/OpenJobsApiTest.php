<?php

namespace Tests\Feature\Api;

use App\Enums\EventRequestStatus;
use App\Enums\LeadSource;
use App\Enums\ProposalStatus;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\Notification;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierProposal;
use App\Models\User;
use App\Services\Analytics\ResponseRate;
use App\Services\EventRequests\LeadMatchingService;
use App\Services\Suppliers\SupplierPoints;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\Concerns\MatchingFixtures;
use Tests\TestCase;

/** WP-8.1: suppliers find event requests that take applications, and verified ones apply with a proposal. */
class OpenJobsApiTest extends TestCase
{
    use MatchingFixtures, RefreshDatabase;

    private Supplier $mine;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        // Serves another town, so matching never picks it for Kabankalan.
        [$this->mine, $this->owner] = $this->business('Mine Studio');
    }

    /** @return array{Supplier, User} */
    private function business(string $name, array $attributes = [], array $categories = ['photography']): array
    {
        $supplier = $this->supplier($name, $attributes, $categories, [$this->otherTown->id]);

        return [$supplier, $this->member($supplier, str($name)->slug().'@example.test')];
    }

    private function open(array $overrides = []): EventRequest
    {
        EventRequest::query()->update(['created_at' => now()->subDays(2)]); // the daily limit is not what is tested here
        Cache::flush();

        return $this->submit($overrides + ['open_to_applications' => true]);
    }

    private function jobs(string $query = '', ?Supplier $as = null, ?User $user = null)
    {
        $as ??= $this->mine;

        return $this->actingAs($user ?? $this->owner)->getJson("/api/v1/supplier/businesses/{$as->ulid}/jobs{$query}");
    }

    private function apply(EventRequest $request, ?Supplier $as = null, ?User $user = null, string $category = 'photography')
    {
        $as ??= $this->mine;

        return $this->actingAs($user ?? $this->owner)->postJson("/api/v1/supplier/businesses/{$as->ulid}/jobs/{$request->ulid}/apply", ['category' => $category]);
    }

    private function draft(string $lead, Supplier $as, User $user): string
    {
        $url = "/api/v1/supplier/businesses/{$as->ulid}/leads/{$lead}/proposal";
        $this->actingAs($user)->putJson($url, ['title' => 'Birthday coverage', 'valid_until' => now()->addWeek()->toDateString(), 'items' => [['description' => 'Photos', 'quantity' => '1', 'unit_price' => '15000']]])->assertOk();

        return $url;
    }

    private function send(EventRequest $request, Supplier $as, User $user): SupplierProposal
    {
        $url = $this->draft($this->apply($request, $as, $user)->assertCreated()->json('data.id'), $as, $user);
        $this->postJson("{$url}/send")->assertOk();

        return SupplierProposal::latest('id')->firstOrFail();
    }

    public function test_lists_open_requests_for_my_services_only(): void
    {
        $this->submit(['guest_count' => 11]); // applications not allowed
        $waiting = $this->open(['guest_count' => 12]);
        $waiting->forceFill(['matched_at' => null])->save(); // matched suppliers hear first
        $request = $this->open(['categories' => ['catering', 'photography'], 'guest_count' => 13]);

        $this->jobs()->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('meta.blocked', null)
            ->assertJsonPath('data.0.request', $request->ulid)->assertJsonPath('data.0.category.slug', 'photography')
            ->assertJsonPath('data.0.places', 5)->assertJsonPath('data.0.places_left', 5)
            ->assertJsonPath('meta.categories', [['slug' => 'photography', 'name' => 'Photography']])
            ->assertJsonPath('meta.locations', [['slug' => 'kabankalan-city', 'name' => 'City of Kabankalan']]);
    }

    public function test_the_list_never_shows_customer_data(): void
    {
        $this->open(['budget_total' => 31234]);
        $json = $this->jobs()->assertOk()->assertJsonPath('data.0.budget_band', '₱30,000–₱49,999')->getContent();
        foreach (['Bea Secret', 'bea-secret', 'SECRET-REQUEST-NOTES', '31234', 'plan', 'notes', 'customer'] as $leak) {
            $this->assertStringNotContainsString($leak, $json);
        }
    }

    public function test_every_supplier_sees_jobs_and_why_they_cannot_apply(): void
    {
        $request = $this->open();
        [$unverified, $u] = $this->business('Not Checked', ['verification_status' => VerificationStatus::NotSubmitted]);
        $this->jobs(as: $unverified, user: $u)->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('meta.blocked', 'not_verified');
        $this->apply($request, $unverified, $u)->assertForbidden()->assertJsonPath('error.code', 'NOT_VERIFIED');

        [$draft, $d] = $this->business('Still Draft', ['status' => SupplierStatus::Draft]);
        $this->jobs(as: $draft, user: $d)->assertOk()->assertJsonPath('meta.blocked', 'not_published');
        $this->apply($request, $draft, $d)->assertForbidden()->assertJsonPath('error.code', 'NOT_PUBLISHED');

        [$suspended, $s] = $this->business('Out For Now', ['status' => SupplierStatus::Suspended]);
        $this->jobs(as: $suspended, user: $s)->assertOk()->assertJsonCount(0, 'data')->assertJsonPath('meta.blocked', 'suspended')->assertJsonPath('meta.locations', []);
        $this->apply($request, $suspended, $s)->assertStatus(409)->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');

        $this->jobs(as: $this->mine, user: $u)->assertNotFound();
        $this->apply($request, $this->mine, $u)->assertNotFound();
        $this->assertSame(0, LeadDistribution::count());
    }

    public function test_a_job_leaves_the_list(): void
    {
        $request = $this->open();
        $this->jobs()->assertJsonCount(1, 'data');

        $change = function (array $to) use ($request): void {
            $before = $request->fresh()->only(array_keys($to));
            EventRequest::whereKey($request->id)->update($to);
            $this->jobs()->assertJsonCount(0, 'data');
            EventRequest::whereKey($request->id)->update(array_map(fn ($v) => $v instanceof \BackedEnum ? $v->value : $v, $before));
            $this->jobs()->assertJsonCount(1, 'data');
        };
        $change(['open_to_applications' => false]);
        $change(['status' => EventRequestStatus::Cancelled->value]);
        $change(['event_date' => now()->subDays(2)->toDateString()]);
        $change(['customer_user_id' => $this->owner->id]);

        // An accepted offer for the service, and a request the business already has.
        [$other, $o] = $this->business('Other Studio');
        $proposal = $this->send($request, $other, $o);
        $this->jobs()->assertJsonCount(1, 'data')->assertJsonPath('data.0.places_left', 4);
        $this->jobs(as: $other, user: $o)->assertJsonCount(0, 'data');
        $proposal->forceFill(['status' => ProposalStatus::Accepted])->save();
        $this->jobs()->assertJsonCount(0, 'data');
    }

    public function test_filters_by_service_and_town(): void
    {
        $this->mine->categories()->attach(SupplierCategory::where('slug', 'catering')->value('id'), ['is_primary' => false, 'sort_order' => 1]);
        $this->open(['categories' => ['catering', 'photography']]);
        $this->open(['location' => 'himamaylan', 'categories' => ['catering']]); // matched to it: it serves this town
        $this->jobs()->assertJsonCount(2, 'data')->assertJsonCount(2, 'meta.categories')->assertJsonCount(1, 'meta.locations');
        $this->jobs('?category=catering')->assertJsonCount(1, 'data')->assertJsonPath('data.0.category.slug', 'catering')->assertJsonCount(2, 'meta.categories');
        $this->jobs('?location=himamaylan')->assertJsonCount(0, 'data')->assertJsonCount(1, 'meta.locations');
    }

    public function test_a_verified_business_applies_and_the_customer_gets_the_proposal(): void
    {
        $request = $this->open(['notes' => 'Call me at 0917 555 0123']);
        $this->assertSame(EventRequestStatus::Submitted, $request->status);
        $lead = $this->apply($request)->assertCreated()->assertJsonPath('data.applied', true)->assertJsonPath('data.status', 'viewed')
            ->assertJsonPath('data.notes', 'Call me at [contact removed]')->assertJsonPath('data.shared_contact', null)->json('data.id');
        $this->apply($request)->assertOk()->assertJsonPath('data.id', $lead);
        // Not sent yet: the customer hears nothing.
        $this->actingAs($this->customer)->getJson("/api/v1/me/event-requests/{$request->ulid}")->assertJsonPath('data.applications', 0)
            ->assertJsonPath('data.status', 'submitted')->assertJsonPath('data.unmatched_categories', ['Photography']);

        $url = $this->draft($lead, $this->mine, $this->owner);
        $this->postJson("{$url}/send")->assertOk();
        $this->actingAs($this->customer)->getJson("/api/v1/me/event-requests/{$request->ulid}")->assertJsonPath('data.applications', 1)->assertJsonPath('data.suppliers_found', 0)
            ->assertJsonPath('data.status', 'open')->assertJsonPath('data.unmatched_categories', []);
        $proposal = $this->getJson("/api/v1/me/event-requests/{$request->ulid}/proposals")->assertJsonCount(1, 'data')->assertJsonPath('data.0.applied', true)->json('data.0.id');
        $this->assertTrue(Notification::where('data->type', 'proposal.received')->exists());

        $this->postJson("/api/v1/me/proposals/{$proposal}/accept", ['consent' => true])->assertOk()->assertJsonPath('data.status', 'accepted');
        $this->actingAs($this->owner)->getJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$lead}")->assertJsonPath('data.shared_contact.name', 'Bea Secret');
    }

    public function test_who_cannot_apply(): void
    {
        $request = $this->open(['categories' => ['catering', 'photography']]);
        $this->apply($request, category: 'catering')->assertNotFound()->assertJsonPath('error.code', 'JOB_GONE');
        $this->apply($this->submit())->assertNotFound();
        EventRequest::whereKey($request->id)->update(['customer_user_id' => $this->owner->id]);
        $this->apply($request)->assertNotFound();
        EventRequest::whereKey($request->id)->update(['customer_user_id' => $this->customer->id]);

        $this->setting(LeadMatchingService::MONTHLY_CAP_KEY, 1);
        $this->send($request, $this->mine, $this->owner);
        $next = $this->open();
        $this->jobs()->assertJsonCount(1, 'data')->assertJsonPath('meta.blocked', 'monthly_limit');
        $this->apply($next)->assertStatus(409)->assertJsonPath('error.code', 'MONTHLY_LIMIT');
    }

    public function test_only_a_sent_application_counts_toward_the_monthly_limit(): void
    {
        $this->setting(LeadMatchingService::MONTHLY_CAP_KEY, 1);
        $first = $this->open();
        $second = $this->open();
        $a = $this->draft($this->apply($first)->assertCreated()->json('data.id'), $this->mine, $this->owner);
        $b = $this->draft($this->apply($second)->assertCreated()->json('data.id'), $this->mine, $this->owner);
        $this->postJson("{$a}/send")->assertOk();
        $this->postJson("{$b}/send")->assertStatus(409)->assertJsonPath('error.code', 'MONTHLY_LIMIT');
        // Withdrawing and sending the same one again is still one lead.
        $this->postJson("{$a}/withdraw")->assertOk();
        $this->draft(LeadDistribution::where('event_request_id', $first->id)->value('ulid'), $this->mine, $this->owner);
        $this->postJson("{$a}/send")->assertOk();
    }

    public function test_the_last_place_goes_to_who_sends_first(): void
    {
        $request = $this->open();
        $mine = $this->draft($this->apply($request)->json('data.id'), $this->mine, $this->owner);
        $others = [];
        foreach (range(1, 5) as $i) {
            [$business, $user] = $this->business("Studio {$i}");
            $others[] = [$business, $user, $this->send($request, $business, $user)];
        }
        $this->actingAs($this->owner)->postJson("{$mine}/send")->assertStatus(409)->assertJsonPath('error.code', 'APPLICATIONS_FULL');
        $this->assertSame(ProposalStatus::Draft, SupplierProposal::where('supplier_id', $this->mine->id)->sole()->status);
        [$late, $l] = $this->business('Late Studio');
        $this->jobs(as: $late, user: $l)->assertJsonCount(0, 'data');
        $this->apply($request, $late, $l)->assertStatus(409)->assertJsonPath('error.code', 'APPLICATIONS_FULL');

        [$business, $user, $proposal] = $others[0];
        $this->actingAs($user)->postJson("/api/v1/supplier/businesses/{$business->ulid}/leads/{$proposal->lead->ulid}/proposal/withdraw")->assertOk();
        $this->actingAs($this->owner)->postJson("{$mine}/send")->assertOk();
    }

    public function test_sending_is_refused_after_the_customer_stopped_or_accepted_someone(): void
    {
        $matched = $this->supplier('Matched Studio');
        $matchedOwner = $this->member($matched, 'matched@example.test');
        foreach (['stop', 'accept'] as $how) {
            $request = $this->open();
            $mine = $this->draft($this->apply($request)->assertCreated()->json('data.id'), $this->mine, $this->owner);
            if ($how === 'stop') {
                $this->actingAs($this->customer)->postJson("/api/v1/me/event-requests/{$request->ulid}/close-applications")->assertOk();
            } else {
                [$other, $o] = $this->business('Chosen Studio');
                $proposal = $this->send($request, $other, $o);
                $this->actingAs($this->customer)->postJson("/api/v1/me/proposals/{$proposal->ulid}/accept", ['consent' => true])->assertOk();
            }
            $this->actingAs($this->owner)->postJson("{$mine}/send")->assertStatus(409)->assertJsonPath('error.code', 'APPLICATIONS_CLOSED');
            $theirs = $this->draft(LeadDistribution::where(['event_request_id' => $request->id, 'supplier_id' => $matched->id])->value('ulid'), $matched, $matchedOwner);
            $this->postJson("{$theirs}/send")->assertOk();
        }
    }

    public function test_a_business_that_lost_its_verification_cannot_send_an_application(): void
    {
        $url = $this->draft($this->apply($this->open())->json('data.id'), $this->mine, $this->owner);
        $this->mine->forceFill(['verification_status' => VerificationStatus::NotSubmitted])->save();
        $this->postJson("{$url}/send")->assertForbidden()->assertJsonPath('error.code', 'NOT_VERIFIED');
        $this->mine->forceFill(['status' => SupplierStatus::Suspended])->save();
        $this->postJson("{$url}/send")->assertStatus(409)->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');
    }

    public function test_businesses_of_one_owner_share_one_place(): void
    {
        $request = $this->open();
        [$second] = $this->business('Second Studio');
        $second->members()->attach($this->owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $this->jobs(as: $second)->assertJsonCount(1, 'data');
        $this->apply($request)->assertCreated();
        $this->jobs(as: $second)->assertJsonCount(0, 'data');
        $this->apply($request, $second)->assertNotFound();
        // Declined: the owner may apply with the right business instead.
        $lead = LeadDistribution::sole();
        $this->postJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$lead->ulid}/decline")->assertOk();
        $this->apply($request, $second)->assertCreated();
    }

    public function test_an_application_counts_in_the_month_it_is_sent(): void
    {
        $this->setting(LeadMatchingService::MONTHLY_CAP_KEY, 1);
        $a = $this->draft($this->apply($this->open())->assertCreated()->json('data.id'), $this->mine, $this->owner);
        $b = $this->draft($this->apply($this->open())->assertCreated()->json('data.id'), $this->mine, $this->owner);
        LeadDistribution::query()->update(['distributed_at' => now()->subMonths(2)]);
        $this->postJson("{$a}/send")->assertOk();
        $this->postJson("{$b}/send")->assertStatus(409)->assertJsonPath('error.code', 'MONTHLY_LIMIT');
    }

    public function test_an_application_is_refused_when_the_service_was_removed_or_the_customer_joined(): void
    {
        $url = $this->draft($this->apply($this->open())->assertCreated()->json('data.id'), $this->mine, $this->owner);
        $this->mine->members()->attach($this->customer->id, ['role' => SupplierMemberRole::Editor->value, 'accepted_at' => now()]);
        $this->postJson("{$url}/send")->assertStatus(409)->assertJsonPath('error.code', 'APPLICATIONS_CLOSED');
        $this->mine->members()->detach($this->customer->id);
        $services = $this->mine->categories()->pluck('supplier_categories.id');
        $this->mine->categories()->detach();
        $this->postJson("{$url}/send")->assertStatus(409)->assertJsonPath('error.code', 'APPLICATIONS_CLOSED');
        $this->mine->categories()->attach($services->first(), ['is_primary' => true, 'sort_order' => 0]);
        $this->postJson("{$url}/send")->assertOk();
    }

    public function test_a_closed_or_suspended_business_frees_its_place(): void
    {
        $request = $this->open();
        $others = [];
        foreach (range(1, 5) as $i) {
            [$others[], $user] = $this->business("Studio {$i}");
            $this->send($request, end($others), $user);
        }
        $this->jobs()->assertJsonCount(0, 'data');
        $others[0]->forceFill(['status' => SupplierStatus::Suspended])->save();
        $this->jobs()->assertJsonPath('data.0.places_left', 1);
        $others[1]->delete();
        $this->jobs()->assertJsonPath('data.0.places_left', 2);
        $this->send($request, $this->mine, $this->owner);
        // The customer is not told of an offer that cannot be shown.
        $this->actingAs($this->customer)->getJson("/api/v1/me/event-requests/{$request->ulid}")->assertJsonPath('data.applications', 5);
        $this->getJson("/api/v1/me/event-requests/{$request->ulid}/proposals")->assertJsonCount(5, 'data');
    }

    public function test_twenty_applications_a_day_per_business(): void
    {
        $requests = collect(range(1, 21))->map(fn () => $this->open());
        $requests->take(20)->each(fn (EventRequest $request) => $this->apply($request)->assertCreated());
        Cache::flush(); // past the route limiter, as parallel requests would be
        $this->apply($requests->last())->assertStatus(429)->assertJsonPath('error.code', 'RATE_LIMITED');
    }

    public function test_applicants_do_not_use_the_places_of_matched_suppliers(): void
    {
        $this->setting(LeadMatchingService::PER_CATEGORY_KEY, 2);
        $this->supplier('First Match');
        $request = $this->open();
        $this->send($request, $this->mine, $this->owner);
        $this->supplier('New Match');
        $this->mine->serviceAreas()->attach($this->town->id); // could be matched now, but already has the request

        $this->assertSame(1, app(LeadMatchingService::class)->match($request->fresh()));
        $this->assertEqualsCanonicalizing(['First Match', 'New Match'], LeadDistribution::with('supplier')->where('source', LeadSource::Matched)->get()->map(fn ($l) => $l->supplier->name)->all());
        $this->assertSame(1, LeadDistribution::where('supplier_id', $this->mine->id)->count());
        $this->assertStringContainsString('2 matching suppliers', Notification::where('data->type', 'event_request.matched')->latest()->get()->toJson());
    }

    public function test_applications_do_not_change_response_rate_points_or_kpis(): void
    {
        $admin = $this->user('admin', 'admin@example.test');
        $request = $this->open();
        $kpis = fn () => collect($this->actingAs($admin)->getJson('/api/v1/admin/kpis')->assertOk()->json('data.demand'))->only(['matched_suppliers_per_request', 'response_rate', 'median_first_response_hours'])->all();
        $points = function (): int {
            app(SupplierPoints::class)->award($this->mine->fresh());

            return (int) DB::table('supplier_point_events')->where('supplier_id', $this->mine->id)->where('kind', 'proposal_sent')->count();
        };
        $before = $kpis();
        $this->send($request, $this->mine, $this->owner);

        $this->assertSame($before, $kpis());
        $this->assertSame([], ResponseRate::bySupplier(now()->subDays(90)));
        $this->assertSame(0, $points());
        $this->actingAs($this->owner)->getJson("/api/v1/supplier/businesses/{$this->mine->ulid}/stats")->assertOk()
            ->assertJsonPath('data.current.leads.received', 0)->assertJsonPath('data.current.leads.proposals_sent', 1);
    }
}
