<?php

namespace App\Notifications;

use App\Enums\UserStatus;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Notification as Notifier;

/**
 * In-app notification (WP-2.7, M19) on the database channel. The types in EMAILED also go out as an email (NoticeMail, WP-9.14).
 * `data` holds a type key, display-safe text and a relative link: never contact details, messages,
 * budgets or IPs (REQ-M19-02). Sent synchronously so it commits or rolls back with the change.
 */
class InAppNotice extends Notification
{
    /** Only a sale, money, a decision that stops a business, or an answer somebody waits for: the mail goes through one Gmail account with a daily limit (WP-9.28). */
    public const EMAILED = [
        'inquiry.received', 'lead.new', 'proposal.accepted', 'payment_confirmed', 'supplier.published', // suppliers
        // Suppliers who are stopped or must act (WP-9.33).
        'payment_rejected', 'subscription_ending', 'subscription_past_due', 'verification.needs_info', 'verification.rejected',
        'supplier.rejected', 'supplier.unpublished', 'supplier.suspended',
        // Somebody who left does not see a notice in the app; each is sent once (WP-9.35).
        'supplier.reminder_go_live', 'verification.reminder', 'inquiry.waiting',
        'proposal.received', 'inquiry.reply', // customers
        'support.reply', // anyone with an account
    ];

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
        self::deliver($members, new self($type, $title, $body, rtrim("/supplier/{$tab}", '/').'?'.http_build_query(['business' => $supplier->ulid, ...$query])));
    }

    /** The customer only while their account is active. */
    public static function toUser(?User $user, string $type, string $title, string $body, string $link): void
    {
        if ($user !== null && $user->status === UserStatus::Active) {
            self::deliver(collect([$user]), new self($type, $title, $body, $link));
        }
    }

    /** @param  Collection<int, User>  $users */
    private static function deliver(Collection $users, self $notice): void
    {
        Notifier::send($users, $notice);
        if (in_array($notice->type, self::EMAILED, true)) {
            Notifier::send($users->whereNotNull('email_verified_at'), new NoticeMail($notice->title, $notice->body, $notice->link));
        }
    }
}
