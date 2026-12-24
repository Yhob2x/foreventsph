<?php

namespace Tests\Feature\Api;

use App\Models\EventPlan;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\Supplier;
use App\Models\SupplierProposal;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/** Event requests sent from a plan, and what a proposal says since WP-6.6. */
class EventPlanProposalApiTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    private Supplier $studio;

    private User $studioOwner;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        $this->studio = $this->supplier('Mine Studio');
        $this->studioOwner = $this->member($this->studio, 'studio@example.test');
    }

    private function url(EventRequest $request, string $suffix = ''): string
    {
        $lead = LeadDistribution::query()->where('event_request_id', $request->id)->where('supplier_id', $this->studio->id)->sole();

        return "/api/v1/supplier/businesses/{$this->studio->ulid}/leads/{$lead->ulid}/proposal{$suffix}";
    }

    /** @return array<string, mixed> */
    private function offer(array $more = []): array
    {
        return $more + [
            'title' => 'Wedding coverage', 'valid_until' => now()->addWeek()->toDateString(),
            'items' => [['description' => 'Photo coverage', 'quantity' => '1', 'unit_price' => '15000']],
        ];
    }

    public function test_a_request_from_a_plan_is_listed_there_for_its_sender_only(): void
    {
        $plan = $this->plan();
        $from = $this->submit(['plan' => $plan->ulid]);
        $this->submit();
        $list = "/api/v1/me/event-requests?plan={$plan->ulid}";
        $this->getJson($list)->assertOk()->assertJsonPath('data.*.id', [$from->ulid]);
        $this->getJson('/api/v1/me/event-requests')->assertJsonCount(2, 'data');

        // Another planner sees neither the request nor, below, its proposals.
        $editor = $this->planMember($plan, 'editor', 'editor@example.test');
        $this->actingAs($editor)->getJson($list)->assertOk()->assertJsonCount(0, 'data');
        $this->getJson("/api/v1/me/event-requests/{$from->ulid}/proposals")->assertNotFound();

        // The supplier is not told about the plan.
        $this->actingAs($this->studioOwner);
        $lead = $this->getJson("/api/v1/supplier/businesses/{$this->studio->ulid}/leads")->assertOk()->content();
        $this->assertStringNotContainsString($plan->ulid, $lead);
        $this->assertStringNotContainsString('Our garden wedding', $lead);
    }

    public function test_only_people_who_can_edit_a_plan_send_a_request_from_it(): void
    {
        $plan = $this->plan();
        $viewer = $this->planMember($plan, 'viewer', 'viewer@example.test');
        $body = ['plan' => $plan->ulid, 'categories' => ['photography'], 'event_type' => 'wedding', 'event_date' => now()->addMonths(2)->toDateString(), 'location' => 'kabankalan-city', 'guest_count' => 10, 'consent' => true];
        foreach ([$viewer, $this->user('customer', 'stranger@example.test')] as $person) {
            $this->actingAs($person)->postJson('/api/v1/me/event-requests', $body)->assertUnprocessable()->assertJsonValidationErrors('plan', 'error.details');
        }
        $this->assertSame(0, EventRequest::count());
    }

    public function test_the_request_stays_when_its_plan_is_erased(): void
    {
        $plan = $this->plan();
        $request = $this->submit(['plan' => $plan->ulid]);
        $plan->forceDelete();
        $this->assertNull($request->refresh()->event_plan_id);
    }

    public function test_a_proposal_says_what_is_excluded_the_date_and_past_work(): void
    {
        $request = $this->submit();
        [$first, $second, $hidden] = [$this->photoOf($this->studio), $this->photoOf($this->studio), $this->photoOf($this->studio)];
        $hidden->forceFill(['visibility' => 'hidden'])->save();
        $foreign = $this->photoOf($this->supplier('Rival', categories: ['catering']));
        $this->actingAs($this->studioOwner);
        foreach ([[$hidden->ulid], [$foreign->ulid], ['nope'], array_fill(0, 7, $first->ulid)] as $photos) {
            $this->putJson($this->url($request), $this->offer(['photos' => $photos]))->assertUnprocessable();
        }
        $this->putJson($this->url($request), $this->offer(['availability' => 'booked']))->assertUnprocessable();
        $this->assertSame(0, SupplierProposal::count());

        $this->putJson($this->url($request), $this->offer(['exclusions' => 'Travel outside Kabankalan', 'availability' => 'available', 'photos' => [$second->ulid, $first->ulid]]))->assertOk()
            ->assertJsonPath('data.proposal.exclusions', 'Travel outside Kabankalan')->assertJsonPath('data.proposal.availability', 'available')->assertJsonPath('data.proposal.photos', [$second->ulid, $first->ulid]);
        $this->postJson($this->url($request, '/send'))->assertOk();

        $list = "/api/v1/me/event-requests/{$request->ulid}/proposals";
        $id = $this->actingAs($this->customer)->getJson($list)->assertOk()
            ->assertJsonPath('data.0.exclusions', 'Travel outside Kabankalan')->assertJsonPath('data.0.availability', 'available')->assertJsonPath('data.0.photos.*.id', [$second->ulid, $first->ulid])->json('data.0.id');
        // A photo taken down later is gone from the proposal as well, on every answer.
        $second->forceFill(['visibility' => 'hidden'])->save();
        $this->getJson("/api/v1/me/proposals/{$id}")->assertJsonPath('data.photos.*.id', [$first->ulid]);
        $this->postJson("/api/v1/me/proposals/{$id}/accept", ['consent' => true])->assertOk()->assertJsonPath('data.photos.*.id', [$first->ulid]);
    }

    public function test_a_proposal_without_the_new_answers_still_works(): void
    {
        $request = $this->submit();
        $this->actingAs($this->studioOwner)->putJson($this->url($request), $this->offer())->assertOk()
            ->assertJsonPath('data.proposal.availability', null)->assertJsonPath('data.proposal.exclusions', null)->assertJsonPath('data.proposal.photos', []);
    }

    public function test_the_yearly_purge_also_cuts_the_link_to_the_plan(): void
    {
        $plan = $this->plan();
        $request = $this->submit(['plan' => $plan->ulid]);
        $this->actingAs($this->studioOwner)->putJson($this->url($request), $this->offer(['exclusions' => 'PRIVATE']))->assertOk();
        $this->travel(15)->months();
        $this->artisan('event-requests:expire')->assertSuccessful();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->assertNull($request->refresh()->event_plan_id);
        $this->assertNull(SupplierProposal::sole()->exclusions);
        $this->assertSame(1, EventPlan::count());
    }
}
