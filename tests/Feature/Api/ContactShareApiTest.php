<?php

namespace Tests\Feature\Api;

use App\Enums\EventRequestStatus;
use App\Enums\ProposalStatus;
use App\Enums\SupplierStatus;
use App\Models\AuditLog;
use App\Models\ConsentText;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\Notification;
use App\Models\Supplier;
use App\Models\SupplierProposal;
use App\Models\User;
use App\Services\Proposals\ContactShareService;
use App\Support\LocalDate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\MatchingFixtures;
use Tests\TestCase;

/** WP-3.4 (M24, §8.5, §9.4): accept a proposal, "Share my contact", supplier contact visibility, export, purge. */
class ContactShareApiTest extends TestCase
{
    use MatchingFixtures, RefreshDatabase;

    private Supplier $mine;

    private User $owner;

    private Supplier $rival;

    private User $rivalOwner;

    private EventRequest $request;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        $this->customer->profile()->create(['mobile_number' => '09175550123']);
        $this->mine = $this->supplier('Mine Studio');
        $this->owner = $this->member($this->mine, 'owner@example.test');
        $this->rival = $this->supplier('Rival Studio');
        $this->rivalOwner = $this->member($this->rival, 'rival@example.test');
        $this->request = $this->submit();
    }

    private function lead(Supplier $supplier): LeadDistribution
    {
        return LeadDistribution::where('supplier_id', $supplier->id)->where('event_request_id', $this->request->id)->sole();
    }

    private function send(Supplier $supplier, User $owner, ?string $validUntil = null): SupplierProposal
    {
        $url = "/api/v1/supplier/businesses/{$supplier->ulid}/leads/{$this->lead($supplier)->ulid}/proposal";
        $this->actingAs($owner)->putJson($url, [
            'title' => 'Coverage', 'valid_until' => $validUntil ?? now()->addWeek()->toDateString(),
            'items' => [['description' => 'Photos', 'quantity' => 1, 'unit_price' => 1000]],
        ])->assertOk();
        $this->postJson("{$url}/send")->assertOk();

        return SupplierProposal::where('supplier_id', $supplier->id)->latest('id')->firstOrFail();
    }

    private function accept(SupplierProposal $proposal, array $body = ['consent' => true])
    {
        return $this->actingAs($this->customer)->postJson("/api/v1/me/proposals/{$proposal->ulid}/accept", $body);
    }

    private function share(Supplier $supplier, array $body = ['consent' => true])
    {
        return $this->actingAs($this->customer)->postJson("/api/v1/me/event-requests/{$this->request->ulid}/share-contact", $body + ['supplier' => $supplier->slug]);
    }

    private function contactSeenBy(Supplier $supplier, User $owner): ?array
    {
        return $this->actingAs($owner)->getJson("/api/v1/supplier/businesses/{$supplier->ulid}/leads/{$this->lead($supplier)->ulid}")
            ->assertOk()->json('data.shared_contact');
    }

    public function test_accepting_needs_consent_then_records_the_share_and_reveals_contact_to_that_supplier_only(): void
    {
        $proposal = $this->send($this->mine, $this->owner);
        $this->send($this->rival, $this->rivalOwner);

        $this->accept($proposal, [])->assertUnprocessable()->assertJsonValidationErrors('consent', 'error.details');
        $this->assertNull($this->contactSeenBy($this->mine, $this->owner));

        $this->accept($proposal)->assertOk()
            ->assertJsonPath('data.status', 'accepted')
            ->assertJsonPath('data.can_accept', false)
            ->assertJsonPath('data.can_decline', false);
        $this->assertNotNull($proposal->fresh()->accepted_at);

        $lead = $this->lead($this->mine);
        $this->assertSame('proposal_accepted', $lead->contact_shared_via->value);
        $this->assertSame($this->customer->id, $lead->contact_shared_by_user_id);
        $this->assertSame(ConsentText::current(ContactShareService::CONSENT_KEY)->value('id'), $lead->contact_share_consent_text_id);
        $this->assertNotNull($lead->contact_shared_at);

        $this->assertSame(['name' => 'Bea Secret', 'email' => 'bea-secret@example.test', 'mobile' => '09175550123'],
            array_intersect_key($this->contactSeenBy($this->mine, $this->owner), array_flip(['name', 'email', 'mobile'])));
        $this->assertNull($this->contactSeenBy($this->rival, $this->rivalOwner));

        $audit = AuditLog::where('action', 'lead.contact_shared')->sole();
        $this->assertStringNotContainsString('bea-secret', json_encode($audit->toArray()));
        $this->assertTrue(AuditLog::where('action', 'proposal.accepted')->exists());

        // In-app notice to the supplier, without contact data.
        $notice = Notification::where('notifiable_id', $this->owner->id)->where('data->type', 'proposal.accepted')->sole();
        $this->assertStringContainsString('shared their contact details', $notice->data['body']);
        $this->assertSame("/supplier/leads?business={$this->mine->ulid}&lead={$lead->ulid}", $notice->data['link']);
        foreach (['Bea Secret', 'bea-secret@example.test', '09175550123'] as $secret) {
            $this->assertStringNotContainsString($secret, json_encode($notice->data));
        }
        $this->assertSame(0, Notification::where('notifiable_id', $this->rivalOwner->id)->where('data->type', 'proposal.accepted')->count());
    }

    public function test_accept_state_validity_and_live_request_rules(): void
    {
        $proposal = $this->send($this->mine, $this->owner);

        // Declined → refused.
        $this->actingAs($this->customer)->postJson("/api/v1/me/proposals/{$proposal->ulid}/decline")->assertOk();
        $this->accept($proposal)->assertStatus(409)->assertJsonPath('error.code', 'PROPOSAL_NOT_PENDING');
        $this->assertNull($this->lead($this->mine)->contact_shared_at);

        // Past its validity date (before the daily expiry job ran) → refused.
        $late = $this->send($this->rival, $this->rivalOwner, LocalDate::today());
        $this->travel(1)->days();
        $this->accept($late)->assertStatus(409)->assertJsonPath('error.code', 'PROPOSAL_EXPIRED');
        $this->travelBack();

        // Request no longer live (BR-189): proposals expire with it and cannot be accepted.
        $third = $this->supplier('Third Studio');
        $thirdOwner = $this->member($third, 'third@example.test');
        $this->request = $this->submit();
        $open = $this->send($third, $thirdOwner);
        $this->request->forceFill(['status' => EventRequestStatus::Cancelled])->save();
        $this->accept($open)->assertStatus(409);
        $this->assertSame(ProposalStatus::Expired, $open->fresh()->status);

        // Another customer's proposal is a 404; a draft is never acceptable.
        $this->actingAs($this->user('customer', 'stranger@example.test'))
            ->postJson("/api/v1/me/proposals/{$open->ulid}/accept", ['consent' => true])->assertNotFound();
    }

    public function test_br_188_one_accepted_proposal_per_service(): void
    {
        $first = $this->send($this->mine, $this->owner);
        $second = $this->send($this->rival, $this->rivalOwner);
        $this->accept($first)->assertOk();

        $this->actingAs($this->customer)->getJson("/api/v1/me/proposals/{$second->ulid}")->assertOk()->assertJsonPath('data.can_accept', false);
        $this->accept($second)->assertStatus(409)->assertJsonPath('error.code', 'CATEGORY_ALREADY_ACCEPTED');
        $this->assertSame(ProposalStatus::Viewed, $second->fresh()->status);
        $this->assertNull($this->contactSeenBy($this->rival, $this->rivalOwner));

        // The accepted supplier leaves foreventsPh: the service is free again.
        $this->mine->delete();
        $this->actingAs($this->customer)->getJson("/api/v1/me/proposals/{$second->ulid}")->assertOk()->assertJsonPath('data.can_accept', true);
        $this->getJson("/api/v1/me/event-requests/{$this->request->ulid}/proposals")->assertOk()->assertJsonPath('data.0.can_accept', true);
        $this->accept($second)->assertOk();
    }

    public function test_br_187_a_supplier_that_backs_out_frees_the_service_and_loses_the_contact(): void
    {
        $proposal = $this->send($this->mine, $this->owner);
        $second = $this->send($this->rival, $this->rivalOwner);
        $this->accept($proposal)->assertOk();
        $this->assertNotNull($this->contactSeenBy($this->mine, $this->owner));

        $this->actingAs($this->owner)->postJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$this->lead($this->mine)->ulid}/proposal/withdraw")
            ->assertOk()->assertJsonPath('data.proposal.status', 'withdrawn')->assertJsonPath('data.status', 'viewed')->assertJsonPath('data.shared_contact', null);
        $this->assertNull($this->contactSeenBy($this->mine, $this->owner));
        $notice = Notification::where('notifiable_id', $this->customer->id)->where('data->type', 'proposal.backed_out')->sole();
        $this->assertStringContainsString('Mine Studio withdrew the proposal you accepted. You can accept another', $notice->data['body']);
        $this->actingAs($this->customer)->getJson("/api/v1/me/proposals/{$proposal->ulid}")->assertOk()
            ->assertJsonPath('data.status', 'withdrawn')->assertJsonPath('data.contact_shared_at', null);
        $this->accept($second)->assertOk();
    }

    public function test_br_187_a_new_offer_after_backing_out_shows_the_contact_only_once_accepted(): void
    {
        $this->accept($this->send($this->mine, $this->owner))->assertOk();
        $this->actingAs($this->owner)->postJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$this->lead($this->mine)->ulid}/proposal/withdraw")->assertOk();

        $again = $this->send($this->mine, $this->owner);
        $this->assertNull($this->contactSeenBy($this->mine, $this->owner));
        $this->accept($again)->assertOk();
        $this->assertSame('Bea Secret', $this->contactSeenBy($this->mine, $this->owner)['name']);
    }

    public function test_br_187_an_accepted_proposal_stands_after_the_event_and_never_expires(): void
    {
        $proposal = $this->send($this->mine, $this->owner);
        $this->accept($proposal)->assertOk();

        $this->travel(30)->days();
        $this->artisan('proposals:expire')->assertSuccessful();
        $this->assertSame(ProposalStatus::Accepted, $proposal->fresh()->status);

        $this->travel(3)->months();
        $this->actingAs($this->owner)->postJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$this->lead($this->mine)->ulid}/proposal/withdraw")
            ->assertStatus(409)->assertJsonPath('error.code', 'PROPOSAL_ACCEPTED');
        $this->assertSame(ProposalStatus::Accepted, $proposal->fresh()->status);
    }

    public function test_share_my_contact_without_accepting(): void
    {
        $proposal = $this->send($this->mine, $this->owner);

        $this->share($this->mine, [])->assertUnprocessable()->assertJsonValidationErrors('consent', 'error.details');
        $this->share($this->mine)->assertOk()->assertJsonPath('data.supplier', $this->mine->slug);

        $lead = $this->lead($this->mine);
        $this->assertSame('customer_shared', $lead->contact_shared_via->value);
        $this->assertNotNull($lead->contact_share_consent_text_id);
        $this->assertSame(ProposalStatus::Sent, $proposal->fresh()->status);
        $this->assertSame('Bea Secret', $this->contactSeenBy($this->mine, $this->owner)['name']);
        $this->assertNull($this->contactSeenBy($this->rival, $this->rivalOwner));
        $this->assertSame(1, Notification::where('notifiable_id', $this->owner->id)->where('data->type', 'lead.contact_shared')->count());
        $this->assertSame("/supplier/leads?business={$this->mine->ulid}&lead={$lead->ulid}", Notification::where('notifiable_id', $this->owner->id)->where('data->type', 'lead.contact_shared')->sole()->data['link']);

        // Sharing again keeps the first consent record; accepting later keeps it too.
        $at = $lead->contact_shared_at;
        $this->travel(1)->hours();
        $this->share($this->mine)->assertOk();
        $this->accept($proposal)->assertOk();
        $this->assertEquals($at, $this->lead($this->mine)->contact_shared_at);
        $this->assertSame('customer_shared', $this->lead($this->mine)->contact_shared_via->value);
        $this->assertSame(1, AuditLog::where('action', 'lead.contact_shared')->count());

        // Even without a proposal, a supplier holding a live lead can be chosen (REQ-M24-03).
        $this->share($this->rival)->assertOk();
        $this->assertNotNull($this->contactSeenBy($this->rival, $this->rivalOwner));
    }

    public function test_share_refused_for_unknown_declined_or_expired_leads_and_other_customers(): void
    {
        $outsider = $this->supplier('Excluded Studio', areas: [$this->otherTown->id]);
        $this->share($outsider)->assertUnprocessable()->assertJsonValidationErrors('supplier', 'error.details');
        $this->share($this->mine, ['supplier' => 'no-such-supplier'])->assertUnprocessable();

        $this->actingAs($this->owner)->postJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$this->lead($this->mine)->ulid}/decline")->assertOk();
        $this->share($this->mine)->assertStatus(409)->assertJsonPath('error.code', 'LEAD_NOT_OPEN');
        $this->assertNull($this->contactSeenBy($this->mine, $this->owner));

        $this->request->forceFill(['status' => EventRequestStatus::Cancelled])->save();
        $this->share($this->rival)->assertStatus(409);
        $this->assertNull($this->contactSeenBy($this->rival, $this->rivalOwner));

        $this->actingAs($this->user('customer', 'stranger@example.test'))
            ->postJson("/api/v1/me/event-requests/{$this->request->ulid}/share-contact", ['consent' => true, 'supplier' => $this->rival->slug])->assertNotFound();
        $this->assertSame(0, LeadDistribution::whereNotNull('contact_shared_at')->count());
    }

    public function test_export_lists_contact_shares(): void
    {
        $this->send($this->mine, $this->owner);
        $this->share($this->mine)->assertOk();

        $this->actingAs($this->customer)->getJson('/api/v1/me/export')->assertOk()
            ->assertJsonPath('data.contact_shares.0.supplier', 'Mine Studio')
            ->assertJsonPath('data.contact_shares.0.reason', 'customer_shared')
            ->assertJsonPath('data.contact_shares.0.event_request_id', $this->request->ulid)
            ->assertJsonPath('data.contact_shares.0.consent_version', 'draft-v1')
            ->assertJsonCount(1, 'data.contact_shares');
    }

    public function test_deletion_hides_the_contact_and_the_purge_removes_the_share(): void
    {
        $this->send($this->mine, $this->owner);
        $this->share($this->mine)->assertOk();
        $this->assertNotNull($this->contactSeenBy($this->mine, $this->owner));

        $this->actingAs($this->customer)->deleteJson('/api/v1/me', ['confirm' => true])->assertNoContent();
        $this->assertNull($this->contactSeenBy($this->mine, $this->owner));

        $this->travel(31)->days();
        $this->artisan('account:purge-deleted')->assertSuccessful();
        $this->assertSame(0, LeadDistribution::whereNotNull('contact_shared_at')->count());
        $this->actingAs($this->owner)->getJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads")->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_a_suspended_supplier_cannot_send_proposals_or_receive_contact_but_keeps_reading_leads(): void
    {
        $proposal = $this->send($this->mine, $this->owner);
        foreach ([$this->mine, $this->rival] as $supplier) {
            $supplier->forceFill(['status' => SupplierStatus::Suspended])->save();
        }

        $this->accept($proposal)->assertStatus(409)->assertJsonPath('error.code', 'SUPPLIER_UNAVAILABLE');
        $this->share($this->rival)->assertStatus(409)->assertJsonPath('error.code', 'SUPPLIER_UNAVAILABLE');
        $this->assertSame(0, LeadDistribution::whereNotNull('contact_shared_at')->count());
        $this->assertNotSame(ProposalStatus::Accepted, $proposal->fresh()->status);
        $this->actingAs($this->customer)->getJson("/api/v1/me/proposals/{$proposal->ulid}")->assertOk()
            ->assertJsonPath('data.can_accept', false)->assertJsonPath('data.can_share_contact', false);

        $url = "/api/v1/supplier/businesses/{$this->rival->ulid}/leads/{$this->lead($this->rival)->ulid}/proposal";
        $this->actingAs($this->rivalOwner)->putJson($url, [
            'title' => 'Coverage', 'valid_until' => now()->addWeek()->toDateString(),
            'items' => [['description' => 'Photos', 'quantity' => 1, 'unit_price' => 1000]],
        ])->assertStatus(409)->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');
        $this->assertNull($this->contactSeenBy($this->rival, $this->rivalOwner));
    }

    public function test_a_suspended_supplier_no_longer_sees_contact_shared_before(): void
    {
        $this->accept($this->send($this->mine, $this->owner))->assertOk();
        $this->assertSame('09175550123', $this->contactSeenBy($this->mine, $this->owner)['mobile']);

        $this->mine->forceFill(['status' => SupplierStatus::Suspended])->save();
        $this->assertNull($this->contactSeenBy($this->mine, $this->owner));
        $list = $this->getJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads")->assertOk()->assertJsonPath('data.0.contact_hidden', true);
        $this->assertStringNotContainsString($this->customer->email, (string) $list->getContent());

        $this->mine->forceFill(['status' => SupplierStatus::Unpublished])->save(); // reinstated
        $this->assertSame('09175550123', $this->contactSeenBy($this->mine, $this->owner)['mobile']);
    }

    public function test_a_draft_written_before_suspension_cannot_be_sent(): void
    {
        $url = "/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$this->lead($this->mine)->ulid}/proposal";
        $this->actingAs($this->owner)->putJson($url, [
            'title' => 'Coverage', 'valid_until' => now()->addWeek()->toDateString(),
            'items' => [['description' => 'Photos', 'quantity' => 1, 'unit_price' => 1000]],
        ])->assertOk();
        $this->mine->forceFill(['status' => SupplierStatus::Suspended])->save();

        $this->postJson("{$url}/send")->assertStatus(409)->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');
    }
}
