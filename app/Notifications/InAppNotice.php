<?php

namespace App\Notifications;

use App\Enums\UserStatus;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Notification as Notifier;

/**
 * In-app notification (WP-2.7, M19), stored on the database channel only; no email (OD-16 open).
 * `data` holds a type key, display-safe text and a relative link: never contact details, messages,
 * budgets or IPs (REQ-M19-02). Sent synchronously so it commits or rolls back with the change.
 */
class InAppNotice extends Notification
{
    public function __construct(
        public readonly string $type,
        public readonly string $title,
        public readonly string $body,
        public readonly string $link,
    ) {}

    /** @return list<string> */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /** @return array{type: string, title: string, body: string, link: string} */
    public function toArray(object $notifiable): array
    {
        return ['type' => $this->type, 'title' => $this->title, 'body' => $this->body, 'link' => $this->link];
    }

    /**
     * Active, accepted members of the business only (BR-173 analogue: same visibility as the supplier area).
     *
     * @param  array<string, string>  $query  extra link parameters
     */
    public static function toSupplier(Supplier $supplier, string $type, string $title, string $body, string $tab, array $query = []): void
    {
        $members = $supplier->members()->wherePivotNotNull('accepted_at')->where('users.status', UserStatus::Active)->get();
        // The /supplier/{tab}?business= redirect survives slug changes.
        Notifier::send($members, new self($type, $title, $body, rtrim("/supplier/{$tab}", '/').'?'.http_build_query(['business' => $supplier->ulid, ...$query])));
    }

    /** The customer only while their account is active. */
    public static function toUser(?User $user, string $type, string $title, string $body, string $link): void
    {
        if ($user !== null && $user->status === UserStatus::Active) {
            $user->notify(new self($type, $title, $body, $link));
        }
    }
}
