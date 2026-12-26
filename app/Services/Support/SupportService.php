<?php

namespace App\Services\Support;

use App\Enums\SupportThreadStatus;
use App\Exceptions\ApiException;
use App\Models\SupportMessage;
use App\Models\SupportThread;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Notifications\SupportReplyMail;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;

/** Help chat between a person and the admins (WP-9.15). People answer here; no AI. */
class SupportService
{
    public const COOKIE = 'help_chat';

    /** How long a visitor's browser keeps the chat after their last message. Short: phones and computers are shared. */
    public const COOKIE_DAYS = 7;

    public function __construct(private readonly AuditLogger $audit) {}

    /** The chat of whoever asks: by account when signed in, else by the cookie of this browser. */
    public static function threadOf(Request $request): ?SupportThread
    {
        $user = $request->user('sanctum');
        if ($user !== null) {
            return SupportThread::query()->where('user_id', $user->id)->first();
        }
        $token = $request->cookie(self::COOKIE);

        return is_string($token) && $token !== '' ? SupportThread::query()->where('visitor_token_hash', hash('sha256', $token))->first() : null;
    }

    public function send(Request $request, string $body, ?string $email): SupportMessage
    {
        $user = $request->user('sanctum');
        $token = $user === null ? Str::random(40) : null;

        return DB::transaction(function () use ($request, $user, $token, $body, $email): SupportMessage {
            $thread = self::threadOf($request);
            if ($thread !== null) {
                $token = $user === null ? $request->cookie(self::COOKIE) : null;
            } else {
                $new = ['status' => SupportThreadStatus::Waiting, 'last_message_at' => now()];
                $thread = $user !== null
                    ? SupportThread::query()->createOrFirst(['user_id' => $user->id], $new)
                    : SupportThread::query()->create(['visitor_email' => $email, 'visitor_token_hash' => hash('sha256', $token), ...$new]);
            }
            SupportThread::query()->whereKey($thread->id)->lockForUpdate()->firstOrFail();
            $message = $thread->messages()->create(['sender_user_id' => $user?->id, 'from_admin' => false, 'body' => $body]);
            $thread->update(['status' => SupportThreadStatus::Waiting, 'last_message_at' => now()]);
            if ($token !== null) {
                Cookie::queue(self::COOKIE, $token, self::COOKIE_DAYS * 24 * 60);
            }

            return $message;
        }, 3);
    }

    public function reply(SupportThread $thread, User $admin, string $body): SupportMessage
    {
        return DB::transaction(function () use ($thread, $admin, $body): SupportMessage {
            $thread = SupportThread::query()->whereKey($thread->id)->lockForUpdate()->firstOrFail();
            // One notice until the person opens the chat, as with inquiry messages.
            $alreadyWaiting = $thread->messages()->where('from_admin', true)->whereNull('read_at')->exists();
            $message = $thread->messages()->create(['sender_user_id' => $admin->id, 'from_admin' => true, 'body' => $body]);
            $thread->update(['status' => SupportThreadStatus::Answered, 'last_message_at' => now()]);
            if ($thread->user_id === null) {
                Notification::route('mail', $thread->visitor_email)->notify(new SupportReplyMail($body));
            } elseif (! $alreadyWaiting) {
                InAppNotice::toUser($thread->user, 'support.reply', 'foreventsPh answered you', 'There is an answer to your question in Help.', '/contact');
            }
            $this->audit->record('support.replied', $admin, $thread);

            return $message;
        });
    }

    /** `$seen` is the newest message the admin had on screen: a question that came in meanwhile must not be closed unread. */
    public function close(SupportThread $thread, User $admin, string $seen): void
    {
        DB::transaction(function () use ($thread, $admin, $seen): void {
            $thread = SupportThread::query()->whereKey($thread->id)->lockForUpdate()->firstOrFail();
            if ($thread->latestMessage?->ulid !== $seen) {
                throw new ApiException(409, 'SUPPORT_NEW_MESSAGE', 'There is a new message in this chat. Read it before you close.');
            }
            if ($thread->status !== SupportThreadStatus::Closed) {
                $thread->update(['status' => SupportThreadStatus::Closed]);
                $this->audit->record('support.closed', $admin, $thread);
            }
        });
    }
}
