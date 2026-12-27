<?php

namespace Tests\Feature\Api;

use App\Models\SupportMessage;
use App\Models\SupportThread;
use App\Models\User;
use App\Notifications\SupportReplyMail;
use App\Services\Support\SupportService;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

/** WP-9.15: the help chat of visitors. Each browser reaches only its own chat, and admins answer. Accounts: SupportTicketsApiTest. */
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

    public function test_a_signed_in_person_is_sent_to_support_tickets(): void
    {
        $this->as($this->customer)->getJson(self::HELP)->assertOk()->assertExactJson(['data' => ['started' => false, 'messages' => []]]);
        $this->postJson(self::HELP.'/messages', ['body' => 'How do I post a request?'])->assertConflict()->assertJsonPath('error.code', 'SUPPORT_USE_TICKET');
        $this->assertSame(0, SupportThread::query()->count());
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

    public function test_many_visitor_questions_give_the_admins_one_notice(): void
    {
        foreach (['a@example.test', 'b@example.test'] as $email) {
            $this->guest()->postJson(self::HELP.'/messages', ['body' => 'Is it free?', 'email' => $email])->assertCreated();
        }
        $this->assertSame([2, 1], [SupportThread::query()->count(), $this->admin->notifications()->count()]);
    }

    public function test_a_new_question_opens_a_finished_chat_again(): void
    {
        $token = $this->postJson(self::HELP.'/messages', ['body' => 'One', 'email' => 'v@example.test'])->assertCreated()->getCookie(SupportService::COOKIE)->getValue();
        $thread = SupportThread::query()->sole();
        $this->as($this->admin)->getJson(self::ADMIN)->assertJsonPath('data.0.user_type', 'visitor')->assertJsonPath('data.0.name', 'v@example.test');
        $seen = $this->getJson(self::ADMIN."/{$thread->ulid}")->assertOk()->json('data.messages.0.id');
        // The answer goes out by email, which holds no files.
        $this->post(self::ADMIN."/{$thread->ulid}/messages", ['body' => 'x', 'files' => [UploadedFile::fake()->image('a.png')]], ['Accept' => 'application/json'])->assertUnprocessable();
        $this->patchJson(self::ADMIN."/{$thread->ulid}", ['status' => 'resolved', 'seen' => $seen])->assertNoContent();
        $this->patchJson(self::ADMIN."/{$thread->ulid}", ['status' => 'closed', 'seen' => $seen])->assertNoContent();
        $this->guest()->withCookie(SupportService::COOKIE, $token)->postJson(self::HELP.'/messages', ['body' => 'Two'])->assertCreated();
        $this->assertSame('waiting_for_admin', $thread->fresh()->status->value);
        // A note for the admins never reaches the visitor.
        $this->as($this->admin)->postJson(self::ADMIN."/{$thread->ulid}/notes", ['body' => 'HIDDEN-NOTE'])->assertCreated();
        $this->guest()->withCookie(SupportService::COOKIE, $token)->getJson(self::HELP)->assertJsonCount(2, 'data.messages')->assertDontSee('HIDDEN-NOTE');
        $this->get('/contact')->assertInertia(fn (AssertableInertia $page) => $page->where('helpAnswered', false));
    }

    public function test_the_number_of_messages_per_hour_is_limited(): void
    {
        $token = $this->postJson(self::HELP.'/messages', ['body' => 'First', 'email' => 'v@example.test'])->assertCreated()->getCookie(SupportService::COOKIE)->getValue();
        foreach (range(2, 30) as $n) {
            $this->guest()->withCookie(SupportService::COOKIE, $token)->postJson(self::HELP.'/messages', ['body' => "Message {$n}"])->assertCreated();
        }
        $this->postJson(self::HELP.'/messages', ['body' => 'One more'])->assertTooManyRequests();
    }

    public function test_old_chats_and_chats_of_erased_accounts_are_deleted(): void
    {
        $this->as($this->customer)->postJson('/api/v1/me/support-tickets', ['category' => 'other', 'subject' => 'Mine', 'body' => 'Mine'])->assertCreated();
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
