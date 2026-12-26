<?php

namespace Tests\Feature\Api;

use App\Models\SupportMessage;
use App\Models\SupportThread;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Notifications\NoticeMail;
use App\Notifications\SupportReplyMail;
use App\Services\Support\SupportService;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

/** WP-9.15: the help chat. Each person reaches only their own chat, and admins answer. */
class HelpChatApiTest extends TestCase
{
    use RefreshDatabase;

    private const HELP = '/api/v1/help';

    private const ADMIN = '/api/v1/admin/support';

    private User $customer;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->customer = User::factory()->create(['name' => 'Bea Customer']);
        $this->customer->assignRole('customer');
        $this->admin = User::factory()->create(['name' => 'Ana Admin']);
        $this->admin->assignRole('admin');
        // As a browser: cookies are encrypted and come back.
        $this->withHeader('Origin', config('app.url'))->withCredentials();
    }

    private function guest(): static
    {
        $this->app['auth']->forgetGuards();
        $this->flushSession();

        return $this;
    }

    /** The API guard remembers its user within one test. */
    private function as(User $user): static
    {
        return $this->guest()->actingAs($user->fresh());
    }

    public function test_a_signed_in_person_asks_and_reads_the_answer_on_the_site(): void
    {
        Notification::fake();
        $this->as($this->customer)->getJson(self::HELP)->assertOk()->assertExactJson(['data' => ['started' => false, 'messages' => []]]);
        $this->postJson(self::HELP.'/messages', ['body' => 'How do I post a request?', 'email' => 'other@example.test'])->assertCreated();
        $thread = SupportThread::query()->sole();
        $this->assertSame([$this->customer->id, null, null], [$thread->user_id, $thread->visitor_email, $thread->visitor_token_hash]);

        $this->as($this->admin)->getJson(self::ADMIN)->assertOk()->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.name', 'Bea Customer')->assertJsonPath('data.0.last_message.body', 'How do I post a request?');
        $this->postJson(self::ADMIN."/{$thread->ulid}/messages", ['body' => 'Open Ask for offers.'])->assertCreated();
        $this->postJson(self::ADMIN."/{$thread->ulid}/messages", ['body' => 'Tell me if it works.'])->assertCreated();
        $this->getJson(self::ADMIN)->assertJsonPath('meta.total', 0);
        $this->getJson(self::ADMIN.'?status=answered&q=bea')->assertJsonPath('meta.total', 1);

        // One notice for both answers, without the text.
        Notification::assertSentToTimes($this->customer, InAppNotice::class, 1);
        Notification::assertSentTo($this->customer, InAppNotice::class, fn (InAppNotice $notice): bool => $notice->type === 'support.reply' && $notice->link === '/contact' && ! str_contains($notice->body, 'offers'));
        Notification::assertSentToTimes($this->customer, NoticeMail::class, 1);
        Notification::assertSentOnDemandTimes(SupportReplyMail::class, 0);

        $answer = $this->as($this->customer)->getJson(self::HELP)->assertOk()->assertJsonPath('data.messages.1.from', 'admin');
        $this->assertStringNotContainsString('Ana Admin', $answer->getContent());
        $this->assertSame(0, SupportMessage::query()->where('from_admin', true)->whereNull('read_at')->count());
        $this->getJson('/api/v1/me/export')->assertOk()->assertJsonCount(3, 'data.help_messages')->assertDontSee('Ana Admin');
    }

    public function test_a_visitor_leaves_an_email_and_keeps_the_chat_in_this_browser_only(): void
    {
        Notification::fake();
        $this->postJson(self::HELP.'/messages', ['body' => 'Is it free?'])->assertUnprocessable()->assertJsonPath('error.details.email.0', 'Leave your email address, so we can answer you.');
        // No answer can reach an address without a full domain.
        $this->postJson(self::HELP.'/messages', ['body' => 'Is it free?', 'email' => 'a@b'])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['email']]]);
        $this->assertSame(0, SupportThread::query()->count());
        $token = $this->postJson(self::HELP.'/messages', ['body' => 'Is it free?', 'email' => 'Visitor@Example.test'])->assertCreated()->getCookie(SupportService::COOKIE)->getValue();
        $thread = SupportThread::query()->sole();
        $this->assertSame('visitor@example.test', $thread->visitor_email);
        $this->assertNotSame($token, $thread->visitor_token_hash);

        $this->guest()->getJson(self::HELP)->assertJsonPath('data.started', false);
        foreach ([$thread->ulid, $thread->visitor_token_hash, 'x'] as $wrong) {
            $this->guest()->withCookie(SupportService::COOKIE, $wrong)->getJson(self::HELP)->assertJsonPath('data.started', false);
        }
        $this->as($this->admin)->postJson(self::ADMIN."/{$thread->ulid}/messages", ['body' => 'Yes, it is.'])->assertCreated();
        Notification::assertSentOnDemand(SupportReplyMail::class, fn (SupportReplyMail $mail, array $channels, AnonymousNotifiable $to): bool => $to->routes['mail'] === 'visitor@example.test'
            && str_contains(view('mail.supplier-message', $mail->toMail($to)->viewData)->render(), 'Yes, it is.'));

        $this->guest()->withCookie(SupportService::COOKIE, $token)->get('/contact')->assertInertia(fn (AssertableInertia $page) => $page->where('helpAnswered', true));
        $this->getJson(self::HELP)->assertJsonPath('data.messages.1.body', 'Yes, it is.');
        $this->get('/contact')->assertInertia(fn (AssertableInertia $page) => $page->where('helpAnswered', false));
        // The same chat goes on, without the email again.
        $this->postJson(self::HELP.'/messages', ['body' => 'Thanks'])->assertCreated();
        $this->assertSame([1, 3], [SupportThread::query()->count(), SupportMessage::query()->count()]);

        // Somebody who signs in on this browser does not get the visitor's chat.
        $this->as($this->customer)->getJson(self::HELP)->assertJsonPath('data.started', false);
    }

    public function test_closing_needs_the_newest_message_and_a_new_question_opens_the_chat_again(): void
    {
        $first = $this->as($this->customer)->postJson(self::HELP.'/messages', ['body' => 'One'])->json('data.id');
        $second = $this->postJson(self::HELP.'/messages', ['body' => 'Two'])->json('data.id');
        $thread = SupportThread::query()->sole();
        $this->as($this->admin)->postJson(self::ADMIN."/{$thread->ulid}/close", ['seen' => $first])->assertConflict()->assertJsonPath('error.code', 'SUPPORT_NEW_MESSAGE');
        $this->postJson(self::ADMIN."/{$thread->ulid}/close", ['seen' => $second])->assertNoContent();
        $this->assertSame('closed', $thread->fresh()->status->value);
        $this->as($this->customer)->postJson(self::HELP.'/messages', ['body' => 'Three'])->assertCreated();
        $this->assertSame('waiting', $thread->fresh()->status->value);
    }

    public function test_only_admins_reach_the_support_page_and_its_data(): void
    {
        $this->as($this->customer)->postJson(self::HELP.'/messages', ['body' => 'SECRET'])->assertCreated();
        $id = SupportThread::query()->sole()->ulid;
        foreach ([['GET', ''], ['GET', "/{$id}/messages"], ['POST', "/{$id}/messages"], ['POST', "/{$id}/close"]] as [$method, $path]) {
            $this->as($this->customer)->json($method, self::ADMIN.$path, ['body' => 'x', 'seen' => 'x'])->assertForbidden();
            $this->guest()->json($method, self::ADMIN.$path, ['body' => 'x', 'seen' => 'x'])->assertUnauthorized();
        }
        $this->as($this->customer)->get('/admin/support')->assertRedirect();
    }

    public function test_the_number_of_messages_per_hour_is_limited(): void
    {
        foreach (range(1, 30) as $n) {
            $this->as($this->customer)->postJson(self::HELP.'/messages', ['body' => "Message {$n}"])->assertCreated();
        }
        $this->postJson(self::HELP.'/messages', ['body' => 'One more'])->assertTooManyRequests();
    }

    public function test_old_chats_and_chats_of_erased_accounts_are_deleted(): void
    {
        $this->as($this->customer)->postJson(self::HELP.'/messages', ['body' => 'Mine'])->assertCreated();
        $this->guest()->postJson(self::HELP.'/messages', ['body' => 'Visitor', 'email' => 'v@example.test'])->assertCreated();
        $this->customer->forceFill(['status' => 'deactivated', 'deletion_requested_at' => now()->subDays(31)])->save();
        $this->artisan('account:purge-deleted')->assertSuccessful();
        $this->assertSame(['v@example.test'], SupportThread::query()->pluck('visitor_email')->all());

        $this->travel(11)->months();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->assertSame(1, SupportThread::query()->count());
        $this->travel(2)->months();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->assertSame([0, 0], [SupportThread::query()->count(), SupportMessage::query()->count()]);
    }
}
