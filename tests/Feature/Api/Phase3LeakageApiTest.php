<?php

namespace Tests\Feature\Api;

use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\Supplier;
use App\Models\SupplierProposal;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\MatchingFixtures;
use Tests\TestCase;

/**
 * WP-3.2 leakage check (NFR-07, BR-170, US-M22-01): every supplier lead endpoint and the supplier's
 * notifications carry no customer contact or ids, no exact budget, nothing about other recipients and
 * nothing from `lead_matches`. WP-3.3: the same holds for the proposal endpoints, and the customer's
 * proposal endpoints show the supplier as a public card only. WP-3.4 (contact-harvesting gate): the customer's
 * contact reaches a supplier only after that customer accepted its proposal or shared their contact with it.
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

    public function test_proposal_endpoints_leak_no_customer_contact_or_supplier_private_data(): void
    {
        $this->mine->forceFill(['public_email' => 'studio-private@example.test'])->save();
        $lead = LeadDistribution::where('supplier_id', $this->mine->id)->sole();
        $base = "/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$lead->ulid}/proposal";
        $draft = [
            'title' => 'Coverage', 'valid_until' => now()->addWeek()->toDateString(),
            'items' => [['description' => 'Photos', 'quantity' => 1, 'unit_price' => 1000]],
        ];
        $this->actingAs($this->owner);
        $supplierSide = [
            $this->putJson($base, $draft)->assertOk(),
            $this->postJson("{$base}/send")->assertOk(),
        ];
        $proposal = SupplierProposal::sole();

        $this->actingAs($this->customer);
        $customerSide = [
            $this->getJson("/api/v1/me/event-requests/{$this->request->ulid}/proposals")->assertOk(),
            $this->getJson("/api/v1/me/proposals/{$proposal->ulid}")->assertOk(),
            $this->getJson('/api/v1/me/notifications')->assertOk(),
        ];
        // Other customers and other suppliers cannot reach them.
        $this->actingAs($this->user('customer', 'stranger@example.test'));
        $this->getJson("/api/v1/me/proposals/{$proposal->ulid}")->assertNotFound();
        $this->getJson("/api/v1/me/event-requests/{$this->request->ulid}/proposals")->assertNotFound();
        $rivalOwner = $this->member(Supplier::where('name', 'Rival Studio')->sole(), 'rival@example.test');
        $this->actingAs($rivalOwner)->putJson($base, $draft)->assertNotFound();
        $this->postJson("{$base}/withdraw")->assertNotFound();

        $this->actingAs($this->customer)->postJson("/api/v1/me/proposals/{$proposal->ulid}/decline", ['reason' => 'No, email bea-secret@example.test'])->assertOk();
        $this->actingAs($this->owner);
        $supplierSide[] = $this->getJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$lead->ulid}")->assertOk();
        $supplierSide[] = $this->getJson('/api/v1/me/notifications')->assertOk();

        $customerSecrets = ['Bea Secret', 'bea-secret@example.test', '09175550123', '30000', '"customer', 'user_id', $this->request->ulid, 'admin_note', 'consent'];
        foreach ($supplierSide as $response) {
            foreach ($customerSecrets as $secret) {
                $this->assertStringNotContainsString($secret, (string) $response->getContent());
            }
        }
        $supplierSecrets = ['owner@example.test', 'studio-private@example.test', $this->mine->ulid, $lead->ulid, '"supplier_id', 'lead_distribution', 'created_by', 'Rival Studio', 'category_rank', 'members'];
        foreach ($customerSide as $response) {
            foreach ($supplierSecrets as $secret) {
                $this->assertStringNotContainsString($secret, (string) $response->getContent());
            }
        }
    }

    /** Every supplier-side response for its lead on this request, as one string. */
    private function supplierView(Supplier $supplier, User $owner): string
    {
        $lead = LeadDistribution::where('supplier_id', $supplier->id)->where('event_request_id', $this->request->id)->sole();
        $base = "/api/v1/supplier/businesses/{$supplier->ulid}/leads";
        $this->actingAs($owner);

        return implode("\n", [
            (string) $this->getJson($base)->assertOk()->getContent(),
            (string) $this->getJson("{$base}/{$lead->ulid}")->assertOk()->getContent(),
            (string) $this->getJson('/api/v1/me/notifications')->assertOk()->getContent(),
        ]);
    }

    private function assertSees(bool $expected, Supplier $supplier, User $owner, string $why): void
    {
        $json = $this->supplierView($supplier, $owner);
        foreach (['Bea Secret', 'bea-secret@example.test', '09175550123'] as $secret) {
            $this->assertSame($expected, str_contains($json, $secret), "{$why}: {$supplier->name} ".($expected ? 'should' : 'must not').' see '.$secret);
        }
    }

    private function sendProposal(Supplier $supplier, User $owner): SupplierProposal
    {
        $lead = LeadDistribution::where('supplier_id', $supplier->id)->where('event_request_id', $this->request->id)->sole();
        $url = "/api/v1/supplier/businesses/{$supplier->ulid}/leads/{$lead->ulid}/proposal";
        $this->actingAs($owner)->putJson($url, ['title' => 'Coverage', 'valid_until' => now()->addWeek()->toDateString(),
            'items' => [['description' => 'Photos', 'quantity' => 1, 'unit_price' => 1000]]])->assertOk();
        $this->postJson("{$url}/send")->assertOk();

        return SupplierProposal::where('supplier_id', $supplier->id)->latest('id')->firstOrFail();
    }

    public function test_contact_reaches_only_the_supplier_the_customer_chose(): void
    {
        $rival = Supplier::where('name', 'Rival Studio')->sole();
        $rivalOwner = $this->member($rival, 'rival@example.test');

        // Sending a proposal alone reveals nothing (BR-171, US-M22-03).
        $mineProposal = $this->sendProposal($this->mine, $this->owner);
        $this->sendProposal($rival, $rivalOwner);
        $this->assertSees(false, $this->mine, $this->owner, 'after sending');
        $this->assertSees(false, $rival, $rivalOwner, 'after sending');

        // A refused accept (no consent) reveals nothing.
        $this->actingAs($this->customer)->postJson("/api/v1/me/proposals/{$mineProposal->ulid}/accept")->assertUnprocessable();
        $this->assertSees(false, $this->mine, $this->owner, 'without consent');

        // Accept → that supplier only; the rival on the same request never sees it.
        $this->actingAs($this->customer)->postJson("/api/v1/me/proposals/{$mineProposal->ulid}/accept", ['consent' => true])->assertOk();
        $this->assertSees(true, $this->mine, $this->owner, 'after accept');
        $this->assertSees(false, $rival, $rivalOwner, 'after another supplier was accepted');

        // The share is recorded with the consent wording version and time.
        $lead = LeadDistribution::where('supplier_id', $this->mine->id)->sole();
        $this->assertNotNull($lead->contact_shared_at);
        $this->assertNotNull($lead->contact_share_consent_text_id);

        // The customer's proposal list still carries no supplier-private data or internal ids.
        $customerJson = (string) $this->actingAs($this->customer)->getJson("/api/v1/me/event-requests/{$this->request->ulid}/proposals")->assertOk()->getContent();
        foreach (['owner@example.test', 'rival@example.test', $lead->ulid, '"supplier_id', 'consent_text', '09175550123'] as $secret) {
            $this->assertStringNotContainsString($secret, $customerJson);
        }
    }

    public function test_declined_and_expired_leads_never_reveal(): void
    {
        $rival = Supplier::where('name', 'Rival Studio')->sole();
        $rivalOwner = $this->member($rival, 'rival@example.test');
        $lead = LeadDistribution::where('supplier_id', $this->mine->id)->sole();
        $this->actingAs($this->owner)->postJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$lead->ulid}/decline")->assertOk();
        $share = fn (Supplier $supplier) => $this->actingAs($this->customer)
            ->postJson("/api/v1/me/event-requests/{$this->request->ulid}/share-contact", ['consent' => true, 'supplier' => $supplier->slug]);
        $share($this->mine)->assertStatus(409);
        $this->assertSees(false, $this->mine, $this->owner, 'declined lead');

        $this->request->forceFill(['status' => 'cancelled'])->save();
        $share($rival)->assertStatus(409);
        $this->assertSees(false, $rival, $rivalOwner, 'expired lead');
    }

    /** WP-3.6 matrix: after an accept, notices and both exports carry no contact; a suspended customer's contact hides. */
    public function test_after_a_share_notices_and_exports_carry_no_contact_and_suspension_hides_it(): void
    {
        $proposal = $this->sendProposal($this->mine, $this->owner);
        $this->actingAs($this->customer)->postJson("/api/v1/me/proposals/{$proposal->ulid}/accept", ['consent' => true])->assertOk();
        $this->assertSees(true, $this->mine, $this->owner, 'after accept');

        $this->actingAs($this->owner);
        foreach (['/api/v1/me/notifications', '/api/v1/me/export'] as $url) {
            $json = (string) $this->getJson($url)->assertOk()->getContent();
            foreach (['Bea Secret', 'bea-secret@example.test', '09175550123', 'SECRET-REQUEST-NOTES'] as $secret) {
                $this->assertStringNotContainsString($secret, $json, "supplier {$url}");
            }
        }
        $customerExport = (string) $this->actingAs($this->customer)->getJson('/api/v1/me/export')->assertOk()->getContent();
        foreach (['owner@example.test', $this->mine->ulid, 'Rival Studio'] as $secret) {
            $this->assertStringNotContainsString($secret, $customerExport, 'customer export');
        }

        $this->customer->forceFill(['status' => 'suspended'])->save();
        $this->assertSees(false, $this->mine, $this->owner, 'customer suspended');
    }
}
