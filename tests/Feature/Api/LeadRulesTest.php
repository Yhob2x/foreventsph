<?php

namespace Tests\Feature\Api;

use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\Location;
use App\Models\Notification;
use App\Models\SupplierCategory;
use App\Models\SupplierInquiry;
use App\Models\SupplierProposal;
use App\Models\User;
use App\Services\Analytics\ResponseRate;
use App\Services\Suppliers\SupplierProfileService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Concerns\MatchingFixtures;
use Tests\TestCase;

/** Defects found by the 2026-12-23 multi-agent audit (docs/audit/AUDIT_REPORT.md, rows 59 on). */
class LeadRulesTest extends TestCase
{
    use MatchingFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
    }

    public function test_a_customer_never_sees_a_draft_the_supplier_did_not_send(): void
    {
        [$owner, $request, $url] = $this->lead();
        $this->actingAs($owner)->putJson($url, $this->draft())->assertOk();
        $draft = SupplierProposal::sole();

        $this->actingAs($this->customer)->postJson("/api/v1/me/event-requests/{$request->ulid}/cancel")->assertOk();

        $this->assertSame('expired', $draft->fresh()->status->value);
        $this->getJson("/api/v1/me/event-requests/{$request->ulid}/proposals")->assertOk()->assertJsonCount(0, 'data');
        $this->getJson("/api/v1/me/proposals/{$draft->ulid}")->assertNotFound();
    }

    public function test_after_a_proposal_expires_the_supplier_can_send_a_new_one_while_the_request_is_open(): void
    {
        [$owner, $request, $url] = $this->lead();
        $this->actingAs($owner)->putJson($url, $this->draft())->assertOk();
        $this->postJson("{$url}/send")->assertOk();
        $this->travel(8)->days();
        $this->artisan('proposals:expire')->assertSuccessful();

        $this->actingAs($owner)->putJson($url, $this->draft())->assertOk()->assertJsonPath('data.proposal.status', 'draft');
        $this->postJson("{$url}/send")->assertOk()->assertJsonPath('data.proposal.status', 'sent');
        $this->actingAs($this->customer)->getJson("/api/v1/me/event-requests/{$request->ulid}/proposals")->assertOk()->assertJsonCount(2, 'data');

        $this->postJson("/api/v1/me/event-requests/{$request->ulid}/cancel")->assertOk();
        $this->actingAs($owner)->putJson($url, $this->draft())->assertStatus(409);
    }

    public function test_a_proposal_says_when_its_supplier_is_no_longer_listed(): void
    {
        [$owner, $request, $url] = $this->lead();
        $this->actingAs($owner)->putJson($url, $this->draft())->assertOk();
        $this->postJson("{$url}/send")->assertOk();
        SupplierProposal::sole()->supplier->forceFill(['status' => SupplierStatus::Unpublished])->save();

        $this->actingAs($this->customer)->getJson("/api/v1/me/event-requests/{$request->ulid}/proposals")->assertOk()->assertJsonPath('data.0.supplier.listed', false);
    }

    public function test_a_published_supplier_without_an_open_area_is_not_listed_on_its_proposal(): void
    {
        [$owner, $request, $url] = $this->lead();
        $this->actingAs($owner)->putJson($url, $this->draft())->assertOk();
        $this->postJson("{$url}/send")->assertOk();
        SupplierProposal::sole()->supplier->serviceAreas()->detach();

        $this->actingAs($this->customer)->getJson("/api/v1/me/event-requests/{$request->ulid}/proposals")->assertOk()->assertJsonPath('data.0.supplier.listed', false);
    }

    public function test_a_price_in_another_category_gives_no_head_start(): void
    {
        $this->setting('lead_max_suppliers_per_category', 1);
        $both = $this->supplier('Photo and Food', ['completeness_score' => 10], ['photography', 'catering']);
        $this->package($both, ['price_type' => 'fixed', 'price_from' => 5000, 'supplier_category_id' => $this->category('catering')]);
        $both->forceFill(['min_package_price' => 5000])->save();
        $this->supplier('Lens', ['completeness_score' => 90, 'min_package_price' => null]);

        $this->assertSame(['Lens'], $this->recipients($this->submit(['budget_total' => 10000])));
    }

    public function test_guest_numbers_count_only_for_the_category_of_their_package(): void
    {
        $both = $this->supplier('Photo and Food', categories: ['photography', 'catering']);
        $this->package($both, ['max_guests' => 50, 'supplier_category_id' => $this->category('catering')]);

        $this->assertSame(['Photo and Food'], $this->recipients($this->submit(['guest_count' => 150])));
        $this->assertSame([], $this->recipients($this->submit(['guest_count' => 150, 'categories' => ['catering']])));
        $this->getJson('/api/v1/suppliers?category=photography&guests=150')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/suppliers?category=catering&guests=150')->assertOk()->assertJsonCount(0, 'data');

        $hall = $this->supplier('Hall', categories: ['venues', 'catering']);
        $this->package($hall, ['max_guests' => 80, 'supplier_category_id' => $this->category('venues')]);
        $this->package($hall, ['max_guests' => 500, 'supplier_category_id' => $this->category('catering')]);
        $this->assertContains('Up to 80 guests', $this->getJson("/api/v1/suppliers/{$hall->slug}")->assertOk()->json('data.highlights'));
        $this->assertContains('Up to 80 guests', $this->getJson('/api/v1/suppliers?category=venues')->assertOk()->json('data.0.highlights'));
    }

    public function test_a_price_per_head_is_compared_for_all_guests(): void
    {
        $caterer = $this->supplier('Per Head', categories: ['catering']);
        $service = $caterer->services()->create(['name' => 'Buffet', 'price_from' => 450, 'price_unit' => 'per_head', 'supplier_category_id' => $this->category('catering')]);
        $this->package($caterer, ['price_type' => 'starting_at', 'price_from' => 450, 'supplier_service_id' => $service->id, 'supplier_category_id' => $this->category('catering')]);
        $ask = fn (int $budget): array => $this->recipients($this->submit(['categories' => ['catering'], 'guest_count' => 200, 'budget_total' => $budget]));

        $this->assertSame([], $ask(10000)); // ₱90,000 is needed
        $this->assertSame(['Per Head'], $ask(100000));
        $this->getJson('/api/v1/suppliers?category=catering&guests=200&max_price=10000')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/suppliers?category=catering&guests=200&max_price=90000')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/suppliers?category=catering&max_price=500')->assertOk()->assertJsonCount(1, 'data');
        // The lowest price of a range works the same way; without guests the total of a per-head price is unknown, so it stays.
        $this->getJson('/api/v1/suppliers?category=catering&guests=200&min_price=90000&max_price=90000')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/suppliers?category=catering&guests=200&min_price=90001')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/suppliers?category=catering&min_price=10000')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_a_price_in_one_category_does_not_block_another(): void
    {
        $both = $this->supplier('Photo and Food', ['min_package_price' => null], ['photography', 'catering']);
        $this->package($both, ['price_type' => 'fixed', 'price_from' => 50000, 'supplier_category_id' => $this->category('catering')]);
        $both->forceFill(['min_package_price' => 50000])->save();

        $this->assertSame(['Photo and Food'], $this->recipients($this->submit(['budget_total' => 10000])));
        $this->assertSame([], $this->recipients($this->submit(['budget_total' => 10000, 'categories' => ['catering']])));
        $this->getJson('/api/v1/suppliers?category=photography&max_price=10000')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/suppliers?category=catering&max_price=10000')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_the_lead_inbox_says_when_verification_is_needed(): void
    {
        $supplier = $this->supplier('New Here', ['verification_status' => 'not_submitted']);
        $owner = $this->member($supplier, 'new@example.test');
        $url = "/api/v1/supplier/businesses/{$supplier->ulid}/leads";

        $this->actingAs($owner)->getJson($url)->assertOk()->assertJsonPath('meta.needs_verification', true);
        $this->setting('matching_require_verified', false);
        $this->getJson($url)->assertOk()->assertJsonPath('meta.needs_verification', false);
    }

    /** BR-062, integrity audit O-04: closed places give up their spot, the base town comes first, and a hidden town gets no leads. */
    public function test_a_place_over_the_plans_limit_gets_no_requests_and_an_admin_closing_a_place_chooses_again(): void
    {
        [$ilog, $cauayan] = array_map(fn (string $name) => Location::create(['name' => $name, 'slug' => strtolower($name), 'type' => LocationType::City, 'is_active' => true,
            'psgc_code' => $name === 'Ilog' ? '9910000004' : '9910000005', 'parent_id' => $this->province->id, 'province_id' => $this->province->id]), ['Ilog', 'Cauayan']);
        $supplier = $this->supplier('Lens', [], ['photography'], [$ilog->id, $cauayan->id, $this->otherTown->id, $this->town->id]);
        $owner = $this->member($supplier, 'lens@example.test');
        $supplier->applyServiceAreaCap(3); // the Free plan
        $shown = fn (): array => $supplier->serviceAreas()->orderBy('slug')->pluck('slug')->all();

        $this->assertSame(['cauayan', 'himamaylan', 'ilog'], $shown());
        $this->assertSame([], $this->recipients($this->submit())); // from Kabankalan

        $admin = $this->user('admin', 'admin@example.test');
        $as = function (User $user): self {
            $this->app['auth']->forgetGuards();
            $this->flushSession();

            return $this->actingAs($user);
        };
        $as($admin)->patchJson('/api/v1/admin/locations/ilog', ['is_active' => false])->assertOk();
        $this->assertSame(['cauayan', 'himamaylan', 'kabankalan-city'], $shown());
        $as($this->customer);
        $this->assertSame(['Lens'], $this->recipients($this->submit(['event_date' => now()->addMonths(3)->toDateString()])));

        // Open again, Ilog was added first; the base town still goes before it.
        $as($owner)->patchJson("/api/v1/supplier/businesses/{$supplier->ulid}", ['base_location' => 'kabankalan-city'])->assertOk();
        $as($admin)->patchJson('/api/v1/admin/locations/ilog', ['is_active' => true, 'reason' => 'Open again', 'costs_confirmed' => true, 'gate_confirmed' => true])->assertOk();
        $this->assertSame(['cauayan', 'ilog', 'kabankalan-city'], $shown());

        // A new base town takes its place at once.
        $as($owner)->patchJson("/api/v1/supplier/businesses/{$supplier->ulid}", ['base_location' => 'himamaylan'])->assertOk();
        $this->assertSame(['cauayan', 'himamaylan', 'ilog'], $shown());
    }

    /** BR-032: looking changes nothing for the people who can answer, and no write goes through. */
    public function test_a_view_only_editor_leaves_leads_and_messages_unread_and_cannot_write(): void
    {
        $supplier = $this->supplier('Lens');
        $owner = $this->member($supplier, 'lens@example.test');
        $editor = $this->user('supplier', 'editor@example.test');
        $supplier->members()->attach($editor->id, ['role' => SupplierMemberRole::Editor->value, 'accepted_at' => now()]); // the Free plan has room for the owner only
        $this->submit();
        $lead = LeadDistribution::sole();
        $id = $this->actingAs($this->customer)->postJson("/api/v1/suppliers/{$supplier->slug}/inquiries", ['contact_name' => 'Bea', 'message' => 'Hello', 'consent' => true])->assertCreated()->json('data.id');
        $this->postJson("/api/v1/me/inquiries/{$id}/messages", ['body' => 'Are you free?'])->assertCreated();
        $unread = fn (): int => DB::table('inquiry_messages')->whereNull('read_at')->count();
        $base = "/api/v1/supplier/businesses/{$supplier->ulid}";

        $this->actingAs($editor)->getJson("{$base}/leads/{$lead->ulid}")->assertOk()->assertJsonPath('data.status', 'delivered');
        $this->getJson("{$base}/inquiries/{$id}/messages")->assertOk()->assertJsonCount(1, 'data');
        $this->assertSame(1, $unread());
        foreach ([
            ['PATCH', "/inquiries/{$id}"], ['POST', "/inquiries/{$id}/messages"], ['POST', "/leads/{$lead->ulid}/decline"], ['PUT', "/leads/{$lead->ulid}/proposal"],
            ['POST', "/leads/{$lead->ulid}/proposal/send"], ['PATCH', ''], ['PUT', '/categories'], ['PUT', '/event-types'], ['PUT', '/attributes'], ['POST', '/services'],
            ['POST', '/packages'], ['PATCH', '/portfolio/reorder'], ['POST', '/albums'], ['POST', '/promo/designs'],
        ] as [$method, $path]) {
            $status = $this->json($method, $base.$path, [
                'status' => 'viewed', 'body' => 'Yes', 'tagline' => 'X', 'name' => 'X', 'categories' => ['photography'], 'event_types' => [], 'attributes' => [], 'items' => [], 'price_type' => 'contact',
            ])->status();
            $this->assertContains($status, [403, 422], "{$method} {$path}"); // 422: the form check comes before the policy
        }
        $this->assertSame(0, DB::table('supplier_services')->count() + DB::table('portfolio_albums')->count() + DB::table('supplier_proposals')->count());

        $this->actingAs($owner)->getJson("{$base}/inquiries/{$id}/messages")->assertOk();
        $this->assertSame(0, $unread());
        $this->getJson("{$base}/leads/{$lead->ulid}")->assertOk()->assertJsonPath('data.status', 'viewed');
    }

    public function test_an_answer_in_messages_counts_as_a_response_and_spam_can_be_closed_quietly(): void
    {
        $supplier = $this->supplier('Lens');
        $owner = $this->member($supplier, 'lens@example.test');
        $inquire = function (string $message) use ($supplier): SupplierInquiry {
            $id = $this->actingAs($this->customer)->postJson("/api/v1/suppliers/{$supplier->slug}/inquiries", ['contact_name' => 'Bea', 'message' => $message, 'consent' => true])->assertCreated()->json('data.id');

            return SupplierInquiry::where('ulid', $id)->sole();
        };
        $url = fn (SupplierInquiry $inquiry): string => "/api/v1/supplier/businesses/{$supplier->ulid}/inquiries/{$inquiry->ulid}";
        [$answered, , $spam] = [$inquire('One'), $inquire('Two'), $inquire('Three')];

        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->actingAs($owner)->postJson($url($answered).'/messages', ['body' => 'Yes, we are free.'])->assertCreated();
        $this->assertSame(['sample' => 3, 'responded' => 1], ResponseRate::bySupplier(now()->subDay())[$supplier->id]);

        $before = Notification::where('notifiable_id', $this->customer->id)->count();
        $this->patchJson($url($spam), ['status' => 'closed', 'outcome' => 'spam'])->assertOk()->assertJsonPath('data.status', 'closed');
        $this->assertSame($before, Notification::where('notifiable_id', $this->customer->id)->count());
        $this->assertSame(2, ResponseRate::bySupplier(now()->subDay())[$supplier->id]['sample']);
    }

    public function test_publishing_needs_everything_that_makes_a_profile_visible(): void
    {
        $supplier = $this->supplier('Hidden', ['status' => SupplierStatus::Unpublished, 'facebook_url' => null]);
        $admin = $this->user('admin', 'admin@example.test');
        $publish = fn () => $this->actingAs($admin)->postJson("/api/v1/admin/suppliers/{$supplier->ulid}/publish");

        $this->assertStringContainsString('a Facebook link', $publish()->assertUnprocessable()->getContent());
        $supplier->forceFill(['facebook_url' => 'https://facebook.com/hidden'])->save();
        Location::whereKey($this->town->id)->update(['is_active' => false]);
        $this->assertStringContainsString('an active service area', $publish()->assertUnprocessable()->getContent());
        Location::whereKey($this->town->id)->update(['is_active' => true]);
        $publish()->assertOk();
        $this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertOk();
    }

    public function test_an_old_profile_link_leads_to_the_new_address(): void
    {
        $supplier = $this->supplier('Renamed');
        $owner = $this->member($supplier, 'renamed@example.test');
        $old = $supplier->slug;
        app(SupplierProfileService::class)->update($supplier, $owner, ['slug' => 'new-name']);

        $this->get("/suppliers/{$old}?photo=abc")->assertStatus(301)->assertRedirect('/suppliers/new-name?photo=abc');
        $this->get("/share/suppliers/{$old}")->assertStatus(301)->assertRedirect('/share/suppliers/new-name');
        // The supplier's own bookmark opens the same business, also when it is not the account's first one.
        $first = $this->supplier('First');
        $first->members()->attach($owner->id, ['role' => 'owner', 'accepted_at' => now()]);
        $this->actingAs($owner->fresh())->get("/supplier/{$old}/services?a=1")->assertRedirect('/supplier/new-name/services?a=1');
        $this->get("/supplier/{$old}")->assertRedirect('/supplier/new-name');
        $this->get('/supplier/new-name/services')->assertOk();

        $supplier->fresh()->forceFill(['status' => SupplierStatus::Unpublished])->save();
        $this->get("/suppliers/{$old}")->assertNotFound();
        $this->get('/suppliers/never-existed')->assertNotFound();
    }

    public function test_an_item_in_a_closed_category_can_still_be_corrected(): void
    {
        $supplier = $this->supplier('Two Trades', categories: ['photography', 'catering']);
        $owner = $this->member($supplier, 'two@example.test');
        $base = "/api/v1/supplier/businesses/{$supplier->ulid}";
        $service = $this->actingAs($owner)->postJson("{$base}/services", ['name' => 'Buffet', 'category' => 'catering', 'price_from' => '500'])->assertCreated()->json('data.id');
        $package = $this->postJson("{$base}/packages", ['name' => 'Feast', 'category' => 'catering', 'price_type' => 'fixed', 'price_from' => '500'])->assertCreated()->json('data.id');
        $other = $this->postJson("{$base}/services", ['name' => 'Photos', 'category' => 'photography'])->assertCreated()->json('data.id');
        DB::table('supplier_categories')->where('slug', 'catering')->update(['is_active' => false]);

        $this->patchJson("{$base}/services/{$service}", ['category' => 'catering', 'price_from' => '600'])->assertOk()->assertJsonPath('data.price_from', '600.00');
        $stored = $supplier->services()->where('name', 'Buffet')->sole();
        $stored->forceFill(['specs' => ['min_order' => 50]])->save();
        $this->patchJson("{$base}/services/{$service}", ['category' => 'catering', 'price_from' => '650'])->assertOk();
        $this->assertSame(['min_order' => 50], $stored->fresh()->specs); // left out of the save: kept
        $this->patchJson("{$base}/packages/{$package}", ['category' => 'catering', 'price_type' => 'fixed', 'price_from' => '600'])->assertOk();
        $this->patchJson("{$base}/services/{$other}", ['category' => 'catering'])->assertUnprocessable();
        $this->patchJson("{$base}/services/{$other}", ['price_from' => '-5'])->assertUnprocessable();
    }

    public function test_odd_requests_are_refused_and_many_guests_can_browse(): void
    {
        $supplier = $this->supplier('Lens');
        $this->postJson("/api/v1/suppliers/{$supplier->slug}/inquiries", ['contact_name' => 'Bea', 'contact_email' => ['x'], 'consent' => true])->assertUnprocessable();
        $this->postJson('/login', ['email' => ['x'], 'password' => 'x'])->assertUnprocessable();
        for ($i = 0; $i < 70; $i++) {
            $this->getJson('/api/v1/categories')->assertOk(); // one mobile carrier address, many visitors
        }
    }

    private function category(string $slug): int
    {
        return SupplierCategory::where('slug', $slug)->value('id');
    }

    /** @return array{User, EventRequest, string} */
    private function lead(): array
    {
        $supplier = $this->supplier('Mine Studio');
        $owner = $this->member($supplier, 'owner@example.test');
        $request = $this->submit();

        return [$owner, $request, "/api/v1/supplier/businesses/{$supplier->ulid}/leads/".LeadDistribution::sole()->ulid.'/proposal'];
    }

    /** @return array<string, mixed> */
    private function draft(): array
    {
        return ['title' => 'Coverage', 'valid_until' => now()->addWeek()->toDateString(), 'items' => [['description' => 'Photos', 'quantity' => '1', 'unit_price' => '15000']]];
    }
}
