<?php

namespace Tests\Feature;

use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Models\ConsentText;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\User;
use App\Notifications\NoticeMail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use RuntimeException;
use Tests\TestCase;

/** WP-9.35, BR-384. */
class RemindUnansweredInquiriesTest extends TestCase
{
    use RefreshDatabase;

    /** @return array{User, Supplier} */
    private function business(SupplierStatus $status = SupplierStatus::Published): array
    {
        $owner = User::factory()->create();
        $supplier = Supplier::factory()->create(['status' => $status]);
        $supplier->members()->attach($owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);

        return [$owner, $supplier];
    }

    /** @param  array<string, mixed>  $values */
    private function inquiry(Supplier $supplier, int $hoursAgo, array $values = []): SupplierInquiry
    {
        $consent = ConsentText::query()->firstOrCreate(['consent_key' => 'direct_inquiry', 'version' => '1.0'],
            ['body' => 'I agree.', 'body_sha256' => hash('sha256', 'I agree.'), 'effective_at' => now()]);
        $inquiry = new SupplierInquiry;
        $inquiry->forceFill(['supplier_id' => $supplier->id, 'contact_name' => 'Private Person', 'message' => 'Hello.', 'status' => 'new', 'consent_text_id' => $consent->id,
            'consent_given_at' => now(), 'ip_hash' => str_repeat('a', 64), 'created_at' => now()->subHours($hoursAgo), ...$values])->save();

        return $inquiry;
    }

    public function test_an_unopened_inquiry_is_announced_once_in_the_app_and_by_email(): void
    {
        [$owner, $supplier] = $this->business();
        $waiting = $this->inquiry($supplier, 49);
        $fresh = $this->inquiry($supplier, 47);

        $this->artisan('inquiries:remind-unanswered')->assertSuccessful();
        $this->artisan('inquiries:remind-unanswered')->assertSuccessful();

        $notice = $owner->notifications()->sole();
        $this->assertSame('inquiry.waiting', $notice->data['type']);
        $this->assertSame("/supplier/inquiries?business={$supplier->ulid}&inquiry={$waiting->ulid}", $notice->data['link']);
        $this->assertStringNotContainsString('Private Person', json_encode($notice->data));
        $this->assertNull($fresh->fresh()->reply_reminded_at);

        Notification::fake();
        $this->inquiry($supplier, 50);
        $this->inquiry($supplier, 60);
        $this->artisan('inquiries:remind-unanswered')->assertSuccessful();
        Notification::assertSentToTimes($owner, NoticeMail::class, 1);
        Notification::assertSentTo($owner, NoticeMail::class, fn (NoticeMail $mail): bool => $mail->title === '2 customers are waiting for your answer');
    }

    public function test_only_inquiries_that_still_need_an_answer_count(): void
    {
        [$owner, $supplier] = $this->business();
        $this->inquiry($supplier, 72, ['status' => 'viewed']);
        $this->inquiry($supplier, 72, ['status' => 'responded']);
        $this->inquiry($supplier, 72, ['is_spam_flagged' => true]);
        $this->inquiry($supplier, 72, ['event_date' => now()->subDays(2)->toDateString()]);
        $this->inquiry($supplier, 24 * 8);
        [$blocked, $suspended] = $this->business(SupplierStatus::Suspended);
        $this->inquiry($suspended, 72);

        $this->artisan('inquiries:remind-unanswered')->assertSuccessful();

        $this->assertSame(0, $owner->notifications()->count() + $blocked->notifications()->count());
    }

    public function test_one_broken_row_does_not_stop_the_others_and_stays_due(): void
    {
        [$first, $broken] = $this->business();
        [$second, $fine] = $this->business();
        $stuck = $this->inquiry($broken, 49);
        $this->inquiry($fine, 49);
        $fail = true;
        SupplierInquiry::saving(function (SupplierInquiry $inquiry) use ($broken, &$fail): void {
            throw_if($fail && $inquiry->supplier_id === $broken->id, RuntimeException::class, 'Broken row');
        });

        $this->artisan('inquiries:remind-unanswered')->expectsOutput('Sent 1 reminder(s).')->assertFailed();
        $this->assertSame([0, 1], [$first->notifications()->count(), $second->notifications()->count()]);
        $this->assertNull($stuck->fresh()->reply_reminded_at);

        $fail = false;
        $this->artisan('inquiries:remind-unanswered')->expectsOutput('Sent 1 reminder(s).')->assertSuccessful();
        $this->assertSame([1, 1], [$first->notifications()->count(), $second->notifications()->count()]);
    }
}
