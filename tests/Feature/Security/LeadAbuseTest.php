<?php

namespace Tests\Feature\Security;

use App\Models\LeadDistribution;
use App\Models\SupplierProposal;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

class LeadAbuseTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
    }

    public function test_an_offer_cannot_be_changed_after_it_was_sent_or_accepted_and_its_total_is_the_servers(): void
    {
        $supplier = $this->supplier('Lens');
        $owner = $this->member($supplier, 'lens@example.test');
        $request = $this->submit();
        $lead = LeadDistribution::where('event_request_id', $request->id)->sole();
        $url = "/api/v1/supplier/businesses/{$supplier->ulid}/leads/{$lead->ulid}/proposal";
        $offer = fn (mixed $price, mixed $quantity = 2) => ['title' => 'Coverage', 'valid_until' => now()->addWeek()->toDateString(),
            'total_amount' => '1.00', 'status' => 'accepted', 'items' => [['description' => 'Photos', 'quantity' => $quantity, 'unit_price' => $price, 'line_total' => '1.00']]];

        $this->actingAs($owner);
        foreach (['-1', '1e5', 'NaN', 'INF', '0.001', '99999999999'] as $odd) {
            $this->putJson($url, $offer($odd))->assertUnprocessable();
            $this->putJson($url, $offer('10', $odd))->assertUnprocessable();
        }
        $this->putJson($url, $offer('1000'))->assertOk();
        $proposal = SupplierProposal::sole();
        $this->assertSame(['2000.00', 'draft'], [(string) $proposal->total_amount, $proposal->status->value]);

        // A draft is not visible to accept, a sent one is frozen, an accepted one too.
        $this->actingAs($this->customer)->postJson("/api/v1/me/proposals/{$proposal->ulid}/accept", ['consent' => true])->assertNotFound();
        $this->actingAs($owner)->postJson("{$url}/send")->assertOk();
        $this->putJson($url, $offer('9000'))->assertStatus(409);
        $this->actingAs($this->customer)->postJson("/api/v1/me/proposals/{$proposal->ulid}/accept", ['consent' => true])->assertOk();
        $this->postJson("/api/v1/me/proposals/{$proposal->ulid}/decline")->assertStatus(409);
        $this->actingAs($owner)->putJson($url, $offer('9000'))->assertStatus(409);
        $this->assertSame('2000.00', (string) $proposal->fresh()->total_amount);

        // Backing out (BR-187) is no way to raise an accepted price: a new offer waits for the customer, and the old one keeps its total.
        $this->postJson("{$url}/withdraw")->assertOk();
        $this->putJson($url, $offer('9000'))->assertOk();
        $this->postJson("{$url}/send")->assertOk()->assertJsonPath('data.proposal.status', 'sent')->assertJsonPath('data.shared_contact', null);
        $this->assertSame(['2000.00', 'withdrawn'], [(string) $proposal->fresh()->total_amount, $proposal->fresh()->status->value]);
    }

    public function test_odd_plan_amounts_are_refused(): void
    {
        $plan = $this->plan();
        foreach (['-1', '1e5', 'NaN', 'INF', '0.001', '99999999999'] as $odd) {
            $this->postJson($this->on($plan, '/payments'), ['description' => 'Deposit', 'amount' => $odd, 'paid_on' => '2026-12-01'])->assertUnprocessable();
            $this->postJson($this->on($plan, '/budget-items'), ['name' => 'Food', 'planned_amount' => $odd])->assertUnprocessable();
            $this->patchJson($this->on($plan), ['budget_total' => $odd])->assertUnprocessable();
        }
        $this->postJson($this->on($plan, '/payments'), ['description' => 'Deposit', 'amount' => '0', 'paid_on' => '2026-12-01'])->assertUnprocessable();
    }
}
