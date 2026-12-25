<?php

namespace Tests\Feature\Api;

use App\Enums\EventRequestStatus;
use App\Enums\ProposalStatus;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Models\ContentReport;
use App\Models\EventRequest;
use App\Models\InquiryMessage;
use App\Models\LeadDistribution;
use App\Models\Notification;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\SupplierProposal;
use App\Models\User;
use App\Services\Analytics\ResponseRate;
use App\Services\Inquiries\InquiryMessageService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\Concerns\MatchingFixtures;
use Tests\TestCase;

/** WP-8.3 (BR-171): questions about an offer, without giving away contact details. */
class OfferMessagesApiTest extends TestCase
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
        $this->request = $this->submit();
        $this->lead = LeadDistribution::where('supplier_id', $this->mine->id)->sole();
    }

    private function supplierUrl(string $suffix = '/messages'): string
    {
        return "/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$this->lead->ulid}{$suffix}";
    }

    private function offer(): SupplierProposal
    {
        $this->actingAs($this->owner)->putJson($this->supplierUrl('/proposal'), ['title' => 'Birthday coverage', 'valid_until' => now()->addWeek()->toDateString(), 'items' => [['description' => 'Photos', 'quantity' => '1', 'unit_price' => '15000']]])->assertOk();
        $this->postJson($this->supplierUrl('/proposal/send'))->assertOk();

        return SupplierProposal::latest('id')->firstOrFail();
    }

    private function customerUrl(SupplierProposal $offer): string
    {
        return "/api/v1/me/proposals/{$offer->ulid}/messages";
    }

    public function test_both_sides_write_and_the_contact_stays_hidden_until_it_is_shared(): void
    {
        $offer = $this->offer();
        $this->actingAs($this->customer)->getJson("/api/v1/me/proposals/{$offer->ulid}")->assertJsonPath('data.thread', ['total' => 0, 'unread' => 0, 'can_send' => true]);
        $this->postJson($this->customerUrl($offer), ['body' => 'Is the album included? Text 0917 555 0123 or bea@example.com'])->assertCreated();
        $this->postJson($this->customerUrl($offer), ['body' => 'And prints?'])->assertCreated();
        $notice = Notification::where('data->type', 'offer.message')->sole(); // one notice for a burst, without the text
        $this->assertSame($this->owner->id, $notice->notifiable_id);
        $this->assertStringNotContainsString('album', json_encode($notice->data));
        $this->assertStringContainsString("lead={$this->lead->ulid}", $notice->data['link']);

        $this->actingAs($this->owner)->getJson($this->supplierUrl(''))->assertJsonPath('data.thread', ['total' => 2, 'unread' => 2, 'can_send' => true]);
        $list = "/api/v1/supplier/businesses/{$this->mine->ulid}/leads?status=delivered";
        $this->getJson($list)->assertJsonPath('meta.unread_messages', 1);
        $seen = $this->getJson($this->supplierUrl())->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.1.body', 'Is the album included? Text [contact removed] or [contact removed]')->getContent();
        $this->assertStringNotContainsString('Bea', $seen);
        $this->getJson($this->supplierUrl(''))->assertJsonPath('data.thread.unread', 0);
        $this->getJson($list)->assertJsonPath('meta.unread_messages', 0);
        $this->postJson($this->supplierUrl(), ['body' => 'Yes. Our studio line is 0917 555 9999'])->assertCreated();
        $this->assertSame("/account/proposals/{$offer->ulid}", Notification::where('data->type', 'offer.message')->where('notifiable_id', $this->customer->id)->sole()->data['link']);
        $this->getJson($this->supplierUrl())->assertJsonPath('data.0.body', 'Yes. Our studio line is 0917 555 9999'); // their own words stay readable

        $this->actingAs($this->customer)->getJson($this->customerUrl($offer))->assertJsonPath('data.0.from', 'supplier')->assertJsonPath('data.0.body', 'Yes. Our studio line is 0917 555 9999');
        $this->postJson("/api/v1/me/event-requests/{$this->request->ulid}/share-contact", ['consent' => true, 'supplier' => $this->mine->slug])->assertOk();
        $this->actingAs($this->owner)->getJson($this->supplierUrl())->assertJsonPath('data.2.body', 'Is the album included? Text 0917 555 0123 or bea@example.com');
    }

    public function test_only_the_two_sides_reach_the_thread(): void
    {
        // Before an offer there is nothing to talk about, and the customer is not told who got the request.
        $this->actingAs($this->owner)->getJson($this->supplierUrl(''))->assertJsonPath('data.thread', null);
        $this->postJson($this->supplierUrl(), ['body' => 'Hello'])->assertStatus(409)->assertJsonPath('error.code', 'INQUIRY_MESSAGES_CLOSED');
        $offer = $this->offer();

        $stranger = $this->user('customer', 'stranger@example.test');
        $this->actingAs($stranger)->getJson($this->customerUrl($offer))->assertNotFound();
        $this->postJson($this->customerUrl($offer), ['body' => 'Hi'])->assertNotFound();
        $rival = $this->supplier('Rival Studio');
        $rivalOwner = $this->member($rival, 'rival@example.test');
        $this->actingAs($rivalOwner)->getJson($this->supplierUrl())->assertNotFound();
        $this->getJson("/api/v1/supplier/businesses/{$rival->ulid}/leads/{$this->lead->ulid}/messages")->assertNotFound();
        $this->postJson("/api/v1/supplier/businesses/{$rival->ulid}/leads/{$this->lead->ulid}/messages", ['body' => 'Hi'])->assertNotFound();

        $viewer = $this->user('supplier', 'viewer@example.test');
        $this->mine->members()->attach($viewer->id, ['role' => SupplierMemberRole::Staff->value, 'accepted_at' => now()]);
        $this->actingAs($this->customer)->postJson($this->customerUrl($offer), ['body' => 'Question'])->assertCreated();
        $this->actingAs($viewer)->postJson($this->supplierUrl(), ['body' => 'Hi'])->assertForbidden();
        $this->getJson($this->supplierUrl())->assertOk();
        $this->assertNull(InquiryMessage::sole()->read_at); // still new for those who can answer
        $this->actingAs($this->owner)->getJson($this->supplierUrl())->assertOk();
        $this->assertNotNull(InquiryMessage::sole()->read_at);
    }

    public function test_when_the_thread_takes_messages(): void
    {
        $offer = $this->offer();
        $can = function (bool $expected) use ($offer): void {
            $this->actingAs($this->customer)->getJson($this->customerUrl($offer))->assertOk()->assertJsonPath('meta.can_send', $expected);
            Cache::flush();
            $this->postJson($this->customerUrl($offer), ['body' => 'Hello'])->assertStatus($expected ? 201 : 409);
            $this->actingAs($this->owner)->postJson($this->supplierUrl(), ['body' => 'Hello'])->assertStatus($expected ? 201 : 409);
        };
        $can(true);
        $offer->forceFill(['status' => ProposalStatus::Expired])->save();
        $can(true); // the request is still open, so a question can lead to a new offer
        $this->request->forceFill(['status' => EventRequestStatus::Closed])->save();
        $can(false);
        $offer->forceFill(['status' => ProposalStatus::Accepted])->save();
        $can(true);
        $this->mine->forceFill(['status' => SupplierStatus::Suspended])->save();
        $can(false);
        $this->mine->forceFill(['status' => SupplierStatus::Published])->save();
        $offer->forceFill(['status' => ProposalStatus::Declined])->save();
        $can(false);
        $offer->forceFill(['status' => ProposalStatus::Withdrawn])->save();
        $can(false);
    }

    public function test_messages_are_text_only_and_share_the_hourly_limit(): void
    {
        $offer = $this->offer();
        $this->actingAs($this->customer)->postJson($this->customerUrl($offer), ['body' => ' '])->assertUnprocessable();
        $this->postJson($this->customerUrl($offer), ['body' => 'x', 'attachments' => ['a']])->assertUnprocessable();
        foreach (range(1, InquiryMessageService::HOURLY_LIMIT) as $i) {
            InquiryMessage::forceCreate(['lead_distribution_id' => $this->lead->id, 'sender_user_id' => $this->customer->id, 'sender_role' => 'customer', 'body' => "m{$i}"]);
        }
        $this->postJson($this->customerUrl($offer), ['body' => 'One more'])->assertStatus(429);
    }

    public function test_a_received_message_can_be_reported_and_removed(): void
    {
        $offer = $this->offer();
        $id = $this->postJson($this->supplierUrl(), ['body' => 'Pay me first or else'])->assertCreated()->json('data.id');
        $report = ['target_type' => 'inquiry_message', 'target' => $id, 'reason' => 'inappropriate'];
        $this->postJson('/api/v1/reports', $report)->assertForbidden(); // their own message
        $this->actingAs($this->user('customer', 'other@example.test'))->postJson('/api/v1/reports', $report)->assertNotFound();
        $this->actingAs($this->customer)->postJson('/api/v1/reports', $report)->assertAccepted();
        $row = ContentReport::sole();
        $this->assertSame($this->mine->id, $row->supplier_id);

        $this->actingAs($this->user('admin', 'admin@example.test'))->postJson("/api/v1/admin/reports/{$row->ulid}/action", ['action' => 'remove_message', 'note' => 'Threat to the customer', 'shown_reason' => 'Threatening language'])->assertOk();
        $this->actingAs($this->customer)->getJson($this->customerUrl($offer))->assertJsonPath('data.0.removed', true)->assertJsonPath('data.0.body', null);
        $this->assertSame($this->owner->id, Notification::where('data->type', 'inquiry.message_removed')->sole()->notifiable_id);
    }

    public function test_the_customer_hears_when_an_offer_is_withdrawn_or_expires(): void
    {
        $offer = $this->offer();
        $this->postJson($this->supplierUrl('/proposal/withdraw'))->assertOk();
        $this->assertSame("/account/proposals/{$offer->ulid}", Notification::where('data->type', 'proposal.withdrawn')->where('notifiable_id', $this->customer->id)->sole()->data['link']);

        $second = $this->offer();
        $second->forceFill(['valid_until' => now()->subDays(2)->toDateString()])->save();
        $this->artisan('proposals:expire')->assertSuccessful();
        $this->assertStringContainsString('Mine Studio', Notification::where('data->type', 'proposal.expired')->sole()->data['body']);
    }

    public function test_export_has_the_offers_and_messages(): void
    {
        $offer = $this->offer();
        $this->postJson($this->supplierUrl(), ['body' => 'From the studio'])->assertCreated();
        $this->actingAs($this->customer)->postJson($this->customerUrl($offer), ['body' => 'From me'])->assertCreated();
        $this->getJson('/api/v1/me/export')->assertOk()
            ->assertJsonPath('data.event_requests.0.offers.0.supplier', 'Mine Studio')
            ->assertJsonPath('data.event_requests.0.offers.0.proposals.0.total', '15000.00')
            ->assertJsonPath('data.event_requests.0.offers.0.messages.1.body', 'From me')
            ->assertJsonPath('data.joined_plans', []);
    }

    public function test_old_messages_are_erased_but_wait_for_an_open_report(): void
    {
        $offer = $this->offer();
        $this->postJson($this->supplierUrl(), ['body' => 'From the studio'])->assertCreated();
        $this->actingAs($this->customer)->postJson($this->customerUrl($offer), ['body' => 'Private words'])->assertCreated();
        $this->request->forceFill(['event_date' => now()->subMonths(13)->toDateString(), 'status' => EventRequestStatus::Closed])->save();
        $report = ContentReport::forceCreate(['target_type' => 'inquiry_message', 'inquiry_message_id' => InquiryMessage::first()->id, 'supplier_id' => $this->mine->id, 'reason' => 'inappropriate', 'status' => 'open', 'reporter_ip_hash' => str_repeat('a', 64)]);
        // The waiting report must not keep other people's old inquiries.
        $inquiry = SupplierInquiry::forceCreate(['supplier_id' => $this->mine->id, 'contact_name' => 'Old Guest', 'message' => 'Old words', 'consent_text_id' => $this->request->consent_text_id, 'consent_given_at' => now()->subYears(2), 'event_date' => now()->subMonths(13)->toDateString()]);
        $this->artisan('retention:purge')->assertSuccessful();
        $this->assertSame('Removed', $inquiry->fresh()->contact_name);
        $this->assertSame('Private words', InquiryMessage::latest('id')->first()->body);

        $report->forceFill(['status' => 'dismissed'])->save();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->assertSame(['Removed'], InquiryMessage::pluck('body')->unique()->all());
        $this->assertSame(0, InquiryMessage::whereNotNull('sender_user_id')->count());
    }

    public function test_declining_closes_the_thread_in_the_same_answer(): void
    {
        $offer = $this->offer();
        $this->actingAs($this->customer)->postJson($this->customerUrl($offer), ['body' => 'Too far?'])->assertCreated();
        $this->postJson("/api/v1/me/proposals/{$offer->ulid}/decline")->assertOk()->assertJsonPath('data.thread', ['total' => 1, 'unread' => 0, 'can_send' => false]);
    }

    public function test_a_deleted_account_hides_the_contact_again_and_keeps_reports(): void
    {
        $offer = $this->offer();
        $this->actingAs($this->customer)->postJson($this->customerUrl($offer), ['body' => 'Text 0917 555 0123'])->assertCreated();
        $this->postJson("/api/v1/me/event-requests/{$this->request->ulid}/share-contact", ['consent' => true, 'supplier' => $this->mine->slug])->assertOk();
        $this->actingAs($this->owner)->getJson($this->supplierUrl())->assertJsonPath('data.0.body', 'Text 0917 555 0123');
        $this->customer->forceFill(['status' => UserStatus::Deactivated, 'deletion_requested_at' => now()->subDays(31)])->save();
        $this->getJson($this->supplierUrl())->assertJsonPath('data.0.body', 'Text [contact removed]');

        $report = ContentReport::forceCreate(['target_type' => 'inquiry_message', 'inquiry_message_id' => InquiryMessage::sole()->id, 'supplier_id' => $this->mine->id, 'reason' => 'inappropriate', 'status' => 'open', 'reporter_ip_hash' => str_repeat('a', 64)]);
        $this->artisan('account:purge-deleted')->assertSuccessful();
        $this->assertSame(1, InquiryMessage::count());

        $report->forceFill(['status' => 'dismissed'])->save();
        $this->artisan('account:purge-deleted')->assertSuccessful();
        $this->assertSame(0, InquiryMessage::withTrashed()->count());
        $this->assertNull($report->fresh()->inquiry_message_id);
        $this->actingAs($this->user('admin', 'admin@example.test'))->getJson('/api/v1/admin/reports?status=dismissed')->assertOk()->assertJsonPath('data.0.target.message', null);
    }

    public function test_messages_do_not_count_as_an_answered_lead_twice(): void
    {
        $this->offer();
        $before = ResponseRate::bySupplier(now()->subDays(90));
        $this->postJson($this->supplierUrl(), ['body' => 'Any question?'])->assertCreated();
        $this->assertSame($before, ResponseRate::bySupplier(now()->subDays(90)));
    }
}
