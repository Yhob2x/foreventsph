<?php

namespace App\Enums;

/**
 * A proposal's state (MASTER_BLUEPRINT §9.4, BR-182): draft → sent → viewed (customer's first open) →
 * accepted | declined | expired | withdrawn. Accepting (WP-3.4) is never a booking or payment (BR-185) and is final:
 * the supplier can no longer withdraw it (BR-187, provisional default, owner to confirm).
 */
enum ProposalStatus: string
{
    case Draft = 'draft';
    case Sent = 'sent';
    case Viewed = 'viewed';
    case Accepted = 'accepted';
    case Declined = 'declined';
    case Expired = 'expired';
    case Withdrawn = 'withdrawn';

    /** With the customer and still answerable: they may decline, the supplier may withdraw, validity may lapse. */
    public const PENDING = [self::Sent, self::Viewed];
}
