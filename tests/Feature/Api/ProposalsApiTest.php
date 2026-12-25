<?php

namespace Tests\Feature\Api;

use App\Enums\ProposalStatus;
use App\Models\AuditLog;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\Notification;
use App\Models\ProposalItem;
use App\Models\Supplier;
use App\Models\SupplierProposal;
use App\Models\User;
use App\Support\LocalDate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\MatchingFixtures;
use Tests\TestCase;

/** WP-3.3 (M23, §9.4): proposal drafts, send, withdraw, expiry, customer list/detail/decline, masking. */
class ProposalsApiTest extends TestCase
{
    use MatchingFixtures, RefreshDatabase;

    private Supplier $mine;

    private User $owner;

    private EventRequest $request;

    private LeadDistribution $lead;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        $this->mine = $this->supplier('Mine Studio');
        $this->owner = $this->member($this->mine, 'owner@example.test');
        $this->request = $this->submit(['notes' => 'Garden party, 150 guests. Text me at 0917 555 0123 or bea@example.com']);
        $this->lead = LeadDistribution::where('supplier_id', $this->mine->id)->sole();
    }

    private function url(string $suffix = ''): string
    {
        return "/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$this->lead->ulid}/proposal{$suffix}";
    }

    /** @return array<string, mixed> */
    private function draft(array $overrides = []): array
    {
        return array_merge([
            'title' => 'Birthday coverage',
            'summary' => 'Six hours, two shooters.',
            'valid_until' => now()->addWeek()->toDateString(),
            'terms_note' => '50% down payment, paid directly to us.',
            'items' => [
                ['description' => 'Photo coverage', 'quantity' => '1', 'unit_price' => '15000.50', 'line_total' => '1'],
                ['description' => 'Prints', 'quantity' => '2.5', 'unit_price' => '333.33'],
            ],
            'total_amount' => '1.00',
        ], $overrides);
    }

    private function sent(): SupplierProposal
    {
        $this->actingAs($this->owner)->putJson($this->url(), $this->draft())->assertOk();
        $this->postJson($this->url('/send'))->assertOk();

        return SupplierProposal::latest('id')->firstOrFail();
    }

    public function test_lead_notes_mask_contact_details_but_keep_the_stored_text(): void
    {
        $this->actingAs($this->owner)->getJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$this->lead->ulid}")->assertOk()
            ->assertJsonPath('data.notes', 'Garden party, 150 guests. Text me at [contact removed] or [contact removed]');
        $this->assertStringContainsString('0917 555 0123', $this->request->fresh()->notes);
    }

    public function test_draft_totals_are_computed_on_the_server_and_items_are_replaced(): void
    {
        $response = $this->actingAs($this->owner)->putJson($this->url(), $this->draft())->assertOk();
        $response->assertJsonPath('data.proposal.status', 'draft')
            ->assertJsonPath('data.proposal.total_amount', '15833.83') // 15000.50 + 2.5 × 333.33 = 833.325 → 833.33
            ->assertJsonPath('data.proposal.items.0.line_total', '15000.50')
            ->assertJsonPath('data.proposal.items.1.line_total', '833.33')
            ->assertJsonPath('data.status', 'delivered'); // saving does not change the lead until it is sent
        $this->assertSame('proposal.drafted', AuditLog::where('action', 'like', 'proposal.%')->sole()->action);

        $this->putJson($this->url(), $this->draft(['items' => [['description' => 'Only line', 'quantity' => 3, 'unit_price' => 100]]]))->assertOk()
            ->assertJsonPath('data.proposal.total_amount', '300.00');
        $this->assertSame(1, SupplierProposal::count());
        $this->assertSame(['Only line'], ProposalItem::pluck('description')->all());
    }

    public function test_draft_validation(): void
    {
        $this->actingAs($this->owner);
        $this->putJson($this->url(), $this->draft(['items' => []]))->assertUnprocessable()->assertJsonValidationErrors('items', 'error.details');
        $this->putJson($this->url(), $this->draft(['items' => array_fill(0, 31, ['description' => 'x', 'quantity' => 1, 'unit_price' => 1])]))->assertJsonValidationErrors('items', 'error.details');
        $this->putJson($this->url(), $this->draft(['items' => [['description' => 'x', 'quantity' => 0, 'unit_price' => -1]]]))
            ->assertJsonValidationErrors(['items.0.quantity', 'items.0.unit_price'], 'error.details');
        $this->putJson($this->url(), $this->draft(['items' => [['description' => 'x', 'quantity' => '1.234', 'unit_price' => '1']]]))->assertJsonValidationErrors('items.0.quantity', 'error.details');
        $details = $this->putJson($this->url(), $this->draft(['items' => [
            ['description' => 'x', 'quantity' => '1', 'unit_price' => '1'],
            ['description' => '', 'quantity' => '100 pax', 'unit_price' => 'free'],
        ]]))->assertUnprocessable()->json('error.details');
        $this->assertSame('Item 2: enter a description.', $details['items.1.description'][0]);
        $this->assertSame('Item 2: enter the quantity as a number only, for example 100. The most is 10,000.', $details['items.1.quantity'][0]);
        $this->assertSame('Item 2: enter the unit price as an amount, for example 25,000. The most is ₱999,999.99.', $details['items.1.unit_price'][0]);
        $this->putJson($this->url(), $this->draft(['title' => str_repeat('t', 151)]))->assertJsonValidationErrors('title', 'error.details');
        $this->putJson($this->url(), $this->draft(['valid_until' => LocalDate::now()->subDay()->toDateString()]))->assertJsonValidationErrors('valid_until', 'error.details');
        // Valid no later than the event date (two months out in the fixture).
        $this->putJson($this->url(), $this->draft(['valid_until' => now()->addMonths(3)->toDateString()]))->assertJsonValidationErrors('valid_until', 'error.details');
        $this->putJson($this->url(), $this->draft(['valid_until' => $this->request->event_date->toDateString()]))->assertOk();
        $this->assertSame(0, SupplierProposal::where('valid_until', '>', $this->request->event_date)->count());
    }

    public function test_send_withdraw_lifecycle_and_invalid_transitions(): void
    {
        $this->actingAs($this->owner)->postJson($this->url('/send'))->assertStatus(409)->assertJsonPath('error.code', 'PROPOSAL_NOT_DRAFT');
        $this->postJson($this->url('/withdraw'))->assertStatus(409)->assertJsonPath('error.code', 'PROPOSAL_NOT_PENDING');
        $this->putJson($this->url(), $this->draft())->assertOk();
        $this->postJson($this->url('/withdraw'))->assertStatus(409); // a draft is not withdrawn

        $this->postJson($this->url('/send'))->assertOk()
            ->assertJsonPath('data.status', 'responded')->assertJsonPath('data.proposal.status', 'sent');
        $this->assertNotNull($this->lead->fresh()->responded_at);
        // Sent proposals are frozen; a second send is refused; declining a responded lead is refused.
        $this->putJson($this->url(), $this->draft(['title' => 'Changed']))->assertStatus(409)->assertJsonPath('error.code', 'PROPOSAL_NOT_DRAFT');
        $this->postJson($this->url('/send'))->assertStatus(409);
        $this->postJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$this->lead->ulid}/decline")->assertStatus(409);

        $this->postJson($this->url('/withdraw'))->assertOk()
            ->assertJsonPath('data.status', 'viewed')->assertJsonPath('data.proposal.status', 'withdrawn');
        $this->assertNull($this->lead->fresh()->responded_at);
        $this->postJson($this->url('/withdraw'))->assertStatus(409);

        // After withdrawing, a new draft may be written: one not withdrawn per lead.
        $this->putJson($this->url(), $this->draft(['title' => 'Second try']))->assertOk()
            ->assertJsonPath('data.proposal.status', 'draft')->assertJsonPath('data.proposal.title', 'Second try');
        $this->assertSame(2, SupplierProposal::count());
        $this->assertSame(['proposal.drafted', 'proposal.sent', 'proposal.withdrawn', 'proposal.drafted'],
            AuditLog::where('action', 'like', 'proposal.%')->orderBy('id')->pluck('action')->all());
        $this->getJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads")->assertJsonPath('data.0.proposal.title', 'Second try');
    }

    public function test_sending_notifies_the_customer_without_revealing_anything_to_the_supplier(): void
    {
        $proposal = $this->sent();
        $notice = Notification::where('notifiable_id', $this->customer->id)->where('data->type', 'proposal.received')->sole();
        $this->assertSame('Mine Studio sent you a proposal for Photography.', $notice->data['body']);
        $this->assertSame("/account/proposals/{$proposal->ulid}", $notice->data['link']);

        $json = (string) $this->actingAs($this->owner)->getJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$this->lead->ulid}")->getContent();
        foreach (['Bea Secret', 'bea-secret@example.test', '0917 555 0123', 'bea@example.com'] as $secret) {
            $this->assertStringNotContainsString($secret, $json);
        }
    }

    public function test_br_189_no_proposal_for_a_request_that_is_no_longer_live(): void
    {
        $this->actingAs($this->owner)->putJson($this->url(), $this->draft())->assertOk();
        $this->actingAs($this->customer)->postJson("/api/v1/me/event-requests/{$this->request->ulid}/cancel")->assertOk();
        $this->assertSame(ProposalStatus::Expired, SupplierProposal::sole()->status);
        $this->actingAs($this->owner)->postJson($this->url('/send'))->assertStatus(409)->assertJsonPath('error.code', 'LEAD_NOT_OPEN');
        $this->putJson($this->url(), $this->draft())->assertStatus(409)->assertJsonPath('error.code', 'LEAD_NOT_OPEN');

        // A sent proposal expires with its request too, and can no longer be declined.
        $other = $this->submit();
        $this->lead = LeadDistribution::where('event_request_id', $other->id)->sole();
        $proposal = $this->sent();
        $other->forceFill(['status' => 'rejected_spam'])->save();
        $this->assertSame(ProposalStatus::Expired, $proposal->fresh()->status);
        $this->assertSame('expired', $this->lead->fresh()->status->value);
    }

    public function test_expiry_command_expires_sent_proposals_after_their_validity_date(): void
    {
        $proposal = $this->sent();
        $this->artisan('proposals:expire')->assertSuccessful();
        $this->assertSame(ProposalStatus::Sent, $proposal->fresh()->status); // valid through its date

        $this->travel(8)->days();
        $this->artisan('proposals:expire')->expectsOutput('Expired 1 proposal(s).')->assertSuccessful();
        $this->assertSame(ProposalStatus::Expired, $proposal->fresh()->status);
        $this->assertNotNull($proposal->fresh()->expired_at);
        $this->actingAs($this->customer)->postJson("/api/v1/me/proposals/{$proposal->ulid}/decline")->assertStatus(409);
        $this->actingAs($this->owner)->postJson($this->url('/withdraw'))->assertStatus(409);
    }

    public function test_customer_lists_opens_and_declines_own_proposals_only(): void
    {
        // A draft is never shown.
        $this->actingAs($this->owner)->putJson($this->url(), $this->draft())->assertOk();
        $this->actingAs($this->customer)->getJson("/api/v1/me/event-requests/{$this->request->ulid}/proposals")->assertOk()->assertJsonCount(0, 'data');
        $draft = SupplierProposal::sole();
        $this->getJson("/api/v1/me/proposals/{$draft->ulid}")->assertNotFound();

        $this->actingAs($this->owner)->postJson($this->url('/send'))->assertOk();
        $list = $this->actingAs($this->customer)->getJson("/api/v1/me/event-requests/{$this->request->ulid}/proposals")->assertOk()
            ->assertJsonPath('data.0.status', 'sent')->assertJsonPath('data.0.total_amount', '15833.83')
            ->assertJsonPath('data.0.category.name', 'Photography')
            ->assertJsonPath('data.0.supplier', ['name' => 'Mine Studio', 'slug' => $this->mine->slug, 'listed' => true, 'logo_url' => null, 'verified' => true]);
        $this->assertSame(['id', 'event_request_id', 'status', 'can_decline', 'can_accept', 'contact_shared_at', 'can_share_contact', 'category', 'supplier', 'applied', 'thread', 'title', 'summary', 'exclusions', 'availability', 'photos', 'items', 'total_amount', 'currency', 'valid_until', 'terms_note', 'sent_at', 'viewed_at', 'accepted_at', 'declined_at', 'decline_reason'], array_keys($list->json('data.0')));

        // First open marks viewed, once.
        $this->getJson("/api/v1/me/proposals/{$draft->ulid}")->assertOk()->assertJsonPath('data.status', 'viewed');
        $viewedAt = $draft->fresh()->viewed_at;
        $this->travel(1)->minutes();
        $this->getJson("/api/v1/me/proposals/{$draft->ulid}")->assertJsonPath('data.status', 'viewed');
        $this->assertEquals($viewedAt, $draft->fresh()->viewed_at);

        // Other customers and suppliers get 404 / 403.
        $stranger = $this->user('customer', 'stranger@example.test');
        $this->actingAs($stranger)->getJson("/api/v1/me/proposals/{$draft->ulid}")->assertNotFound();
        $this->postJson("/api/v1/me/proposals/{$draft->ulid}/decline")->assertNotFound();
        $this->getJson("/api/v1/me/event-requests/{$this->request->ulid}/proposals")->assertNotFound();
        $this->actingAs($this->owner)->getJson("/api/v1/me/proposals/{$draft->ulid}")->assertForbidden();
        $rival = $this->member($this->supplier('Rival', categories: ['catering']), 'rival@example.test');
        $this->actingAs($rival)->putJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$this->lead->ulid}/proposal", $this->draft())->assertNotFound();

        // Decline with a reason: the supplier is told in-app, and sees the reason with contact masked.
        $this->actingAs($this->customer)->postJson("/api/v1/me/proposals/{$draft->ulid}/decline", ['reason' => str_repeat('x', 256)])->assertUnprocessable();
        $this->postJson("/api/v1/me/proposals/{$draft->ulid}/decline", ['reason' => 'Went with another, call me 09175550123'])->assertOk()
            ->assertJsonPath('data.status', 'declined')->assertJsonPath('data.can_decline', false);
        $this->postJson("/api/v1/me/proposals/{$draft->ulid}/decline")->assertStatus(409);
        $notice = Notification::where('notifiable_id', $this->owner->id)->where('data->type', 'proposal.declined')->sole();
        $this->assertSame('A customer declined your proposal for Photography.', $notice->data['body']);
        $this->assertSame("/supplier/leads?business={$this->mine->ulid}&lead={$this->lead->ulid}", $notice->data['link']);
        $this->actingAs($this->owner)->getJson("/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$this->lead->ulid}")
            ->assertJsonPath('data.proposal.status', 'declined')
            ->assertJsonPath('data.proposal.decline_reason', 'Went with another, call me [contact removed]');
        $this->assertEquals(['status' => ['before' => 'viewed', 'after' => 'declined']], AuditLog::where('action', 'proposal.declined')->sole()->changes);

        // A declined proposal cannot be replaced (one not withdrawn per lead) or withdrawn.
        $this->putJson($this->url(), $this->draft())->assertStatus(409);
        $this->postJson($this->url('/withdraw'))->assertStatus(409);
    }
}
