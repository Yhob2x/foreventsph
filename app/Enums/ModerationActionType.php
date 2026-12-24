<?php

namespace App\Enums;

/** Decisions whose reason the affected person can read (BR-316). */
enum ModerationActionType: string
{
    case BusinessRejected = 'business_rejected';
    case BusinessUnpublished = 'business_unpublished';
    case BusinessSuspended = 'business_suspended';
    case PhotoRemoved = 'photo_removed';
    case BadgeRemoved = 'badge_removed';
    case RankingsExcluded = 'rankings_excluded';
    case AccountSuspended = 'account_suspended';

    /** A business has one of these at a time: the reason it is offline. */
    public const BUSINESS_STATUS = [self::BusinessRejected, self::BusinessUnpublished, self::BusinessSuspended];

    /** A rejected business is corrected and submitted again instead. */
    public function appealable(): bool
    {
        return $this !== self::BusinessRejected;
    }
}
