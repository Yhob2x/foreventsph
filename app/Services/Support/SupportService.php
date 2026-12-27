<?php

namespace App\Services\Support;

use App\Enums\SupportPriority;
use App\Enums\SupportThreadStatus;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Models\SupportAttachment;
use App\Models\SupportMessage;
use App\Models\SupportThread;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Notifications\SupportReplyMail;
use App\Services\EventPlans\EventPlanDocumentService;
use App\Support\Audit\AuditLogger;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * Support tickets of people with an account (WP-9.18), and the help chat of visitors (WP-9.15), in one admin inbox.
 * People answer here; no AI. Every status, owner and priority change is in the audit log, which is also the ticket's history.
 */
class SupportService
{
    public const COOKIE = 'help_chat';

    /** How long a visitor's browser keeps the chat after their last message. Short: phones and computers are shared. */
    public const COOKIE_DAYS = 7;

    public const PERMISSION = 'support.manage';

    public const HOURLY_TICKETS = 20;

    public const MAX_FILES = 3;

    /** All stored files of one person's tickets together, as for the documents of a plan. */
    public const MAX_BYTES = 100 * 1024 * 1024;

    /** Messages per page of a conversation, newest page first. */
    public const PAGE = 50;

    public function __construct(private readonly AuditLogger $audit) {}

    /** The chat of this browser's visitor. A signed-in person has tickets instead. */
    public static function visitorThread(Request $request): ?SupportThread
    {
        $token = $request->cookie(self::COOKIE);

        return $request->user('sanctum') === null && is_string($token) && $token !== ''
            ? SupportThread::query()->where('visitor_token_hash', hash('sha256', $token))->first() : null;
    }

    /** Active admins who may answer. @return Builder<User> */
    public static function staff(): Builder
    {
        return User::query()->where('status', UserStatus::Active)
            ->whereHas('roles.permissions', fn (Builder $q) => $q->where('name', self::PERMISSION));
    }

    /**
     * One page of the conversation, oldest first, and whether there is more above it.
     *
     * @return array{Collection<int, SupportMessage>, bool}
     */
    public static function page(SupportThread $thread, bool $withNotes, ?string $before = null): array
    {
        $messages = $withNotes ? $thread->messages() : $thread->publicMessages();
        $rows = $messages->with($withNotes ? ['attachments', 'sender:id,name'] : ['attachments'])
            // Looked up in this ticket only, so another ticket's message id finds nothing.
            ->when($before, fn ($q) => $q->where('id', '<', SupportMessage::query()->where('support_thread_id', $thread->id)->where('ulid', $before)->value('id') ?? 0))
            ->latest('id')->limit(self::PAGE + 1)->get();

        return [$rows->take(self::PAGE)->reverse()->values(), $rows->count() > self::PAGE];
    }

    /** A visitor's message. They have one chat, so it opens again when it was finished. */
    public function sendAsVisitor(Request $request, string $body, ?string $email): SupportMessage
    {
        return DB::transaction(function () use ($request, $body, $email): SupportMessage {
            $thread = self::visitorThread($request);
            $token = $thread === null ? Str::random(40) : $request->cookie(self::COOKIE);
            $isNew = $thread === null;
            $thread ??= SupportThread::query()->create(['visitor_email' => $email, 'visitor_token_hash' => hash('sha256', $token), 'status' => SupportThreadStatus::New, 'last_message_at' => now()]);
            $thread = SupportThread::query()->whereKey($thread->id)->lockForUpdate()->firstOrFail();
            $message = $this->fromPerson($thread, null, $body, [], $isNew);
            Cookie::queue(self::COOKIE, $token, self::COOKIE_DAYS * 24 * 60);

            return $message;
        }, 3);
    }

    /**
     * @param  array{category: string, subject: string, body: string}  $data
     * @param  list<UploadedFile>  $files
     */
    public function open(User $user, array $data, array $files): SupportThread
    {
        return DB::transaction(function () use ($user, $data, $files): SupportThread {
            $thread = SupportThread::query()->create(['user_id' => $user->id, 'category' => $data['category'], 'subject' => $data['subject'], 'status' => SupportThreadStatus::New, 'last_message_at' => now()]);
            $this->fromPerson($thread->refresh(), $user, $data['body'], $files, true);

            return $thread;
        });
    }

