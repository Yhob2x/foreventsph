<?php

namespace Tests\Feature\Api;

use App\Enums\EventRequestStatus;
use App\Enums\LeadDistributionStatus;
use App\Enums\SupplierStatus;
use App\Models\AuditLog;
use App\Models\LeadDistribution;
use App\Models\LeadMatch;
use App\Models\Notification;
use App\Models\SubscriptionLimit;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierProposal;
use App\Services\Entitlements\EntitlementService;
use App\Services\EventRequests\LeadMatchingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\MatchingFixtures;
use Tests\TestCase;

/** WP-3.2: lead_matches (BR-156), supplier lead inbox (M22), status transitions, request no longer live. */
class LeadInboxApiTest extends TestCase
{
    use MatchingFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
    }

    private function url(Supplier $supplier, string $suffix = ''): string
    {
        return "/api/v1/supplier/businesses/{$supplier->ulid}/leads{$suffix}";
    }

    /** @return array<string, string|null> supplier name => reason ('selected' when chosen) for one category */
    private function outcomes(string $category): array
    {
        $id = SupplierCategory::where('slug', $category)->value('id');

        return LeadMatch::where('supplier_category_id', $id)->get()
            ->mapWithKeys(fn (LeadMatch $m) => [Supplier::withTrashed()->find($m->supplier_id)->name => $m->is_selected ? 'selected' : $m->exclusion_reason->value])
            ->sortKeys()->all();
    }

    public function test_lead_matches_record_every_candidate_with_its_reason_and_reruns_are_idempotent(): void
    {
        $this->setting(LeadMatchingService::PER_CATEGORY_KEY, 1);
        $this->supplier('Best', ['completeness_score' => 90]);
        $this->supplier('Second', ['completeness_score' => 10]);
        $this->supplier('Other Town', areas: [$this->otherTown->id]);
        $this->supplier('Too Expensive', ['min_package_price' => 36001]);
        $this->package($this->supplier('Too Small'), ['max_guests' => 50]);
        $this->supplier('Draft', ['status' => SupplierStatus::Draft]);
        $this->supplier('Unverified', ['verification_status' => 'not_submitted']);
        $this->supplier('Caterer', categories: ['catering']);

        $request = $this->submit();

        $this->assertSame([
            'Best' => 'selected', 'Draft' => 'not_published', 'Other Town' => 'location', 'Second' => 'cap_reached',
            'Too Expensive' => 'budget', 'Too Small' => 'guests', 'Unverified' => 'not_verified',
        ], $this->outcomes('photography'));
        $best = LeadMatch::where('is_selected', true)->sole();
        $this->assertSame(LeadDistribution::sole()->id, $best->lead_distribution_id);
        $this->assertSame(1, $best->rank_position);
        $this->assertSame(90, $best->criteria['completeness']);
        $this->assertSame(2, LeadMatch::where('exclusion_reason', 'cap_reached')->sole()->rank_position);

        // Run again: same rows, the holder stays selected (unique key + upsert).
        $count = LeadMatch::count();
        app(LeadMatchingService::class)->match($request);
        $this->assertSame($count, LeadMatch::count());
        $this->assertSame('selected', $this->outcomes('photography')['Best']);

        // Rows go with the request (cascade).
        $request->forceDelete();
        $this->assertSame(0, LeadMatch::count());
    }

    public function test_monthly_cap_already_holding_and_entitlement_reasons(): void
    {
        $this->setting(LeadMatchingService::MONTHLY_CAP_KEY, 1);
        $this->supplier('Both', categories: ['photography', 'catering']);
        $this->submit(['categories' => ['photography', 'catering']]);
        // One lead per (request, supplier): selected in one category, already holding in the other.
        $this->assertEqualsCanonicalizing(['selected', 'already_holding'], [$this->outcomes('photography')['Both'], $this->outcomes('catering')['Both']]);

        LeadMatch::query()->delete();
        $this->submit();
        $this->assertSame(['Both' => 'lead_cap'], $this->outcomes('photography'));

        LeadMatch::query()->delete();
        SubscriptionLimit::whereRelation('feature', 'feature_key', 'leads.matching')->update(['value' => 'false']);
        app(EntitlementService::class)->flush();
        $this->submit();
        $this->assertSame(['Both' => 'entitlement'], $this->outcomes('photography'));
    }

    public function test_inbox_lists_only_own_leads_with_limited_fields_and_members_only(): void
    {
        $mine = $this->supplier('Mine');
        $owner = $this->member($mine, 'owner@example.test');
        $theirs = $this->supplier('Theirs', categories: ['catering']);
        $other = $this->member($theirs, 'other@example.test');
        $this->submit(['categories' => ['photography', 'catering'], 'budget_total' => 30000]);

        $response = $this->actingAs($owner)->getJson($this->url($mine))->assertOk()->assertJsonPath('meta.total', 1);
        $lead = $response->json('data.0');
        $this->assertSame(['id', 'status', 'applied', 'category', 'event_type', 'event_date', 'event_time', 'location', 'guest_count', 'budget_band', 'requested_services', 'notes', 'received_at', 'viewed_at', 'responded_at', 'declined_at', 'decline_reason', 'shared_contact', 'contact_hidden', 'thread', 'proposal'], array_keys($lead));
        $this->assertNull($lead['shared_contact']);
        $this->assertNull($lead['event_time']);
        $this->assertSame('delivered', $lead['status']);
        $this->assertSame('Photography', $lead['category']);
        $this->assertSame('City of Kabankalan', $lead['location']);
        $this->assertSame('₱30,000–₱49,999', $lead['budget_band']);
        $this->assertEqualsCanonicalizing(['Photography', 'Catering'], $lead['requested_services']);
        $this->assertSame('SECRET-REQUEST-NOTES', $lead['notes']); // §8.5 allows notes
        $this->assertSame(now()->addMonths(2)->toDateString(), $lead['event_date']);

        // Another supplier's lead is not reachable through mine; non-members get 404.
        $theirLead = LeadDistribution::where('supplier_id', $theirs->id)->sole();
        $this->getJson($this->url($mine, "/{$theirLead->ulid}"))->assertNotFound();
        $this->postJson($this->url($mine, "/{$theirLead->ulid}/decline"))->assertNotFound();
        $this->actingAs($other)->getJson($this->url($mine))->assertNotFound();
        $this->actingAs($this->customer)->getJson($this->url($mine))->assertForbidden();
        $this->actingAs($owner)->getJson($this->url($mine).'?status=bogus')->assertUnprocessable();
    }

    public function test_opening_marks_viewed_once_and_decline_is_free_with_optional_reason(): void
    {
        $mine = $this->supplier('Mine');
        $owner = $this->member($mine, 'owner@example.test');
        $this->submit();
        $lead = LeadDistribution::sole();

        $this->actingAs($owner)->getJson($this->url($mine, "/{$lead->ulid}"))->assertOk()->assertJsonPath('data.status', 'viewed');
        $viewedAt = $lead->fresh()->viewed_at;
        $this->travel(5)->minutes();
        $this->getJson($this->url($mine, "/{$lead->ulid}"))->assertOk()->assertJsonPath('data.status', 'viewed');
        $this->assertEquals($viewedAt, $lead->fresh()->viewed_at);

        $this->postJson($this->url($mine, "/{$lead->ulid}/decline"), ['reason' => 'bogus'])->assertUnprocessable();
        $supplierBefore = $mine->fresh()->toArray();
        $this->postJson($this->url($mine, "/{$lead->ulid}/decline"), ['reason' => 'not_available'])->assertOk()
            ->assertJsonPath('data.status', 'declined')->assertJsonPath('data.decline_reason', 'not_available');
        // No charge, credit or plan change (US-M22-02): the supplier row is untouched.
        $this->assertSame($supplierBefore, $mine->fresh()->toArray());
        $this->assertEquals(['status' => ['before' => 'viewed', 'after' => 'declined']], AuditLog::where('action', 'lead.declined')->sole()->changes);

        // Terminal: no second decline, opening keeps it declined; the filter finds it.
        $this->postJson($this->url($mine, "/{$lead->ulid}/decline"))->assertStatus(409)->assertJsonPath('error.code', 'LEAD_NOT_OPEN');
        $this->getJson($this->url($mine, "/{$lead->ulid}"))->assertJsonPath('data.status', 'declined');
        $this->getJson($this->url($mine).'?status=declined')->assertJsonPath('meta.total', 1);
        $this->getJson($this->url($mine).'?status=delivered')->assertJsonPath('meta.total', 0);

        // The customer sees a count only (never which supplier).
        $this->actingAs($this->customer)->getJson('/api/v1/me/event-requests')
            ->assertJsonPath('data.0.suppliers_found', 1)->assertJsonPath('data.0.suppliers_declined', 1);
    }

    public function test_the_customer_hears_once_when_every_supplier_asked_for_a_service_declined(): void
    {
        [$one, $two] = [$this->supplier('One'), $this->supplier('Two')];
        [$first, $second] = [$this->member($one, 'one@example.test'), $this->member($two, 'two@example.test')];
        $caterer = $this->supplier('Caterer', categories: ['catering']);
        $cook = $this->member($caterer, 'cook@example.test');
        $this->submit(['categories' => ['photography', 'catering']]);
        $lead = fn ($supplier) => LeadDistribution::where('supplier_id', $supplier->id)->sole()->ulid;
        $told = fn () => Notification::where('notifiable_id', $this->customer->id)->where('data->type', 'event_request.all_declined')->get();

        $this->actingAs($first)->postJson($this->url($one, "/{$lead($one)}/decline"))->assertOk();
        $this->assertCount(0, $told()); // the other photographer can still answer
        $this->actingAs($second)->postJson($this->url($two, "/{$lead($two)}/decline"))->assertOk();
        $this->assertStringContainsString('asked for Photography declined', $told()->sole()->data['body']);
        $this->assertStringNotContainsString('Two', $told()->sole()->data['body']);
        $this->actingAs($this->customer)->getJson('/api/v1/me/event-requests')
            ->assertJsonPath('data.0.declined_categories', ['Photography'])->assertJsonPath('data.0.unmatched_categories', []);

        $this->actingAs($cook)->postJson($this->url($caterer, "/{$lead($caterer)}/decline"))->assertOk();
        $this->assertCount(2, $told()); // about catering now, not photography again
        $this->assertStringContainsString('asked for Catering declined', $told()->pluck('data.body')->implode(' '));
    }

    public function test_one_supplier_with_two_requested_services_covers_both(): void
    {
        $both = $this->supplier('Both', categories: ['photography', 'catering']);
        $owner = $this->member($both, 'both@example.test');
        $this->submit(['categories' => ['photography', 'catering']]);

        $this->actingAs($this->customer)->getJson('/api/v1/me/event-requests')
            ->assertJsonPath('data.0.suppliers_found', 1)->assertJsonPath('data.0.unmatched_categories', []);
        $this->assertStringNotContainsString("couldn't find", Notification::where('data->type', 'event_request.matched')->sole()->data['body']);

        // It answers for both services, so its decline leaves both open.
        $this->actingAs($owner)->postJson($this->url($both, '/'.LeadDistribution::sole()->ulid.'/decline'))->assertOk();
        $this->assertStringContainsString('Catering and Photography declined', Notification::where('data->type', 'event_request.all_declined')->sole()->data['body']);
    }

    public function test_leads_expire_when_the_request_is_no_longer_live_and_hide_when_deleted(): void
    {
        $mine = $this->supplier('Mine');
        $owner = $this->member($mine, 'owner@example.test');
        $declinedRequest = $this->submit();
        $cancelled = $this->submit();
        $deleted = $this->submit();
        $declined = LeadDistribution::where('event_request_id', $declinedRequest->id)->sole();
        $this->actingAs($owner)->postJson($this->url($mine, "/{$declined->ulid}/decline"))->assertOk();

        $this->actingAs($this->customer)->postJson("/api/v1/me/event-requests/{$cancelled->ulid}/cancel")->assertOk();
        $this->actingAs($this->customer)->postJson("/api/v1/me/event-requests/{$declinedRequest->ulid}/cancel")->assertOk();
        $lead = LeadDistribution::where('event_request_id', $cancelled->id)->sole();
        $this->assertSame(LeadDistributionStatus::Expired, $lead->status);
        $this->assertSame(LeadDistributionStatus::Declined, $declined->fresh()->status); // a decision is kept

        $this->actingAs($owner)->postJson($this->url($mine, "/{$lead->ulid}/decline"))->assertStatus(409);
        $this->getJson($this->url($mine).'?status=expired')->assertJsonPath('meta.total', 1);

        // Expiry by date (scheduler) and admin close expire leads too.
        $deletedLead = LeadDistribution::where('event_request_id', $deleted->id)->sole();
        $deleted->delete();
        $this->assertSame(LeadDistributionStatus::Expired, $deletedLead->fresh()->status);
        $this->getJson($this->url($mine, "/{$deletedLead->ulid}"))->assertNotFound();
        $this->getJson($this->url($mine))->assertJsonPath('meta.total', 2);

        $live = $this->submit(['event_date' => now()->addDays(3)->toDateString()]);
        $this->travel(5)->days();
        $this->artisan('event-requests:expire')->assertSuccessful();
        $this->assertSame('expired', LeadDistribution::where('event_request_id', $live->id)->sole()->status->value);
    }

    /** WP-3.6: a deletion request ends the customer's live requests at once, not only at the purge 30 days later. */
    public function test_account_deletion_request_cancels_live_requests_and_expires_their_leads_and_proposals(): void
    {
        $mine = $this->supplier('Mine');
        $owner = $this->member($mine, 'owner@example.test');
        $live = $this->submit();
        $done = $this->submit();
        $this->actingAs($this->customer)->postJson("/api/v1/me/event-requests/{$done->ulid}/cancel")->assertOk();
        $lead = LeadDistribution::where('event_request_id', $live->id)->sole();
        $this->actingAs($owner)->putJson($this->url($mine, "/{$lead->ulid}/proposal"), [
            'title' => 'Offer', 'valid_until' => now()->addWeek()->toDateString(), 'items' => [['description' => 'Coverage', 'quantity' => '1', 'unit_price' => '1000']],
        ])->assertOk();
        $this->postJson($this->url($mine, "/{$lead->ulid}/proposal/send"))->assertOk();

        $this->actingAs($this->customer)->deleteJson('/api/v1/me', ['confirm' => true])->assertNoContent();

        $this->assertSame(EventRequestStatus::Cancelled, $live->fresh()->status);
        $this->assertSame(LeadDistributionStatus::Expired, $lead->fresh()->status);
        $this->assertSame('expired', SupplierProposal::where('lead_distribution_id', $lead->id)->sole()->status->value);
        $this->assertSame(EventRequestStatus::Cancelled, $done->fresh()->status);
        $this->actingAs($owner)->getJson($this->url($mine).'?status=expired')->assertJsonPath('meta.total', 2);
        $this->assertSame(0, app(LeadMatchingService::class)->match($live->fresh())); // never matched again
    }

    public function test_admin_detail_shows_lead_matches_and_suppliers_cannot_reach_it(): void
    {
        $this->setting(LeadMatchingService::PER_CATEGORY_KEY, 1);
        $this->supplier('Best', ['completeness_score' => 90]);
        $owner = $this->member($this->supplier('Second'), 'owner@example.test');
        $request = $this->submit();

        $this->actingAs($this->user('admin', 'admin@example.test'))->getJson("/api/v1/admin/event-requests/{$request->ulid}")->assertOk()
            ->assertJsonPath('data.matches.0.supplier.name', 'Best')->assertJsonPath('data.matches.0.is_selected', true)
            ->assertJsonPath('data.matches.1.supplier.name', 'Second')->assertJsonPath('data.matches.1.reason', 'cap_reached')
            ->assertJsonPath('data.matches.1.rank_position', 2);
        $this->actingAs($owner)->getJson("/api/v1/admin/event-requests/{$request->ulid}")->assertForbidden();
    }
}
