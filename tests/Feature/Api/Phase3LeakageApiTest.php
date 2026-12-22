<?php

namespace Tests\Feature\Api;

use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\MatchingFixtures;
use Tests\TestCase;

/**
 * WP-3.2 leakage check (NFR-07, BR-170, US-M22-01): every supplier lead endpoint and the supplier's
 * notifications carry no customer contact or ids, no exact budget, nothing about other recipients and
 * nothing from `lead_matches`.
 */
class Phase3LeakageApiTest extends TestCase
{
    use MatchingFixtures, RefreshDatabase;

    private Supplier $mine;

    private User $owner;

    private EventRequest $request;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        $this->customer->profile()->create(['mobile_number' => '09175550123']);
        $this->mine = $this->supplier('Mine Studio');
        $this->owner = $this->member($this->mine, 'owner@example.test');
        $this->supplier('Rival Studio');
        $this->supplier('Excluded Studio', areas: [$this->otherTown->id]);
        $this->request = $this->submit(['budget_total' => 30000]);
    }

    public function test_supplier_lead_endpoints_leak_no_contact_or_other_suppliers(): void
    {
        $lead = LeadDistribution::where('supplier_id', $this->mine->id)->sole();
        $base = "/api/v1/supplier/businesses/{$this->mine->ulid}/leads";
        $this->actingAs($this->owner);
        $responses = [
            $this->getJson($base)->assertOk(),
            $this->getJson("{$base}/{$lead->ulid}")->assertOk(),
            $this->postJson("{$base}/{$lead->ulid}/decline", ['reason' => 'other'])->assertOk(),
            $this->getJson('/api/v1/me/notifications')->assertOk(),
        ];
        $rival = Supplier::where('name', 'Rival Studio')->sole();
        $secrets = [
            'Bea Secret', 'bea-secret@example.test', '09175550123', '30000', '"customer', 'user_id',
            $this->request->ulid, 'Rival Studio', $rival->slug, $rival->ulid, 'Excluded Studio',
            'exclusion_reason', 'rank_position', 'criteria', 'category_rank', 'admin_note', 'consent',
        ];
        foreach ($responses as $response) {
            $json = (string) $response->getContent();
            foreach ($secrets as $secret) {
                $this->assertStringNotContainsString($secret, $json);
            }
        }
    }
}
