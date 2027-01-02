<?php

namespace Tests\Feature\Api;

use App\Enums\UserStatus;
use App\Models\AuditLog;
use App\Models\Supplier;
use App\Models\SupportAttachment;
use App\Models\SupportMessage;
use App\Models\SupportThread;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Notifications\NoticeMail;
use App\Services\Support\SupportService;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** WP-9.18: support tickets of customers and suppliers, answered by admins. */
class SupportTicketsApiTest extends TestCase
{
    use RefreshDatabase;

    private const MINE = '/api/v1/me/support-tickets';

    private const ADMIN = '/api/v1/admin/support';

    private User $customer;

    private User $supplier;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        Storage::fake('local');
        $this->customer = $this->person('customer', 'Bea Customer');
        $this->supplier = $this->person('supplier', 'Sam Supplier');
        $this->admin = $this->person('admin', 'Ana Admin');
        $this->withHeader('Origin', config('app.url'));
    }

    private function person(string $role, string $name): User
    {
        $user = User::factory()->create(['name' => $name]);
        $user->assignRole($role);

        return $user;
    }

    /** The API guard remembers its user within one test. */
    private function as(User $user): static
    {
        $this->app['auth']->forgetGuards();
        $this->flushSession();

        return $this->actingAs($user->fresh());
    }

    /** @param array<string, mixed> $data */
    private function ticket(User $user, array $data = []): SupportThread
    {
        $id = $this->as($user)->postJson(self::MINE, $data + ['category' => 'technical', 'subject' => 'Photos do not load', 'body' => 'They stay grey.'])->assertCreated()->json('data.id');

        return SupportThread::query()->where('ulid', $id)->sole();
    }

    /** @param array<string, mixed> $body */
    private function upload(string $url, array $body): TestResponse
    {
        return $this->post($url, $body, ['Accept' => 'application/json']);
    }

    private function setStatus(SupportThread $ticket, string $status, ?User $as = null): TestResponse
    {
        return $this->as($as ?? $this->admin)->patchJson(self::ADMIN."/{$ticket->ulid}", ['status' => $status, 'seen' => $ticket->publicMessages()->latest('id')->value('ulid')]);
    }

    public function test_a_customer_and_a_supplier_hold_a_conversation_with_an_admin(): void
    {
        foreach ([$this->customer, $this->supplier] as $person) {
            $ticket = $this->ticket($person);
            $this->assertSame('new', $ticket->status->value);
            $this->assertMatchesRegularExpression('/^FP-[A-Z2-9]{8}$/', $ticket->ticket_number);

            $this->as($this->admin)->getJson(self::ADMIN)->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.user_type', $person->is($this->customer) ? 'customer' : 'supplier')->assertJsonPath('data.0.unread', 1);
            $this->getJson(self::ADMIN."/{$ticket->ulid}")->assertOk()->assertJsonPath('data.status', 'open')->assertJsonPath('data.unread', 0)
                ->assertJsonPath('data.person.email', $person->email)->assertJsonPath('data.messages.0.body', 'They stay grey.');
            $this->postJson(self::ADMIN."/{$ticket->ulid}/messages", ['body' => 'Which phone do you use?'])->assertCreated()->assertJsonPath('data.sender', 'Ana Admin');
            $this->assertSame('waiting_for_customer', $ticket->refresh()->status->value);
            $this->assertNotNull($ticket->first_response_at);

            $this->as($person)->getJson(self::MINE)->assertJsonPath('data.0.unread', 1);
            $answer = $this->getJson(self::MINE."/{$ticket->ulid}")->assertOk()->assertJsonPath('data.messages.1.body', 'Which phone do you use?')->assertJsonPath('data.messages.1.from', 'admin')->assertJsonPath('data.unread', 0);
            // Who answered, how urgent it is and whose it is stay inside.
            $this->assertStringNotContainsString('Ana Admin', $answer->getContent());
            foreach (['priority', 'assigned_admin', 'history', 'sender', 'is_internal_note'] as $hidden) {
                $this->assertStringNotContainsString("\"{$hidden}\"", $answer->getContent());
            }
            $this->postJson(self::MINE."/{$ticket->ulid}/messages", ['body' => 'An old one.'])->assertCreated();
            $this->assertSame('waiting_for_admin', $ticket->refresh()->status->value);
            $this->as($this->admin)->getJson(self::ADMIN."/{$ticket->ulid}")->assertJsonCount(3, 'data.messages')->assertJsonPath('data.messages.2.body', 'An old one.');
            $this->postJson(self::ADMIN."/{$ticket->ulid}/messages", ['body' => 'We are on it.', 'status' => 'in_progress'])->assertCreated();
            $this->assertSame('in_progress', $ticket->refresh()->status->value);
            $this->setStatus($ticket, 'resolved')->assertNoContent();
        }
    }

    /** WP-9.58: reading is not answering. Only an answer or another status takes a ticket out of the queue. */
    public function test_a_ticket_that_was_only_opened_still_needs_an_answer(): void
    {
        $ticket = $this->ticket($this->customer);
        $this->as($this->admin)->getJson(self::ADMIN."/{$ticket->ulid}")->assertOk()->assertJsonPath('data.status', 'open');
        $waiting = fn (int $count) => $this->as($this->admin)->getJson(self::ADMIN)->assertOk()->assertJsonPath('meta.total', $count);
        $waiting(1);

        foreach (['in_progress' => 0, 'open' => 1, 'resolved' => 0] as $status => $count) {
            $this->setStatus($ticket, $status)->assertNoContent();
            $waiting($count);
        }
        $this->setStatus($ticket, 'open')->assertNoContent();
        $this->postJson(self::ADMIN."/{$ticket->ulid}/messages", ['body' => 'Try again now.'])->assertCreated();
        $waiting(0);
    }

    public function test_a_person_reaches_only_their_own_tickets(): void
    {
        $ticket = $this->ticket($this->customer, ['body' => 'SECRET']);
        $this->as($this->customer);
        $this->upload(self::MINE."/{$ticket->ulid}/messages", ['body' => 'With a file', 'files' => [UploadedFile::fake()->image('a.png')]])->assertCreated();
        $file = SupportAttachment::query()->sole()->ulid;

        foreach ([$this->supplier, $this->person('customer', 'Other'), $this->admin] as $stranger) {
            $this->as($stranger)->getJson(self::MINE)->assertOk()->assertJsonPath('meta.total', 0);
            $this->getJson(self::MINE."/{$ticket->ulid}")->assertNotFound();
            $this->getJson(self::MINE."/{$ticket->ulid}/attachments/{$file}")->assertNotFound();
            $this->postJson(self::MINE."/{$ticket->ulid}/messages", ['body' => 'x'])->assertNotFound();
            // Not 422: that would tell that the ticket exists.
            $this->postJson(self::MINE."/{$ticket->ulid}/messages", [])->assertNotFound();
        }
        // A file is found only on its own ticket.
        $other = $this->ticket($this->supplier);
        $this->getJson(self::MINE."/{$other->ulid}/attachments/{$file}")->assertNotFound();
        $this->as($this->admin)->getJson(self::ADMIN."/{$other->ulid}/attachments/{$file}")->assertNotFound();
        // `before` of another ticket gives nothing away.
        $this->as($this->supplier)->getJson(self::MINE."/{$other->ulid}?before=".$ticket->messages()->latest('id')->value('ulid'))->assertOk()->assertJsonCount(0, 'data.messages');

        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->getJson(self::MINE)->assertUnauthorized();
        $this->get('/account/support')->assertRedirect();
    }

    public function test_only_admins_with_the_support_permission_reach_the_inbox(): void
    {
        $ticket = $this->ticket($this->customer);
        $calls = [['GET', ''], ['GET', '/stats'], ['GET', "/{$ticket->ulid}"], ['PATCH', "/{$ticket->ulid}"], ['POST', "/{$ticket->ulid}/messages"], ['POST', "/{$ticket->ulid}/notes"], ['GET', "/{$ticket->ulid}/attachments/x"]];
        foreach ([$this->customer, $this->supplier] as $person) {
            foreach ($calls as [$method, $path]) {
                $this->as($person)->json($method, self::ADMIN.$path, ['body' => 'x', 'priority' => 'urgent'])->assertForbidden();
            }
        }
        Role::findByName('admin', 'web')->revokePermissionTo(SupportService::PERMISSION);
        foreach ($calls as [$method, $path]) {
            $this->as($this->admin)->json($method, self::ADMIN.$path, ['body' => 'x', 'priority' => 'urgent'])->assertForbidden();
        }
        $this->assertSame(['new', 'normal'], [$ticket->refresh()->status->value, $ticket->priority->value]);
    }

    public function test_an_internal_note_and_its_file_never_reach_the_person(): void
    {
        $ticket = $this->ticket($this->customer);
        $before = $ticket->last_message_at;
        $this->travel(5)->minutes();
        Notification::fake();
        $this->as($this->admin);
        $this->upload(self::ADMIN."/{$ticket->ulid}/notes", ['body' => 'HIDDEN-NOTE', 'files' => [UploadedFile::fake()->image('hidden-file.png')]])->assertCreated()->assertJsonPath('data.is_internal_note', true);
        Notification::assertNothingSent();
        $file = SupportAttachment::query()->sole()->ulid;
        $this->getJson(self::ADMIN."/{$ticket->ulid}")->assertJsonPath('data.messages.1.body', 'HIDDEN-NOTE');
        $this->getJson(self::ADMIN."/{$ticket->ulid}/attachments/{$file}")->assertOk()->assertHeader('Cache-Control', 'no-store, private')->assertHeader('X-Content-Type-Options', 'nosniff');

        $this->as($this->customer);
        foreach ([self::MINE, self::MINE."/{$ticket->ulid}", '/api/v1/me/export', '/api/v1/me/notifications', "/account/support/{$ticket->ulid}"] as $url) {
            $content = $this->getJson($url)->assertOk()->getContent();
            $this->assertStringNotContainsString('HIDDEN-NOTE', $content, $url);
            $this->assertStringNotContainsString('hidden-file', $content, $url);
        }
        $this->getJson(self::MINE."/{$ticket->ulid}/attachments/{$file}")->assertNotFound();
        $this->getJson(self::MINE)->assertJsonPath('data.0.unread', 0);
        $this->assertTrue($ticket->refresh()->last_message_at->equalTo($before));
        $this->assertNull($ticket->first_response_at);
    }

    public function test_the_status_workflow_and_its_history(): void
    {
        $ticket = $this->ticket($this->customer);
        $this->setStatus($ticket, 'closed')->assertConflict()->assertJsonPath('error.code', 'SUPPORT_STATUS');
        $this->setStatus($ticket, 'waiting_for_admin')->assertConflict();
        $this->setStatus($ticket, 'new')->assertNoContent(); // it is new already
        $this->setStatus($ticket, 'in_progress')->assertNoContent();
        // A message nobody saw keeps the ticket from being finished.
        $seen = $ticket->publicMessages()->value('ulid');
        $this->as($this->customer)->postJson(self::MINE."/{$ticket->ulid}/messages", ['body' => 'One more thing'])->assertCreated();
        $this->assertSame('in_progress', $ticket->refresh()->status->value);
        $this->as($this->admin)->getJson(self::ADMIN)->assertJsonPath('meta.total', 1);
        $this->patchJson(self::ADMIN."/{$ticket->ulid}", ['status' => 'resolved', 'seen' => $seen])->assertConflict()->assertJsonPath('error.code', 'SUPPORT_NEW_MESSAGE');
        $this->setStatus($ticket, 'resolved')->assertNoContent();
        $this->assertNotNull($ticket->refresh()->resolved_at);

        // Resolved: only a reopening message is taken, from either side.
        $this->postJson(self::ADMIN."/{$ticket->ulid}/messages", ['body' => 'x'])->assertConflict();
        $this->as($this->customer)->postJson(self::MINE."/{$ticket->ulid}/messages", ['body' => 'Thanks'])->assertConflict()->assertJsonPath('error.code', 'SUPPORT_RESOLVED');
        $this->postJson(self::MINE."/{$ticket->ulid}/messages", ['body' => 'Still broken', 'reopen' => true])->assertCreated();
        $this->assertSame(['waiting_for_admin', null], [$ticket->refresh()->status->value, $ticket->resolved_at]);

        $this->setStatus($ticket, 'resolved')->assertNoContent();
        $this->setStatus($ticket, 'closed')->assertNoContent();
        $this->assertNotNull($ticket->refresh()->closed_at);
        $this->assertNotNull($ticket->resolved_at);
        $this->as($this->customer)->postJson(self::MINE."/{$ticket->ulid}/messages", ['body' => 'Hello?', 'reopen' => true])->assertConflict()->assertJsonPath('error.code', 'SUPPORT_CLOSED');
        $this->setStatus($ticket, 'open')->assertNoContent();
        $this->assertSame([null, null], [$ticket->refresh()->closed_at, $ticket->resolved_at]);
        $this->as($this->customer)->postJson(self::MINE."/{$ticket->ulid}/messages", ['body' => 'Hello again'])->assertCreated();

        $moves = AuditLog::query()->where('action', 'support.status_changed')->orderBy('id')->get()->map(fn (AuditLog $log) => "{$log->changes['from']}>{$log->changes['to']}")->all();
        $this->assertSame(['new>in_progress', 'in_progress>resolved', 'resolved>waiting_for_admin', 'waiting_for_admin>resolved', 'resolved>closed', 'closed>open'], $moves);
        $history = $this->as($this->admin)->getJson(self::ADMIN."/{$ticket->ulid}")->json('data.history');
        $this->assertSame(['support.status_changed', 'Ana Admin', 'closed', 'open'], [$history[0]['action'], $history[0]['actor'], $history[0]['from'], $history[0]['to']]);
        $this->assertSame(['support.opened', 'Bea Customer'], [end($history)['action'], end($history)['actor']]);
    }

    public function test_priority_and_owner_are_changed_and_recorded(): void
    {
        $ticket = $this->ticket($this->customer);
        $second = $this->person('admin', 'Ben Admin');
        $suspended = $this->person('admin', 'Gone Admin');
        $suspended->forceFill(['status' => UserStatus::Suspended])->save();
        $url = self::ADMIN."/{$ticket->ulid}";
        $this->as($this->admin)->patchJson($url, ['priority' => 'urgent'])->assertNoContent();
        $this->patchJson($url, ['priority' => 'huge'])->assertUnprocessable();
        $this->patchJson($url, [])->assertUnprocessable();
        $this->patchJson($url, ['priority' => 'low', 'assigned_admin' => $second->ulid])->assertUnprocessable();
        foreach ([$this->customer->ulid, $suspended->ulid, 'x'] as $wrong) {
            $this->patchJson($url, ['assigned_admin' => $wrong])->assertUnprocessable();
        }
        $this->patchJson($url, ['assigned_admin' => $second->ulid])->assertNoContent();
        $this->assertSame(['urgent', $second->id], [$ticket->refresh()->priority->value, $ticket->assigned_admin_id]);
        $this->assertSame(['support.assigned'], $second->notifications()->where('data->type', 'support.assigned')->get()->pluck('data.type')->all());
        // Nothing else can be written along.
        $this->patchJson($url, ['priority' => 'high', 'user_id' => 1, 'ticket_number' => 'X'])->assertNoContent();
        $this->assertSame($this->customer->id, $ticket->refresh()->user_id);
        $this->patchJson($url, ['assigned_admin' => null])->assertNoContent();
        $this->assertNull($ticket->refresh()->assigned_admin_id);
        // MySQL sorts the keys of a JSON column.
        $this->assertEquals([['from' => null, 'to' => 'Ben Admin'], ['from' => 'Ben Admin', 'to' => null]], AuditLog::query()->where('action', 'support.assigned')->orderBy('id')->pluck('changes')->all());
    }

    public function test_each_side_gets_one_notice_until_it_reads_the_ticket(): void
    {
        $second = $this->person('admin', 'Ben Admin');
        $ticket = $this->ticket($this->customer, ['subject' => 'PRIVATE-SUBJECT', 'body' => 'PRIVATE-BODY']);
        $types = fn (User $user) => $user->unreadNotifications()->reorder('created_at')->get()->map(fn ($n) => $n->data['type'])->sort()->values()->all();
        $this->assertSame([['support.new'], ['support.new']], [$types($this->admin), $types($second)]);
        $this->assertStringNotContainsString('PRIVATE', json_encode($this->admin->notifications()->sole()->data));

        $this->as($this->admin)->getJson(self::ADMIN."/{$ticket->ulid}")->assertOk();
        $this->assertSame([[], ['support.new'], ['support.status']], [$types($this->admin), $types($second), $types($this->customer)]);
        $this->patchJson(self::ADMIN."/{$ticket->ulid}", ['assigned_admin' => $this->admin->ulid])->assertNoContent();

        Notification::fake();
        $this->postJson(self::ADMIN."/{$ticket->ulid}/messages", ['body' => 'One'])->assertCreated();
        Notification::assertSentToTimes($this->customer, InAppNotice::class, 1);
        Notification::assertSentToTimes($this->customer, NoticeMail::class, 1);
        Notification::assertSentTo($this->customer, InAppNotice::class, fn (InAppNotice $n) => $n->type === 'support.reply' && $n->link === "/account/support/{$ticket->ulid}");
        // Assigned: only that admin hears of it.
        $this->as($this->customer)->postJson(self::MINE."/{$ticket->ulid}/messages", ['body' => 'Reply'])->assertCreated();
        Notification::assertSentTo($this->admin, InAppNotice::class, fn (InAppNotice $n) => $n->type === 'support.message');
        Notification::assertNotSentTo($second, InAppNotice::class);
    }

    public function test_repeated_messages_and_statuses_do_not_pile_up(): void
    {
        $ticket = $this->ticket($this->customer);
        $url = self::ADMIN."/{$ticket->ulid}";
        $this->as($this->admin)->getJson($url)->assertOk();
        foreach (['One', 'Two', 'Three'] as $body) {
            $this->postJson("{$url}/messages", ['body' => $body])->assertCreated();
        }
        foreach (['in_progress', 'waiting_for_customer', 'resolved', 'closed'] as $status) {
            $this->setStatus($ticket, $status)->assertNoContent();
        }
        $unread = $this->customer->unreadNotifications()->get()->map(fn ($n) => $n->data['title'])->sort()->values()->all();
        $this->assertSame(['Your support ticket is closed', 'foreventsPh answered you'], $unread);
        $this->as($this->customer)->getJson(self::MINE."/{$ticket->ulid}")->assertOk();
        $this->assertSame(0, $this->customer->unreadNotifications()->count());
    }

    public function test_files_are_checked_kept_private_and_downloaded_by_the_two_sides(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->as($this->customer);
        $new = fn (array $files) => $this->upload(self::MINE, ['category' => 'billing', 'subject' => 'Receipt', 'body' => 'See file', 'files' => $files]);
        // A real file: a fake one is what its name says, so it would pass.
        $real = function (string $name, string $bytes): UploadedFile {
            $path = tempnam(sys_get_temp_dir(), 'sup');
            file_put_contents($path, $bytes);
            $this->beforeApplicationDestroyed(fn () => @unlink($path));

            return new UploadedFile($path, $name, 'image/png', test: true);
        };
        $bad = [
            'script' => $real('a.php', '<?php echo 1;'),
            'script as picture' => $real('a.png', '<?php echo 1;'),
            'page' => $real('a.html', '<script>alert(1)</script>'),
            'drawing' => $real('a.svg', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'),
            'too large' => UploadedFile::fake()->create('a.pdf', 10241, 'application/pdf'),
        ];
        foreach ($bad as $case => $file) {
            $this->assertSame(422, $new([UploadedFile::fake()->image('good.png'), $file])->status(), $case);
        }
        $new(array_fill(0, 4, UploadedFile::fake()->image('a.png')))->assertUnprocessable();
        $this->postJson(self::MINE, ['category' => 'billing', 'subject' => 'Receipt', 'body' => 'x', 'files' => 'text'])->assertUnprocessable();
        $this->postJson(self::MINE, ['category' => 'billing', 'subject' => 'Receipt', 'body' => 'x', 'files' => ['text']])->assertUnprocessable();
        $this->assertSame([0, 0, []], [SupportThread::query()->count(), SupportMessage::query()->count(), Storage::disk('local')->allFiles()]);

        $id = $new([UploadedFile::fake()->image('../../my receipt.png'), UploadedFile::fake()->image('b.jpg')])->assertCreated()->json('data.id');
        $file = SupportAttachment::query()->orderBy('id')->firstOrFail();
        $this->assertMatchesRegularExpression('#^support/[0-9a-z]{26}/[A-Za-z0-9]{40}\.png$#', $file->path);
        $shown = $this->getJson(self::MINE."/{$id}")->assertJsonPath('data.messages.0.attachments.0.file_name', 'my receipt.png')->assertJsonCount(2, 'data.messages.0.attachments');
        $this->assertStringNotContainsString(basename($file->path), $shown->getContent());
        $this->get(self::MINE."/{$id}/attachments/{$file->ulid}")->assertOk()->assertHeader('Content-Type', 'image/png')->assertHeader('X-Content-Type-Options', 'nosniff')->assertDownload('my receipt.png');
        $this->as($this->admin)->get(self::ADMIN."/{$id}/attachments/{$file->ulid}")->assertOk();
        $this->assertSame(1, AuditLog::query()->where('action', 'support.file_downloaded')->count());
    }

    public function test_one_person_cannot_fill_the_disk_with_support_files(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->as($this->customer);
        $send = fn () => $this->upload(self::MINE, ['category' => 'billing', 'subject' => 'Receipt', 'body' => 'See file', 'files' => [UploadedFile::fake()->image('a.png')]]);
        $send()->assertCreated();
        SupportAttachment::query()->update(['size_bytes' => SupportService::MAX_BYTES]);
        $send()->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['files']]]);
        $this->assertSame(1, SupportThread::query()->count());
        // Without a file, and for another person, nothing changes.
        $this->postJson(self::MINE, ['category' => 'billing', 'subject' => 'No file', 'body' => 'x'])->assertCreated();
    }

    public function test_the_form_explains_what_is_missing(): void
    {
        $this->as($this->customer)->postJson(self::MINE, [])->assertUnprocessable()
            ->assertJsonPath('error.details.category.0', 'Choose what this is about.')
            ->assertJsonPath('error.details.subject.0', 'Write a short subject of at least 3 characters.')
            ->assertJsonPath('error.details.body.0', 'Tell us what happened or what you need.');
        $this->postJson(self::MINE, ['category' => 'nonsense', 'subject' => 'Abc', 'body' => str_repeat('x', 2001)])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['category', 'body']]]);
        // Extra fields are not written.
        $this->postJson(self::MINE, ['category' => 'other', 'subject' => 'Abc', 'body' => 'x', 'priority' => 'urgent', 'status' => 'closed', 'user_id' => $this->supplier->id, 'ticket_number' => 'X'])->assertCreated();
        $ticket = SupportThread::query()->sole();
        $this->assertSame(['normal', 'new', $this->customer->id], [$ticket->priority->value, $ticket->status->value, $ticket->user_id]);
    }

    public function test_tickets_and_messages_are_limited_per_hour(): void
    {
        foreach (range(1, SupportService::HOURLY_TICKETS) as $n) {
            $ticket = $this->ticket($this->customer, ['subject' => "Ticket {$n}"]);
        }
        $this->postJson(self::MINE, ['category' => 'other', 'subject' => 'One more', 'body' => 'x'])->assertTooManyRequests();
        foreach (range(1, 30) as $n) {
            $this->postJson(self::MINE."/{$ticket->ulid}/messages", ['body' => "Message {$n}"])->assertCreated();
        }
        $this->postJson(self::MINE."/{$ticket->ulid}/messages", ['body' => 'One more'])->assertTooManyRequests();
        $this->ticket($this->supplier);
    }

    public function test_the_list_filters_sorts_and_counts(): void
    {
        $this->travelTo('2026-12-20 04:00:00');
        $a = $this->ticket($this->customer, ['category' => 'billing', 'subject' => 'Refund 100%']);
        $this->travelTo('2026-12-22 17:00:00'); // 23 December in Manila
        $b = $this->ticket($this->supplier, ['subject' => 'Broken page']);
        $c = $this->ticket($this->supplier, ['subject' => 'Another one']);
        $this->as($this->admin)->patchJson(self::ADMIN."/{$b->ulid}", ['priority' => 'urgent'])->assertNoContent();
        $this->patchJson(self::ADMIN."/{$c->ulid}", ['priority' => 'low'])->assertNoContent();
        $this->travel(60)->seconds();
        $this->postJson(self::ADMIN."/{$b->ulid}/messages", ['body' => 'Hi'])->assertCreated();
        $this->travel(60)->seconds();
        $this->setStatus($b, 'resolved')->assertNoContent();

        $list = fn (string $query) => collect($this->getJson(self::ADMIN."?{$query}")->assertOk()->json('data'))->pluck('id')->all();
        $this->assertSame([$a->ulid, $c->ulid], $list(''));
        $this->assertCount(3, $list('status=all'));
        $this->assertSame([$b->ulid], $list('status=resolved'));
        $this->assertCount(2, $list('status=unassigned'));
        $this->assertSame([$a->ulid], $list('status=all&category=billing'));
        $this->assertSame([$b->ulid], $list('status=all&priority=urgent'));
        $this->assertSame([$a->ulid], $list('status=all&to=2026-12-22'));
        $this->assertCount(2, $list('status=all&from=2026-12-23&to=2026-12-23'));
        $this->assertSame([$a->ulid], $list('status=all&q='.urlencode('100%')));
        $this->assertSame([], $list('status=all&q='.urlencode('1%0')));
        $this->assertSame([$a->ulid], $list('status=all&q=bea'));
        $this->assertSame([$c->ulid], $list("status=all&q={$c->ticket_number}"));
        $this->assertSame([$b->ulid, $a->ulid, $c->ulid], $list('status=all&sort=priority&direction=desc'));
        $this->assertSame([$c->ulid, $b->ulid, $a->ulid], $list('status=all&sort=subject&direction=asc'));
        $this->getJson(self::ADMIN.'?sort=user_id')->assertUnprocessable();

        $this->getJson(self::ADMIN.'/stats')->assertOk()->assertJsonPath('data.total', 3)->assertJsonPath('data.by_status.new', 2)->assertJsonPath('data.by_status.resolved', 1)
            ->assertJsonPath('data.unassigned', 2)->assertJsonPath('data.average_first_response_seconds', 60)->assertJsonPath('data.average_resolution_seconds', 120);
    }

    public function test_a_long_list_and_a_long_conversation_stay_small(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class);
        $queries = function (): int {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->as($this->admin)->getJson(self::ADMIN.'?status=all')->assertOk();

            return count(DB::getQueryLog());
        };
        $this->ticket($this->customer);
        $queries(); // fills the permission cache
        $one = $queries();
        foreach (range(1, 8) as $n) {
            $this->ticket($this->person('customer', "Person {$n}"));
        }
        $this->assertSame($one, $queries());

        $ticket = $this->ticket($this->customer);
        $ticket->messages()->createMany(array_map(fn (int $n) => ['from_admin' => false, 'body' => "Line {$n}"], range(1, SupportService::PAGE + 4)));
        $page = $this->as($this->customer)->getJson(self::MINE."/{$ticket->ulid}")->assertJsonPath('data.has_earlier', true)->assertJsonCount(SupportService::PAGE, 'data.messages');
        $earlier = $this->getJson(self::MINE."/{$ticket->ulid}?before=".$page->json('data.messages.0.id'))->assertJsonPath('data.has_earlier', false)->assertJsonCount(5, 'data.messages');
        $this->assertSame(['They stay grey.', 'Line 4', 'Line 5'], [$earlier->json('data.messages.0.body'), $earlier->json('data.messages.4.body'), $page->json('data.messages.0.body')]);
    }

    public function test_the_export_holds_the_tickets_and_erasing_takes_the_files_along(): void
    {
        $this->as($this->customer);
        $this->upload(self::MINE, ['category' => 'other', 'subject' => 'Mine', 'body' => 'Hello', 'files' => [UploadedFile::fake()->image('a.png')]])->assertCreated();
        $this->getJson('/api/v1/me/export')->assertOk()->assertJsonPath('data.support_tickets.0.subject', 'Mine')->assertJsonPath('data.support_tickets.0.messages.0.files.0', 'a.png');
        $this->as($this->supplier);
        $this->upload(self::MINE, ['category' => 'other', 'subject' => 'Theirs', 'body' => 'Hello', 'files' => [UploadedFile::fake()->image('b.png')]])->assertCreated();
        $this->assertCount(2, Storage::disk('local')->allFiles('support'));

        $this->customer->forceFill(['status' => 'deactivated', 'deletion_requested_at' => now()->subDays(31)])->save();
        $this->artisan('account:purge-deleted')->assertSuccessful();
        $this->assertSame(['Theirs'], SupportThread::query()->pluck('subject')->all());
        $this->assertCount(1, Storage::disk('local')->allFiles('support'));
        $this->travel(13)->months();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->assertSame([0, []], [SupportThread::query()->count(), Storage::disk('local')->allFiles('support')]);
    }

    public function test_the_admin_sees_the_businesses_of_a_supplier(): void
    {
        $business = Supplier::factory()->create(['name' => 'Bloom Studio']);
        $business->members()->attach($this->supplier->id, ['role' => 'owner', 'accepted_at' => now()]);
        $ticket = $this->ticket($this->supplier);
        $this->as($this->admin)->getJson(self::ADMIN."/{$ticket->ulid}")->assertJsonPath('data.person.businesses.0.name', 'Bloom Studio')->assertJsonPath('data.person.tickets', 1);
        $this->get("/admin/support/{$ticket->ulid}")->assertOk();
    }
}