    /** @param list<UploadedFile> $files */
    public function send(SupportThread $thread, User $user, string $body, array $files, bool $reopen): SupportMessage
    {
        return $this->change($thread, function (SupportThread $thread) use ($user, $body, $files, $reopen): SupportMessage {
            if ($thread->status === SupportThreadStatus::Closed) {
                throw new ApiException(409, 'SUPPORT_CLOSED', 'This ticket is closed. Open a new ticket if you still need help.');
            }
            if ($thread->status === SupportThreadStatus::Resolved && ! $reopen) {
                throw new ApiException(409, 'SUPPORT_RESOLVED', 'This ticket is resolved. Reopen it if you still need help.');
            }

            return $this->fromPerson($thread, $user, $body, $files, false);
        });
    }

    /** @param list<UploadedFile> $files */
    public function reply(SupportThread $thread, User $admin, string $body, array $files, SupportThreadStatus $then): SupportMessage
    {
        return $this->change($thread, function (SupportThread $thread) use ($admin, $body, $files, $then): SupportMessage {
            if ($thread->status->isDone()) {
                throw new ApiException(409, 'SUPPORT_CLOSED', 'This ticket is finished. Reopen it before you reply.');
            }
            if ($thread->user_id === null && $files !== []) {
                throw ValidationException::withMessages(['files' => 'A visitor without an account gets your answer by email, which cannot hold files.']);
            }
            $message = $this->add($thread, ['sender_user_id' => $admin->id, 'from_admin' => true, 'body' => $body], $files);
            $thread->forceFill(['last_message_at' => now(), 'first_response_at' => $thread->first_response_at ?? now()])->save();
            $this->audit->record('support.replied', $admin, $thread);
            $this->moveTo($thread, $then, $admin);
            if ($thread->user_id === null) {
                Notification::route('mail', $thread->visitor_email)->notify(new SupportReplyMail($body));
            } else {
                // One notice until the person opens the ticket. It also says that the status changed.
                $this->tellOnce($thread->user, 'support.reply', 'foreventsPh answered you', "There is an answer on your support ticket {$thread->ticket_number}.", self::personLink($thread));
            }

            return $message;
        });
    }

    /** Only admins read it. It leaves the status, the person's dates and their notices alone. @param list<UploadedFile> $files */
    public function note(SupportThread $thread, User $admin, string $body, array $files): SupportMessage
    {
        return $this->change($thread, function (SupportThread $thread) use ($admin, $body, $files): SupportMessage {
            $message = $this->add($thread, ['sender_user_id' => $admin->id, 'from_admin' => true, 'is_internal_note' => true, 'body' => $body], $files);
            $thread->touch();
            $this->audit->record('support.note_added', $admin, $thread);

            return $message;
        });
    }

    /** An admin has the ticket on screen: its messages and this admin's notices about it are read, and a new ticket is open. */
    public function openedByAdmin(SupportThread $thread, User $admin): void
    {
        self::readNotices($admin, self::adminLink($thread));
        if ($thread->user_id === null) {
            self::readNotices($admin, '/admin/support'); // the one notice for all new visitors
        }
        if ($thread->status !== SupportThreadStatus::New && ! $thread->unreadQuestions()->exists()) {
            return;
        }
        $this->change($thread, function (SupportThread $thread) use ($admin): void {
            $thread->unreadQuestions()->update(['read_at' => now()]);
            if ($thread->status === SupportThreadStatus::New) {
                $this->moveTo($thread, SupportThreadStatus::Open, $admin);
                $this->tellStatus($thread, false);
            }
        });
        $thread->refresh();
    }

    /** `$newest` is the newest answer on the person's screen: one that came in meanwhile stays unread. */
    public function readByPerson(SupportThread $thread, ?SupportMessage $newest): void
    {
        if ($newest !== null) {
            $thread->unreadAnswers()->where('id', '<=', $newest->id)->update(['read_at' => now()]);
        }
        if ($thread->user_id !== null) {
            self::readNotices($thread->user, self::personLink($thread));
        }
    }

