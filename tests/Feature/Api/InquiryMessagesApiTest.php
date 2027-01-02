<?php

namespace Tests\Feature\Api;

use App\Enums\InquiryMessageSender;
use App\Enums\InquiryStatus;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\ContentReport;
use App\Models\InquiryMessage;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Notifications\NoticeMail;
use App\Support\LocalDate;
use Database\Seeders\ConsentTextSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Notification;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Inquiry messages (WP-2.6, REQ-M18-02, US-M18-01, US-M18-02). */
class InquiryMessagesApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private Supplier $supplier;

    private User $owner;

    private User $customer;

    private SupplierInquiry $inquiry;

    private int $address = 0;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, ConsentTextSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $this->supplier = $this->publicSupplier(attributes: ['facebook_url' => 'https://www.facebook.com/test.event.page']);
        $this->owner = $this->memberOf($this->supplier);
        $this->owner->assignRole('supplier');
        $this->customer = $this->person('customer');
        $this->inquiry = $this->inquire($this->customer);
    }

    private function person(string $role): User
    {
        $user = User::factory()->create();
        $user->assignRole($role);

        return $user->fresh();
    }

    /** Signs in as someone else, like a fresh browser: the guards and the session keep the previous user. */
    private function as(?User $user): static
    {
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        if ($user !== null) {
            $this->actingAs($user);
        }

        return $this;
    }

    /** Sends an inquiry through the real endpoint, as a guest when no customer is given. */
    private function inquire(?User $customer, array $extra = []): SupplierInquiry
    {
        $id = $this->as($customer)->postJson("/api/v1/suppliers/{$this->supplier->slug}/inquiries", [
            'contact_name' => 'Bea Santos', 'message' => 'Do you have a package?', 'consent' => true,
            ...($customer === null ? ['contact_mobile' => '09171234567'] : []), ...$extra,
        ])->assertCreated()->json('data.id');

        return SupplierInquiry::where('ulid', $id)->sole();
    }

    private function customerUrl(?SupplierInquiry $inquiry = null): string
    {
        return '/api/v1/me/inquiries/'.($inquiry ?? $this->inquiry)->ulid.'/messages';
    }

    private function supplierUrl(?SupplierInquiry $inquiry = null, ?Supplier $supplier = null): string
    {
        return '/api/v1/supplier/businesses/'.($supplier ?? $this->supplier)->ulid.'/inquiries/'.($inquiry ?? $this->inquiry)->ulid.'/messages';
    }

    private function customerSays(string $body): InquiryMessage
    {
        return InquiryMessage::where('ulid', $this->as($this->customer)->postJson($this->customerUrl(), ['body' => $body])->assertCreated()->json('data.id'))->sole();
    }

    private function supplierSays(string $body): InquiryMessage
    {
        return InquiryMessage::where('ulid', $this->as($this->owner)->postJson($this->supplierUrl(), ['body' => $body])->assertCreated()->json('data.id'))->sole();
    }

    private function report(?User $user, InquiryMessage $message): TestResponse
    {
        // A new address each time, so the per-IP limit and the per-IP repeat check stay out of the way.
        return $this->as($user)->withServerVariables(['REMOTE_ADDR' => '203.0.113.'.++$this->address])->postJson('/api/v1/reports', ['target_type' => 'inquiry_message', 'target' => $message->ulid, 'reason' => 'inappropriate']);
    }

    public function test_a_suspended_supplier_reads_inquiries_without_the_customers_contact_details(): void
    {
        $this->inquiry->forceFill(['contact_name' => 'Bea Private', 'contact_email' => 'bea@private.test', 'contact_mobile' => '09171234567', 'message' => 'Text me at 0917 123 4567'])->save();
        InquiryMessage::forceCreate(['supplier_inquiry_id' => $this->inquiry->id, 'sender_user_id' => $this->customer->id, 'sender_role' => InquiryMessageSender::Customer, 'body' => 'Or write to bea@private.test']);
        $base = "/api/v1/supplier/businesses/{$this->supplier->ulid}/inquiries";
        $paths = [$base, "{$base}/{$this->inquiry->ulid}", "{$base}/{$this->inquiry->ulid}/messages"];
        $read = fn () => implode("\n", array_map(fn (string $path) => (string) $this->as($this->owner)->getJson($path)->assertOk()->getContent(), $paths));

        foreach (['Bea Private', 'bea@private.test', '09171234567', '0917 123 4567'] as $secret) {
            $this->assertStringContainsString($secret, $read());
        }
        $this->supplier->forceFill(['status' => SupplierStatus::Suspended])->save();
        $seen = $read();
        foreach (['Bea Private', 'bea@private.test', '09171234567', '0917 123 4567'] as $secret) {
            $this->assertStringNotContainsString($secret, $seen);
        }
        $this->getJson("{$base}/{$this->inquiry->ulid}")->assertJsonPath('data.contact.hidden', true)->assertJsonPath('data.contact.name', 'Customer');
        // The customer still reads their own words.
        $this->as($this->customer)->getJson("/api/v1/me/inquiries/{$this->inquiry->ulid}/messages")->assertOk()->assertSee('bea@private.test');
    }

    public function test_customer_and_supplier_exchange_messages_newest_first(): void
    {
        $this->customerSays('Is the 14th free?');
        $this->travel(1)->minutes();
        $reply = $this->supplierSays("Yes, it is.\nShall I hold it?");

        foreach ([[$this->customer, $this->customerUrl()], [$this->owner, $this->supplierUrl()]] as [$user, $url]) {
            $response = $this->as($user)->getJson($url)->assertOk()
                ->assertJsonPath('data.*.body', ["Yes, it is.\nShall I hold it?", 'Is the 14th free?'])
                ->assertJsonPath('data.*.from', ['supplier', 'customer'])
                ->assertJsonPath('data.0.id', $reply->ulid)
                ->assertJsonPath('meta.total', 2)
                ->assertJsonPath('meta.can_send', true);
            $this->assertSame(['id', 'from', 'body', 'removed', 'created_at'], array_keys($response->json('data.0')));
        }
        $this->assertSame($this->owner->id, $reply->sender_user_id);
        $this->assertSame(InquiryMessageSender::Supplier, $reply->sender_role);
        // The supplier's reply marks the inquiry (BR-115), once; the customer's message did not.
        $inquiry = $this->inquiry->fresh();
        $this->assertSame(InquiryStatus::Responded, $inquiry->status);
        $this->assertTrue($inquiry->responded_at->equalTo($reply->created_at));
        $this->assertNotNull($inquiry->viewed_at);
        $this->travel(1)->minutes();
        $this->supplierSays('Just tell me.');
        $this->assertTrue($inquiry->responded_at->equalTo($this->inquiry->fresh()->responded_at));
        $this->assertSame(1, AuditLog::where('action', 'supplier_inquiry.status_changed')->count());
    }

    public function test_only_the_two_parties_can_read_or_send(): void
    {
        $this->customerSays('PRIVATE-TEXT');
        $otherCustomer = $this->person('customer');
        $otherSupplier = $this->publicSupplier();
        $otherOwner = $this->memberOf($otherSupplier);
        $otherOwner->assignRole('supplier');
        $invited = $this->person('supplier');
        $this->supplier->members()->attach($invited->id, ['role' => SupplierMemberRole::Staff->value, 'accepted_at' => null]);

        $refused = [
            [$otherCustomer, $this->customerUrl(), 404],
            [$otherCustomer, $this->supplierUrl(), 403],
            [$this->customer, $this->supplierUrl(), 403],
            [$this->owner, $this->customerUrl(), 404],
            [$otherOwner, $this->customerUrl(), 404],
            [$otherOwner, $this->supplierUrl(), 404],
            // Their own business in the URL does not reach another supplier's inquiry.
            [$otherOwner, $this->supplierUrl(supplier: $otherSupplier), 404],
            [$invited, $this->supplierUrl(), 404],
            [$this->person('admin'), $this->customerUrl(), 404],
            [$this->person('admin'), $this->supplierUrl(), 403],
            [null, $this->customerUrl(), 401],
            [null, $this->supplierUrl(), 401],
        ];
        foreach ($refused as $i => [$user, $url, $status]) {
            $read = $this->as($user)->getJson($url);
            $this->assertSame($status, $read->status(), "read {$i}");
            $this->assertStringNotContainsString('PRIVATE-TEXT', (string) $read->getContent());
            $this->assertSame($status, $this->as($user)->postJson($url, ['body' => 'Hello'])->status(), "send {$i}");
        }
        $this->assertSame(1, InquiryMessage::count());
        $this->assertNull(InquiryMessage::sole()->read_at);
    }

    public function test_guest_inquiry_has_no_messaging(): void
    {
        $guest = $this->inquire(null);

        $this->as($this->owner)->getJson($this->supplierUrl($guest))->assertOk()->assertJsonCount(0, 'data')->assertJsonPath('meta.can_send', false);
        $this->postJson($this->supplierUrl($guest), ['body' => 'Hello'])->assertConflict()->assertJsonPath('error.code', 'INQUIRY_MESSAGES_CLOSED');
        $this->as($this->customer)->getJson($this->customerUrl($guest))->assertNotFound();
        $list = collect($this->as($this->owner)->getJson("/api/v1/supplier/businesses/{$this->supplier->ulid}/inquiries")->assertOk()->json('data'))->keyBy('id');
        $this->assertNull($list[$guest->ulid]['thread']);
        $this->assertSame(['total' => 0, 'unread' => 0, 'can_send' => true], $list[$this->inquiry->ulid]['thread']);
    }

    public function test_text_only_up_to_2000_characters(): void
    {
        $this->as($this->customer);
        $url = $this->customerUrl();
        foreach (['', "  \n ", str_repeat('é', 2001), ['x']] as $body) {
            $this->postJson($url, ['body' => $body])->assertUnprocessable()->assertJsonValidationErrors('body', 'error.details');
        }
        $this->postJson($url, ['body' => 'See this', 'attachments' => ['a.jpg']])->assertUnprocessable()->assertJsonValidationErrors('attachments', 'error.details');
        // Any uploaded file is refused, whatever its field is called (US-M18-02).
        $this->post($url, ['body' => 'See this', 'photo' => UploadedFile::fake()->create('a.pdf', 1)], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('attachments', 'error.details');
        $this->assertSame(0, InquiryMessage::count());
        $this->postJson($url, ['body' => str_repeat('é', 2000)])->assertCreated();
    }

    public function test_closed_spam_and_inactive_threads_are_read_only(): void
    {
        $this->customerSays('Before');
        $refused = function (string $case): void {
            foreach ([[$this->customer, $this->customerUrl()], [$this->owner, $this->supplierUrl()]] as [$user, $url]) {
                $this->as($user)->getJson($url)->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('meta.can_send', false);
                $this->assertSame('INQUIRY_MESSAGES_CLOSED', $this->postJson($url, ['body' => 'After'])->assertConflict()->json('error.code'), $case);
            }
        };

        $this->inquiry->forceFill(['status' => InquiryStatus::Closed])->save();
        $refused('closed');
        $this->inquiry->forceFill(['status' => InquiryStatus::Viewed])->save();
        $this->supplier->forceFill(['status' => SupplierStatus::Suspended])->save();
        $refused('suspended supplier');
        $this->supplier->forceFill(['status' => SupplierStatus::Published])->save();

        // The customer asked to delete the account: the supplier can read but no longer write.
        $this->customer->forceFill(['status' => UserStatus::Deactivated])->save();
        $this->as($this->owner)->postJson($this->supplierUrl(), ['body' => 'After'])->assertConflict();
        $this->customer->forceFill(['status' => UserStatus::Active])->save();

        // Spam-flagged inquiries are hidden from the supplier.
        $this->inquiry->forceFill(['is_spam_flagged' => true])->save();
        $this->as($this->owner)->getJson($this->supplierUrl())->assertNotFound();
        $this->as($this->customer)->postJson($this->customerUrl(), ['body' => 'After'])->assertConflict();
        $this->assertSame(1, InquiryMessage::count());
    }

    public function test_limiter_allows_thirty_saved_messages_an_hour_per_user(): void
    {
        $this->as($this->customer);
        $this->postJson($this->customerUrl(), ['body' => ''])->assertUnprocessable(); // form errors do not count
        foreach (range(1, 30) as $n) {
            $this->postJson($this->customerUrl(), ['body' => "Message {$n}"])->assertCreated();
        }
        $this->postJson($this->customerUrl(), ['body' => 'One too many'])->assertTooManyRequests();
        $this->getJson($this->customerUrl())->assertOk();
        $this->assertSame(30, InquiryMessage::count());
        $this->supplierSays('Another person has their own allowance');
    }

    public function test_the_hourly_limit_holds_without_the_route_limiter_and_counts_removed_messages(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class); // it counts after the response, so parallel sends all pass it
        $this->as($this->customer);
        foreach (range(1, 30) as $n) {
            $this->postJson($this->customerUrl(), ['body' => "Message {$n}"])->assertCreated();
        }
        InquiryMessage::query()->firstOrFail()->delete(); // removed by an admin
        $this->postJson($this->customerUrl(), ['body' => 'One too many'])->assertTooManyRequests();
        $this->assertSame(30, InquiryMessage::withTrashed()->count());
    }

    public function test_opening_the_thread_marks_only_the_other_sides_messages_read(): void
    {
        $mine = $this->customerSays('Mine');
        $theirs = $this->supplierSays('Theirs');
        $this->as($this->customer)->getJson('/api/v1/me/inquiries')->assertJsonPath('data.0.thread', ['total' => 2, 'unread' => 1, 'can_send' => true]);

        $this->getJson($this->customerUrl())->assertOk();

        $this->assertNotNull($theirs->fresh()->read_at);
        $this->assertNull($mine->fresh()->read_at);
        $this->getJson('/api/v1/me/inquiries')->assertJsonPath('data.0.thread.unread', 0);
        $this->as($this->owner)->getJson("/api/v1/supplier/businesses/{$this->supplier->ulid}/inquiries")->assertJsonPath('data.0.thread.unread', 1);
    }

    public function test_the_inbox_counts_older_inquiries_with_an_unread_message(): void
    {
        $url = "/api/v1/supplier/businesses/{$this->supplier->ulid}/inquiries?status=new";
        $this->customerSays('Are you free?');
        // Still new, so it is counted by its status.
        $this->as($this->owner)->getJson($url)->assertJsonPath('meta.total', 1)->assertJsonPath('meta.unread_messages', 0);

        $this->inquiry->forceFill(['status' => InquiryStatus::Viewed])->save();
        $this->getJson($url)->assertJsonPath('meta.total', 0)->assertJsonPath('meta.unread_messages', 1);

        $this->getJson($this->supplierUrl())->assertOk();
        $this->getJson($url)->assertJsonPath('meta.unread_messages', 0);
        // The customer reads their own words in the list.
        $this->as($this->customer)->getJson('/api/v1/me/inquiries')->assertJsonPath('data.0.message', 'Do you have a package?');
    }

    /** WP-9.58: opening is not answering. */
    public function test_the_inbox_counts_opened_inquiries_without_an_answer(): void
    {
        $url = "/api/v1/supplier/businesses/{$this->supplier->ulid}/inquiries?status=new";
        $count = function (int $expected, array $change) use ($url): void {
            $this->inquiry->forceFill($change)->save();
            $this->as($this->owner)->getJson($url)->assertOk()->assertJsonPath('meta.unanswered', $expected);
        };
        $count(0, ['status' => InquiryStatus::New]);
        $count(1, ['status' => InquiryStatus::Viewed, 'event_date' => null]);
        $count(1, ['event_date' => LocalDate::today()]);
        $count(0, ['event_date' => LocalDate::now()->subDay()->toDateString()]);
        $count(0, ['event_date' => null, 'is_spam_flagged' => true]);
        $count(0, ['is_spam_flagged' => false, 'status' => InquiryStatus::Responded]);
        $count(0, ['status' => InquiryStatus::Closed]);
        $count(1, ['status' => InquiryStatus::Viewed]);

        // One with an unread message is counted once, as unread.
        $this->customerSays('Hello?');
        $this->as($this->owner)->getJson($url)->assertJsonPath('meta.unread_messages', 1)->assertJsonPath('meta.unanswered', 0);
    }

    public function test_a_message_that_arrives_while_the_thread_loads_stays_unread(): void
    {
        $this->supplierSays('First');
        $late = null;
        InquiryMessage::retrieved(function (InquiryMessage $shown) use (&$late): void {
            if ($late === null) {
                $late = (new InquiryMessage)->forceFill([...$shown->only(['supplier_inquiry_id', 'sender_user_id', 'sender_role']), 'body' => 'Late']);
                $late->save();
            }
        });

        $this->as($this->customer)->getJson($this->customerUrl())->assertOk()->assertJsonCount(1, 'data');

        $this->assertNotNull($late);
        $this->assertNull($late->fresh()->read_at);
    }

    public function test_the_other_party_gets_one_notice_until_they_read_without_the_text(): void
    {
        $this->owner->notifications()->delete(); // "New inquiry" from setUp
        $this->customerSays('PRIVATE-TEXT one');
        $this->customerSays('PRIVATE-TEXT two');
        $this->assertSame(0, $this->customer->notifications()->count());
        $notice = $this->owner->notifications()->sole();
        $this->assertSame('inquiry.message', $notice->data['type']);
        $this->assertSame("/supplier/inquiries?business={$this->supplier->ulid}&inquiry={$this->inquiry->ulid}", $notice->data['link']);
        $this->assertStringNotContainsString('PRIVATE-TEXT', json_encode($notice->data));
        $this->assertStringNotContainsString('Bea', json_encode($notice->data));

        $this->as($this->owner)->getJson($this->supplierUrl())->assertOk();
        $this->customerSays('PRIVATE-TEXT three');
        $this->assertSame(2, $this->owner->notifications()->count());

        Notification::fake();
        $this->supplierSays('PRIVATE-TEXT reply');
        $this->supplierSays('PRIVATE-TEXT reply two');
        // One email until the customer reads; a customer's message is not emailed to the supplier (WP-9.35).
        Notification::assertSentToTimes($this->customer, NoticeMail::class, 1);
        Notification::assertSentTo($this->customer, NoticeMail::class, fn (NoticeMail $mail): bool => ! str_contains($mail->body, 'PRIVATE-TEXT'));
        $this->customerSays('PRIVATE-TEXT four');
        Notification::assertNotSentTo($this->owner, NoticeMail::class);
        Notification::assertSentToTimes($this->customer, InAppNotice::class, 1);
        Notification::assertSentTo($this->customer, InAppNotice::class, fn (InAppNotice $notice): bool => $notice->type === 'inquiry.reply'
            && $notice->link === "/account/inquiries?inquiry={$this->inquiry->ulid}"
            && ! str_contains(json_encode($notice->toArray($this->customer)), 'PRIVATE-TEXT'));
    }

    public function test_lists_can_be_narrowed_to_the_inquiry_a_notice_links_to(): void
    {
        $this->inquire($this->customer, ['message' => 'And for June?']);
        $this->as($this->customer)->getJson("/api/v1/me/inquiries?inquiry={$this->inquiry->ulid}")->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $this->inquiry->ulid);
        $this->as($this->owner)->getJson("/api/v1/supplier/businesses/{$this->supplier->ulid}/inquiries?inquiry={$this->inquiry->ulid}")->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $this->inquiry->ulid);
        $this->as($this->person('customer'))->getJson("/api/v1/me/inquiries?inquiry={$this->inquiry->ulid}")->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_only_the_receiving_party_can_report_a_message(): void
    {
        $message = $this->supplierSays('Rude words');
        $otherOwner = $this->memberOf($this->publicSupplier());

        $this->report(null, $message)->assertNotFound();
        $this->report($this->person('customer'), $message)->assertNotFound();
        $this->report($otherOwner, $message)->assertNotFound();
        $this->report($this->owner, $message)->assertForbidden(); // their own side's message
        $this->assertSame(0, ContentReport::count());

        $this->report($this->customer, $message)->assertStatus(202);
        $this->report($this->customer, $message)->assertStatus(202); // a repeat adds no row
        $report = ContentReport::sole();
        $this->assertSame([$message->id, $this->supplier->id, $this->customer->id], [$report->inquiry_message_id, $report->supplier_id, $report->reporter_user_id]);
        $this->assertNull($report->portfolio_item_id);
    }

    public function test_admin_reads_a_reported_message_only_through_an_audited_request(): void
    {
        $this->customerSays('UNREPORTED-TEXT');
        $this->report($this->customer, $this->supplierSays('REPORTED-TEXT'))->assertStatus(202);
        $report = ContentReport::sole();
        $admin = $this->person('admin');

        $list = $this->as($admin)->getJson('/api/v1/admin/reports')->assertOk()
            ->assertJsonPath('data.0.target.type', 'inquiry_message')
            ->assertJsonPath('data.0.target.item', null)
            ->assertJsonPath('data.0.target.message.from', 'supplier')
            ->assertJsonPath('data.0.target.message.removed', false)
            ->assertJsonPath('data.0.open_reports_on_target', 1);
        $this->assertStringNotContainsString('-TEXT', (string) $list->getContent());
        $this->assertSame(0, AuditLog::where('action', 'content_report.message_viewed')->count());

        $url = "/api/v1/admin/reports/{$report->ulid}/message";
        $this->getJson($url)->assertOk()->assertExactJson(['data' => ['body' => 'REPORTED-TEXT']]);
        $log = AuditLog::where('action', 'content_report.message_viewed')->sole();
        $this->assertSame([$admin->id, $report->id], [$log->actor_user_id, $log->auditable_id]);
        $this->assertStringNotContainsString('-TEXT', json_encode($log->toArray()));

        foreach ([$this->customer, $this->owner] as $user) {
            $this->as($user)->getJson($url)->assertForbidden();
        }
        $this->as(null)->getJson($url)->assertUnauthorized();
    }

    public function test_message_endpoint_is_only_for_message_reports(): void
    {
        $this->as(null)->postJson('/api/v1/reports', ['target_type' => 'supplier', 'target' => $this->supplier->slug, 'reason' => 'spam'])->assertStatus(202);
        $this->as($this->person('admin'))->getJson('/api/v1/admin/reports/'.ContentReport::sole()->ulid.'/message')->assertNotFound();
    }

    public function test_admin_removes_a_message_audited_and_both_sides_see_a_placeholder(): void
    {
        $message = $this->supplierSays('REPORTED-TEXT');
        $kept = $this->supplierSays('Kept');
        $this->report($this->customer, $message)->assertStatus(202);
        $this->report($this->customer, $kept)->assertStatus(202);
        $report = ContentReport::where('inquiry_message_id', $message->id)->sole();
        $admin = $this->person('admin');
        $this->owner->notifications()->delete();

        $url = "/api/v1/admin/reports/{$report->ulid}/action";
        $this->as($this->owner)->postJson($url, ['action' => 'remove_message', 'note' => 'Abusive words', 'shown_reason' => 'Keep messages polite.'])->assertForbidden();
        $this->as($admin)->postJson($url, ['action' => 'remove_item', 'note' => 'Wrong action'])->assertUnprocessable();
        $this->postJson($url, ['action' => 'remove_message', 'note' => 'Abusive words', 'shown_reason' => 'Keep messages polite.'])->assertOk()->assertJsonPath('data.resolved_count', 1);

        $this->assertSoftDeleted($message);
        $this->assertSame('open', ContentReport::where('inquiry_message_id', $kept->id)->sole()->status->value);
        $removed = AuditLog::where('action', 'inquiry_message.removed')->sole();
        $this->assertSame([$admin->id, $message->id, 'Abusive words'], [$removed->actor_user_id, $removed->auditable_id, $removed->reason]);
        $this->assertSame($message->id, AuditLog::where('action', 'content_report.actioned')->sole()->changes['inquiry_message_id']);
        $this->assertStringNotContainsString('REPORTED-TEXT', AuditLog::all()->toJson());

        foreach ([[$this->customer, $this->customerUrl()], [$this->owner, $this->supplierUrl()]] as [$user, $thread]) {
            $row = collect($this->as($user)->getJson($thread)->assertOk()->json('data'))->firstWhere('id', $message->ulid);
            $this->assertSame([null, true], [$row['body'], $row['removed']]);
        }
        // The sender is told, without the admin's note or who reported.
        $notice = $this->owner->notifications()->sole();
        $this->assertSame('inquiry.message_removed', $notice->data['type']);
        $this->assertStringNotContainsString('Abusive', json_encode($notice->data));
        $this->report($this->customer, $message)->assertNotFound();
        // The report still opens for the admin after the decision.
        $this->as($admin)->getJson("/api/v1/admin/reports/{$report->ulid}/message")->assertOk()->assertJsonPath('data.body', 'REPORTED-TEXT');
    }

    public function test_suspend_is_only_for_messages_the_supplier_sent(): void
    {
        $admin = $this->person('admin');
        $this->report($this->owner, $this->customerSays('From the customer'))->assertStatus(202);
        $this->as($admin)->postJson('/api/v1/admin/reports/'.ContentReport::sole()->ulid.'/action', ['action' => 'suspend_supplier', 'note' => 'Wrong side', 'shown_reason' => 'Keep messages polite.'])
            ->assertUnprocessable()->assertJsonPath('error.code', 'NOT_SENT_BY_SUPPLIER');
        $this->assertSame(SupplierStatus::Published, $this->supplier->fresh()->status);

        $this->report($this->customer, $this->supplierSays('From the supplier'))->assertStatus(202);
        $this->as($admin)->postJson('/api/v1/admin/reports/'.ContentReport::latest('id')->first()->ulid.'/action', ['action' => 'suspend_supplier', 'note' => 'Scam attempt', 'shown_reason' => 'Keep messages polite.'])->assertOk();
        $this->assertSame(SupplierStatus::Suspended, $this->supplier->fresh()->status);
        $this->as($admin)->postJson('/api/v1/admin/reports/'.ContentReport::first()->ulid.'/action', ['action' => 'remove_message', 'note' => 'Abusive words', 'shown_reason' => 'Keep messages polite.'])->assertOk();
        $this->assertSame(1, $this->customer->notifications()->where('data->type', 'inquiry.message_removed')->count());
    }

    public function test_export_holds_the_customers_threads_and_nothing_of_others(): void
    {
        $this->customerSays('My question');
        $this->travel(1)->minutes();
        $removedReply = $this->supplierSays('Removed reply');
        $removedReply->delete();
        $this->travel(1)->minutes();
        $this->supplierSays('Their answer');
        $this->report($this->customer, InquiryMessage::latest('id')->first())->assertStatus(202);

        $data = $this->as($this->customer)->getJson('/api/v1/me/export')->assertOk()->json('data');
        $this->assertSame([['customer', 'My question', false], ['supplier', null, true], ['supplier', 'Their answer', false]],
            array_map(fn ($m) => [$m['from'], $m['body'], $m['removed']], $data['inquiries'][0]['messages']));
        $this->assertSame(['id', 'from', 'body', 'removed', 'sent_at'], array_keys($data['inquiries'][0]['messages'][0]));
        $this->assertSame(['inquiry_message', $data['inquiries'][0]['messages'][2]['id']], [$data['content_reports'][0]['target_type'], $data['content_reports'][0]['message_id']]);

        foreach ([$this->person('customer'), $this->owner->fresh()] as $other) {
            $this->assertStringNotContainsString('My question', (string) $this->as($other)->getJson('/api/v1/me/export')->assertOk()->getContent());
        }
    }

    public function test_purge_keeps_the_thread_for_the_supplier_without_the_account_link(): void
    {
        $mine = $this->customerSays('My question');
        $this->supplierSays('Their answer');
        $this->as($this->customer)->deleteJson('/api/v1/me', ['confirm' => true])->assertNoContent();
        $this->travel(31)->days();
        $this->artisan('account:purge-deleted')->assertSuccessful();

        $this->assertNull($mine->fresh()->sender_user_id);
        $this->assertSame(2, InquiryMessage::count());
        $this->as($this->owner)->getJson($this->supplierUrl())->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('meta.can_send', false);
        $this->getJson("/api/v1/supplier/businesses/{$this->supplier->ulid}/inquiries")->assertJsonPath('data.0.thread', ['total' => 2, 'unread' => 0, 'can_send' => false]);
        $this->postJson($this->supplierUrl(), ['body' => 'Still there?'])->assertConflict();
    }
}
