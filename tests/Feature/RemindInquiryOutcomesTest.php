<?php

namespace Tests\Feature;

use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Models\ConsentText;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class RemindInquiryOutcomesTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2027-03-10 00:00:00'); // 08:00 on March 10 in Manila
        $this->owner = User::factory()->create();
        $this->supplier = $this->business($this->owner);
    }

    private function business(User $owner, SupplierStatus $status = SupplierStatus::Published): Supplier
    {
        $supplier = Supplier::factory()->create(['status' => $status]);
        $supplier->members()->attach($owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);

        return $supplier;
    }

    /** @param  array<string, mixed>  $values */
    private function inquiry(?string $eventDate, array $values = []): SupplierInquiry
    {
        $consent = ConsentText::query()->firstOrCreate(['consent_key' => 'direct_inquiry', 'version' => '1.0'],
            ['body' => 'I agree.', 'body_sha256' => hash('sha256', 'I agree.'), 'effective_at' => now()]);
        $inquiry = new SupplierInquiry;
        $inquiry->forceFill([
            'supplier_id' => $this->supplier->id, 'contact_name' => 'Private Person', 'message' => 'Hello.', 'event_date' => $eventDate, 'status' => 'viewed',
            'consent_text_id' => $consent->id, 'consent_given_at' => now(), 'ip_hash' => str_repeat('a', 64), ...$values,
        ])->save();

        return $inquiry;
    }

    public function test_it_asks_once_on_the_day_after_the_event(): void
    {
        $inquiry = $this->inquiry('2027-03-09');
        $today = $this->inquiry('2027-03-10');

        $this->artisan('inquiries:remind-outcomes')->assertSuccessful();
        $this->artisan('inquiries:remind-outcomes')->assertSuccessful();

        $notice = $this->owner->notifications()->sole()->data;
        $this->assertSame('inquiry.outcome_due', $notice['type']);
        $this->assertStringContainsString('March 9', $notice['body']);
        $this->assertStringNotContainsString('Private Person', json_encode($notice));
        $this->assertSame("/supplier/inquiries?business={$this->supplier->ulid}&inquiry={$inquiry->ulid}", $notice['link']);
        $this->assertNull($today->fresh()->outcome_reminded_at);

        // The next morning it is the turn of the other one.
        Carbon::setTestNow('2027-03-11 00:00:00');
        $this->artisan('inquiries:remind-outcomes')->assertSuccessful();
        $this->assertSame(2, $this->owner->notifications()->count());
    }

    public function test_several_events_of_one_business_make_one_notice(): void
    {
        $this->inquiry('2027-03-09', ['status' => 'new']);
        $this->inquiry('2027-03-03', ['status' => 'responded']);

        $this->artisan('inquiries:remind-outcomes')->assertSuccessful();

        $notice = $this->owner->notifications()->sole()->data;
        $this->assertStringContainsString('2 events have passed', $notice['body']);
        $this->assertSame("/supplier/inquiries?business={$this->supplier->ulid}", $notice['link']);
    }

    public function test_closed_filtered_old_undated_and_suspended_ones_are_left_out(): void
    {
        $this->inquiry('2027-03-09', ['status' => 'closed']);
        $this->inquiry('2027-03-09', ['is_spam_flagged' => true]);
        $this->inquiry('2027-03-02');
        $this->inquiry(null);
        $this->inquiry('2027-03-09', ['supplier_id' => $this->business($this->owner, SupplierStatus::Suspended)->id]);

        $this->artisan('inquiries:remind-outcomes')->assertSuccessful();

        $this->assertSame(0, $this->owner->notifications()->count());
    }
}