    /** `$seen` is the newest message the admin had on screen: a question that came in meanwhile must not be finished unread. */
    public function changeStatus(SupportThread $thread, User $admin, SupportThreadStatus $to, ?string $seen): void
    {
        $this->change($thread, function (SupportThread $thread) use ($admin, $to, $seen): void {
            if ($thread->status === $to) {
                return; // a second click, or another admin was first
            }
            if (! in_array($to, $thread->status->next(), true)) {
                throw new ApiException(409, 'SUPPORT_STATUS', $to === SupportThreadStatus::Closed ? 'Resolve this ticket before you close it.' : 'This ticket cannot get that status now. Reload the page.');
            }
            if ($to->isDone() && $thread->publicMessages()->latest('id')->value('ulid') !== $seen) {
                throw new ApiException(409, 'SUPPORT_NEW_MESSAGE', 'There is a new message on this ticket. Read it before you finish the ticket.');
            }
            $wasDone = $thread->status->isDone();
            $this->moveTo($thread, $to, $admin);
            $this->tellStatus($thread, $wasDone && $to === SupportThreadStatus::Open);
        });
    }

    public function changePriority(SupportThread $thread, User $admin, SupportPriority $to): void
    {
        $this->change($thread, function (SupportThread $thread) use ($admin, $to): void {
            $from = $thread->priority;
            if ($from !== $to) {
                $thread->forceFill(['priority' => $to])->save();
                $this->audit->record('support.priority_changed', $admin, $thread, changes: ['from' => $from->value, 'to' => $to->value]);
            }
        });
    }

    /** `$to`: the public id of an admin who may answer, or null for nobody. */
    public function assign(SupportThread $thread, User $admin, ?string $to): void
    {
        $assignee = $to === null ? null : self::staff()->where('ulid', $to)->first()
            ?? throw ValidationException::withMessages(['assigned_admin' => 'Choose an admin who can answer support tickets.']);
        $this->change($thread, function (SupportThread $thread) use ($admin, $assignee): void {
            if ($thread->assigned_admin_id === $assignee?->id) {
                return;
            }
            $from = $thread->assignee?->name;
            $thread->forceFill(['assigned_admin_id' => $assignee?->id])->save();
            $this->audit->record('support.assigned', $admin, $thread, changes: ['from' => $from, 'to' => $assignee?->name]);
            if ($assignee !== null && ! $assignee->is($admin)) {
                $this->tellOnce($assignee, 'support.assigned', 'A support ticket is yours', "{$admin->name} gave you ticket {$thread->ticket_number}.", self::adminLink($thread));
            }
        });
    }

    /** @param list<UploadedFile> $files */
    private function fromPerson(SupportThread $thread, ?User $user, string $body, array $files, bool $isNew): SupportMessage
    {
        $message = $this->add($thread, ['sender_user_id' => $user?->id, 'from_admin' => false, 'body' => $body], $files);
        $thread->forceFill(['last_message_at' => now()])->save();
        $wasDone = $thread->status->isDone();
        if ($isNew) {
            $this->audit->record('support.opened', $user, $thread, actorRole: $user === null ? 'visitor' : null);
        } elseif ($wasDone || $thread->status === SupportThreadStatus::WaitingForCustomer) {
            $this->moveTo($thread, SupportThreadStatus::WaitingForAdmin, $user);
        }

        [$type, $title] = match (true) {
            $isNew => ['support.new', 'New support ticket'],
            $wasDone => ['support.reopened', 'A support ticket was reopened'],
            default => ['support.message', 'New message on a support ticket'],
        };
        $staff = self::staff()->when($user, fn (Builder $q) => $q->whereKeyNot($user->id))->get();
        $assigned = $staff->where('id', $thread->assigned_admin_id);
        foreach ($assigned->isNotEmpty() ? $assigned : $staff as $admin) {
            // Every new visitor is a new ticket, so without an account one unread notice covers all of them.
            $user === null && $isNew
                ? $this->tellOnce($admin, $type, 'New questions from visitors', 'Visitors wrote in the help chat. Their tickets are waiting in Support.', '/admin/support')
                : $this->tellOnce($admin, $type, $title, "Ticket {$thread->ticket_number} is waiting in Support.", self::adminLink($thread));
        }

        return $message;
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  list<UploadedFile>  $files
     */
    private function add(SupportThread $thread, array $data, array $files): SupportMessage
    {
        // Before anything is written: one wrong file refuses the message.
        $extensions = array_map(fn (UploadedFile $file) => EventPlanDocumentService::typeOf($file, 'files'), $files);
        if ($files !== [] && ! $data['from_admin']) {
            $this->assertRoom((int) $data['sender_user_id'], $files);
        }
        $message = $thread->messages()->create($data);
        foreach ($files as $i => $file) {
            $path = $file->storeAs($thread->folder(), Str::random(40).".{$extensions[$i]}", EventPlanDocumentService::DISK)
                ?: throw new RuntimeException('Unable to store a support file.');
            // A later failure rolls the row back; the file must not stay behind, unseen by the purge.
            DB::afterRollBack(fn () => Storage::disk(EventPlanDocumentService::DISK)->delete($path));
            $message->attachments()->create([
                'uploaded_by_user_id' => $data['sender_user_id'], 'extension' => $extensions[$i], 'path' => $path, 'size_bytes' => $file->getSize(),
                'name' => EventPlanDocumentService::cleanName(pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME)),
            ]);
        }

        return $message;
    }

