<?php

namespace App\Enums;

/** Where a support ticket is (WP-9.18). SupportService makes every change and records it. */
enum SupportThreadStatus: string
{
    case New = 'new';
    case Open = 'open';
    case InProgress = 'in_progress';
    case WaitingForCustomer = 'waiting_for_customer';
    case WaitingForAdmin = 'waiting_for_admin';
    case Resolved = 'resolved';
    case Closed = 'closed';

    /** No ordinary messages until it is opened again. */
    public function isDone(): bool
    {
        return in_array($this, [self::Resolved, self::Closed], true);
    }

    /**
     * What an admin may choose next. New and Waiting for admin follow from what the person does; only a resolved
     * ticket can be closed; Open on a finished ticket opens it again.
     *
     * @return list<self>
     */
    public function next(): array
    {
        return match ($this) {
            self::Resolved => [self::Closed, self::Open],
            self::Closed => [self::Open],
            default => array_values(array_filter([self::Open, self::InProgress, self::WaitingForCustomer, self::Resolved], fn (self $to) => $to !== $this)),
        };
    }
}
