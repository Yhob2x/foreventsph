<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\InAppNotice;
use App\Notifications\NoticeMail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** WP-9.14: which in-app notices also go out as an email, and what it says. */
class NoticeMailTest extends TestCase
{
    use RefreshDatabase;

    public function test_important_notices_are_also_emailed_to_a_checked_address(): void
    {
        Notification::fake();
        $user = User::factory()->create();
        $unchecked = User::factory()->unverified()->create();

        InAppNotice::toUser($user, 'proposal.received', 'New proposal', 'A & B sent you a proposal.', '/account/proposals/abc');
        InAppNotice::toUser($user, 'inquiry.seen', 'Supplier saw your inquiry', 'Seen.', '/account/inquiries');
        InAppNotice::toUser($unchecked, 'proposal.received', 'New proposal', 'A & B sent you a proposal.', '/account/proposals/abc');

        Notification::assertSentToTimes($user, InAppNotice::class, 2);
        Notification::assertSentToTimes($user, NoticeMail::class, 1);
        Notification::assertNotSentTo($unchecked, NoticeMail::class);
        Notification::assertSentTo($user, NoticeMail::class, function (NoticeMail $mail) use ($user): bool {
            $message = $mail->toMail($user);
            $html = view('mail.supplier-message', $message->viewData)->render();

            return $mail->afterCommit === true
                && $message->subject === 'New proposal | foreventsPh'
                && str_contains($html, 'A &amp; B sent you a proposal.')
                && str_contains($html, url('/account/proposals/abc'));
        });
    }
}