    /** @param list<UploadedFile> $files  One account cannot fill the disk that evidence and photos also need. */
    private function assertRoom(int $userId, array $files): void
    {
        User::query()->whereKey($userId)->lockForUpdate()->value('id'); // parallel messages are counted one after the other
        $stored = (int) SupportAttachment::query()->where('uploaded_by_user_id', $userId)->sum('size_bytes');
        if ($stored + array_sum(array_map(fn (UploadedFile $file) => $file->getSize(), $files)) > self::MAX_BYTES) {
            throw ValidationException::withMessages(['files' => 'Your support files together can be up to '.(self::MAX_BYTES / 1024 / 1024).' MB. Send the message without files, or share a link.']);
        }
    }

    /** The only place that writes a status after the ticket was made. */
    private function moveTo(SupportThread $thread, SupportThreadStatus $to, ?User $actor): void
    {
        $from = $thread->status;
        if ($from === $to) {
            return;
        }
        $thread->forceFill([
            'status' => $to,
            'resolved_at' => match ($to) {
                SupportThreadStatus::Resolved => now(),
                SupportThreadStatus::Closed => $thread->resolved_at,
                default => null,
            },
            'closed_at' => $to === SupportThreadStatus::Closed ? now() : null,
        ])->save();
        $this->audit->record('support.status_changed', $actor, $thread, changes: ['from' => $from->value, 'to' => $to->value], actorRole: $actor === null ? 'visitor' : null);
    }

    /** A newer status replaces an unread older one, so the bell never holds a status that is no longer true. */
    private function tellStatus(SupportThread $thread, bool $reopened): void
    {
        if ($thread->user === null) {
            return;
        }
        [$type, $title] = match (true) {
            $reopened => ['support.update', 'Your support ticket is open again'],
            $thread->status === SupportThreadStatus::Open => ['support.status', 'We are looking at your support ticket'],
            $thread->status === SupportThreadStatus::InProgress => ['support.status', 'We are working on your support ticket'],
            $thread->status === SupportThreadStatus::WaitingForCustomer => ['support.update', 'We need more information from you'],
            $thread->status === SupportThreadStatus::Resolved => ['support.update', 'Your support ticket is resolved'],
            default => ['support.update', 'Your support ticket is closed'],
        };
        $link = self::personLink($thread);
        $thread->user->unreadNotifications()->where('data->link', $link)->whereIn('data->type', ['support.status', 'support.update'])->delete();
        InAppNotice::toUser($thread->user, $type, $title, "Open ticket {$thread->ticket_number} to see it.", $link);
    }

    /** One notice of a kind per ticket until it is read, so a burst of messages is one notice and one email. */
    private function tellOnce(User $user, string $type, string $title, string $body, string $link): void
    {
        if (! $user->unreadNotifications()->where('data->link', $link)->where('data->type', $type)->exists()) {
            InAppNotice::toUser($user, $type, $title, $body, $link);
        }
    }

    private static function readNotices(User $user, string $link): void
    {
        $user->unreadNotifications()->where('data->link', $link)->update(['read_at' => now()]);
    }

    private static function personLink(SupportThread $thread): string
    {
        return "/account/support/{$thread->ulid}";
    }

    private static function adminLink(SupportThread $thread): string
    {
        return "/admin/support/{$thread->ulid}";
    }

    /**
     * @template T
     *
     * @param  Closure(SupportThread): T  $change
     * @return T
     */
    private function change(SupportThread $thread, Closure $change): mixed
    {
        return DB::transaction(fn () => $change(SupportThread::query()->with(['user', 'assignee'])->whereKey($thread->id)->lockForUpdate()->firstOrFail()));
    }
}
